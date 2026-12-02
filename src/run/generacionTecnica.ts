// F15-H1 (D-106): generación TÉCNICA de TXT desde cualquier corrida válida, para BNA GT200
// y Patagonia B.2. Separa tres conceptos que no se mezclan:
//   1. Generación técnica (este módulo): bytes construidos desde la corrida, inspeccionados,
//      verificados registro ↔ pago y descriptos por un manifiesto con su SHA-256.
//   2. Homologación bancaria: aceptación del banco. Pendiente; se declara en cada archivo.
//   3. Presentación operativa: acto humano en la plataforma del banco, fuera de la app.
//
// Control propio, separado de las compuertas productivas: este módulo NO importa ni consulta
// `produccionPatagoniaHabilitada()` / `produccionBnaHabilitada()` (guardrail en
// `tests/guardrails/generacionTecnica.test.ts`), no las modifica y no recibe ningún parámetro,
// variable ni opción capaz de habilitar producción. Su resultado es siempre
// `PENDIENTE_DE_HOMOLOGACION`, `productivo: false` y `aptoParaPresentacionBancaria: false`.
//
// Sin lista de huellas: acepta cualquier corrida cuyos datos superen las mismas validaciones
// que la fachada productiva (configuración, conciliación, readiness, contrato, cobertura,
// selección explícita, política, datos y nombres). No distingue datos reales de ficticios.
//
// Fuente de verdad: la conciliación se RECALCULA desde la corrida; no se acepta un resultado
// externo. Los bytes salen del núcleo único de cada fachada (`generarTecnicoPatagonia` /
// `generarTecnicoBna`), el mismo que usa `generar*`: no hay un segundo serializador.
//
// Formato físico: hipótesis provisional CRLF + CRLF final (D-106 punto 3; PAT-14 vía D-101 y
// BNA-9), fijada acá y no configurable por la interfaz. Los golden históricos no cambian.
//
// Privacidad: el manifiesto no contiene nombres, CUIL, CBU, cuentas, documentos ni importes
// individuales; solo huellas, cantidades, totales y una LISTA EXPLÍCITA de parámetros
// estructurados (fechas y número de envío). Los campos de texto libre (BNA
// `infoCriterioEmpresa`/`referenciaUnivoca`, Patagonia `concepto`) nunca se exportan: solo
// queda la huella de todos los parámetros (corrección R3 F15-H1, hallazgo HIGH).
//
// Integridad de bytes (corrección R3 F15-H1, hallazgo MEDIUM): el archivo devuelto NO expone
// sus bytes. Se guardan en un registro privado del módulo, copiados sincrónicamente en el
// mismo turno en que la fachada los verificó (correspondencia e inspección), y su SHA-256 se
// calcula sobre esa copia privada. La única salida descargable es `autorizarDescargaTecnica`,
// que verifica una copia exclusiva y construye con ella, sin pasos asíncronos intermedios, un
// `Blob` inmutable. `copiaBytesArchivoTecnico` entrega copias desechables (para inspección o
// pruebas); mutarlas no altera lo que se descarga. No persiste ni descarga: H2/H3 deben
// usar `autorizarDescargaTecnica`, que además exige y revalida la VIGENCIA de la corrida
// (hallazgo P2 de la R2 de F15-H1) y solo entrega el `Blob` dentro de `entregar(descargar)`.
import type { ParametrosEnvioBna } from '../banks/bna';
import { ID_REGISTRO_PAT_2, type ParametrosEnvioPatagonia } from '../banks/patagonia-b2';
import { calcularHuella } from '../import/huella';
import { conciliarCorrida } from './conciliacionCorrida';
import type { EstadoCorrida } from './corrida';
import { huellaCanonica } from './escenariosSinteticosAutorizados';
import {
  coberturaPagosBna,
  generarTecnicoBna,
  type ResultadoGeneracionTecnicaBna,
} from './generacionBna';
import {
  coberturaPagosPatagonia,
  generarTecnicoPatagonia,
  type ResultadoGeneracionTecnicaPatagonia,
} from './generacionPatagonia';
import {
  evaluarParametrosEnvioPatagonia,
  type ParametrosEnvioCapturadosPatagonia,
} from './parametrosEnvioPatagonia';
import { evaluarParametrosTecnicosBna } from './parametrosTecnicosBna';
import { huellaRevisionMaestro } from './revision';
import { trazaNombresPatagonia, type TrazaNombresPatagonia } from './trazaNombrePatagonia';
import { CONFIGURACION_TECNICA_VISTA_PREVIA_PATAGONIA } from './vistaPreviaPatagonia';

export type BancoGeneracionTecnica = 'BNA_GT_HABERES' | 'PATAGONIA_B2';

export const ETIQUETA_GENERACION_TECNICA =
  'GENERACION TECNICA · PENDIENTE DE HOMOLOGACION BANCARIA · NO HOMOLOGADO · NO EJECUTA PAGOS' as const;

export const LONGITUD_REGISTRO_GENERACION_TECNICA = 200 as const;

/**
 * Formato físico BNA de la generación técnica: hipótesis BNA-9 (CRLF + salto final) de
 * `docs/homologacion/BNA_REQUISITOS_PARA_HOMOLOGACION.md` §3, adoptada provisionalmente por
 * D-106. BNA-9 sigue `INTERPRETACION_PENDIENTE`.
 */
export const FORMATO_FISICO_TECNICO_BNA = Object.freeze({
  lineSeparator: '\r\n',
  trailingSeparator: true,
} as const);

/** Parámetros de envío BNA que define el operador (sin separadores: los fija D-106). */
export interface ParametrosTecnicosBna {
  readonly fechaCompensacion: string;
  readonly numeroEnvio: string;
  readonly infoCriterioEmpresa: string;
  readonly referenciaUnivoca: string;
}

