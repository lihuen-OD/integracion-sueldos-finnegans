// F14-C.2: propuesta automática de abreviación para el campo «Apellido y Nombre» de
// Patagonia B.2 (R2 35–54). Es una política de SIMULACIÓN INTERNA: no afirma que el banco
// acepte abreviaciones, no reemplaza la decisión de homologación (PAT-9/P-14) y no se aplica
// al maestro ni al serializador productivo.
//
// Reglas de la función (pura y determinista, sin IA):
// - usa los componentes estructurados de Finnegans (`apellido`, `nombre`);
// - normaliza con las transformaciones vigentes (mayúsculas, sin tildes/diéresis, Ñ→N);
// - respeta el orden `APELLIDO NOMBRE`;
// - si el nombre completo entra en 20, no hay propuesta;
// - si no entra, busca combinaciones con PALABRAS COMPLETAS, en orden fijo:
//     1) apellido completo + la mayor cantidad de nombres iniciales que entren;
//     2) la mayor cantidad de apellidos iniciales + todos los nombres;
//     3) la mayor cantidad de apellidos iniciales + la mayor cantidad de nombres iniciales;
// - nunca corta una palabra, nunca agrega puntos, guiones ni otros caracteres;
// - una propuesta siempre conserva al menos un componente del apellido y uno del nombre;
// - si no hay una combinación segura, devuelve SIN_PROPUESTA para que la fila siga
//   pendiente de revisión manual.
//
// Los componentes se separan solo por espacios: un apellido compuesto con espacios se
// trata como palabras completas y nunca se parte por la mitad. No se intenta adivinar qué
// palabras forman un apellido compuesto ni se usan iniciales.
import { MAX_LONGITUD_NOMBRE_PATAGONIA, normalizarComponenteNombre } from '../banks/patagonia-b2';

export type MotivoPropuestaNombrePatagonia =
  | 'APELLIDO_COMPLETO_NOMBRES_PARCIALES'
  | 'APELLIDO_PARCIAL_NOMBRES_COMPLETOS'
  | 'APELLIDO_PARCIAL_NOMBRES_PARCIALES';

export type MotivoSinPropuestaNombrePatagonia =
  'NOMBRE_VACIO' | 'NOMBRE_CARACTER_NO_RESPALDADO' | 'SIN_COMBINACION_SEGURA';

export interface PropuestaNombrePatagonia {
  /** Valor propuesto para R2 35–54; siempre ≤20 y solo A–Z/espacio. */
  readonly propuesta: string;
  readonly motivo: MotivoPropuestaNombrePatagonia;
  /** Explicación accionable, sin repetir el valor del nombre. */
  readonly detalle: string;
  readonly apellidoCompleto: boolean;
  readonly nombresCompletos: boolean;
}

export type ResultadoPropuestaNombrePatagonia =
  | { readonly estado: 'COMPLETO'; readonly normalizado: string }
  | {
      readonly estado: 'PROPUESTA';
      readonly normalizado: string;
      readonly propuesta: PropuestaNombrePatagonia;
    }
  | {
      readonly estado: 'SIN_PROPUESTA';
      readonly normalizado: string;
      readonly motivo: MotivoSinPropuestaNombrePatagonia;
    };

/**
 * Conectores que no deben quedar al final de una abreviación (por ejemplo, «MARIA DE» o
 * «DE LA»). Se descartan solo como palabras finales de un prefijo; no se reescriben ni se
 * mueven.
 */
const CONECTORES = new Set([
  'DE',
  'DEL',
  'LA',
  'LAS',
  'LOS',
  'Y',
  'E',
  'DA',
  'DAS',
  'DO',
  'DOS',
  'VAN',
  'VON',
]);

function normalizarTokens(texto: string): readonly string[] {
  const normalizado = normalizarComponenteNombre(texto)
    .valor.replace(/^ +| +$/g, '')
    .replace(/ {2,}/g, ' ');
  return normalizado === '' ? [] : normalizado.split(' ');
}

/** Quita conectores finales de un prefijo, sin tocar el resto de las palabras. */
function sinConectoresFinales(tokens: readonly string[]): readonly string[] {
  let fin = tokens.length;
  while (fin > 0 && CONECTORES.has(tokens[fin - 1] ?? '')) {
    fin -= 1;
  }
  return tokens.slice(0, fin);
}

function esCandidatoSeguro(valor: string): boolean {
  return (
    valor !== '' &&
    valor.length <= MAX_LONGITUD_NOMBRE_PATAGONIA &&
    /^[A-Z]+(?: [A-Z]+)*$/.test(valor)
  );
}

