// D-104 (F14-E): TXT Patagonia B.2 de PRUEBA generado desde la corrida importada, solo para
// escenarios sintéticos autorizados. Recorre el mismo núcleo que usaría un archivo real:
// conciliación (`conciliar`), readiness, aptitud y cobertura (`evaluarAptitudTecnicaPatagonia`),
// selección explícita del tipo de liquidación (C5-A/C5-B), loteo, mapeo, serializador
// (`serializarPatagonia` → motor fixed-width) e inspector (`inspeccionarPatagonia`). No hay un
// segundo formato bancario: la diferencia con el futuro flujo real está solo en la fuente
// autorizada (lista cerrada de huellas) y en que esta ruta EXIGE la compuerta productiva cerrada.
//
// Controles, todos sobre datos, nunca sobre declaraciones del operador:
// 1. `produccionPatagoniaHabilitada()` debe seguir en `false` (antes y después de evaluar).
// 2. La huella del XLSX Finnegans identifica un escenario de la lista cerrada (D-104).
// 3. La huella del XLSX maestro es la del MISMO escenario.
// 4. El CONTENIDO completo de las filas Finnegans (cada identidad, legajo, banco, descripción,
//    importe y demás campos) coincide con la huella canónica registrada: la huella de archivo
//    guardada en la corrida no alcanza por sí sola.
// 5. El maestro no fue editado (revisión 0) y su contenido lógico coincide con el registrado.
// 6. El perfil es v3 y su serialización canónica coincide con la del escenario.
// 7. No hay decisiones del operador (podrían reasignar destinos o confirmar revisiones).
// 8. La lista exacta de pagos que recibe el serializador coincide con la registrada, además de
//    cantidades e importes del TXT.
// 9. La conciliación se recalcula acá desde la corrida: no se acepta un resultado externo.
//
// No escribe, no persiste y no descarga: devuelve bytes en memoria y un manifiesto. Nunca
// llama a `generarPatagonia` ni modifica la compuerta productiva.
import {
  inspeccionarPatagonia,
  produccionPatagoniaHabilitada,
  serializarPatagonia,
  type ParametrosEnvioPatagonia,
} from '../banks/patagonia-b2';
import { calcularHuella } from '../import/huella';
import { serializarPerfilV3 } from '../profile';
import { conciliar, type ResultadoConciliacion } from '../reconciliation';
import type { EstadoCorrida } from './corrida';
import {
  escenarioSinteticoPorHuellaFinnegans,
  huellaCanonica,
  type EscenarioSinteticoAutorizadoPatagonia,
} from './escenariosSinteticosAutorizados';
import { coberturaPagosPatagonia, evaluarAptitudTecnicaPatagonia } from './generacionPatagonia';
import { lineasBancariasEfectivasDeConciliacion } from './lineasBancariasEfectivas';
import {
  evaluarParametrosEnvioPatagonia,
  type ParametrosEnvioCapturadosPatagonia,
} from './parametrosEnvioPatagonia';
import { politicaLiquidacionesDeCorrida } from './politicaLiquidacionesCorrida';
import { huellasConciliacionDelEstado } from './puente';
import { huellaRevisionMaestro } from './revision';
import {
  politicaPatagoniaDesdeResolucionPatagonia,
  resolverSeleccionLiquidacionPatagonia,
  revisionSeleccionLiquidacionPatagonia,
} from './seleccionLiquidacionPatagonia';
import { CONFIGURACION_TECNICA_VISTA_PREVIA_PATAGONIA } from './vistaPreviaPatagonia';

export const ETIQUETA_TXT_SINTETICO_CORRIDA_PATAGONIA =
  'PRUEBA SINTETICA · NO PRODUCTIVA · NO HOMOLOGADA · NO ENVIAR AL BANCO' as const;

export const LONGITUD_REGISTRO_PATAGONIA = 200 as const;