export type EntradaGeneracionTecnica =
  | {
      readonly banco: 'PATAGONIA_B2';
      readonly corrida: EstadoCorrida;
      readonly parametros: ParametrosEnvioCapturadosPatagonia;
    }
  | {
      readonly banco: 'BNA_GT_HABERES';
      readonly corrida: EstadoCorrida;
      readonly parametros: ParametrosTecnicosBna;
    };

/**
 * Instantánea de los insumos que determinan el archivo. Contrato para H2/H3: un archivo solo
 * puede descargarse si `instantaneaVigente` confirma que la corrida y los parámetros actuales
 * producen la misma `huella`. Cualquier cambio de datos, maestro (registros o hallazgos),
 * perfil, decisiones, selecciones o parámetros la invalida.
 */
export interface InstantaneaGeneracionTecnica {
  readonly banco: BancoGeneracionTecnica;
  readonly huellaArchivoFinnegans: string;
  readonly huellaContenidoFinnegans: string;
  readonly huellaArchivoMaestro: string;
  readonly huellaRevisionMaestro: string;
  readonly numeroRevisionMaestro: number;
  /**
   * Huella canónica de los hallazgos de la lectura del maestro (`maestro.hallazgos`), que la
   * conciliación convierte en incidencias (globales y de registro). No están en la revisión
   * (solo registros) ni en la huella del archivo: sin esta huella, otra lectura con el mismo
   * archivo y registros pero otros hallazgos producía la misma instantánea (R2 #3 P2 F15-H1).
   * Solo la huella sale al manifiesto, nunca los hallazgos.
   */
  readonly huellaHallazgosMaestro: string;
  readonly huellaPerfil: string;
  readonly huellaDecisiones: string;
  readonly cantidadDecisiones: number;
  readonly huellaSelecciones: string;
  readonly huellaParametros: string;
  /** Huella de todo lo anterior: identifica la instantánea completa. */
  readonly huella: string;
}

export interface LoteManifiestoTecnico {
  readonly numeroLote: string;
  readonly cantidadPagos: number;
  readonly importeCentavos: string;
}

/** Manifiesto técnico común a ambos bancos. Importes en centavos como texto decimal. */
export interface ManifiestoGeneracionTecnica {
  readonly tipo: 'MANIFIESTO_GENERACION_TECNICA';
  readonly version: 1;
  readonly etiqueta: typeof ETIQUETA_GENERACION_TECNICA;
  readonly banco: BancoGeneracionTecnica;
  readonly nombreArchivo: string;
  readonly formato: {
    readonly nombre: 'BNA_GT200_PAGOS_GT_HABERES' | 'PATAGONIA_PLAN_SUELDOS_B2';
    readonly longitudRegistro: typeof LONGITUD_REGISTRO_GENERACION_TECNICA;
    readonly codificacion: 'ASCII';
    readonly bom: false;
    readonly separador: 'CRLF' | 'LF';
    readonly separadorFinal: boolean;
    readonly issueSeparador: 'BNA-9' | 'PAT-14';
    readonly estadoSeparador: 'INTERPRETACION_PENDIENTE';
  };
  readonly origen: Omit<InstantaneaGeneracionTecnica, 'banco' | 'huella'> & {
    readonly huellaInstantanea: string;
  };
  /**
   * Solo parámetros estructurados (lista explícita). Los campos libres se omiten y su valor
   * queda representado únicamente por `origen.huellaParametros`.
   */
  readonly parametros: ParametrosPublicosManifiesto;
  readonly registros: {
    readonly total: number;
    readonly porTipo: Readonly<Record<string, number>>;
  };
  readonly cantidadPagos: number;
  readonly importeTotalCentavos: string;
  /** Solo Patagonia; BNA no tiene lotes. */
  readonly lotes: readonly LoteManifiestoTecnico[] | null;
  /** Filas de la corrida excluidas por una regla legítima de la conciliación. */
  readonly exclusiones: { readonly netoCero: number };
  readonly verificaciones: {
    readonly inspeccion: 'OK';
    readonly correspondenciaRegistroPago: 'OK';
    readonly pagosVerificados: number;
    readonly camposComparados: number;
    readonly importeVerificadoCentavos: string;
    /** Huella canónica de la lista exacta de pagos serializados (sin exponer sus valores). */
    readonly huellaPagosConciliados: string;
  };
  readonly cantidadBytes: number;
  readonly sha256: string;
  readonly homologacion: {
    readonly estado: 'PENDIENTE_DE_HOMOLOGACION';
    /** Interpretaciones bancarias que afectan bytes y siguen abiertas (docs/04 §6). */
    readonly interpretacionesPendientes: readonly string[];
  };
  readonly productivo: false;
  readonly aptoParaPresentacionBancaria: false;
}

/** Parámetros exportables del manifiesto: lista explícita, sin texto libre. */
export type ParametrosPublicosManifiesto =
  | {
      readonly fechaPresentacion: string;
      readonly fechaAcreditacion: string;
      readonly numeroEnvio: string;
      readonly camposLibresOmitidos: readonly ['concepto'];
    }
  | {
      readonly fechaCompensacion: string;
      readonly numeroEnvio: string;
      readonly camposLibresOmitidos: readonly ['infoCriterioEmpresa', 'referenciaUnivoca'];
    };

/**
 * Archivo técnico generado. Inmutable (congelado) y SIN bytes expuestos: los bytes viven en
 * un registro privado y solo salen como copia (`copiaBytesArchivoTecnico`) o como `Blob`
 * verificado y vigente (`autorizarDescargaTecnica`).
 */
