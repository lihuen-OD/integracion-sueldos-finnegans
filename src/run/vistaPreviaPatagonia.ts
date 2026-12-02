// F14-A/F14-D.2: vista previa técnica de Banco Patagonia B.2. Es un adaptador de SOLO
// LECTURA sobre la conciliación vigente: reutiliza readiness, spec/aptitud, cobertura de
// pagos, política C5-A, loteo y validaciones del dominio. No serializa, no calcula hash, no
// propone nombre de archivo y NUNCA habilita una descarga.
//
// Separación explícita para RRHH:
// - datos faltantes / inválidos del maestro o de la liquidación;
// - decisiones de empresa (tipo de liquidación R2 por descripción exacta);
// - requisitos de homologación y pendientes bancarios;
// - parámetros de envío (F14-D.2): si el operador los capturó en el paso 5, cada uno se
//   clasifica FALTANTE / INVALIDO / VALIDO_TECNICO con los validadores bancarios vigentes
//   (vía `evaluarParametrosEnvioPatagonia`), y sus pendientes de homologación (PAT-5,
//   PAT-12, tomados de la spec) se informan aparte, sin mezclarlos con errores del
//   operador. PAT-14 (encoding, separador y salto final) sigue SIEMPRE no evaluado;
// - formato físico (F14-D.4): simulación aritmética de registros y tamaño con la hipótesis
//   propuesta (CRLF + CRLF final), sin bytes; ver `formatoFisicoPatagonia.ts`.
//
// Por eso el resultado nunca se rotula «APTO_TECNICAMENTE»: aun con los cuatro parámetros
// técnicamente válidos, el máximo estado alcanzable es DATOS_COMPLETOS y los parámetros no
// alteran ese estado. La compuerta productiva (`produccionPatagoniaHabilitada`) no se
// consulta ni se modifica.
import type { CampoBancario } from '../domain/maestro';
import type { CodigoIncidencia, SourceRef } from '../domain/incidencias';
import { DESCRIPCION_CODIGO, claveRef } from '../domain/incidencias';
import type { Centavos } from '../domain/money';
import { sumarTodos } from '../domain/money';
import type { CompanyProfileImportado } from '../profile/contrato';
import type {
  IncidenciaConciliada,
  PatagoniaReadiness,
  ResultadoConciliacion,
} from '../reconciliation';
import { evaluarReadiness } from '../reconciliation';
import {
  ISSUES_PATAGONIA,
  aptitudPatagonia,
  crearSpecPatagoniaB2,
  validarTipoDocumentoFlujoConfirmadoPatagonia,
  type AptitudPatagonia,
  type ConfiguracionTecnicaPatagonia,
  type ErrorConstruccionNombrePatagonia,
  type ErrorNombreBancarioPatagonia,
  type PatagoniaIssueId,
  type PagoPatagonia,
} from '../banks/patagonia-b2';
import { trazaNombresPatagonia, type TrazaNombresPatagonia } from './trazaNombrePatagonia';
import {
  coberturaPagosPatagonia,
  pagosPatagoniaDesdeConciliacion,
  type CoberturaPagosPatagonia,
  type MotivoNoConvertiblePatagonia,
} from './generacionPatagonia';
import { lineasBancariasEfectivasDeConciliacion } from './lineasBancariasEfectivas';
import {
  politicaPatagoniaDesdeResolucionPatagonia,
  resolverSeleccionLiquidacionPatagonia,
  revisionSeleccionLiquidacionPatagonia,
  type SnapshotSeleccionLiquidacionPatagonia,
} from './seleccionLiquidacionPatagonia';
import {
  evaluarParametrosEnvioPatagonia,
  mensajeEvaluacionCampoParametroEnvio,
  type ClaveParametroEnvioPatagonia,
  type ParametrosEnvioCapturadosPatagonia,
} from './parametrosEnvioPatagonia';
import {
  SEPARADORES_PAT14_PROPUESTOS_PATAGONIA,
  simularFormatoFisicoPatagonia,
  type HipotesisFormatoFisicoPatagonia,
  type SimulacionFormatoFisicoPatagonia,
} from './formatoFisicoPatagonia';
export type { SimulacionFormatoFisicoPatagonia } from './formatoFisicoPatagonia';
export type {
  ClaveParametroEnvioPatagonia,
  ParametrosEnvioCapturadosPatagonia,
} from './parametrosEnvioPatagonia';

/**
 * Configuración técnica mínima para armar la spec sin parámetros de envío.
 * PAT-1 ESPACIOS y PAT-2 ALFANUMERICA son las hipótesis confirmadas (PC-01/PC-02).
 * PAT-14 (encoding, separador y salto final) sigue sin decisión bancaria. F14-D.4: los
 * separadores coinciden con la hipótesis propuesta (CRLF y CRLF final, observados en el
 * modelo TXT del banco); solo sirven para construir la spec, la vista previa nunca produce
 * bytes y la hipótesis no está confirmada. `crearSpecPatagoniaB2` sigue sin defaults.
 * F14-D.6: los separadores salen de la fuente única `SEPARADORES_PAT14_PROPUESTOS_PATAGONIA`,
 * la misma que usa el paquete sintético Patagonia.
 */
export const CONFIGURACION_TECNICA_VISTA_PREVIA_PATAGONIA: ConfiguracionTecnicaPatagonia = {
  hipotesisRellenoPat1: 'ESPACIOS',
  hipotesisDependenciaPat2: 'ALFANUMERICA',
  lineSeparator: SEPARADORES_PAT14_PROPUESTOS_PATAGONIA.lineSeparator,
  trailingSeparator: SEPARADORES_PAT14_PROPUESTOS_PATAGONIA.trailingSeparator,
};

/** Hipótesis física de la simulación, derivada de la misma configuración (fuente única). */
const HIPOTESIS_FORMATO_VISTA_PREVIA: HipotesisFormatoFisicoPatagonia = {
  encoding: 'ASCII',
  bom: false,
  separador: CONFIGURACION_TECNICA_VISTA_PREVIA_PATAGONIA.lineSeparator === '\r\n' ? 'CRLF' : 'LF',
  separadorFinal: CONFIGURACION_TECNICA_VISTA_PREVIA_PATAGONIA.trailingSeparator,
};

