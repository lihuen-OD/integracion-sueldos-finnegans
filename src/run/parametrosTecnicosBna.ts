// F15-H3 (D-106): captura y evaluación de los cuatro parámetros de envío de Banco Nación GT200
// para la generación técnica (fecha de compensación, número de envío, información criterio
// empresa y referencia unívoca). Es una capa de PRESENTACIÓN sobre los validadores bancarios
// vigentes de `src/banks/bna/validacion.ts`, los mismos que aplica el mapeo: no agrega reglas,
// no propone valores, no transforma texto (BNA-8) y no participa de la serialización.
//
// Límites (docs/04 §2.2 y §6.1):
// - fecha de compensación: AAAAMMDD de calendario real (`validarFechaCompensacionBna`); el
//   «día hábil anterior a la acreditación» (BNA-7) NO se valida: sigue pendiente;
// - número de envío: dígitos y longitud del campo (`validarNumeroEnvioBna`), sin regla de día;
// - información criterio empresa: alfabeto A–Z/0–9/espacio y longitud (`validarTextoBna`); el
//   vacío lo admite el validador vigente, pero su aceptación bancaria es BNA-11 (pendiente);
// - referencia unívoca: alfabeto y longitud; vacía queda en espacios (docs/04 §2.2, C-1);
// - los valores viven solo en la sesión (D-065): no se persisten ni se transmiten;
// - nada de esto habilita producción: `produccionBnaHabilitada()` no se consulta.
import { validarFechaCompensacionBna, validarNumeroEnvioBna, validarTextoBna } from '../banks/bna';
import type { ParametrosTecnicosBna } from './generacionTecnica';

export type ClaveParametroTecnicoBna = keyof ParametrosTecnicosBna;

export type EstadoCampoParametroTecnicoBna = 'FALTANTE' | 'FORMATO_INVALIDO' | 'VALIDO';

export type ErrorParametroTecnicoBna =
  | 'FECHA_COMPENSACION_INVALIDA'
  | 'NUMERO_ENVIO_INVALIDO'
  | 'ALFABETO_BNA8_INVALIDO'
  | 'LONGITUD_EXCEDIDA';

export interface EvaluacionCampoParametroTecnicoBna {
  readonly estado: EstadoCampoParametroTecnicoBna;
  /** Solo con `FORMATO_INVALIDO`; `null` en los demás estados. */
  readonly error: ErrorParametroTecnicoBna | null;
}

export interface EvaluacionParametrosTecnicosBna {
  readonly campos: Readonly<Record<ClaveParametroTecnicoBna, EvaluacionCampoParametroTecnicoBna>>;
  readonly faltantes: readonly ClaveParametroTecnicoBna[];
  readonly invalidos: readonly ClaveParametroTecnicoBna[];
  /** Los cuatro campos superan los validadores vigentes. No es aptitud ni homologación. */
  readonly completos: boolean;
}

export const CLAVES_PARAMETROS_TECNICOS_BNA: readonly ClaveParametroTecnicoBna[] = Object.freeze([
  'fechaCompensacion',
  'numeroEnvio',
  'infoCriterioEmpresa',
  'referenciaUnivoca',
]);

/** Sin valores por defecto: el operador completa los campos de cada envío. */
export function parametrosTecnicosBnaIniciales(): ParametrosTecnicosBna {
  return { fechaCompensacion: '', numeroEnvio: '', infoCriterioEmpresa: '', referenciaUnivoca: '' };
}

const VALIDO: EvaluacionCampoParametroTecnicoBna = { estado: 'VALIDO', error: null };
const FALTANTE: EvaluacionCampoParametroTecnicoBna = { estado: 'FALTANTE', error: null };

function invalido(error: ErrorParametroTecnicoBna): EvaluacionCampoParametroTecnicoBna {
  return { estado: 'FORMATO_INVALIDO', error };
}

function evaluarObligatorio(
  texto: string,
  validar: (
    valor: string,
  ) => { readonly ok: true } | { readonly ok: false; readonly error: ErrorParametroTecnicoBna },
): EvaluacionCampoParametroTecnicoBna {
  if (texto === '') return FALTANTE;
  const resultado = validar(texto);
  return resultado.ok ? VALIDO : invalido(resultado.error);
}

function evaluarTexto(texto: string, campoId: string): EvaluacionCampoParametroTecnicoBna {
  const resultado = validarTextoBna(texto, campoId);
  return resultado.ok ? VALIDO : invalido(resultado.error);
}

/**
 * Evalúa los cuatro parámetros con los validadores que aplica el mapeo BNA. Si `completos` es
 * `true`, el mapeo no rechaza estos valores por formato; si es `false`, tampoco los aceptaría.
 */
export function evaluarParametrosTecnicosBna(
  parametros: ParametrosTecnicosBna,
): EvaluacionParametrosTecnicosBna {
  const campos: Record<ClaveParametroTecnicoBna, EvaluacionCampoParametroTecnicoBna> = {
    fechaCompensacion: evaluarObligatorio(
      parametros.fechaCompensacion,
      validarFechaCompensacionBna,
    ),
    numeroEnvio: evaluarObligatorio(parametros.numeroEnvio, validarNumeroEnvioBna),
    infoCriterioEmpresa: evaluarTexto(parametros.infoCriterioEmpresa, 'r1_infoCriterioEmpresa'),
    referenciaUnivoca: evaluarTexto(parametros.referenciaUnivoca, 'r2_referencia'),
  };
  const faltantes = CLAVES_PARAMETROS_TECNICOS_BNA.filter(
    (clave) => campos[clave].estado === 'FALTANTE',
  );
  const invalidos = CLAVES_PARAMETROS_TECNICOS_BNA.filter(
    (clave) => campos[clave].estado === 'FORMATO_INVALIDO',
  );
  return {
    campos,
    faltantes,
    invalidos,
    completos: faltantes.length === 0 && invalidos.length === 0,
  };
}

const MENSAJE_ERROR: Readonly<Record<ErrorParametroTecnicoBna, string>> = {
  FECHA_COMPENSACION_INVALIDA:
    'Se espera una fecha de calendario real en formato AAAAMMDD (8 dígitos).',
  NUMERO_ENVIO_INVALIDO: 'Solo dígitos, hasta 6 posiciones.',
  ALFABETO_BNA8_INVALIDO:
    'Solo letras mayúsculas A–Z, números 0–9 y espacios: sin Ñ, tildes, minúsculas ni signos (BNA-8; la app no transforma el texto).',
  LONGITUD_EXCEDIDA: 'Supera la longitud del campo en el formato GT200.',
};

/** Texto único por estado de campo, sin valores ingresados. */
export function mensajeParametroTecnicoBna(evaluacion: EvaluacionCampoParametroTecnicoBna): string {
  switch (evaluacion.estado) {
    case 'FALTANTE':
      return 'Falta completar.';
    case 'FORMATO_INVALIDO':
      return evaluacion.error === null ? 'Formato inválido.' : MENSAJE_ERROR[evaluacion.error];
    case 'VALIDO':
      return 'Formato válido (no implica aprobación bancaria).';
  }
}