export type CodigoRechazoTxtSinteticoCorridaPatagonia =
  | 'COMPUERTA_PRODUCTIVA_ABIERTA'
  | 'ESCENARIO_NO_AUTORIZADO'
  | 'MAESTRO_NO_AUTORIZADO'
  | 'MAESTRO_EDITADO'
  | 'CONTENIDO_NO_AUTORIZADO'
  | 'DECISIONES_NO_ADMITIDAS'
  | 'PERFIL_NO_AUTORIZADO'
  | 'PARAMETROS_INVALIDOS'
  | 'CORRIDA_INCOMPLETA'
  | 'CANTIDADES_NO_COINCIDEN'
  | 'APTITUD_RECHAZADA'
  | 'COBERTURA_INCOMPLETA'
  | 'SELECCION_INCONSISTENTE'
  | 'SERIALIZACION_RECHAZADA'
  | 'INSPECCION_RECHAZADA'
  | 'VERIFICACION_BYTES_FALLIDA';

export interface RechazoTxtSinteticoCorridaPatagonia {
  readonly estado: 'RECHAZADO';
  readonly codigo: CodigoRechazoTxtSinteticoCorridaPatagonia;
  /** Estado tipado de la capa que rechazó (p. ej. el de la aptitud); nunca un valor de fila. */
  readonly detalle: string | null;
  readonly productivo: false;
  readonly homologado: false;
}

/** Manifiesto verificable de la variante generada (F14-D.7 §6.1). Importes en centavos. */
export interface ManifiestoTxtSinteticoPatagonia {
  readonly etiqueta: typeof ETIQUETA_TXT_SINTETICO_CORRIDA_PATAGONIA;
  readonly banco: 'PATAGONIA_B2';
  readonly escenario: string;
  readonly nombreArchivo: string;
  readonly origen: {
    readonly huellaArchivoFinnegans: string;
    readonly huellaArchivoMaestro: string;
    readonly huellaRevisionMaestro: string;
    readonly huellaPerfil: string;
  };
  readonly parametros: {
    readonly fechaPresentacion: string;
    readonly fechaAcreditacion: string;
    readonly numeroEnvio: string;
    readonly concepto: string;
  };
  readonly formato: {
    readonly longitudRegistro: typeof LONGITUD_REGISTRO_PATAGONIA;
    readonly codificacion: 'ASCII';
    readonly bom: false;
    readonly separador: 'CRLF' | 'LF';
    readonly separadorFinal: boolean;
    /** PAT-14 sigue `INTERPRETACION_PENDIENTE`: los separadores son la hipótesis D-101/D-103. */
    readonly estadoPat14: 'INTERPRETACION_PENDIENTE';
  };
  readonly registros: {
    readonly total: number;
    readonly r0: 1;
    readonly r1: number;
    readonly r2: number;
  };
  readonly cantidadLotes: number;
  readonly cantidadPagos: number;
  readonly importeTotalCentavos: string;
  readonly importesPorLoteCentavos: readonly string[];
  readonly cantidadBytes: number;
  readonly sha256: string;
  readonly productivo: false;
  readonly homologado: false;
}

export interface TxtSinteticoCorridaPatagoniaPreparado {
  readonly estado: 'PREPARADO';
  readonly nombreArchivo: string;
  readonly bytes: Uint8Array;
  readonly manifiesto: ManifiestoTxtSinteticoPatagonia;
  readonly productivo: false;
  readonly homologado: false;
}

export type ResultadoTxtSinteticoCorridaPatagonia =
  TxtSinteticoCorridaPatagoniaPreparado | RechazoTxtSinteticoCorridaPatagonia;

/** Nombre de descarga claramente sintético; nunca `ACRE` + convenio. */
export function nombreArchivoTxtSinteticoPatagonia(escenario: string): string {
  return `PRUEBA_SINTETICA_PATAGONIA_${escenario}.TXT`;
}

function rechazar(
  codigo: CodigoRechazoTxtSinteticoCorridaPatagonia,
  detalle: string | null = null,
): RechazoTxtSinteticoCorridaPatagonia {
  return { estado: 'RECHAZADO', codigo, detalle, productivo: false, homologado: false };
}

