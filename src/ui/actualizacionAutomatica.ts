// F16-C (D-107): qué se informa después de una conciliación automática (tras guardar un dato
// del maestro o registrar una decisión). Módulo puro: no concilia ni decide reglas; lee el
// resultado NUEVO de la conciliación y el anterior para explicar, en palabras, qué cambió.
// Nunca afirma una corrección antes de que la conciliación del cambio la confirme.
import type { Destino } from '../domain/destino';
import type { SourceRef } from '../domain/incidencias';
import type { FilaConciliada, ResultadoConciliacion } from '../reconciliation';
import type { CampoEditableMaestroAmpliado } from '../run/edicionMaestro';
import {
  mensajeIncidencia,
  mensajeProblemaPatagonia,
  type MensajeIncidencia,
  type ProblemaPatagoniaEntrada,
} from './mensajesIncidencia';

/** Origen de una actualización automática: solo identidad y campo, sin datos. */
export type CambioAutomatico =
  | {
      readonly tipo: 'EDICION';
      /** Línea de Finnegans de la ficha (identidad estable, nunca un índice ni el legajo). */
      readonly ref: SourceRef;
      readonly campo: CampoEditableMaestroAmpliado;
    }
  | {
      readonly tipo: 'DECISION';
      /** Id de la decisión registrada (para confirmar que el motor la aplicó). */
      readonly decisionId: string;
      /** Banco cuyos tipos de haberes aplicados se descartaron al asignarle un empleado. */
      readonly seleccionesInvalidadas: Destino | null;
    };

/** TXT preparado, vigente y no descargado al momento del cambio (se descarta con él). */
export interface PreparadosAlCambiar {
  readonly BNA_GT_HABERES: boolean;
  readonly PATAGONIA_B2: boolean;
}

export function mismaLinea(a: SourceRef, b: SourceRef): boolean {
  return a.archivo === b.archivo && a.hoja === b.hoja && a.fila === b.fila;
}

/** Problemas abiertos (bloquean o piden revisión) de una fila, con su mensaje del catálogo. */
function problemasAbiertosDeFila(
  fila: FilaConciliada,
  filas: readonly FilaConciliada[],
  problemasPatagonia: readonly ProblemaPatagoniaEntrada[],
): readonly MensajeIncidencia[] {
  const deConciliacion = fila.incidencias
    .filter(
      (incidencia) => incidencia.resolucion === undefined && incidencia.nivel !== 'INFORMACION',
    )
    .map((incidencia) => mensajeIncidencia(incidencia, filas));
  const dePatagonia = problemasPatagonia
    .filter((problema) => problema.refs.some((ref) => mismaLinea(ref, fila.linea.ref)))
    .map((problema) => mensajeProblemaPatagonia(problema, filas))
    .filter((mensaje) => mensaje.gravedad === 'BLOQUEA' || mensaje.gravedad === 'REVISAR');
  return [...deConciliacion, ...dePatagonia];
}

function esDelCampo(mensaje: MensajeIncidencia, campo: CampoEditableMaestroAmpliado): boolean {
  return (
    (mensaje.correccion.tipo === 'EDITAR_CAMPO' && mensaje.correccion.campo === campo) ||
    mensaje.campo?.clave === campo
  );
}

export interface EvaluacionCorreccion {
  /** CORREGIDO: el campo ya no tiene problemas abiertos; PERSISTE: sigue teniendo alguno. */
  readonly situacion: 'CORREGIDO' | 'PERSISTE';
  /** Título del primer problema que persiste en el campo (catálogo F16-A). */
  readonly titulo: string | null;
  /** Problemas abiertos del empleado en OTROS datos. */
  readonly otros: number;
}

/**
 * Evalúa el campo editado contra el resultado de la conciliación del cambio. `filas` y
 * `problemasPatagonia` deben ser de ESA conciliación.
 */
