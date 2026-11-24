// F14-A: vista previa técnica de Banco Patagonia B.2. Es un adaptador de SOLO LECTURA
// sobre la conciliación vigente: reutiliza readiness, spec/aptitud, cobertura de pagos,
// política C5-A, loteo y validaciones del dominio. No recibe parámetros de envío, no
// serializa, no calcula hash, no propone nombre de archivo y NUNCA habilita una descarga.
//
// Separación explícita para RRHH:
// - datos faltantes / inválidos del maestro o de la liquidación;
// - decisiones de empresa (tipo de liquidación R2 por descripción exacta);
// - requisitos de homologación y pendientes bancarios;
// - parámetros de envío no evaluados (fechas, número de envío, concepto R1 y PAT-14).
//
// Por eso el resultado nunca se rotula «APTO_TECNICAMENTE»: con parámetros de envío sin
// evaluar, el máximo estado alcanzable es DATOS_COMPLETOS. La compuerta productiva
// (`produccionPatagoniaHabilitada`) no se consulta ni se modifica.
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
  DECISION_NOMBRE_PATAGONIA_PRODUCTIVA,
  ISSUES_PATAGONIA,
  MAX_LONGITUD_NOMBRE_PATAGONIA,
  aptitudPatagonia,
  construirNombrePatagonia,
  crearSpecPatagoniaB2,
  validarTipoDocumentoFlujoConfirmadoPatagonia,
  type AptitudPatagonia,
  type ConfiguracionTecnicaPatagonia,
  type ErrorConstruccionNombrePatagonia,
  type PatagoniaIssueId,
  type PagoPatagonia,
} from '../banks/patagonia-b2';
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

/**
 * Configuración técnica mínima para armar la spec sin parámetros de envío.
 * PAT-1 ESPACIOS y PAT-2 ALFANUMERICA son las hipótesis confirmadas (PC-01/PC-02).
 * PAT-14 (encoding, separador y salto final) sigue sin decisión bancaria: los valores
 * elegidos solo permiten construir la spec y se informan como NO evaluados.
 */
export const CONFIGURACION_TECNICA_VISTA_PREVIA_PATAGONIA: ConfiguracionTecnicaPatagonia = {
  hipotesisRellenoPat1: 'ESPACIOS',
  hipotesisDependenciaPat2: 'ALFANUMERICA',
  lineSeparator: '\n',
  trailingSeparator: false,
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
  | 'PARAMETROS_DE_ENVIO_NO_EVALUADOS';

export interface MetricasVistaPreviaPatagonia {
  readonly asignados: number;
  readonly completos: number;
  readonly pendientes: number;
  readonly importeTotal: Centavos | null;
  readonly importeAsignado: Centavos | null;
  readonly importeRepresentado: Centavos | null;
  readonly importePendiente: Centavos | null;
}

/**
 * Motivo visible de una fila. `NOMBRE_PATAGONIA_NO_REPRESENTABLE` no es un motivo de
 * cobertura: la fila sí se convirtió en pago, pero su apellido y nombre no puede
 * representarse con PAT-9/P-14. Se mantiene separado para no confundirlo con un dato
 * bancario faltante o inválido del maestro.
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
  readonly codigo:
    | 'TIPO_LIQUIDACION_SIN_SELECCION'
    | 'INCIDENCIA_RESOLUBLE'
    | 'NOMBRE_PATAGONIA_SIN_REPRESENTACION';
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

export interface ClasificacionProblemasPatagonia {
  readonly datosFaltantes: readonly ProblemaDatoPatagonia[];
  readonly datosInvalidos: readonly ProblemaDatoPatagonia[];
  readonly decisionesDeEmpresa: readonly DecisionPendientePatagonia[];
  readonly requisitosHomologacion: readonly RequisitoHomologacionPatagonia[];
  readonly parametrosEnvioNoEvaluados: readonly ParametroEnvioNoEvaluadoPatagonia[];
}

export interface EntradaVistaPreviaPatagonia {
  readonly perfil: CompanyProfileImportado | null;
  /** Resultado vigente de la conciliación; null si cambió un insumo o falta validar. */
  readonly conciliacion: ResultadoConciliacion | null;
  readonly seleccionLiquidacionPatagonia: SnapshotSeleccionLiquidacionPatagonia | null;
  readonly huellaFinnegans: string;
}