export interface ArchivoTecnicoGenerado {
  readonly estado: 'GENERADO_TECNICO';
  readonly banco: BancoGeneracionTecnica;
  readonly nombreArchivo: string;
  readonly cantidadBytes: number;
  readonly sha256: string;
  readonly manifiesto: ManifiestoGeneracionTecnica;
  readonly instantanea: InstantaneaGeneracionTecnica;
  /**
   * D-108: nombre que quedó escrito en R2 35–54 por pago (Patagonia), verificado contra los
   * bytes; null para BNA. Solo en memoria para el resumen previo a la descarga: NO forma parte
   * del manifiesto ni se descarga (contiene datos personales).
   */
  readonly nombresPatagonia: TrazaNombresPatagonia | null;
  readonly homologacion: 'PENDIENTE_DE_HOMOLOGACION';
  readonly productivo: false;
  readonly aptoParaPresentacionBancaria: false;
}

export type CodigoRechazoGeneracionTecnica =
  | 'CORRIDA_INCOMPLETA'
  | 'PARAMETROS_INVALIDOS'
  | 'CORRIDA_NO_APTA'
  | 'GENERACION_FALLIDA'
  | 'CORRESPONDENCIA_FALLIDA'
  | 'VERIFICACION_FINAL_FALLIDA'
  | 'INSTANTANEA_MODIFICADA';

export interface RechazoGeneracionTecnica {
  readonly estado: 'RECHAZADO';
  readonly banco: BancoGeneracionTecnica;
  readonly codigo: CodigoRechazoGeneracionTecnica;
  /** Estado tipado de la capa que rechazó (p. ej. `COBERTURA_PAGOS_INCOMPLETA`); sin valores. */
  readonly detalle: string | null;
  /** Diagnóstico completo de la fachada, si llegó a evaluarse (refs de fila, nunca valores). */
  readonly diagnostico: ResultadoGeneracionTecnicaPatagonia | ResultadoGeneracionTecnicaBna | null;
  readonly homologacion: 'PENDIENTE_DE_HOMOLOGACION';
  readonly productivo: false;
  readonly aptoParaPresentacionBancaria: false;
}

export type ResultadoGeneracionTecnica = ArchivoTecnicoGenerado | RechazoGeneracionTecnica;

function rechazar(
  banco: BancoGeneracionTecnica,
  codigo: CodigoRechazoGeneracionTecnica,
  detalle: string | null = null,
  diagnostico: RechazoGeneracionTecnica['diagnostico'] = null,
): RechazoGeneracionTecnica {
  return {
    estado: 'RECHAZADO',
    banco,
    codigo,
    detalle,
    diagnostico,
    homologacion: 'PENDIENTE_DE_HOMOLOGACION',
    productivo: false,
    aptoParaPresentacionBancaria: false,
  };
}

type EntradaFija =
  | {
      readonly banco: 'PATAGONIA_B2';
      readonly corrida: EstadoCorrida;
      readonly parametros: ParametrosEnvioCapturadosPatagonia;
    }
  | {
      readonly banco: 'BNA_GT_HABERES';
      readonly corrida: EstadoCorrida;
      readonly parametros: ParametrosTecnicosBna;
    };

/**
 * Copia congelada, campo por campo (sin spread), de los parámetros conocidos: propiedades
 * extra del llamador no se propagan y una mutación posterior no altera la generación.
 */
function entradaFija(entrada: EntradaGeneracionTecnica): EntradaFija {
  if (entrada.banco === 'PATAGONIA_B2') {
    const { fechaPresentacion, fechaAcreditacion, numeroEnvio, concepto } = entrada.parametros;
    return Object.freeze({
      banco: 'PATAGONIA_B2',
      corrida: entrada.corrida,
      parametros: Object.freeze({ fechaPresentacion, fechaAcreditacion, numeroEnvio, concepto }),
    });
  }
  const { fechaCompensacion, numeroEnvio, infoCriterioEmpresa, referenciaUnivoca } =
    entrada.parametros;
  return Object.freeze({
    banco: 'BNA_GT_HABERES',
    corrida: entrada.corrida,
    parametros: Object.freeze({
      fechaCompensacion,
      numeroEnvio,
      infoCriterioEmpresa,
      referenciaUnivoca,
    }),
  });
}

/** Lista explícita de parámetros exportables: nunca texto libre (D-106, privacidad). */
function parametrosPublicos(fija: EntradaFija): ParametrosPublicosManifiesto {
  return fija.banco === 'PATAGONIA_B2'
    ? Object.freeze({
        fechaPresentacion: fija.parametros.fechaPresentacion,
        fechaAcreditacion: fija.parametros.fechaAcreditacion,
        numeroEnvio: fija.parametros.numeroEnvio,
        camposLibresOmitidos: Object.freeze(['concepto'] as const),
      })
    : Object.freeze({
        fechaCompensacion: fija.parametros.fechaCompensacion,
        numeroEnvio: fija.parametros.numeroEnvio,
        camposLibresOmitidos: Object.freeze(['infoCriterioEmpresa', 'referenciaUnivoca'] as const),
      });
}

/**
 * Instantánea de la corrida y los parámetros. `null` si la corrida no tiene los tres insumos
 * importados (Finnegans, maestro con revisión y perfil).
 */