export type EstadoVistaPreviaPatagonia =
  | 'SIN_CONCILIACION'
  | 'CONCILIACION_NO_CERRADA'
  | 'SIN_PAGOS_PATAGONIA'
  | 'REQUIERE_CORRECCIONES'
  | 'REQUIERE_DECISIONES'
  | 'CONFIGURACION_EMPRESA_PENDIENTE'
  | 'DATOS_COMPLETOS';

export type MotivoVistaPreviaPatagonia =
  | 'PERFIL_AUSENTE'
  | 'PERFIL_V1'
  | 'PERFIL_V2'
  | 'SIN_CONCILIACION'
  | 'CONCILIACION_GLOBAL_NO_CERRADA'
  | 'SIN_FILAS_PATAGONIA'
  | 'DATOS_FALTANTES'
  | 'DATOS_INVALIDOS'
  | 'REVISIONES_PENDIENTES'
  | 'DECISIONES_DE_EMPRESA_PENDIENTES'
  | 'CONFIGURACION_EMPRESA_INCOMPLETA'
  | 'HOMOLOGACION_PENDIENTE'
  | 'PARAMETROS_DE_ENVIO_NO_EVALUADOS'
  | 'PARAMETROS_DE_ENVIO_EVALUADOS'
  | 'PARAMETROS_DE_ENVIO_INCOMPLETOS';

export interface MetricasVistaPreviaPatagonia {
  readonly asignados: number;
  /** Filas convertidas en pago cuyo nombre se puede escribir en el TXT (incluye abreviados). */
  readonly completos: number;
  /** De los completos, cuántos usan la abreviación automática D-108 (sin homologar). */
  readonly abreviados: number;
  readonly pendientes: number;
  readonly importeTotal: Centavos | null;
  readonly importeAsignado: Centavos | null;
  readonly importeRepresentado: Centavos | null;
  /** Parte del importe representado cuyos nombres se abreviaron. */
  readonly importeAbreviado: Centavos | null;
  readonly importePendiente: Centavos | null;
}

/**
 * Motivo visible de una fila. `NOMBRE_PATAGONIA_NO_REPRESENTABLE` no es un motivo de
 * cobertura: la fila sí se convirtió en pago, pero su apellido y nombre no puede
 * representarse (vacío o con caracteres no admitidos). Se mantiene separado para no
 * confundirlo con un dato bancario faltante o inválido del maestro. Desde D-108 un nombre
 * largo se abrevia automáticamente y no es una incidencia de la fila.
 */
export type MotivoIncidenciaVistaPreviaPatagonia =
  MotivoNoConvertiblePatagonia | 'NOMBRE_PATAGONIA_NO_REPRESENTABLE';

/** Incidencia de una fila asignada, sin valores observados ni datos personales. */
export interface IncidenciaVistaPreviaPatagonia {
  readonly ref: SourceRef;
  readonly motivo: MotivoIncidenciaVistaPreviaPatagonia;
  readonly campo?: CampoBancario;
  readonly incidenciaId?: string;
  readonly codigo:
    CodigoIncidencia | MotivoNoConvertiblePatagonia | ErrorConstruccionNombrePatagonia;
}

export interface CampoACorregirPatagonia {
  readonly campo: CampoBancario;
  readonly motivo: 'FALTANTE' | 'INVALIDO';
  readonly refs: readonly SourceRef[];
}

export type CodigoProblemaDatoPatagonia =
  | CodigoIncidencia
  | MotivoNoConvertiblePatagonia
  | 'NOMBRE_PATAGONIA_INVALIDO'
  | 'LOTEO_PATAGONIA_SIN_RESOLUCION';

export interface ProblemaDatoPatagonia {
  readonly codigo: CodigoProblemaDatoPatagonia;
  readonly detalle: string;
  readonly refs: readonly SourceRef[];
  readonly campo?: CampoBancario;
}

export interface DecisionPendientePatagonia {
  readonly codigo: 'TIPO_LIQUIDACION_SIN_SELECCION' | 'INCIDENCIA_RESOLUBLE';
  readonly detalle: string;
  readonly refs: readonly SourceRef[];
}

export interface RequisitoHomologacionPatagonia {
  readonly codigo: PatagoniaIssueId | 'HOMOLOGACION_BANCARIA' | 'TIPO_DOCUMENTO_PAT_8';
  readonly detalle: string;
  readonly afectaBytes: boolean;
}

export interface ParametroEnvioNoEvaluadoPatagonia {
  readonly codigo:
    'FECHA_PRESENTACION' | 'FECHA_ACREDITACION' | 'NUMERO_ENVIO' | 'CONCEPTO_R1' | 'PAT_14';
  readonly detalle: string;
}

/** Los cuatro parámetros de envío que captura el paso 5 (PAT_14 no se captura). */
export type CodigoParametroEnvioPatagonia =
  'FECHA_PRESENTACION' | 'FECHA_ACREDITACION' | 'NUMERO_ENVIO' | 'CONCEPTO_R1';

/**
 * Clasificación de un parámetro en la vista previa (F14-D.2). `VALIDO_TECNICO` solo dice
 * que cumple las reglas implementadas hoy: no es aceptación del banco ni aptitud de envío.
 */
export type EstadoParametroEnvioVistaPreviaPatagonia = 'FALTANTE' | 'INVALIDO' | 'VALIDO_TECNICO';

export interface ParametroEnvioEvaluadoPatagonia {
  readonly codigo: CodigoParametroEnvioPatagonia;
  readonly clave: ClaveParametroEnvioPatagonia;
  readonly etiqueta: string;
  readonly estado: EstadoParametroEnvioVistaPreviaPatagonia;
  /** Mismo texto que muestra el panel de captura del paso 5. */
  readonly detalle: string;
  /** Issues declarados en la spec para los campos que ocupa el parámetro. */
  readonly homologacionPendiente: readonly PatagoniaIssueId[];
  /** Aclaración operativa fija; nunca se verifica contra el banco. */
  readonly advertencia: string | null;
}