export interface VistaPreviaPatagonia {
  readonly estado: EstadoVistaPreviaPatagonia;
  readonly motivos: readonly MotivoVistaPreviaPatagonia[];
  readonly perfilVersion: '1' | '2' | '3' | null;
  readonly metricas: MetricasVistaPreviaPatagonia;
  readonly incidencias: readonly IncidenciaVistaPreviaPatagonia[];
  readonly camposACorregir: readonly CampoACorregirPatagonia[];
  readonly problemas: ClasificacionProblemasPatagonia;
  readonly pendientesBancarios: readonly RequisitoHomologacionPatagonia[];
  readonly cobertura: CoberturaPagosPatagonia | null;
  readonly readiness: PatagoniaReadiness | null;
  readonly aptitud: AptitudPatagonia;
  /** La vista previa nunca ofrece bytes, hash, nombre de archivo ni descarga. */
  readonly permiteDescarga: false;
  /** Los parámetros de envío no se reciben ni se evalúan en esta capa. */
  readonly parametrosEnvioEvaluados: false;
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
      'No evaluados encoding, separador de línea ni salto final (PAT-14). Los valores usados para armar la spec son una hipótesis técnica, no una decisión del banco.',
  },
];

function metricasVacias(importeTotal: Centavos | null = null): MetricasVistaPreviaPatagonia {
  return {
    asignados: 0,
    completos: 0,
    pendientes: 0,
    importeTotal,
    importeAsignado: null,
    importeRepresentado: null,
    importePendiente: null,
  };
}

