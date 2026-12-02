// D-108: trazabilidad del nombre bancario Patagonia (R2 35–54) por pago. La vista previa y el
// resumen previo a la descarga la calculan con la MISMA función que escribe el TXT
// (`nombreBancarioPatagonia()`), de modo que el nombre mostrado es exactamente el del archivo.
//
// Privacidad: los valores solo existen en memoria para mostrarlos en pantalla; nunca se
// registran en logs, manifiestos ni informes. La colisión es una señal para revisar: dos
// pagos con el mismo nombre bancario NO prueban que sean la misma persona ni personas
// distintas (el cruce sigue siendo por CUIL exacto y legajo).
import type { SourceRef } from '../domain/incidencias';
import { claveRef } from '../domain/incidencias';
import type { Centavos } from '../domain/money';
import { sumarTodos } from '../domain/money';
import {
  nombreBancarioPatagonia,
  type ErrorNombreBancarioPatagonia,
  type PagoPatagonia,
  type ReglaNombreBancarioPatagonia,
} from '../banks/patagonia-b2';

export type { ReglaNombreBancarioPatagonia } from '../banks/patagonia-b2';

export interface TrazaNombreBancarioPatagonia {
  readonly ref: SourceRef;
  /** Legajo de Finnegans tal cual (null si no vino). */
  readonly legajo: string | null;
  /** Apellido y nombre de Finnegans, sin transformar (solo se recortan los extremos). */
  readonly original: string;
  /** Valor exacto que se escribe en R2 35–54 (antes del relleno con espacios). */
  readonly bancario: string;
  readonly abreviado: boolean;
  readonly regla: ReglaNombreBancarioPatagonia;
  /** Otro pago de la corrida tiene el mismo nombre bancario y al menos uno fue abreviado. */
  readonly posibleColision: boolean;
}

export interface ColisionNombreBancarioPatagonia {
  readonly bancario: string;
  readonly refs: readonly SourceRef[];
}

export interface NombreNoRepresentablePatagonia {
  readonly ref: SourceRef;
  readonly codigo: ErrorNombreBancarioPatagonia;
}

export interface TrazaNombresPatagonia {
  /** Un elemento por pago representable, en el orden de los pagos (el del TXT). */
  readonly filas: readonly TrazaNombreBancarioPatagonia[];
  /** Pagos cuyo nombre no se puede representar (siguen bloqueando). */
  readonly noRepresentables: readonly NombreNoRepresentablePatagonia[];
  readonly abreviados: number;
  readonly importeAbreviado: Centavos;
  readonly colisiones: readonly ColisionNombreBancarioPatagonia[];
}

/**
 * Nombre que el TXT técnico escribiría para este apellido y nombre de Finnegans (D-108), o
 * null si no es representable. Para mostrarlo en la ficha del empleado sin que la UI conozca
 * la regla bancaria.
 */
export function nombreBancarioPatagoniaDesdeFinnegans(
  apellido: string,
  nombre: string,
): string | null {
  const resultado = nombreBancarioPatagonia(apellido, nombre);
  return resultado.ok ? resultado.value.generado : null;
}

/**
 * Calcula, para cada pago, el nombre que se escribirá en el TXT y si se abrevió. La
 * detección de colisiones agrupa por nombre bancario: no depende del orden de los pagos.
 */
export function trazaNombresPatagonia(pagos: readonly PagoPatagonia[]): TrazaNombresPatagonia {
  const parciales: Omit<TrazaNombreBancarioPatagonia, 'posibleColision'>[] = [];
  const noRepresentables: NombreNoRepresentablePatagonia[] = [];
  const netosAbreviados: Centavos[] = [];
  for (const pago of pagos) {
    const resultado = nombreBancarioPatagonia(pago.apellido, pago.nombre);
    if (!resultado.ok) {
      noRepresentables.push({ ref: pago.ref, codigo: resultado.error });
      continue;
    }
    if (resultado.value.abreviado) netosAbreviados.push(pago.neto);
    parciales.push({
      ref: pago.ref,
      legajo: pago.legajo,
      original: resultado.value.original.replace(/^ +| +$/g, ''),
      bancario: resultado.value.generado,
      abreviado: resultado.value.abreviado,
      regla: resultado.value.regla,
    });
  }

  const grupos = new Map<string, (typeof parciales)[number][]>();
  for (const fila of parciales) {
    const grupo = grupos.get(fila.bancario) ?? [];
    grupo.push(fila);
    grupos.set(fila.bancario, grupo);
  }
  const enColision = new Set<string>();
  const colisiones: ColisionNombreBancarioPatagonia[] = [];
  for (const [bancario, grupo] of grupos) {
    // Solo interesa la colisión que la abreviación pudo crear: dos nombres completos iguales
    // ya eran iguales en el origen.
    if (grupo.length > 1 && grupo.some((fila) => fila.abreviado)) {
      for (const fila of grupo) enColision.add(claveRef(fila.ref));
      colisiones.push({ bancario, refs: grupo.map((fila) => fila.ref) });
    }
  }
  colisiones.sort((a, b) => (a.bancario < b.bancario ? -1 : a.bancario > b.bancario ? 1 : 0));

  return {
    filas: parciales.map((fila) => ({
      ...fila,
      posibleColision: enColision.has(claveRef(fila.ref)),
    })),
    noRepresentables,
    abreviados: netosAbreviados.length,
    importeAbreviado: sumarTodos(netosAbreviados),
    colisiones,
  };
}