export function evaluarCorreccionCampo(
  fila: FilaConciliada,
  campo: CampoEditableMaestroAmpliado,
  filas: readonly FilaConciliada[],
  problemasPatagonia: readonly ProblemaPatagoniaEntrada[],
): EvaluacionCorreccion {
  const abiertos = problemasAbiertosDeFila(fila, filas, problemasPatagonia);
  const delCampo = abiertos.filter((mensaje) => esDelCampo(mensaje, campo));
  return {
    situacion: delCampo.length === 0 ? 'CORREGIDO' : 'PERSISTE',
    titulo: delCampo[0]?.titulo ?? null,
    otros: abiertos.length - delCampo.length,
  };
}

export function mensajeCorreccion(evaluacion: EvaluacionCorreccion): string {
  const otros =
    evaluacion.otros === 0
      ? ''
      : ` Este empleado tiene ${String(evaluacion.otros)} problema(s) más: están en su ficha.`;
  return evaluacion.situacion === 'CORREGIDO'
    ? `Dato guardado y resultados actualizados: este dato ya no tiene problemas.${otros}`
    : `Dato guardado y resultados actualizados, pero el dato todavía tiene un problema: ${evaluacion.titulo ?? 'revisalo'}${otros}`;
}

/**
 * Decisiones aplicadas en el resultado anterior que, en el nuevo, quedaron sin aplicar porque
 * cambiaron los datos que observaban (contrato de `docs/03` §E.3: nunca se reutiliza una
 * decisión sobre datos nuevos). Las demás decisiones válidas se conservan.
 */
export function decisionesQueDejaronDeAplicarse(
  anterior: ResultadoConciliacion | null,
  nuevo: ResultadoConciliacion,
): number {
  if (anterior === null) return 0;
  const aplicadasAntes = new Set(anterior.decisiones.aplicadas.map((decision) => decision.id));
  return nuevo.decisiones.noAplicadas.filter(
    (noAplicada) =>
      aplicadasAntes.has(noAplicada.decision.id) && noAplicada.motivo === 'DATOS_CAMBIARON',
  ).length;
}

/** Nota breve que acompaña al resultado actualizado (sin datos personales). */
export interface NotaActualizacion {
  readonly lineas: readonly string[];
  /** Acceso directo a la acción que resuelve lo informado. */
  readonly accion: 'TIPOS_HABERES' | 'DECISIONES' | null;
}

export function notaActualizacion(entrada: {
  readonly cambio: CambioAutomatico;
  readonly anterior: ResultadoConciliacion | null;
  readonly nuevo: ResultadoConciliacion;
  readonly preparados: PreparadosAlCambiar;
}): NotaActualizacion | null {
  const { cambio, anterior, nuevo, preparados } = entrada;
  const lineas: string[] = [];
  let accion: NotaActualizacion['accion'] = null;
  if (cambio.tipo === 'DECISION') {
    const aplicada = nuevo.decisiones.aplicadas.some((d) => d.id === cambio.decisionId);
    lineas.push(
      aplicada
        ? 'Decisión aplicada y resultados actualizados.'
        : 'La decisión no se pudo aplicar porque los datos cambiaron. Revisá el caso de nuevo.',
    );
    if (cambio.seleccionesInvalidadas !== null) {
      const banco =
        cambio.seleccionesInvalidadas === 'BNA_GT_HABERES' ? 'Banco Nación' : 'Banco Patagonia';
      lineas.push(
        `Cambió el banco de un empleado: volvé a aplicar los tipos de haberes en Cargar (${banco}) y conciliá.`,
      );
      accion = 'TIPOS_HABERES';
    }
  }
  const caidas = decisionesQueDejaronDeAplicarse(anterior, nuevo);
  if (caidas > 0) {
    lineas.push(
      `${String(caidas)} decisión(es) que habías tomado dejaron de aplicarse porque cambiaron los datos que revisaste. Volvé a decidir en «Decisiones pendientes».`,
    );
    accion ??= 'DECISIONES';
  }
  if (preparados.BNA_GT_HABERES) {
    lineas.push('Se descartó el TXT de Banco Nación preparado: preparalo de nuevo.');
  }
  if (preparados.PATAGONIA_B2) {
    lineas.push('Se descartó el TXT de Banco Patagonia preparado: preparalo de nuevo.');
  }
  return lineas.length === 0 ? null : { lineas, accion };
}