export interface EvaluacionParametrosEnvioVistaPreviaPatagonia {
  readonly parametros: readonly ParametroEnvioEvaluadoPatagonia[];
  readonly faltantes: readonly CodigoParametroEnvioPatagonia[];
  readonly invalidos: readonly CodigoParametroEnvioPatagonia[];
  readonly validosTecnicos: readonly CodigoParametroEnvioPatagonia[];
  /** Los cuatro en `VALIDO_TECNICO`. No es aptitud, homologación ni autorización de envío. */
  readonly todosValidosTecnicos: boolean;
  /**
   * Pendientes de homologación que afectan a los parámetros, separados de los errores del
   * operador: los issues de la spec (PAT-5, PAT-12) y siempre PAT-14.
   */
  readonly homologacionPendiente: readonly RequisitoHomologacionPatagonia[];
}

export interface ClasificacionProblemasPatagonia {
  readonly datosFaltantes: readonly ProblemaDatoPatagonia[];
  readonly datosInvalidos: readonly ProblemaDatoPatagonia[];
  readonly decisionesDeEmpresa: readonly DecisionPendientePatagonia[];
  readonly requisitosHomologacion: readonly RequisitoHomologacionPatagonia[];
  /**
   * Lo que esta capa NO evalúa: los cinco ítems si no recibió parámetros; solo PAT_14 si
   * los recibió (los otros cuatro pasan a `evaluacionParametrosEnvio`).
   */
  readonly parametrosEnvioNoEvaluados: readonly ParametroEnvioNoEvaluadoPatagonia[];
}

export interface EntradaVistaPreviaPatagonia {
  readonly perfil: CompanyProfileImportado | null;
  /** Resultado vigente de la conciliación; null si cambió un insumo o falta validar. */
  readonly conciliacion: ResultadoConciliacion | null;
  readonly seleccionLiquidacionPatagonia: SnapshotSeleccionLiquidacionPatagonia | null;
  readonly huellaFinnegans: string;
  /**
   * Parámetros de envío capturados por el operador en el paso 5 (F14-D.1). Ausente o null:
   * la vista previa los informa como no evaluados, igual que en F14-A.
   */
  readonly parametrosEnvio?: ParametrosEnvioCapturadosPatagonia | null;
}

export interface VistaPreviaPatagonia {
  readonly estado: EstadoVistaPreviaPatagonia;
  readonly motivos: readonly MotivoVistaPreviaPatagonia[];
  readonly perfilVersion: '1' | '2' | '3' | null;
  readonly metricas: MetricasVistaPreviaPatagonia;
  /**
   * D-108: nombre que se escribirá en el TXT por pago, calculado con la misma función que el
   * generador (abreviación automática pendiente de homologación), y posibles colisiones.
   */
  readonly nombres: TrazaNombresPatagonia;
  /**
   * Pagos cuyo registro de maestro tiene `PAT_NOMBRE_BANCARIO` cargado. Ese dato no se usa
   * en el TXT: se informa para que el operador no espere que reemplace el nombre.
   */
  readonly nombresAlternativosNoUsados: number;
  readonly incidencias: readonly IncidenciaVistaPreviaPatagonia[];
  readonly camposACorregir: readonly CampoACorregirPatagonia[];
  readonly problemas: ClasificacionProblemasPatagonia;
  readonly pendientesBancarios: readonly RequisitoHomologacionPatagonia[];
  readonly cobertura: CoberturaPagosPatagonia | null;
  readonly readiness: PatagoniaReadiness | null;
  readonly aptitud: AptitudPatagonia;
  /** La vista previa nunca ofrece bytes, hash, nombre de archivo ni descarga. */
  readonly permiteDescarga: false;
  /** Clasificación de los parámetros de envío; null si la entrada no los trajo. */
  readonly evaluacionParametrosEnvio: EvaluacionParametrosEnvioVistaPreviaPatagonia | null;
  /** F14-D.4: simulación aritmética del formato físico (PAT-14 pendiente); sin bytes. */
  readonly formatoFisico: SimulacionFormatoFisicoPatagonia;
}

const PARAMETROS_NO_EVALUADOS: readonly ParametroEnvioNoEvaluadoPatagonia[] = [
  {
    codigo: 'FECHA_PRESENTACION',
    detalle: 'No evaluada: la vista previa no recibe fecha de presentación.',
  },
  {
    codigo: 'FECHA_ACREDITACION',
    detalle: 'No evaluada: la vista previa no recibe fecha de acreditación.',
  },
  {
    codigo: 'NUMERO_ENVIO',
    detalle: 'No evaluado: la vista previa no recibe número de envío.',
  },
  {
    codigo: 'CONCEPTO_R1',
    detalle:
      'No evaluado el concepto del registro 1 (R1, PAT-12). La selección del paso 2 es el tipo de liquidación del registro 2 (R2).',
  },
  {
    codigo: 'PAT_14',
    detalle:
      'No evaluados encoding, separador de línea ni salto final (PAT-14). La simulación usa CRLF con CRLF final, observados en el modelo del banco: es una hipótesis técnica, no una decisión del banco.',
  },
];

/** Con parámetros capturados, lo único que sigue sin evaluar en esta capa es PAT-14. */
const PARAMETROS_NO_EVALUADOS_CON_CAPTURA: readonly ParametroEnvioNoEvaluadoPatagonia[] =
  PARAMETROS_NO_EVALUADOS.filter((parametro) => parametro.codigo === 'PAT_14');

interface DefinicionParametroEnvio {
  readonly clave: ClaveParametroEnvioPatagonia;
  readonly codigo: CodigoParametroEnvioPatagonia;
  readonly etiqueta: string;
  /** Campos de la spec que ocupa el parámetro: de ahí salen sus issues de homologación. */
  readonly camposSpec: readonly string[];
  readonly advertencia: string | null;
}

