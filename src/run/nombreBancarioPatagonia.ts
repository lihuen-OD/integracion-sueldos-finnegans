// F14-C: nombre bancario alternativo del maestro para Patagonia R2 (35–54). Es una
// representación PROVISIONAL: PAT-9/P-14 sigue pendiente de homologación bancaria y este
// campo no habilita la generación ni reemplaza la decisión técnica. No modifica el nombre
// original de Finnegans: solo aporta un dato opcional que la vista previa evalúa cuando el
// nombre original no entra en 20 posiciones.
import {
  DECISION_NOMBRE_PATAGONIA_PRODUCTIVA,
  MAX_LONGITUD_NOMBRE_PATAGONIA,
  componerNombrePatagonia,
  construirNombrePatagonia,
  normalizarNombreBancarioPatagonia,
  type ErrorConstruccionNombrePatagonia,
  type ErrorNombrePatagonia,
} from '../banks/patagonia-b2';
import type { MasterRecord, MotivoCampoInvalido } from '../domain/maestro';

/** Límite del campo R2 (35–54), reexportado para la UI sin que conozca la spec bancaria. */
export const MAX_LONGITUD_NOMBRE_BANCARIO_PATAGONIA = MAX_LONGITUD_NOMBRE_PATAGONIA;

export type EstadoNombreBancarioPatagonia = 'VACIO' | 'VALIDO' | 'INVALIDO';

export interface EvaluacionNombreBancarioPatagonia {
  readonly estado: EstadoNombreBancarioPatagonia;
  /** Texto tal cual cargado en el maestro. */
  readonly texto: string;
  /** Valor normalizado que iría al campo R2; '' si está vacío o es inválido. */
  readonly normalizado: string;
  readonly error: ErrorNombrePatagonia | null;
}

/**
 * Evalúa el valor alternativo con las reglas vigentes de PAT-9/P-14: mayúsculas, sin
 * tildes/diéresis, Ñ→N, solo A–Z y espacio, 1–20 posiciones. No trunca y no reemplaza
 * caracteres. VACIO significa «no provisto»; no es un error.
 */
export function evaluarNombreBancarioPatagonia(texto: string): EvaluacionNombreBancarioPatagonia {
  if (texto === '') {
    return { estado: 'VACIO', texto, normalizado: '', error: null };
  }
  const resultado = normalizarNombreBancarioPatagonia(texto);
  return resultado.ok
    ? { estado: 'VALIDO', texto, normalizado: resultado.value, error: null }
    : { estado: 'INVALIDO', texto, normalizado: '', error: resultado.error };
}

export interface AnalisisNombreOriginalPatagonia {
  /** Composición normalizada `APELLIDO NOMBRE`, aunque supere 20. */
  readonly normalizado: string;
  readonly longitud: number;
  readonly representable: boolean;
  readonly error: ErrorConstruccionNombrePatagonia | null;
}

/**
 * Analiza el nombre original de Finnegans con la MISMA composición y decisión que la
 * política productiva. Devuelve la longitud normalizada incluso cuando no es representable,
 * para que la UI pueda explicar el límite sin exponer valores en la vista previa.
 */
export function analizarNombreOriginalPatagonia(
  apellido: string,
  nombre: string,
): AnalisisNombreOriginalPatagonia {
  const resultado = construirNombrePatagonia(
    apellido,
    nombre,
    DECISION_NOMBRE_PATAGONIA_PRODUCTIVA,
  );
  const normalizado = componerNombrePatagonia(
    apellido,
    nombre,
    DECISION_NOMBRE_PATAGONIA_PRODUCTIVA,
  );
  return {
    normalizado,
    longitud: normalizado.length,
    representable: resultado.ok,
    error: resultado.ok ? null : resultado.error,
  };
}

export type ResultadoEdicionNombreBancarioPatagonia =
  | { readonly ok: true; readonly registro: MasterRecord }
  | { readonly ok: false; readonly motivo: MotivoCampoInvalido };

const MOTIVO_EDITOR: Readonly<Record<ErrorNombrePatagonia, MotivoCampoInvalido>> = {
  NOMBRE_VACIO: 'NOMBRE_VACIO',
  NOMBRE_CARACTER_NO_RESPALDADO: 'CARACTER_NO_PERMITIDO',
  NOMBRE_LONGITUD_EXCEDIDA: 'LONGITUD_INVALIDA',
};

/**
 * UPDATE-only del nombre alternativo: guarda el texto tal cual si es válido y conserva el
 * resto del registro. Un texto inválido no reemplaza la revisión vigente. `''` borra el
 * dato (VACIO), que es un estado válido del campo opcional.
 */
export function actualizarNombreBancarioPatagonia(
  registro: MasterRecord,
  texto: string,
): ResultadoEdicionNombreBancarioPatagonia {
  if (texto === '') {
    return { ok: true, registro: { ...registro, patNombreBancario: '' } };
  }
  const evaluacion = evaluarNombreBancarioPatagonia(texto);
  if (evaluacion.estado === 'INVALIDO') {
    const error = evaluacion.error;
    return {
      ok: false,
      motivo: error === null ? 'CARACTER_NO_PERMITIDO' : MOTIVO_EDITOR[error],
    };
  }
  return { ok: true, registro: { ...registro, patNombreBancario: texto } };
}