export async function instantaneaGeneracionTecnica(
  entrada: EntradaGeneracionTecnica,
): Promise<InstantaneaGeneracionTecnica | null> {
  const { corrida, banco } = entrada;
  if (
    corrida.finnegans === null ||
    corrida.huellaFinnegans === null ||
    corrida.maestro === null ||
    corrida.maestroRevision === null ||
    corrida.huellaMaestro === null ||
    corrida.perfil === null
  ) {
    return null;
  }
  const parcial = {
    banco,
    huellaArchivoFinnegans: corrida.huellaFinnegans,
    huellaContenidoFinnegans: await huellaCanonica(corrida.finnegans),
    huellaArchivoMaestro: corrida.huellaMaestro,
    huellaRevisionMaestro: await huellaRevisionMaestro(corrida.maestroRevision),
    numeroRevisionMaestro: corrida.maestroRevision.numero,
    huellaHallazgosMaestro: await huellaCanonica(corrida.maestro.hallazgos),
    huellaPerfil: await huellaCanonica(corrida.perfil),
    huellaDecisiones: await huellaCanonica(corrida.decisiones),
    cantidadDecisiones: corrida.decisiones.length,
    huellaSelecciones: await huellaCanonica({
      patagonia: corrida.seleccionLiquidacionPatagonia,
      bna: corrida.seleccionIdentificadorHaberesBna,
    }),
    huellaParametros: await huellaCanonica(entradaFija(entrada).parametros),
  };
  return { ...parcial, huella: await huellaCanonica(parcial) };
}

/**
 * Contrato para H2/H3: `true` solo si la corrida y los parámetros actuales producen la misma
 * instantánea que el archivo. Una preparación obsoleta nunca debe descargarse.
 */
export async function instantaneaVigente(
  archivo: ArchivoTecnicoGenerado,
  entradaActual: EntradaGeneracionTecnica,
): Promise<boolean> {
  if (entradaActual.banco !== archivo.banco) return false;
  const actual = await instantaneaGeneracionTecnica(entradaActual);
  return actual !== null && actual.huella === archivo.instantanea.huella;
}

/** Contenido privado de cada archivo generado; nunca sale del módulo sin copiarse. */
interface ContenidoPrivado {
  readonly bytes: Uint8Array;
  readonly sha256: string;
  readonly nombreArchivo: string;
}

const CONTENIDOS = new WeakMap<ArchivoTecnicoGenerado, ContenidoPrivado>();

/**
 * Copia desechable de los bytes de un archivo técnico (inspección, pruebas). Mutarla no
 * altera lo que `autorizarDescargaTecnica` entrega. `null` si el objeto no fue generado por
 * este módulo.
 */
export function copiaBytesArchivoTecnico(archivo: ArchivoTecnicoGenerado): Uint8Array | null {
  const privado = CONTENIDOS.get(archivo);
  return privado === undefined ? null : privado.bytes.slice();
}

export const TIPO_MIME_TXT_TECNICO = 'text/plain' as const;
export const TIPO_MIME_MANIFIESTO_TECNICO = 'application/json' as const;

interface BlobVerificado {
  readonly nombreArchivo: string;
  readonly sha256: string;
  readonly contenido: Blob;
}

export type MotivoDescargaRechazada =
  'ARCHIVO_DESCONOCIDO' | 'MANIFIESTO_NO_COINCIDE' | 'BYTES_NO_COINCIDEN';

/**
 * Integridad de bytes (interna). Toma una copia EXCLUSIVA de los bytes privados, recalcula su
 * SHA-256 y tamaño, los compara con el registro privado y con el manifiesto, y en el mismo
 * turno —sin `await` intermedio— construye el `Blob` con esa copia. No resuelve la VIGENCIA
 * de la corrida: por eso no se exporta y solo la usa `autorizarDescargaTecnica`.
 */
async function prepararBlobVerificado(
  archivo: ArchivoTecnicoGenerado,
): Promise<BlobVerificado | MotivoDescargaRechazada> {
  const privado = CONTENIDOS.get(archivo);
  if (privado === undefined) return 'ARCHIVO_DESCONOCIDO';
  if (
    archivo.sha256 !== privado.sha256 ||
    archivo.manifiesto.sha256 !== privado.sha256 ||
    archivo.nombreArchivo !== privado.nombreArchivo ||
    archivo.manifiesto.nombreArchivo !== privado.nombreArchivo ||
    archivo.cantidadBytes !== privado.bytes.byteLength ||
    archivo.manifiesto.cantidadBytes !== privado.bytes.byteLength
  ) {
    return 'MANIFIESTO_NO_COINCIDE';
  }
  const entrega = privado.bytes.slice();
  const sha256 = await calcularHuella(entrega);
  if (sha256 !== privado.sha256 || entrega.byteLength !== privado.bytes.byteLength) {
    return 'BYTES_NO_COINCIDEN';
  }
  return {
    nombreArchivo: privado.nombreArchivo,
    sha256,
    contenido: new Blob([entrega], { type: TIPO_MIME_TXT_TECNICO }),
  };
}

/**
 * Control de vigencia que H2/H3 DEBEN proveer (hallazgo P2 de la R2 de F15-H1). Los lectores
 * se invocan en cada verificación y deben devolver el estado VIGENTE en ese momento (p. ej.
 * desde una `ref` actualizada en cada render), nunca valores capturados al iniciar.
 */
export interface ControlVigenciaDescarga {
  /** Corrida y parámetros vigentes al momento de la llamada. */
  readonly entradaActual: () => EntradaGeneracionTecnica;
  /** Revisión/generación vigente de la interfaz (contador que cambia con cada cambio). */
  readonly revisionActual: () => number;
  /** Revisión de la interfaz al iniciar la operación. */
  readonly revisionEsperada: number;
  /** Se aborta al cancelar la operación o desmontar el panel. */
  readonly senal: AbortSignal;
}

export type MotivoDescargaNoAutorizada =
  | MotivoDescargaRechazada
  | 'CANCELADA'
  | 'REVISION_CAMBIADA'
  | 'ENTRADA_CAMBIADA'
  | 'INSTANTANEA_OBSOLETA';