const DEFINICIONES_PARAMETROS_ENVIO: readonly DefinicionParametroEnvio[] = [
  {
    clave: 'fechaPresentacion',
    codigo: 'FECHA_PRESENTACION',
    etiqueta: 'Fecha de presentación (R0)',
    camposSpec: ['r0_fechaPresentacion'],
    advertencia: null,
  },
  {
    clave: 'fechaAcreditacion',
    codigo: 'FECHA_ACREDITACION',
    etiqueta: 'Fecha de acreditación (R1)',
    camposSpec: ['r1_fechaAcreditacion'],
    advertencia:
      'Solo se controla AAAAMMDD y que la fecha exista; no se validan días hábiles ni anticipación bancaria.',
  },
  {
    clave: 'numeroEnvio',
    codigo: 'NUMERO_ENVIO',
    etiqueta: 'Número de envío (R0 y R1)',
    camposSpec: ['r0_numeroEnvio', 'r1_numeroEnvio'],
    advertencia:
      'Debe coincidir con el número registrado en la plataforma del banco; la aplicación no puede comprobarlo.',
  },
  {
    clave: 'concepto',
    codigo: 'CONCEPTO_R1',
    etiqueta: 'Concepto del R1',
    camposSpec: ['r1_concepto'],
    advertencia:
      'Es el concepto del registro 1 (R1); no es el tipo de liquidación del R2 elegido en el paso 2.',
  },
];

type SpecVistaPrevia = ReturnType<typeof crearSpecPatagoniaB2>;

function issuesDeCamposSpec(
  spec: SpecVistaPrevia,
  camposSpec: readonly string[],
): readonly PatagoniaIssueId[] {
  const issues = new Set<PatagoniaIssueId>();
  for (const registro of spec.records) {
    for (const campo of registro.fields) {
      if (camposSpec.includes(campo.id)) {
        for (const issue of campo.issues ?? []) issues.add(issue);
      }
    }
  }
  return [...issues];
}

function requisitoDeIssue(id: PatagoniaIssueId): RequisitoHomologacionPatagonia {
  return {
    codigo: id,
    detalle: ISSUES_PATAGONIA[id].tema,
    afectaBytes: ISSUES_PATAGONIA[id].afectaBytes,
  };
}

/**
 * F14-D.2: clasifica la captura del paso 5 reutilizando `evaluarParametrosEnvioPatagonia`
 * (validadores bancarios + control de calendario de la interfaz). No normaliza, no completa
 * valores y no cambia el estado de la vista previa.
 */
function evaluarParametrosEnvioVistaPrevia(
  parametros: ParametrosEnvioCapturadosPatagonia,
  spec: SpecVistaPrevia,
): EvaluacionParametrosEnvioVistaPreviaPatagonia {
  const captura = evaluarParametrosEnvioPatagonia(parametros);
  const evaluados = DEFINICIONES_PARAMETROS_ENVIO.map(
    (definicion): ParametroEnvioEvaluadoPatagonia => {
      const campo = captura.campos[definicion.clave];
      const estado: EstadoParametroEnvioVistaPreviaPatagonia =
        campo.estado === 'FALTANTE'
          ? 'FALTANTE'
          : campo.estado === 'VALIDO'
            ? 'VALIDO_TECNICO'
            : 'INVALIDO';
      return {
        codigo: definicion.codigo,
        clave: definicion.clave,
        etiqueta: definicion.etiqueta,
        estado,
        detalle: mensajeEvaluacionCampoParametroEnvio(campo.estado, campo.errorFormato),
        homologacionPendiente: issuesDeCamposSpec(spec, definicion.camposSpec),
        advertencia: definicion.advertencia,
      };
    },
  );
  const codigosCon = (estado: EstadoParametroEnvioVistaPreviaPatagonia) =>
    evaluados.filter((item) => item.estado === estado).map((item) => item.codigo);
  const issues = new Set<PatagoniaIssueId>();
  for (const item of evaluados) for (const issue of item.homologacionPendiente) issues.add(issue);
  issues.add('PAT-14');
  const validosTecnicos = codigosCon('VALIDO_TECNICO');
  return {
    parametros: evaluados,
    faltantes: codigosCon('FALTANTE'),
    invalidos: codigosCon('INVALIDO'),
    validosTecnicos,
    todosValidosTecnicos: validosTecnicos.length === evaluados.length,
    homologacionPendiente: [...issues].map(requisitoDeIssue),
  };
}

function metricasVacias(importeTotal: Centavos | null = null): MetricasVistaPreviaPatagonia {
  return {
    asignados: 0,
    completos: 0,
    abreviados: 0,
    pendientes: 0,
    importeTotal,
    importeAsignado: null,
    importeRepresentado: null,
    importeAbreviado: null,
    importePendiente: null,
  };
}

const NOMBRES_VACIOS: TrazaNombresPatagonia = {
  filas: [],
  noRepresentables: [],
  abreviados: 0,
  importeAbreviado: 0n as Centavos,
  colisiones: [],
};

function metricasDe(
  resultado: ResultadoConciliacion,
  cobertura: CoberturaPagosPatagonia,
  pagos: readonly PagoPatagonia[],
  refsNombreNoRepresentable: ReadonlySet<string>,
  nombres: TrazaNombresPatagonia,
): MetricasVistaPreviaPatagonia {
  // Un pago convertido no es representable si su nombre está vacío o tiene caracteres no
  // admitidos. La cobertura sigue midiendo la conversión de conciliación; estas métricas
  // miden, además, cuánto de esa cobertura llega al campo 35–54. Los nombres abreviados
  // (D-108) se representan y se cuentan también aparte para revisarlos.
  const pagosRepresentables = pagos.filter(
    (pago) => !refsNombreNoRepresentable.has(claveRef(pago.ref)),
  );
  const importeAsignado = cobertura.asignadas.importe;
  const importeRepresentado = sumarTodos(pagosRepresentables.map((pago) => pago.neto));
  return {
    asignados: cobertura.asignadas.cantidad,
    completos: pagosRepresentables.length,
    abreviados: nombres.abreviados,
    pendientes: cobertura.asignadas.cantidad - pagosRepresentables.length,
    importeTotal: resultado.global.patagonia.importe,
    importeAsignado,
    importeRepresentado,
    importeAbreviado: nombres.importeAbreviado,
    importePendiente:
      importeAsignado === null ? null : ((importeAsignado - importeRepresentado) as Centavos),
  };
}