async function huellaTexto(texto: string): Promise<string> {
  return calcularHuella(new TextEncoder().encode(texto));
}

/**
 * Identifica el escenario autorizado de la corrida sin generar nada. Útil para que la UI
 * decida si muestra la acción; la fachada vuelve a verificar todo antes de generar.
 */
export async function escenarioAutorizadoDeCorrida(
  estado: EstadoCorrida,
): Promise<EscenarioSinteticoAutorizadoPatagonia | null> {
  const verificacion = await verificarOrigen(estado);
  return verificacion.ok ? verificacion.escenario : null;
}

type VerificacionOrigen =
  | { readonly ok: true; readonly escenario: EscenarioSinteticoAutorizadoPatagonia }
  | { readonly ok: false; readonly rechazo: RechazoTxtSinteticoCorridaPatagonia };

async function verificarOrigen(estado: EstadoCorrida): Promise<VerificacionOrigen> {
  const escenario = escenarioSinteticoPorHuellaFinnegans(estado.huellaFinnegans);
  if (escenario === null || estado.finnegans === null) {
    return { ok: false, rechazo: rechazar('ESCENARIO_NO_AUTORIZADO') };
  }
  if (estado.huellaMaestro !== escenario.huellaArchivoMaestro || estado.maestro === null) {
    return { ok: false, rechazo: rechazar('MAESTRO_NO_AUTORIZADO') };
  }
  if (estado.finnegans.lineas.length !== escenario.filasFinnegans) {
    return { ok: false, rechazo: rechazar('CANTIDADES_NO_COINCIDEN', 'FILAS_FINNEGANS') };
  }
  // La huella de archivo es un texto guardado junto a la lectura: se exige además que las filas
  // que se van a conciliar y serializar sean, campo por campo, las del escenario.
  if ((await huellaCanonica(estado.finnegans)) !== escenario.huellaContenidoFinnegans) {
    return { ok: false, rechazo: rechazar('CONTENIDO_NO_AUTORIZADO', 'FINNEGANS') };
  }
  const revision = estado.maestroRevision;
  if (revision?.numero !== 0 || revision.registros !== estado.maestro.registros) {
    return { ok: false, rechazo: rechazar('MAESTRO_EDITADO') };
  }
  if ((await huellaRevisionMaestro(revision)) !== escenario.huellaRevisionMaestro) {
    return { ok: false, rechazo: rechazar('CONTENIDO_NO_AUTORIZADO', 'MAESTRO') };
  }
  const perfil = estado.perfil;
  if (
    perfil?.schemaVersion !== '3' ||
    (await huellaTexto(serializarPerfilV3(perfil))) !== escenario.huellaPerfil
  ) {
    return { ok: false, rechazo: rechazar('PERFIL_NO_AUTORIZADO') };
  }
  if (estado.decisiones.length !== 0) {
    return { ok: false, rechazo: rechazar('DECISIONES_NO_ADMITIDAS') };
  }
  return { ok: true, escenario };
}

function parametrosDesdeCaptura(
  captura: ParametrosEnvioCapturadosPatagonia,
): ParametrosEnvioPatagonia | null {
  if (!evaluarParametrosEnvioPatagonia(captura).completos) return null;
  // Separadores e hipótesis PAT-1/PAT-2: la misma fuente única que la vista previa (D-103).
  return {
    ...CONFIGURACION_TECNICA_VISTA_PREVIA_PATAGONIA,
    fechaPresentacion: captura.fechaPresentacion,
    fechaAcreditacion: captura.fechaAcreditacion,
    numeroEnvio: captura.numeroEnvio,
    concepto: captura.concepto,
  };
}

/** Conciliación recalculada desde la corrida verificada (sin ediciones del maestro). */
async function conciliacionDeCorrida(estado: EstadoCorrida): Promise<ResultadoConciliacion | null> {
  if (estado.finnegans === null || estado.maestro === null) return null;
  const huellas = await huellasConciliacionDelEstado(estado);
  if (!huellas.ok) return null;
  return conciliar({
    finnegans: estado.finnegans,
    maestro: estado.maestro,
    huellas: huellas.value,
    decisiones: estado.decisiones,
    liquidaciones: politicaLiquidacionesDeCorrida(estado),
    ...(estado.perfil === null ? {} : { catalogoBancos: estado.perfil.catalogoBancos }),
  });
}