export interface DescargaTecnicaNoAutorizada {
  readonly estado: 'NO_AUTORIZADA';
  readonly motivo: MotivoDescargaNoAutorizada;
}

/** Lo que recibe la función de descarga de la interfaz: TXT y manifiesto del MISMO archivo. */
export interface ContenidoDescargaTecnica {
  readonly txt: Blob;
  readonly nombreTxt: string;
  readonly manifiesto: Blob;
  readonly nombreManifiesto: string;
}

export type ResultadoEntregaTecnica =
  | { readonly estado: 'ENTREGADA' }
  | {
      readonly estado: 'NO_ENTREGADA';
      readonly motivo: 'YA_ENTREGADA' | 'CANCELADA' | 'REVISION_CAMBIADA' | 'ENTRADA_CAMBIADA';
    };

/**
 * Autorización de descarga. No expone el `Blob`: solo `entregar`, que revalida la vigencia de
 * forma SINCRÓNICA y, si sigue vigente, invoca `descargar` en el mismo turno. Uso único.
 */
export interface DescargaTecnicaAutorizada {
  readonly estado: 'AUTORIZADA';
  readonly nombreArchivo: string;
  readonly sha256: string;
  readonly cantidadBytes: number;
  readonly entregar: (
    descargar: (contenido: ContenidoDescargaTecnica) => void,
  ) => ResultadoEntregaTecnica;
}

function mismaEntrada(a: EntradaFija, b: EntradaFija): boolean {
  if (a.corrida !== b.corrida) return false;
  if (a.banco === 'PATAGONIA_B2' && b.banco === 'PATAGONIA_B2') {
    return (
      a.parametros.fechaPresentacion === b.parametros.fechaPresentacion &&
      a.parametros.fechaAcreditacion === b.parametros.fechaAcreditacion &&
      a.parametros.numeroEnvio === b.parametros.numeroEnvio &&
      a.parametros.concepto === b.parametros.concepto
    );
  }
  if (a.banco === 'BNA_GT_HABERES' && b.banco === 'BNA_GT_HABERES') {
    return (
      a.parametros.fechaCompensacion === b.parametros.fechaCompensacion &&
      a.parametros.numeroEnvio === b.parametros.numeroEnvio &&
      a.parametros.infoCriterioEmpresa === b.parametros.infoCriterioEmpresa &&
      a.parametros.referenciaUnivoca === b.parametros.referenciaUnivoca
    );
  }
  return false;
}

/**
 * Verificación SINCRÓNICA de vigencia: cancelación, revisión de la interfaz e identidad de la
 * entrada (la corrida es inmutable: cualquier cambio de datos, maestro, perfil, decisiones o
 * selecciones produce otro objeto) contra la entrada ya validada por huellas.
 */
function motivoNoVigente(
  control: ControlVigenciaDescarga,
  validada: EntradaFija,
): 'CANCELADA' | 'REVISION_CAMBIADA' | 'ENTRADA_CAMBIADA' | null {
  if (control.senal.aborted) return 'CANCELADA';
  if (control.revisionActual() !== control.revisionEsperada) return 'REVISION_CAMBIADA';
  if (!mismaEntrada(entradaFija(control.entradaActual()), validada)) return 'ENTRADA_CAMBIADA';
  return null;
}

/** Nombre del manifiesto que acompaña al TXT. */
export function nombreManifiestoGeneracionTecnica(nombreArchivo: string): string {
  return `${nombreArchivo.replace(/\.TXT$/, '')}.MANIFIESTO.json`;
}

/**
 * ÚNICO contrato de descarga para H2/H3 (integridad + vigencia). Orden garantizado:
 * 1. Vigencia sincrónica (cancelación, revisión de la interfaz) y vigencia por huellas de la
 *    entrada actual contra la instantánea del archivo.
 * 2. Preparación del `Blob` con integridad de bytes (`prepararBlobVerificado`).
 * 3. Tras el último `await`: nueva vigencia por huellas de la entrada ACTUAL y vigencia
 *    sincrónica.
 * 4. `entregar(descargar)`: vigencia sincrónica en el mismo turno en que se invoca `descargar`;
 *    si algo cambió (corrida, perfil, parámetros, revisión) o se canceló/desmontó, no entrega.
 * La interfaz no recibe nunca el `Blob` fuera de `descargar`.
 */
export async function autorizarDescargaTecnica(
  archivo: ArchivoTecnicoGenerado,
  control: ControlVigenciaDescarga,
): Promise<DescargaTecnicaAutorizada | DescargaTecnicaNoAutorizada> {
  const no = (motivo: MotivoDescargaNoAutorizada): DescargaTecnicaNoAutorizada => ({
    estado: 'NO_AUTORIZADA',
    motivo,
  });

  const inicial = entradaFija(control.entradaActual());
  const previo = motivoNoVigente(control, inicial);
  if (previo !== null) return no(previo);
  if (!(await instantaneaVigente(archivo, inicial))) return no('INSTANTANEA_OBSOLETA');
  const tras1 = motivoNoVigente(control, inicial);
  if (tras1 !== null) return no(tras1);

  const blob = await prepararBlobVerificado(archivo);
  if (typeof blob === 'string') return no(blob);

  // Revalidación completa DESPUÉS del último await de la preparación.
  const final = entradaFija(control.entradaActual());
  const antesHuella = motivoNoVigente(control, final);
  if (antesHuella !== null) return no(antesHuella);
  if (!(await instantaneaVigente(archivo, final))) return no('INSTANTANEA_OBSOLETA');
  const tras2 = motivoNoVigente(control, final);
  if (tras2 !== null) return no(tras2);

  const manifiesto = new Blob([serializarManifiestoGeneracionTecnica(archivo.manifiesto)], {
    type: TIPO_MIME_MANIFIESTO_TECNICO,
  });
  let entregada = false;
  return Object.freeze({
    estado: 'AUTORIZADA',
    nombreArchivo: blob.nombreArchivo,
    sha256: blob.sha256,
    cantidadBytes: blob.contenido.size,
    entregar: (
      descargar: (contenido: ContenidoDescargaTecnica) => void,
    ): ResultadoEntregaTecnica => {
      if (entregada) return { estado: 'NO_ENTREGADA', motivo: 'YA_ENTREGADA' };
      // Última verificación, inmediatamente antes de pedir la descarga al navegador.
      const motivo = motivoNoVigente(control, final);
      if (motivo !== null) return { estado: 'NO_ENTREGADA', motivo };
      entregada = true;
      descargar({
        txt: blob.contenido,
        nombreTxt: blob.nombreArchivo,
        manifiesto,
        nombreManifiesto: nombreManifiestoGeneracionTecnica(blob.nombreArchivo),
      });
      return { estado: 'ENTREGADA' };
    },
  } as const);
}