function detalleDeCodigo(codigo: CodigoIncidencia): string {
  return DESCRIPCION_CODIGO[codigo];
}

function etiquetaCampo(campo: CampoBancario | undefined): string {
  return campo ?? 'dato bancario';
}

/**
 * Explica por qué un apellido y nombre no se puede escribir en el TXT, con el código de la
 * misma función que usa el generador (`nombreBancarioPatagonia()`, D-108). No devuelve ni
 * registra el valor original. Vacío y caracteres no admitidos son correcciones del dato de
 * origen: no se reemplazan, no se eliminan y no se abrevian.
 */
function detalleNombreNoRepresentable(codigo: ErrorNombreBancarioPatagonia): string {
  switch (codigo) {
    case 'NOMBRE_CARACTER_NO_RESPALDADO':
      return 'El apellido y nombre contiene caracteres fuera del alfabeto admitido (solo A–Z y espacio después de quitar tildes/diéresis y convertir Ñ→N). Corregir el dato de origen en Finnegans; no se reemplaza ni se elimina.';
    case 'NOMBRE_VACIO':
      return 'El apellido y nombre quedó vacío después de recortar espacios. Corregir el dato de origen en Finnegans.';
  }
}

/**
 * Deriva la política C5-A con la misma comprobación que la fachada: la resolución debe
 * existir y su revisión debe coincidir con la estampada al conciliar. Sin evidencia, la
 * política productiva deja el tipo de liquidación como decisión pendiente.
 */
function politicaDesdeEntrada(
  entrada: EntradaVistaPreviaPatagonia,
  conciliacion: ResultadoConciliacion,
) {
  const resolucion = resolverSeleccionLiquidacionPatagonia(
    entrada.seleccionLiquidacionPatagonia,
    entrada.huellaFinnegans,
    lineasBancariasEfectivasDeConciliacion(conciliacion, 'PATAGONIA_B2'),
  );
  const revisionConciliacion = conciliacion.revisionSeleccionLiquidacionPatagonia ?? null;
  return resolucion !== null &&
    revisionSeleccionLiquidacionPatagonia(resolucion) === revisionConciliacion
    ? politicaPatagoniaDesdeResolucionPatagonia(resolucion)
    : politicaPatagoniaDesdeResolucionPatagonia(null);
}

interface Acumuladores {
  readonly problemas: {
    datosFaltantes: ProblemaDatoPatagonia[];
    datosInvalidos: ProblemaDatoPatagonia[];
    decisionesDeEmpresa: DecisionPendientePatagonia[];
  };
  readonly incidencias: IncidenciaVistaPreviaPatagonia[];
  readonly campos: Map<CampoBancario, { motivo: 'FALTANTE' | 'INVALIDO'; refs: SourceRef[] }>;
  /** Refs convertibles en pago cuyo nombre no puede representarse (vacío o caracteres). */
  readonly refsNombreNoRepresentable: Set<string>;
}

function agregarProblema(
  acumuladores: Acumuladores,
  destino: 'datosFaltantes' | 'datosInvalidos',
  codigo: ProblemaDatoPatagonia['codigo'],
  detalle: string,
  refs: readonly SourceRef[],
  campo?: CampoBancario,
): void {
  acumuladores.problemas[destino].push({
    codigo,
    detalle,
    refs,
    ...(campo === undefined ? {} : { campo }),
  });
}

function mismaRef(a: SourceRef, b: SourceRef): boolean {
  return (
    a.archivo === b.archivo && a.hoja === b.hoja && a.fila === b.fila && a.columna === b.columna
  );
}

function agregarCampo(
  acumuladores: Acumuladores,
  campo: CampoBancario,
  motivo: 'FALTANTE' | 'INVALIDO',
  ref: SourceRef,
): void {
  const actual = acumuladores.campos.get(campo);
  if (actual === undefined) {
    acumuladores.campos.set(campo, { motivo, refs: [ref] });
    return;
  }
  // Un faltante es más accionable que un inválido; si conviven, prevalece FALTANTE.
  if (motivo === 'FALTANTE') actual.motivo = 'FALTANTE';
  if (!actual.refs.some((existente) => mismaRef(existente, ref))) actual.refs.push(ref);
}

/**
 * Motivo visible de una fila. Una incidencia bloqueante por un campo del maestro se muestra
 * como el problema de dato concreto (faltante o inválido) y no como «incidencia bloqueante»,
 * porque la acción de RRHH es corregir ese campo, no investigar el código interno.
 */
function motivoVisible(
  incidencia: IncidenciaConciliada | undefined,
  motivo: MotivoNoConvertiblePatagonia,
): MotivoNoConvertiblePatagonia {
  if (incidencia === undefined) return motivo;
  if (incidencia.codigo === 'DATO_PATAGONIA_FALTANTE' || incidencia.codigo === 'CBU_FALTANTE') {
    return 'CAMPO_PATAGONIA_FALTANTE';
  }
  if (incidencia.codigo === 'DATO_PATAGONIA_INVALIDO' || incidencia.codigo === 'CBU_INVALIDO') {
    return 'CAMPO_PATAGONIA_INVALIDO';
  }
  return motivo;
}

function esFaltanteDeCampo(incidencia: IncidenciaConciliada | undefined): boolean {
  return incidencia?.codigo === 'DATO_PATAGONIA_FALTANTE' || incidencia?.codigo === 'CBU_FALTANTE';
}

function esInvalidoDeCampo(incidencia: IncidenciaConciliada | undefined): boolean {
  return incidencia?.codigo === 'DATO_PATAGONIA_INVALIDO' || incidencia?.codigo === 'CBU_INVALIDO';
}

