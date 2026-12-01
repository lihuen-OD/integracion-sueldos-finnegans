// Conciliación de una corrida en curso (FIX 3), en la capa de corrida. Es el único borde
// F3 → F2: usa el puente productivo (`huellasConciliacionDelEstado`) y los registros de la
// REVISIÓN lógica vigente del maestro, nunca directamente los del archivo original (T3-11).
// F15-H1 la ubica en `src/run/` para que la generación técnica recalcule la conciliación
// desde la corrida sin depender de la UI; `src/ui/orquestacion.ts` la reexporta sin cambios.
import type { LecturaMaestro } from '../domain/maestro';
import { conciliar, type ResultadoConciliacion } from '../reconciliation';
import type { Result } from '../shared/result';
import type { EstadoCorrida } from './corrida';
import { politicaLiquidacionesDeCorrida } from './politicaLiquidacionesCorrida';
import { huellasConciliacionDelEstado } from './puente';

/** Lectura del maestro con los registros de la REVISIÓN lógica vigente (no los del archivo
 *  original). T3-11 la apunta a los registros editados; hoy coincide con la revisión 0. */
export function lecturaMaestroVigente(estado: EstadoCorrida): LecturaMaestro | null {
  const revision = estado.maestroRevision;
  if (revision === null) {
    return null;
  }
  const maestro = estado.maestro;
  return {
    hoja: maestro === null ? null : maestro.hoja,
    versionContrato: maestro === null ? null : maestro.versionContrato,
    registros: revision.registros,
    hallazgos: maestro === null ? [] : maestro.hallazgos,
  };
}

export type ErrorConciliacionCorrida = 'FINNEGANS_AUSENTE' | 'MAESTRO_AUSENTE';

/** Conciliación de la corrida a través del puente productivo aprobado (FIX 3). */
export async function conciliarCorrida(
  estado: EstadoCorrida,
): Promise<Result<ResultadoConciliacion, ErrorConciliacionCorrida>> {
  if (estado.finnegans === null) {
    return { ok: false, error: 'FINNEGANS_AUSENTE' };
  }
  const maestro = lecturaMaestroVigente(estado);
  if (maestro === null) {
    return { ok: false, error: 'MAESTRO_AUSENTE' };
  }
  const huellas = await huellasConciliacionDelEstado(estado);
  if (!huellas.ok) {
    return huellas;
  }
  return {
    ok: true,
    value: conciliar({
      finnegans: estado.finnegans,
      maestro,
      huellas: huellas.value,
      decisiones: estado.decisiones,
      liquidaciones: politicaLiquidacionesDeCorrida(estado),
      ...(estado.perfil === null ? {} : { catalogoBancos: estado.perfil.catalogoBancos }),
    }),
  };
}