function cantidadBytesEsperada(registros: number, parametros: ParametrosEnvioPatagonia): number {
  const separador = parametros.lineSeparator.length;
  const separadores = parametros.trailingSeparator ? registros : registros - 1;
  return registros * LONGITUD_REGISTRO_PATAGONIA + separadores * separador;
}

/**
 * Genera en memoria el TXT de prueba de la corrida si, y solo si, la corrida es un escenario
 * sintético autorizado y todas las verificaciones coinciden. Cualquier diferencia devuelve un
 * rechazo tipado sin bytes.
 */
export async function prepararTxtSinteticoCorridaPatagonia(
  estado: EstadoCorrida,
  captura: ParametrosEnvioCapturadosPatagonia,
): Promise<ResultadoTxtSinteticoCorridaPatagonia> {
  if (produccionPatagoniaHabilitada()) return rechazar('COMPUERTA_PRODUCTIVA_ABIERTA');

  const origen = await verificarOrigen(estado);
  if (!origen.ok) return origen.rechazo;
  const { escenario } = origen;

  const parametros = parametrosDesdeCaptura(captura);
  if (parametros === null) return rechazar('PARAMETROS_INVALIDOS');

  const conciliacion = await conciliacionDeCorrida(estado);
  if (conciliacion === null || estado.huellaFinnegans === null) {
    return rechazar('CORRIDA_INCOMPLETA');
  }

  const aptitud = evaluarAptitudTecnicaPatagonia({
    perfil: estado.perfil,
    conciliacion,
    parametros,
    seleccionLiquidacionPatagonia: estado.seleccionLiquidacionPatagonia,
    huellaFinnegans: estado.huellaFinnegans,
  });
  if (aptitud.estado !== 'APTO_TECNICAMENTE') {
    return rechazar('APTITUD_RECHAZADA', aptitud.estado);
  }
  if (aptitud.autorizadoParaGenerar || produccionPatagoniaHabilitada()) {
    return rechazar('COMPUERTA_PRODUCTIVA_ABIERTA');
  }
  if (!coberturaPagosPatagonia(conciliacion, aptitud.readiness.asignadas).completa) {
    return rechazar('COBERTURA_INCOMPLETA');
  }

  const importePagos = aptitud.pagos.reduce((total, pago) => total + pago.neto, 0n);
  if (
    aptitud.pagos.length !== escenario.pagosPatagonia ||
    importePagos !== escenario.importeTotalPatagoniaCentavos
  ) {
    return rechazar('CANTIDADES_NO_COINCIDEN', 'PAGOS_PATAGONIA');
  }
  // Inmediatamente antes de serializar: los pagos exactos (identidad, cuenta, importe, nombre,
  // legajo, descripción…) son los del escenario, no solo su cantidad y su suma.
  if ((await huellaCanonica(aptitud.pagos)) !== escenario.huellaPagosPatagonia) {
    return rechazar('CONTENIDO_NO_AUTORIZADO', 'PAGOS_PATAGONIA');
  }

  // Misma derivación que la fachada productiva (C5-B): la resolución C5-A debe ser válida y
  // su revisión coincidir con la estampada al conciliar. Acá no hay política de reserva.
  const resolucion = resolverSeleccionLiquidacionPatagonia(
    estado.seleccionLiquidacionPatagonia,
    estado.huellaFinnegans,
    lineasBancariasEfectivasDeConciliacion(conciliacion, 'PATAGONIA_B2'),
  );
  if (
    resolucion === null ||
    revisionSeleccionLiquidacionPatagonia(resolucion) !==
      (conciliacion.revisionSeleccionLiquidacionPatagonia ?? null)
  ) {
    return rechazar('SELECCION_INCONSISTENTE');
  }

  const archivo = serializarPatagonia(
    aptitud.perfil,
    aptitud.parametros,
    aptitud.pagos,
    politicaPatagoniaDesdeResolucionPatagonia(resolucion),
  );
  if (!archivo.ok) return rechazar('SERIALIZACION_RECHAZADA');

  const inspeccion = inspeccionarPatagonia(archivo.value.bytes, aptitud.parametros);
  if (!inspeccion.ok) return rechazar('INSPECCION_RECHAZADA');

  const { bytes, totales } = archivo.value;
  const registros = 1 + totales.cantidadLotes + totales.cantidadPagos;
  const verificado =
    totales.cantidadPagos === escenario.pagosPatagonia &&
    totales.totalImporte === escenario.importeTotalPatagoniaCentavos &&
    inspeccion.value.cantidadPagosCalculada === totales.cantidadPagos &&
    inspeccion.value.cantidadPagosDeclarada === totales.cantidadPagos &&
    inspeccion.value.cantidadLotesCalculada === totales.cantidadLotes &&
    inspeccion.value.cantidadLotesDeclarada === totales.cantidadLotes &&
    inspeccion.value.totalCalculado === totales.totalImporte &&
    inspeccion.value.totalDeclarado === totales.totalImporte &&
    inspeccion.value.registros.length === registros &&
    bytes.byteLength === cantidadBytesEsperada(registros, aptitud.parametros);
  if (!verificado) return rechazar('VERIFICACION_BYTES_FALLIDA');

  const nombreArchivo = nombreArchivoTxtSinteticoPatagonia(escenario.id);
  const manifiesto: ManifiestoTxtSinteticoPatagonia = {
    etiqueta: ETIQUETA_TXT_SINTETICO_CORRIDA_PATAGONIA,
    banco: 'PATAGONIA_B2',
    escenario: escenario.id,
    nombreArchivo,
    origen: {
      huellaArchivoFinnegans: escenario.huellaArchivoFinnegans,
      huellaArchivoMaestro: escenario.huellaArchivoMaestro,
      huellaRevisionMaestro: escenario.huellaRevisionMaestro,
      huellaPerfil: escenario.huellaPerfil,
    },
    parametros: {
      fechaPresentacion: aptitud.parametros.fechaPresentacion,
      fechaAcreditacion: aptitud.parametros.fechaAcreditacion,
      numeroEnvio: aptitud.parametros.numeroEnvio,
      concepto: aptitud.parametros.concepto,
    },
    formato: {
      longitudRegistro: LONGITUD_REGISTRO_PATAGONIA,
      codificacion: 'ASCII',
      bom: false,
      separador: aptitud.parametros.lineSeparator === '\r\n' ? 'CRLF' : 'LF',
      separadorFinal: aptitud.parametros.trailingSeparator,
      estadoPat14: 'INTERPRETACION_PENDIENTE',
    },
    registros: { total: registros, r0: 1, r1: totales.cantidadLotes, r2: totales.cantidadPagos },
    cantidadLotes: totales.cantidadLotes,
    cantidadPagos: totales.cantidadPagos,
    importeTotalCentavos: totales.totalImporte.toString(),
    importesPorLoteCentavos: totales.importesPorLote.map((importe) => importe.toString()),
    cantidadBytes: bytes.byteLength,
    sha256: await calcularHuella(bytes),
    productivo: false,
    homologado: false,
  };

  // Última comprobación: la compuerta sigue cerrada al devolver los bytes.
  if (produccionPatagoniaHabilitada()) return rechazar('COMPUERTA_PRODUCTIVA_ABIERTA');
  return {
    estado: 'PREPARADO',
    nombreArchivo,
    bytes,
    manifiesto,
    productivo: false,
    homologado: false,
  };
}

/** Manifiesto como texto JSON para descargarlo junto al TXT. */
export function serializarManifiestoTxtSinteticoPatagonia(
  manifiesto: ManifiestoTxtSinteticoPatagonia,
): string {
  return `${JSON.stringify(manifiesto, null, 2)}\n`;
}