function clasificarNoConvertibles(
  resultado: ResultadoConciliacion,
  cobertura: CoberturaPagosPatagonia,
  acumuladores: Acumuladores,
): void {
  for (const fila of cobertura.noConvertibles) {
    const incidencia =
      fila.incidenciaId === undefined
        ? undefined
        : resultado.incidencias.find((item) => item.id === fila.incidenciaId);
    acumuladores.incidencias.push({
      ref: fila.ref,
      motivo: motivoVisible(incidencia, fila.motivo),
      codigo: incidencia?.codigo ?? fila.motivo,
      ...(fila.campo === undefined ? {} : { campo: fila.campo }),
      ...(fila.incidenciaId === undefined ? {} : { incidenciaId: fila.incidenciaId }),
    });

    switch (fila.motivo) {
      case 'SIN_MAESTRO':
        agregarProblema(
          acumuladores,
          'datosFaltantes',
          'SIN_MAESTRO',
          detalleDeCodigo('SIN_MAESTRO'),
          [fila.ref],
        );
        break;
      case 'CAMPO_PATAGONIA_FALTANTE':
        agregarProblema(
          acumuladores,
          'datosFaltantes',
          'DATO_PATAGONIA_FALTANTE',
          `Falta ${etiquetaCampo(fila.campo)} en el maestro.`,
          [fila.ref],
          fila.campo,
        );
        if (fila.campo !== undefined) agregarCampo(acumuladores, fila.campo, 'FALTANTE', fila.ref);
        break;
      case 'CAMPO_PATAGONIA_INVALIDO':
        agregarProblema(
          acumuladores,
          'datosInvalidos',
          'DATO_PATAGONIA_INVALIDO',
          `${etiquetaCampo(fila.campo)} del maestro no es válido.`,
          [fila.ref],
          fila.campo,
        );
        if (fila.campo !== undefined) agregarCampo(acumuladores, fila.campo, 'INVALIDO', fila.ref);
        break;
      case 'PROVINCIA_INCOMPATIBLE':
        agregarProblema(
          acumuladores,
          'datosInvalidos',
          'DATO_PATAGONIA_INVALIDO',
          'La provincia del documento no corresponde al tipo de documento informado.',
          [fila.ref],
          'PAT_PROVINCIA_DOCUMENTO',
        );
        agregarCampo(acumuladores, 'PAT_PROVINCIA_DOCUMENTO', 'INVALIDO', fila.ref);
        break;
      case 'NETO_AUSENTE':
        agregarProblema(
          acumuladores,
          'datosInvalidos',
          'IMPORTE_INVALIDO',
          DESCRIPCION_CODIGO.IMPORTE_INVALIDO,
          [fila.ref],
        );
        break;
      case 'NETO_NEGATIVO':
        agregarProblema(
          acumuladores,
          'datosInvalidos',
          'NETO_NEGATIVO',
          DESCRIPCION_CODIGO.NETO_NEGATIVO,
          [fila.ref],
        );
        break;
      case 'NETO_CERO':
        agregarProblema(acumuladores, 'datosInvalidos', 'NETO_CERO', DESCRIPCION_CODIGO.NETO_CERO, [
          fila.ref,
        ]);
        break;
      case 'INCIDENCIA_PATAGONIA_BLOQUEANTE':
      case 'INCIDENCIA_PATAGONIA_EN_REVISION':
      case 'INCIDENCIA_GLOBAL_BLOQUEANTE':
      case 'INCIDENCIA_GLOBAL_EN_REVISION':
        if (incidencia?.resoluble !== undefined) {
          acumuladores.problemas.decisionesDeEmpresa.push({
            codigo: 'INCIDENCIA_RESOLUBLE',
            detalle: detalleDeCodigo(incidencia.codigo),
            refs: incidencia.refs,
          });
        } else if (incidencia?.codigo === 'LIQUIDACION_SIN_MAPEO') {
          acumuladores.problemas.decisionesDeEmpresa.push({
            codigo: 'TIPO_LIQUIDACION_SIN_SELECCION',
            detalle:
              'Falta aplicar el tipo de liquidación del R2 para esta descripción. Se elige por descripción exacta en el paso 2; no se infiere.',
            refs: incidencia.refs,
          });
        } else if (esFaltanteDeCampo(incidencia)) {
          agregarProblema(
            acumuladores,
            'datosFaltantes',
            'DATO_PATAGONIA_FALTANTE',
            `Falta ${etiquetaCampo(fila.campo)} en el maestro.`,
            [fila.ref],
            fila.campo,
          );
          if (fila.campo !== undefined) {
            agregarCampo(acumuladores, fila.campo, 'FALTANTE', fila.ref);
          }
        } else if (esInvalidoDeCampo(incidencia)) {
          agregarProblema(
            acumuladores,
            'datosInvalidos',
            'DATO_PATAGONIA_INVALIDO',
            `${etiquetaCampo(fila.campo)} del maestro no es válido.`,
            [fila.ref],
            fila.campo,
          );
          if (fila.campo !== undefined) {
            agregarCampo(acumuladores, fila.campo, 'INVALIDO', fila.ref);
          }
        } else {
          agregarProblema(
            acumuladores,
            'datosInvalidos',
            incidencia?.codigo ?? fila.motivo,
            incidencia === undefined
              ? 'La conciliación dejó una incidencia sin resolver en esta fila.'
              : detalleDeCodigo(incidencia.codigo),
            incidencia?.refs ?? [fila.ref],
            fila.campo,
          );
        }
        break;
    }
  }
}

