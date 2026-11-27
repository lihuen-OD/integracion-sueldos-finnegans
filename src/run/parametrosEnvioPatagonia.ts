// F14-D.1: captura y evaluación de los cuatro parámetros de envío Patagonia B.2 que la
// interfaz del paso 5 recibe del operador (fecha de presentación, fecha de acreditación,
// número de envío y concepto del R1). Es una capa de PRESENTACIÓN sobre los validadores
// ya aprobados: no duplica reglas, no agrega defaults y no participa del mapeo, de la
// serialización ni de la generación.
//
// Alcance y límites (D-065, D-029, informe F14-D):
// - los valores viven solo en la sesión de la app: acá no se persisten ni se transmiten;
// - completar los cuatro campos NO declara aptitud, homologación ni capacidad de enviar;
// - la fecha de presentación se PROPONE con el día de hoy en Argentina y el operador la
//   revisa: la propuesta nunca se acepta sola como decisión confirmada;
// - la validación de calendario es un control interno de la interfaz, separado de las
//   reglas bancarias: `validarFechaPatagonia` sigue siendo solo AAAAMMDD y no cambia;
// - PAT-5 (rango 01–97), PAT-12 (caracteres del concepto) y PAT-14 siguen pendientes;
// - nada de esto habilita generación: `produccionPatagoniaHabilitada()` no se consulta.
import {
  validarConceptoPatagonia,
  validarFechaPatagonia,
  validarNumeroEnvioPatagonia,
} from '../banks/patagonia-b2';

/** Claves de los cuatro parámetros capturados por corrida, sin valores por defecto. */
export type ClaveParametroEnvioPatagonia =
  'fechaPresentacion' | 'fechaAcreditacion' | 'numeroEnvio' | 'concepto';

/** Textos crudos tal como los ingresa el operador. Formato interno AAAAMMDD para fechas. */
export interface ParametrosEnvioCapturadosPatagonia {
  readonly fechaPresentacion: string;
  readonly fechaAcreditacion: string;
  readonly numeroEnvio: string;
  readonly concepto: string;
}

export type EstadoCampoParametroEnvio =
  'FALTANTE' | 'FORMATO_INVALIDO' | 'CALENDARIO_INVALIDO' | 'VALIDO';

/** Códigos que la capa de presentación sabe explicar en lenguaje de operador. */
export type ErrorFormatoParametroEnvio =
  | 'FECHA_INVALIDA'
  | 'NUMERO_ENVIO_INVALIDO'
  | 'NUMERO_ENVIO_PROHIBIDO'
  | 'TEXTO_VACIO'
  | 'CARACTER_NO_ASCII'
  | 'LONGITUD_EXCEDIDA';

export interface EvaluacionCampoParametroEnvio {
  readonly estado: EstadoCampoParametroEnvio;
  /** Solo tiene sentido con `FORMATO_INVALIDO`; `null` en los demás estados. */
  readonly errorFormato: ErrorFormatoParametroEnvio | null;
}

export interface EvaluacionParametrosEnvioPatagonia {
  readonly campos: Readonly<Record<ClaveParametroEnvioPatagonia, EvaluacionCampoParametroEnvio>>;
  readonly faltantes: readonly ClaveParametroEnvioPatagonia[];
  readonly invalidos: readonly ClaveParametroEnvioPatagonia[];
  /** Los cuatro campos con forma válida. No es aptitud ni autorización de envío. */
  readonly completos: boolean;
}

const CAMPO_VACIO: EvaluacionCampoParametroEnvio = {
  estado: 'FALTANTE',
  errorFormato: null,
};

const CAMPO_VALIDO: EvaluacionCampoParametroEnvio = {
  estado: 'VALIDO',
  errorFormato: null,
};

function conFormato(error: ErrorFormatoParametroEnvio): EvaluacionCampoParametroEnvio {
  return { estado: 'FORMATO_INVALIDO', errorFormato: error };
}

/**
 * Control interno de la interfaz, NO una regla bancaria: el contrato Patagonia solo
 * exige la forma AAAAMMDD y no valida calendario (D-075). Se aplica únicamente cuando la
 * forma ya es válida, para detectar un tipeo como `20260230`. Aritmética pura: no usa
 * `Date` ni deriva fechas.
 */