/** Congela en profundidad objetos y arreglos (el manifiesto no puede alterarse). */
function congelar<T>(valor: T): T {
  if (valor !== null && typeof valor === 'object') {
    for (const interno of Object.values(valor)) congelar(interno);
    Object.freeze(valor);
  }
  return valor;
}

/** Nombre de descarga de prueba, identificable y atado a los bytes (D-106 punto 2). */
export function nombreArchivoGeneracionTecnica(
  banco: BancoGeneracionTecnica,
  sha256: string,
): string {
  const prefijo = banco === 'PATAGONIA_B2' ? 'PATAGONIA_B2' : 'BNA_GT200';
  return `PRUEBA_TECNICA_NO_HOMOLOGADA_${prefijo}_${sha256.slice(0, 12).toUpperCase()}.TXT`;
}

/** Solo el identificador de tipo de cada registro leído de los bytes por el inspector. */
interface RegistroLeido {
  readonly registroId: string;
}

function contarPorTipo(registros: readonly RegistroLeido[]): Record<string, number> {
  const conteo: Record<string, number> = {};
  for (const registro of registros) {
    conteo[registro.registroId] = (conteo[registro.registroId] ?? 0) + 1;
  }
  return conteo;
}

function cantidadBytesEsperada(registros: number, separador: string, final: boolean): number {
  const separadores = final ? registros : registros - 1;
  return registros * LONGITUD_REGISTRO_GENERACION_TECNICA + separadores * separador.length;
}

interface DatosManifiesto {
  readonly bytes: Uint8Array;
  readonly registros: readonly RegistroLeido[];
  readonly separador: '\n' | '\r\n';
  readonly separadorFinal: boolean;
  readonly cantidadPagos: number;
  readonly importeTotal: bigint;
  readonly lotes: readonly LoteManifiestoTecnico[] | null;
  readonly netoCero: number;
  readonly pagosVerificados: number;
  readonly camposComparados: number;
  readonly importeVerificado: bigint;
  readonly huellaPagos: string;
  readonly interpretacionesPendientes: readonly string[];
  readonly nombresPatagonia: TrazaNombresPatagonia | null;
}

async function archivoGenerado(
  banco: BancoGeneracionTecnica,
  instantanea: InstantaneaGeneracionTecnica,
  parametros: ParametrosPublicosManifiesto,
  datos: DatosManifiesto,
): Promise<ResultadoGeneracionTecnica> {
  // `datos.bytes` ya es una copia privada tomada en el mismo turno que la verificación de la
  // fachada; nadie fuera de este módulo tiene referencia a ella.
  const { bytes, registros } = datos;
  // Verificación final cruzada (independiente de la correspondencia): cantidades, importe,
  // registros y tamaño físico deben cuadrar entre sí antes de emitir el manifiesto.
  const coherente =
    datos.pagosVerificados === datos.cantidadPagos &&
    datos.importeVerificado === datos.importeTotal &&
    bytes.byteLength ===
      cantidadBytesEsperada(registros.length, datos.separador, datos.separadorFinal);
  if (!coherente) return rechazar(banco, 'VERIFICACION_FINAL_FALLIDA');

  const sha256 = await calcularHuella(bytes);
  const nombreArchivo = nombreArchivoGeneracionTecnica(banco, sha256);
  const origen = {
    huellaArchivoFinnegans: instantanea.huellaArchivoFinnegans,
    huellaContenidoFinnegans: instantanea.huellaContenidoFinnegans,
    huellaArchivoMaestro: instantanea.huellaArchivoMaestro,
    huellaRevisionMaestro: instantanea.huellaRevisionMaestro,
    numeroRevisionMaestro: instantanea.numeroRevisionMaestro,
    huellaHallazgosMaestro: instantanea.huellaHallazgosMaestro,
    huellaPerfil: instantanea.huellaPerfil,
    huellaDecisiones: instantanea.huellaDecisiones,
    cantidadDecisiones: instantanea.cantidadDecisiones,
    huellaSelecciones: instantanea.huellaSelecciones,
    huellaParametros: instantanea.huellaParametros,
    huellaInstantanea: instantanea.huella,
  };
  const manifiesto: ManifiestoGeneracionTecnica = {
    tipo: 'MANIFIESTO_GENERACION_TECNICA',
    version: 1,
    etiqueta: ETIQUETA_GENERACION_TECNICA,
    banco,
    nombreArchivo,
    formato: {
      nombre: banco === 'PATAGONIA_B2' ? 'PATAGONIA_PLAN_SUELDOS_B2' : 'BNA_GT200_PAGOS_GT_HABERES',
      longitudRegistro: LONGITUD_REGISTRO_GENERACION_TECNICA,
      codificacion: 'ASCII',
      bom: false,
      separador: datos.separador === '\r\n' ? 'CRLF' : 'LF',
      separadorFinal: datos.separadorFinal,
      issueSeparador: banco === 'PATAGONIA_B2' ? 'PAT-14' : 'BNA-9',
      estadoSeparador: 'INTERPRETACION_PENDIENTE',
    },
    origen,
    parametros,
    registros: { total: registros.length, porTipo: contarPorTipo(registros) },
    cantidadPagos: datos.cantidadPagos,
    importeTotalCentavos: datos.importeTotal.toString(),
    lotes: datos.lotes,
    exclusiones: { netoCero: datos.netoCero },
    verificaciones: {
      inspeccion: 'OK',
      correspondenciaRegistroPago: 'OK',
      pagosVerificados: datos.pagosVerificados,
      camposComparados: datos.camposComparados,
      importeVerificadoCentavos: datos.importeVerificado.toString(),
      huellaPagosConciliados: datos.huellaPagos,
    },
    cantidadBytes: bytes.byteLength,
    sha256,
    homologacion: {
      estado: 'PENDIENTE_DE_HOMOLOGACION',
      interpretacionesPendientes: datos.interpretacionesPendientes,
    },
    productivo: false,
    aptoParaPresentacionBancaria: false,
  };
  const archivo: ArchivoTecnicoGenerado = congelar({
    estado: 'GENERADO_TECNICO',
    banco,
    nombreArchivo,
    cantidadBytes: bytes.byteLength,
    sha256,
    manifiesto,
    instantanea,
    nombresPatagonia: datos.nombresPatagonia,
    homologacion: 'PENDIENTE_DE_HOMOLOGACION',
    productivo: false,
    aptoParaPresentacionBancaria: false,
  });
  CONTENIDOS.set(archivo, { bytes, sha256, nombreArchivo });
  return archivo;
}