/** Decisiones de empresa y validaciones que no dependen de los datos de cuenta. */
function clasificarPolitica(
  pagos: readonly PagoPatagonia[],
  politica: ReturnType<typeof politicaPatagoniaDesdeResolucionPatagonia>,
  nombres: TrazaNombresPatagonia,
  acumuladores: Acumuladores,
): void {
  const sinSeleccion: SourceRef[] = [];
  for (const pago of pagos) {
    if (politica.tipoLiquidacion(pago).estado === 'SIN_RESOLUCION') {
      sinSeleccion.push(pago.ref);
    }
  }
  // D-108: solo bloquean los nombres que no se pueden escribir (vacío o caracteres no
  // admitidos); un nombre largo se abrevia con la misma función que usa el TXT.
  const nombresPorCausa = new Map<ErrorNombreBancarioPatagonia, SourceRef[]>();
  for (const { ref, codigo } of nombres.noRepresentables) {
    acumuladores.refsNombreNoRepresentable.add(claveRef(ref));
    acumuladores.incidencias.push({ ref, motivo: 'NOMBRE_PATAGONIA_NO_REPRESENTABLE', codigo });
    const refs = nombresPorCausa.get(codigo) ?? [];
    refs.push(ref);
    nombresPorCausa.set(codigo, refs);
  }
  for (const [codigo, refs] of nombresPorCausa) {
    agregarProblema(
      acumuladores,
      'datosInvalidos',
      'NOMBRE_PATAGONIA_INVALIDO',
      detalleNombreNoRepresentable(codigo),
      refs,
    );
  }
  if (sinSeleccion.length > 0) {
    acumuladores.problemas.decisionesDeEmpresa.push({
      codigo: 'TIPO_LIQUIDACION_SIN_SELECCION',
      detalle:
        'Falta aplicar el tipo de liquidación del R2 para estas filas. Se elige por descripción exacta en el paso 2; no se infiere.',
      refs: sinSeleccion,
    });
  }

  if (pagos.length > 0 && politica.loteo(pagos).estado === 'SIN_RESOLUCION') {
    agregarProblema(
      acumuladores,
      'datosInvalidos',
      'LOTEO_PATAGONIA_SIN_RESOLUCION',
      'El loteo técnico no se puede resolver con los pagos actuales.',
      pagos.map((pago) => pago.ref),
    );
  }
}

function requisitosDe(aptitud: AptitudPatagonia): readonly RequisitoHomologacionPatagonia[] {
  const requisitos: RequisitoHomologacionPatagonia[] = [
    {
      codigo: 'HOMOLOGACION_BANCARIA',
      detalle:
        'La homologación bancaria de Banco Patagonia B.2 sigue pendiente; esta vista no autoriza pagos.',
      afectaBytes: false,
    },
  ];
  const vistos = new Set<string>();
  for (const id of [...aptitud.interpretacionesByte, ...aptitud.interpretacionesSinBytes]) {
    if (vistos.has(id)) continue;
    vistos.add(id);
    requisitos.push({
      codigo: id,
      detalle: ISSUES_PATAGONIA[id].tema,
      afectaBytes: ISSUES_PATAGONIA[id].afectaBytes,
    });
  }
  return requisitos;
}

function requisitoPat8(pagos: readonly PagoPatagonia[]): RequisitoHomologacionPatagonia | null {
  const refs = pagos
    .filter((pago) => !validarTipoDocumentoFlujoConfirmadoPatagonia(pago.tipoDocumento).ok)
    .map((pago) => pago.ref);
  if (refs.length === 0) return null;
  return {
    codigo: 'TIPO_DOCUMENTO_PAT_8',
    detalle:
      'El banco solo confirmó el tipo de documento 001; hay filas con otros códigos del Anexo I (PAT-8).',
    afectaBytes: true,
  };
}

function motivosDe(
  entrada: EntradaVistaPreviaPatagonia,
  estado: EstadoVistaPreviaPatagonia,
  problemas: ClasificacionProblemasPatagonia,
  parametrosEnvio: EvaluacionParametrosEnvioVistaPreviaPatagonia | null,
): readonly MotivoVistaPreviaPatagonia[] {
  const motivos = new Set<MotivoVistaPreviaPatagonia>();
  if (entrada.perfil === null) motivos.add('PERFIL_AUSENTE');
  else if (entrada.perfil.schemaVersion === '1') motivos.add('PERFIL_V1');
  else if (entrada.perfil.schemaVersion === '2') motivos.add('PERFIL_V2');

  if (entrada.conciliacion === null) motivos.add('SIN_CONCILIACION');
  else if (entrada.conciliacion.global.estado !== 'CERRADA') {
    motivos.add('CONCILIACION_GLOBAL_NO_CERRADA');
  }
  if (estado === 'SIN_PAGOS_PATAGONIA') motivos.add('SIN_FILAS_PATAGONIA');
  if (problemas.datosFaltantes.length > 0) motivos.add('DATOS_FALTANTES');
  if (problemas.datosInvalidos.length > 0) motivos.add('DATOS_INVALIDOS');
  if (problemas.decisionesDeEmpresa.length > 0) motivos.add('DECISIONES_DE_EMPRESA_PENDIENTES');
  if (estado === 'CONFIGURACION_EMPRESA_PENDIENTE') {
    motivos.add('CONFIGURACION_EMPRESA_INCOMPLETA');
  }
  motivos.add('HOMOLOGACION_PENDIENTE');
  if (parametrosEnvio === null) {
    motivos.add('PARAMETROS_DE_ENVIO_NO_EVALUADOS');
  } else {
    motivos.add('PARAMETROS_DE_ENVIO_EVALUADOS');
    if (!parametrosEnvio.todosValidosTecnicos) motivos.add('PARAMETROS_DE_ENVIO_INCOMPLETOS');
  }
  return [...motivos];
}

function parametrosNoEvaluadosDe(
  parametrosEnvio: EvaluacionParametrosEnvioVistaPreviaPatagonia | null,
): readonly ParametroEnvioNoEvaluadoPatagonia[] {
  return parametrosEnvio === null ? PARAMETROS_NO_EVALUADOS : PARAMETROS_NO_EVALUADOS_CON_CAPTURA;
}

function clasificacionVacia(
  parametrosEnvio: EvaluacionParametrosEnvioVistaPreviaPatagonia | null,
): ClasificacionProblemasPatagonia {
  return {
    datosFaltantes: [],
    datosInvalidos: [],
    decisionesDeEmpresa: [],
    requisitosHomologacion: [],
    parametrosEnvioNoEvaluados: parametrosNoEvaluadosDe(parametrosEnvio),
  };
}