function metricasDe(
  resultado: ResultadoConciliacion,
  cobertura: CoberturaPagosPatagonia,
  pagos: readonly PagoPatagonia[],
  refsNombreNoRepresentable: ReadonlySet<string>,
): MetricasVistaPreviaPatagonia {
  // Un pago convertido no es representable si su nombre no satisface PAT-9/P-14. La
  // cobertura sigue midiendo la conversión de conciliación; estas métricas miden, además,
  // cuánto de esa cobertura llegaría al campo 35–54 sin una decisión o corrección.
  const pagosRepresentables = pagos.filter(
    (pago) => !refsNombreNoRepresentable.has(claveRef(pago.ref)),
  );
  const importeAsignado = cobertura.asignadas.importe;
  const importeRepresentado = sumarTodos(pagosRepresentables.map((pago) => pago.neto));
  return {
    asignados: cobertura.asignadas.cantidad,
    completos: pagosRepresentables.length,
    pendientes: cobertura.asignadas.cantidad - pagosRepresentables.length,
    importeTotal: resultado.global.patagonia.importe,
    importeAsignado,
    importeRepresentado,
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

interface DiagnosticoNombrePatagonia {
  readonly codigo: ErrorConstruccionNombrePatagonia;
  readonly destino: 'datosInvalidos' | 'decisionesDeEmpresa';
  readonly detalle: string;
}

/**
 * Explica por qué un apellido y nombre no satisface PAT-9/P-14 usando exactamente el mismo
 * constructor y la misma decisión productiva que la política. No devuelve ni registra el
 * valor original: solo el código tipado y un mensaje accionable. La longitud excedida es una
 * decisión de representación pendiente; los caracteres no admitidos y el vacío son
 * correcciones del dato de origen.
 */
function diagnosticarNombrePatagonia(
  apellido: string,
  nombre: string,
): DiagnosticoNombrePatagonia | null {
  const resultado = construirNombrePatagonia(
    apellido,
    nombre,
    DECISION_NOMBRE_PATAGONIA_PRODUCTIVA,
  );
  if (resultado.ok) {
    return null;
  }
  switch (resultado.error) {
    case 'NOMBRE_LONGITUD_EXCEDIDA':
      return {
        codigo: resultado.error,
        destino: 'decisionesDeEmpresa',
        detalle: `El apellido y nombre normalizado supera las ${String(MAX_LONGITUD_NOMBRE_PATAGONIA)} posiciones del campo R2 (35–54). No se trunca ni abrevia automáticamente: requiere una regla de representación aprobada y homologación bancaria.`,
      };
    case 'NOMBRE_CARACTER_NO_RESPALDADO':
      return {
        codigo: resultado.error,
        destino: 'datosInvalidos',
        detalle:
          'El apellido y nombre contiene caracteres fuera del alfabeto admitido (solo A–Z y espacio después de quitar tildes/diéresis y convertir Ñ→N). Corregir el dato de origen en Finnegans; no se reemplaza ni se elimina.',
      };
    case 'NOMBRE_VACIO':
      return {
        codigo: resultado.error,
        destino: 'datosInvalidos',
        detalle:
          'El apellido y nombre quedó vacío después de recortar espacios. Corregir el dato de origen en Finnegans.',
      };
    case 'DECISION_REQUERIDA':
    case 'DECISION_INVALIDA':
      return {
        codigo: resultado.error,
        destino: 'decisionesDeEmpresa',
        detalle:
          'La decisión técnica PAT-9/P-14 no está disponible o es inválida; no se puede evaluar la representación del nombre.',
      };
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
  /** Refs convertibles en pago cuyo nombre no puede representarse con PAT-9/P-14. */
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
  acumuladores: Acumuladores,
): void {
  const sinSeleccion: SourceRef[] = [];
  const nombresPorCausa = new Map<
    ErrorConstruccionNombrePatagonia,
    {
      readonly destino: 'datosInvalidos' | 'decisionesDeEmpresa';
      readonly detalle: string;
      readonly refs: SourceRef[];
    }
  >();
  for (const pago of pagos) {
    if (politica.tipoLiquidacion(pago).estado === 'SIN_RESOLUCION') {
      sinSeleccion.push(pago.ref);
    }
    const diagnostico = diagnosticarNombrePatagonia(pago.apellido, pago.nombre);
    if (diagnostico === null) {
      continue;
    }
    acumuladores.refsNombreNoRepresentable.add(claveRef(pago.ref));
    acumuladores.incidencias.push({
      ref: pago.ref,
      motivo: 'NOMBRE_PATAGONIA_NO_REPRESENTABLE',
      codigo: diagnostico.codigo,
    });
    const causa = nombresPorCausa.get(diagnostico.codigo);
    if (causa === undefined) {
      nombresPorCausa.set(diagnostico.codigo, {
        destino: diagnostico.destino,
        detalle: diagnostico.detalle,
        refs: [pago.ref],
      });
    } else {
      causa.refs.push(pago.ref);
    }
  }
  for (const causa of nombresPorCausa.values()) {
    if (causa.destino === 'decisionesDeEmpresa') {
      acumuladores.problemas.decisionesDeEmpresa.push({
        codigo: 'NOMBRE_PATAGONIA_SIN_REPRESENTACION',
        detalle: causa.detalle,
        refs: causa.refs,
      });
    } else {
      agregarProblema(
        acumuladores,
        'datosInvalidos',
        'NOMBRE_PATAGONIA_INVALIDO',
        causa.detalle,
        causa.refs,
      );
    }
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
  motivos.add('PARAMETROS_DE_ENVIO_NO_EVALUADOS');
  return [...motivos];
}

function clasificacionVacia(): ClasificacionProblemasPatagonia {
  return {
    datosFaltantes: [],
    datosInvalidos: [],
    decisionesDeEmpresa: [],
    requisitosHomologacion: [],
    parametrosEnvioNoEvaluados: PARAMETROS_NO_EVALUADOS,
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

  if (entrada.conciliacion === null) {
    const problemas = clasificacionVacia();
    return {
      estado: 'SIN_CONCILIACION',
      motivos: motivosDe(entrada, 'SIN_CONCILIACION', problemas),
      perfilVersion: entrada.perfil === null ? null : entrada.perfil.schemaVersion,
      metricas: metricasVacias(),
      incidencias: [],
      camposACorregir: [],
      problemas: { ...problemas, requisitosHomologacion: requisitosBase },
      pendientesBancarios: requisitosBase,
      cobertura: null,
      readiness: null,
      aptitud,
      permiteDescarga: false,
      parametrosEnvioEvaluados: false,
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
  const acumuladores: Acumuladores = {
    problemas: { datosFaltantes: [], datosInvalidos: [], decisionesDeEmpresa: [] },
    incidencias: [],
    campos: new Map(),
    refsNombreNoRepresentable: new Set(),
  };

  clasificarNoConvertibles(entrada.conciliacion, cobertura, acumuladores);
  clasificarPolitica(pagos, politicaDesdeEntrada(entrada, entrada.conciliacion), acumuladores);

  const pat8 = requisitoPat8(pagos);
  const requisitos = pat8 === null ? requisitosBase : [...requisitosBase, pat8];
  const problemas: ClasificacionProblemasPatagonia = {
    ...acumuladores.problemas,
    requisitosHomologacion: requisitos,
    parametrosEnvioNoEvaluados: PARAMETROS_NO_EVALUADOS,
  };

  const camposACorregir: CampoACorregirPatagonia[] = [...acumuladores.campos.entries()].map(
    ([campo, valor]) => ({ campo, motivo: valor.motivo, refs: valor.refs }),
  );
  const estado = estadoDe(entrada, problemas, cobertura.asignadas.cantidad);

  return {
    estado,
    motivos: motivosDe(entrada, estado, problemas),
    perfilVersion: entrada.perfil === null ? null : entrada.perfil.schemaVersion,
    metricas: metricasDe(
      entrada.conciliacion,
      cobertura,
      pagos,
      acumuladores.refsNombreNoRepresentable,
    ),
    incidencias: acumuladores.incidencias,
    camposACorregir,
    problemas,
    pendientesBancarios: requisitos,
    cobertura,
    readiness,
    aptitud,
    permiteDescarga: false,
    parametrosEnvioEvaluados: false,
  };
}