export function esFechaCalendarioValidaPatagonia(fecha: string): boolean {
  if (!/^[0-9]{8}$/.test(fecha)) {
    return false;
  }
  const anio = Number(fecha.slice(0, 4));
  const mes = Number(fecha.slice(4, 6));
  const dia = Number(fecha.slice(6, 8));
  if (anio < 1 || mes < 1 || mes > 12 || dia < 1) {
    return false;
  }
  const diasPorMes = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  const bisiesto = anio % 4 === 0 && (anio % 100 !== 0 || anio % 400 === 0);
  const diasDelMes = mes === 2 && bisiesto ? 29 : (diasPorMes[mes - 1] ?? 0);
  return dia <= diasDelMes;
}

function evaluarFecha(fecha: string): EvaluacionCampoParametroEnvio {
  if (fecha === '') {
    return CAMPO_VACIO;
  }
  const validada = validarFechaPatagonia(fecha);
  if (!validada.ok) {
    return conFormato('FECHA_INVALIDA');
  }
  if (!esFechaCalendarioValidaPatagonia(fecha)) {
    return { estado: 'CALENDARIO_INVALIDO', errorFormato: null };
  }
  return CAMPO_VALIDO;
}

function evaluarNumeroEnvio(numeroEnvio: string): EvaluacionCampoParametroEnvio {
  if (numeroEnvio === '') {
    return CAMPO_VACIO;
  }
  const validado = validarNumeroEnvioPatagonia(numeroEnvio);
  if (validado.ok) {
    return CAMPO_VALIDO;
  }
  return conFormato(validado.error);
}

function evaluarConcepto(concepto: string): EvaluacionCampoParametroEnvio {
  if (concepto === '') {
    return CAMPO_VACIO;
  }
  const validado = validarConceptoPatagonia(concepto);
  if (validado.ok) {
    return CAMPO_VALIDO;
  }
  return conFormato(validado.error);
}

/**
 * Evalúa la captura con los validadores bancarios vigentes. No transforma ni normaliza
 * valores: el operador ve exactamente lo que escribió. `completos` solo describe la forma.
 */
export function evaluarParametrosEnvioPatagonia(
  parametros: ParametrosEnvioCapturadosPatagonia,
): EvaluacionParametrosEnvioPatagonia {
  const campos: Record<ClaveParametroEnvioPatagonia, EvaluacionCampoParametroEnvio> = {
    fechaPresentacion: evaluarFecha(parametros.fechaPresentacion),
    fechaAcreditacion: evaluarFecha(parametros.fechaAcreditacion),
    numeroEnvio: evaluarNumeroEnvio(parametros.numeroEnvio),
    concepto: evaluarConcepto(parametros.concepto),
  };
  const claves = Object.keys(campos) as readonly ClaveParametroEnvioPatagonia[];
  const faltantes = claves.filter((clave) => campos[clave].estado === 'FALTANTE');
  const invalidos = claves.filter(
    (clave) =>
      campos[clave].estado === 'FORMATO_INVALIDO' || campos[clave].estado === 'CALENDARIO_INVALIDO',
  );
  return {
    campos,
    faltantes,
    invalidos,
    completos: faltantes.length === 0 && invalidos.length === 0,
  };
}

const FORMATEADOR_FECHA_ARGENTINA = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Argentina/Buenos_Aires',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/**
 * Propuesta de fecha de presentación: el día de HOY en Argentina (no la fecha UTC del
 * equipo). Es una sugerencia editable de la interfaz, nunca una decisión confirmada ni un
 * default del mapper: `mapearPatagonia` sigue exigiendo el valor explícito del operador.
 */
export function proponerFechaPresentacionPatagonia(ahora: Date = new Date()): string {
  const partes = FORMATEADOR_FECHA_ARGENTINA.formatToParts(ahora);
  const obtener = (tipo: Intl.DateTimeFormatPartTypes): string =>
    partes.find((parte) => parte.type === tipo)?.value ?? '';
  return `${obtener('year')}${obtener('month')}${obtener('day')}`;
}

/**
 * Estado inicial de la captura para una corrida: la fecha de presentación propuesta con
 * hoy en Argentina y los demás campos vacíos (sin valores predeterminados).
 */
export function parametrosEnvioPatagoniaIniciales(): ParametrosEnvioCapturadosPatagonia {
  return {
    fechaPresentacion: proponerFechaPresentacionPatagonia(),
    fechaAcreditacion: '',
    numeroEnvio: '',
    concepto: '',
  };
}