function estadoDe(
  entrada: EntradaVistaPreviaPatagonia,
  problemas: ClasificacionProblemasPatagonia,
  asignados: number,
): EstadoVistaPreviaPatagonia {
  if (entrada.conciliacion === null) return 'SIN_CONCILIACION';
  if (entrada.conciliacion.global.estado !== 'CERRADA') return 'CONCILIACION_NO_CERRADA';
  if (asignados === 0) return 'SIN_PAGOS_PATAGONIA';
  if (problemas.datosFaltantes.length > 0 || problemas.datosInvalidos.length > 0) {
    return 'REQUIERE_CORRECCIONES';
  }
  if (problemas.decisionesDeEmpresa.length > 0) return 'REQUIERE_DECISIONES';
  if (entrada.perfil?.schemaVersion !== '3') return 'CONFIGURACION_EMPRESA_PENDIENTE';
  return 'DATOS_COMPLETOS';
}

/**
 * Calcula la vista previa técnica. Función pura: no muta la conciliación, no lee archivos,
 * no serializa y no consulta la compuerta productiva.
 */
export function vistaPreviaPatagonia(entrada: EntradaVistaPreviaPatagonia): VistaPreviaPatagonia {
  const spec = crearSpecPatagoniaB2(CONFIGURACION_TECNICA_VISTA_PREVIA_PATAGONIA);
  const aptitud = aptitudPatagonia(spec);
  const requisitosBase = requisitosDe(aptitud);

  // F14-D.2: los parámetros se evalúan aunque no haya conciliación vigente; nunca alteran
  // el estado ni la conciliación.
  const evaluacionParametrosEnvio =
    entrada.parametrosEnvio === undefined || entrada.parametrosEnvio === null
      ? null
      : evaluarParametrosEnvioVistaPrevia(entrada.parametrosEnvio, spec);

  if (entrada.conciliacion === null) {
    const problemas = clasificacionVacia(evaluacionParametrosEnvio);
    return {
      estado: 'SIN_CONCILIACION',
      motivos: motivosDe(entrada, 'SIN_CONCILIACION', problemas, evaluacionParametrosEnvio),
      perfilVersion: entrada.perfil === null ? null : entrada.perfil.schemaVersion,
      metricas: metricasVacias(),
      nombres: NOMBRES_VACIOS,
      nombresAlternativosNoUsados: 0,
      incidencias: [],
      camposACorregir: [],
      problemas: { ...problemas, requisitosHomologacion: requisitosBase },
      pendientesBancarios: requisitosBase,
      cobertura: null,
      readiness: null,
      aptitud,
      permiteDescarga: false,
      evaluacionParametrosEnvio,
      formatoFisico: simularFormatoFisicoPatagonia(
        { pagosConvertibles: null, asignados: 0, loteo: null },
        HIPOTESIS_FORMATO_VISTA_PREVIA,
      ),
    };
  }

  const readiness = evaluarReadiness(entrada.conciliacion, {
    configuracionCompleta: {
      BNA_GT_HABERES: false,
      PATAGONIA_B2: entrada.perfil?.schemaVersion === '3',
    },
    generadorHabilitado: {
      BNA_GT_HABERES: false,
      PATAGONIA_B2: aptitud.generadorHabilitado,
    },
  }).patagonia;

  const cobertura = coberturaPagosPatagonia(entrada.conciliacion, readiness.asignadas);
  const pagos = pagosPatagoniaDesdeConciliacion(entrada.conciliacion);
  const nombres = trazaNombresPatagonia(pagos);
  // `PAT_NOMBRE_BANCARIO` no participa del TXT (D-108): solo se cuenta, por ref EXACTA de la
  // fila y su registro de maestro, para avisar que no reemplaza el nombre.
  const refsPagos = new Set(pagos.map((pago) => claveRef(pago.ref)));
  const nombresAlternativosNoUsados = entrada.conciliacion.filas.filter(
    (fila) =>
      fila.registro !== null &&
      fila.registro.patNombreBancario !== '' &&
      refsPagos.has(claveRef(fila.linea.ref)),
  ).length;
  const acumuladores: Acumuladores = {
    problemas: { datosFaltantes: [], datosInvalidos: [], decisionesDeEmpresa: [] },
    incidencias: [],
    campos: new Map(),
    refsNombreNoRepresentable: new Set(),
  };

  clasificarNoConvertibles(entrada.conciliacion, cobertura, acumuladores);
  const politica = politicaDesdeEntrada(entrada, entrada.conciliacion);
  clasificarPolitica(pagos, politica, nombres, acumuladores);
  // F14-D.4: el mismo loteo de la política vigente; la simulación no lo recalcula.
  const formatoFisico = simularFormatoFisicoPatagonia(
    {
      pagosConvertibles: pagos.length,
      asignados: cobertura.asignadas.cantidad,
      loteo: pagos.length > 0 ? politica.loteo(pagos) : null,
    },
    HIPOTESIS_FORMATO_VISTA_PREVIA,
  );

  const pat8 = requisitoPat8(pagos);
  const requisitos = pat8 === null ? requisitosBase : [...requisitosBase, pat8];
  const problemas: ClasificacionProblemasPatagonia = {
    ...acumuladores.problemas,
    requisitosHomologacion: requisitos,
    parametrosEnvioNoEvaluados: parametrosNoEvaluadosDe(evaluacionParametrosEnvio),
  };

  const camposACorregir: CampoACorregirPatagonia[] = [...acumuladores.campos.entries()].map(
    ([campo, valor]) => ({ campo, motivo: valor.motivo, refs: valor.refs }),
  );
  const estado = estadoDe(entrada, problemas, cobertura.asignadas.cantidad);

  return {
    estado,
    motivos: motivosDe(entrada, estado, problemas, evaluacionParametrosEnvio),
    perfilVersion: entrada.perfil === null ? null : entrada.perfil.schemaVersion,
    metricas: metricasDe(
      entrada.conciliacion,
      cobertura,
      pagos,
      acumuladores.refsNombreNoRepresentable,
      nombres,
    ),
    nombres,
    nombresAlternativosNoUsados,
    incidencias: acumuladores.incidencias,
    camposACorregir,
    problemas,
    pendientesBancarios: requisitos,
    cobertura,
    readiness,
    aptitud,
    permiteDescarga: false,
    evaluacionParametrosEnvio,
    formatoFisico,
  };
}