function codigoDeFalla(estado: string): CodigoRechazoGeneracionTecnica {
  if (estado === 'CORRESPONDENCIA_PATAGONIA_FALLIDA' || estado === 'CORRESPONDENCIA_BNA_FALLIDA') {
    return 'CORRESPONDENCIA_FALLIDA';
  }
  if (
    estado === 'SERIALIZACION_FALLIDA' ||
    estado === 'INSPECCION_PATAGONIA_FALLIDA' ||
    estado === 'INSPECCION_BNA_FALLIDA'
  ) {
    return 'GENERACION_FALLIDA';
  }
  return 'CORRIDA_NO_APTA';
}

async function generarPatagoniaTecnico(
  corrida: EstadoCorrida,
  captura: ParametrosEnvioCapturadosPatagonia,
  instantanea: InstantaneaGeneracionTecnica,
  parametros: ParametrosPublicosManifiesto,
): Promise<ResultadoGeneracionTecnica> {
  if (!evaluarParametrosEnvioPatagonia(captura).completos) {
    return rechazar('PATAGONIA_B2', 'PARAMETROS_INVALIDOS');
  }
  // Separadores e hipótesis PAT-1/PAT-2: la fuente única D-103 (CRLF + CRLF final).
  const parametrosEnvio: ParametrosEnvioPatagonia = {
    ...CONFIGURACION_TECNICA_VISTA_PREVIA_PATAGONIA,
    fechaPresentacion: captura.fechaPresentacion,
    fechaAcreditacion: captura.fechaAcreditacion,
    numeroEnvio: captura.numeroEnvio,
    concepto: captura.concepto,
  };
  const conciliacion = await conciliarCorrida(corrida);
  if (!conciliacion.ok) return rechazar('PATAGONIA_B2', 'CORRIDA_INCOMPLETA', conciliacion.error);

  const resultado = generarTecnicoPatagonia({
    perfil: corrida.perfil,
    conciliacion: conciliacion.value,
    parametros: parametrosEnvio,
    seleccionLiquidacionPatagonia: corrida.seleccionLiquidacionPatagonia,
    huellaFinnegans: corrida.huellaFinnegans,
  });
  if (resultado.estado !== 'GENERADO') {
    return rechazar('PATAGONIA_B2', codigoDeFalla(resultado.estado), resultado.estado, resultado);
  }
  // Copia privada en el mismo turno en que la fachada verificó estos bytes (sin `await`).
  const bytes = resultado.bytes.slice();

  const { inspeccion, correspondencia } = resultado;
  // D-108: el nombre que se muestra antes de descargar sale de la misma función que escribió
  // el TXT; además se compara, registro por registro, con R2 35–54 leído de los bytes.
  const nombresPatagonia = trazaNombresPatagonia(resultado.pagos);
  if (!nombresCoincidenConBytes(nombresPatagonia, inspeccion.registros)) {
    return rechazar('PATAGONIA_B2', 'VERIFICACION_FINAL_FALLIDA');
  }
  return archivoGenerado('PATAGONIA_B2', instantanea, parametros, {
    bytes,
    registros: inspeccion.registros,
    separador: resultado.separador,
    separadorFinal: resultado.trailingSeparator,
    cantidadPagos: resultado.pagos.length,
    importeTotal: resultado.totales.totalImporte,
    lotes: inspeccion.lotes.map((lote) => ({
      numeroLote: lote.numeroLote,
      cantidadPagos: lote.cantidadCalculada,
      importeCentavos: lote.importeCalculado.toString(),
    })),
    netoCero: coberturaPagosPatagonia(conciliacion.value).excluidas.length,
    pagosVerificados: correspondencia.pagosVerificados,
    camposComparados: correspondencia.camposComparados,
    importeVerificado: correspondencia.importeVerificado,
    huellaPagos: await huellaCanonica(resultado.pagos),
    interpretacionesPendientes: resultado.aptitud.interpretacionesByte,
    nombresPatagonia,
  });
}