function propuestaDe(
  apellidos: readonly string[],
  nombres: readonly string[],
  apellidosTotales: number,
  nombresTotales: number,
): PropuestaNombrePatagonia {
  const apellidoCompleto = apellidos.length === apellidosTotales;
  const nombresCompletos = nombres.length === nombresTotales;
  const motivo: MotivoPropuestaNombrePatagonia = apellidoCompleto
    ? 'APELLIDO_COMPLETO_NOMBRES_PARCIALES'
    : nombresCompletos
      ? 'APELLIDO_PARCIAL_NOMBRES_COMPLETOS'
      : 'APELLIDO_PARCIAL_NOMBRES_PARCIALES';
  const detalle = apellidoCompleto
    ? 'Entra el apellido completo y los primeros nombres; se omiten los nombres que no entran. No se truncó ninguna palabra.'
    : nombresCompletos
      ? 'Entran todos los nombres y parte del apellido compuesto; se omiten los componentes finales del apellido que no entran. No se truncó ninguna palabra.'
      : 'Entran el primer apellido y el primer nombre; se omiten los componentes restantes del apellido y de los nombres. No se truncó ninguna palabra.';
  return {
    propuesta: [...apellidos, ...nombres].join(' '),
    motivo,
    detalle,
    apellidoCompleto,
    nombresCompletos,
  };
}

/**
 * Evalúa el nombre original y devuelve, si corresponde, una abreviación determinista con
 * palabras completas. No escribe nada: solo propone un valor para la vista previa.
 */
export function proponerNombrePatagonia(
  apellido: string,
  nombre: string,
): ResultadoPropuestaNombrePatagonia {
  const apellidos = normalizarTokens(apellido);
  const nombres = normalizarTokens(nombre);
  const normalizado = [...apellidos, ...nombres].join(' ');

  if (normalizado === '') {
    return { estado: 'SIN_PROPUESTA', normalizado, motivo: 'NOMBRE_VACIO' };
  }
  if (!/^[A-Z ]+$/.test(normalizado)) {
    return {
      estado: 'SIN_PROPUESTA',
      normalizado,
      motivo: 'NOMBRE_CARACTER_NO_RESPALDADO',
    };
  }
  if (normalizado.length <= MAX_LONGITUD_NOMBRE_PATAGONIA) {
    return { estado: 'COMPLETO', normalizado };
  }
  // Sin ambos componentes no se puede construir un «Apellido y Nombre» seguro.
  if (apellidos.length === 0 || nombres.length === 0) {
    return { estado: 'SIN_PROPUESTA', normalizado, motivo: 'SIN_COMBINACION_SEGURA' };
  }

  // 1) Apellido completo + la mayor cantidad de nombres iniciales que entren.
  for (let largo = nombres.length - 1; largo >= 1; largo -= 1) {
    const recorte = sinConectoresFinales(nombres.slice(0, largo));
    if (recorte.length === 0) continue;
    const candidato = [...apellidos, ...recorte].join(' ');
    if (esCandidatoSeguro(candidato)) {
      return {
        estado: 'PROPUESTA',
        normalizado,
        propuesta: propuestaDe(apellidos, recorte, apellidos.length, nombres.length),
      };
    }
  }

  // 2) La mayor cantidad de apellidos iniciales + todos los nombres.
  for (let largo = apellidos.length - 1; largo >= 1; largo -= 1) {
    const recorte = sinConectoresFinales(apellidos.slice(0, largo));
    if (recorte.length === 0) continue;
    const candidato = [...recorte, ...nombres].join(' ');
    if (esCandidatoSeguro(candidato)) {
      return {
        estado: 'PROPUESTA',
        normalizado,
        propuesta: propuestaDe(recorte, nombres, apellidos.length, nombres.length),
      };
    }
  }

  // 3) La mayor cantidad de apellidos iniciales + la mayor cantidad de nombres iniciales.
  for (let largoApellido = apellidos.length - 1; largoApellido >= 1; largoApellido -= 1) {
    const recorteApellido = sinConectoresFinales(apellidos.slice(0, largoApellido));
    if (recorteApellido.length === 0) continue;
    for (let largoNombre = nombres.length - 1; largoNombre >= 1; largoNombre -= 1) {
      const recorteNombre = sinConectoresFinales(nombres.slice(0, largoNombre));
      if (recorteNombre.length === 0) continue;
      const candidato = [...recorteApellido, ...recorteNombre].join(' ');
      if (esCandidatoSeguro(candidato)) {
        return {
          estado: 'PROPUESTA',
          normalizado,
          propuesta: propuestaDe(recorteApellido, recorteNombre, apellidos.length, nombres.length),
        };
      }
    }
  }

  return { estado: 'SIN_PROPUESTA', normalizado, motivo: 'SIN_COMBINACION_SEGURA' };
}