/**
 * Control cruzado D-108: cada R2 del archivo (en orden) contiene exactamente el nombre de la
 * traza, completado con espacios a la derecha. Lee el campo por su id de la spec (sin
 * posiciones en esta capa) y no registra valores.
 */
function nombresCoincidenConBytes(
  nombres: TrazaNombresPatagonia,
  registros: readonly {
    readonly registroId: string;
    readonly valores: Readonly<Record<string, string>>;
  }[],
): boolean {
  const r2 = registros.filter((registro) => registro.registroId === ID_REGISTRO_PAT_2);
  if (nombres.noRepresentables.length > 0 || r2.length !== nombres.filas.length) return false;
  return r2.every((registro, indice) => {
    const campo = registro.valores['r2_apellidoNombre'];
    const esperado = nombres.filas[indice]?.bancario;
    return (
      campo !== undefined &&
      esperado !== undefined &&
      campo.trimEnd() === esperado &&
      campo.slice(esperado.length).trim() === ''
    );
  });
}

async function generarBnaTecnico(
  corrida: EstadoCorrida,
  captura: ParametrosTecnicosBna,
  instantanea: InstantaneaGeneracionTecnica,
  parametros: ParametrosPublicosManifiesto,
): Promise<ResultadoGeneracionTecnica> {
  // F15-H3: los mismos validadores que aplica el mapeo BNA, evaluados antes para devolver un
  // rechazo tipado (sin esto, un parámetro inválido terminaba como falla de serialización).
  if (!evaluarParametrosTecnicosBna(captura).completos) {
    return rechazar('BNA_GT_HABERES', 'PARAMETROS_INVALIDOS');
  }
  const parametrosEnvio: ParametrosEnvioBna = {
    ...FORMATO_FISICO_TECNICO_BNA,
    fechaCompensacion: captura.fechaCompensacion,
    numeroEnvio: captura.numeroEnvio,
    infoCriterioEmpresa: captura.infoCriterioEmpresa,
    referenciaUnivoca: captura.referenciaUnivoca,
  };
  const conciliacion = await conciliarCorrida(corrida);
  if (!conciliacion.ok) return rechazar('BNA_GT_HABERES', 'CORRIDA_INCOMPLETA', conciliacion.error);

  const resultado = generarTecnicoBna({
    perfil: corrida.perfil,
    conciliacion: conciliacion.value,
    parametros: parametrosEnvio,
    seleccionIdentificadorHaberesBna: corrida.seleccionIdentificadorHaberesBna,
    huellaFinnegans: corrida.huellaFinnegans,
  });
  if (resultado.estado !== 'GENERADO') {
    return rechazar('BNA_GT_HABERES', codigoDeFalla(resultado.estado), resultado.estado, resultado);
  }
  // Copia privada en el mismo turno en que la fachada verificó estos bytes (sin `await`).
  const bytes = resultado.bytes.slice();

  const { inspeccion, correspondencia } = resultado;
  return archivoGenerado('BNA_GT_HABERES', instantanea, parametros, {
    bytes,
    registros: inspeccion.registros,
    separador: resultado.separador,
    separadorFinal: resultado.trailingSeparator,
    cantidadPagos: resultado.pagos.length,
    importeTotal: resultado.totales.totalImporte,
    lotes: null,
    netoCero: coberturaPagosBna(conciliacion.value).excluidas.length,
    pagosVerificados: correspondencia.pagosVerificados,
    camposComparados: correspondencia.camposComparados,
    importeVerificado: correspondencia.importeVerificado,
    huellaPagos: await huellaCanonica(resultado.pagos),
    interpretacionesPendientes: resultado.aptitud.interpretacionesByte,
    nombresPatagonia: null,
  });
}

/**
 * Genera en memoria el TXT técnico de un banco desde la corrida. Cualquier falla devuelve un
 * rechazo tipado sin bytes. Al terminar vuelve a calcular la instantánea: si los insumos
 * cambiaron durante la generación, descarta el resultado.
 */
export async function generarArchivoTecnico(
  entrada: EntradaGeneracionTecnica,
): Promise<ResultadoGeneracionTecnica> {
  // Una sola copia congelada (campo por campo) de los parámetros alimenta instantánea y bytes.
  const fija = entradaFija(entrada);
  const instantanea = await instantaneaGeneracionTecnica(fija);
  if (instantanea === null) return rechazar(fija.banco, 'CORRIDA_INCOMPLETA');
  const parametros = parametrosPublicos(fija);

  const resultado =
    fija.banco === 'PATAGONIA_B2'
      ? await generarPatagoniaTecnico(fija.corrida, fija.parametros, instantanea, parametros)
      : await generarBnaTecnico(fija.corrida, fija.parametros, instantanea, parametros);

  if (resultado.estado === 'GENERADO_TECNICO') {
    // La corrida es inmutable por contrato; igual se recalcula para que una mutación
    // indebida de sus objetos durante la generación descarte el resultado.
    const final = await instantaneaGeneracionTecnica(fija);
    if (final?.huella !== instantanea.huella) {
      return rechazar(fija.banco, 'INSTANTANEA_MODIFICADA');
    }
  }
  return resultado;
}

/** Manifiesto como texto JSON, para descargarlo junto al TXT (H2/H3). */
export function serializarManifiestoGeneracionTecnica(
  manifiesto: ManifiestoGeneracionTecnica,
): string {
  return `${JSON.stringify(manifiesto, null, 2)}\n`;
}
