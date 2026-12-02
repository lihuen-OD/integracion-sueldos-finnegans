// D-108: nombre bancario de Banco Patagonia B.2 (R2 35–54) con abreviación automática.
//
// Fuente ÚNICA del valor que se escribe en el TXT técnico: la usan la política Patagonia
// (mapper y correspondencia registro ↔ pago), la validación de nombres de la fachada de
// generación y la vista previa. Así la vista previa no puede mostrar un nombre distinto del
// que va al archivo.
//
// ESTADO: propuesta técnica interna PENDIENTE DE HOMOLOGACIÓN BANCARIA (PAT-9/P-14). Banco
// Patagonia no confirmó que acepte abreviaciones; esta regla no es una regla aprobada por el
// banco y no habilita producción (`produccionPatagoniaHabilitada()` sigue en false).
//
// Regla (pura y determinista; depende solo de apellido y nombre de ESE pago, nunca del orden
// ni de otros empleados):
// 1. Normalización vigente (PAT-9/P-14, D-021/D-035): mayúsculas, sin tildes/diéresis,
//    Ñ→N, extremos recortados y espacios internos colapsados; composición
//    `APELLIDO NOMBRE` con un espacio. El dato original no se modifica.
// 2. Vacío → `NOMBRE_VACIO`; cualquier carácter fuera de A–Z/espacio después de normalizar →
//    `NOMBRE_CARACTER_NO_RESPALDADO`. Ambos siguen bloqueando: no se reemplazan ni eliminan.
// 3. Si la composición completa entra en 20 posiciones, se usa sin cambios.
// 4. Si no entra, se separa en componentes: cada palabra junto con los conectores que la
//    preceden («DE LA FUENTE», «DEL CARMEN», «Y PEREZ»). La inicial de un componente es la
//    primera letra de su palabra principal (no del conector).
// 5. Se buscan, en este orden fijo, la primera representación que entre en 20:
//    a) apellidos con la mayor información posible, en niveles: todos completos; luego los
//       apellidos secundarios pasan a inicial (del último hacia el segundo); luego se omiten
//       esas iniciales (del último hacia el segundo). El primer apellido nunca se abrevia en
//       este paso;
//    b) para cada nivel de apellidos, los nombres en niveles: todos completos; nombres
//       secundarios a inicial (del último hacia el segundo); primer nombre a inicial; se
//       omiten iniciales secundarias (del último hacia el segundo). Siempre queda al menos la
//       inicial del primer nombre;
//    Se prueba primero el nivel de apellidos más completo con todos los niveles de nombres,
//    de modo que los apellidos se conservan con preferencia sobre los nombres.
// 6. Si ni el primer apellido con la inicial del primer nombre entra, se recorta el primer
//    apellido a las posiciones que quedan (18 con inicial, 20 sin nombre) y se quitan los
//    espacios finales. Es un recorte deliberado y señalado (`RECORTE_FINAL`), no accidental.
// Sin apellido, el nombre ocupa el lugar del primer componente (misma regla).
// Nunca agrega puntos, guiones ni otros caracteres: solo A–Z y un espacio entre palabras.
import type { Result } from '../../shared/result';
import { MAX_LONGITUD_NOMBRE_PATAGONIA, normalizarComponenteNombre } from './nombre';

/** Qué tuvo que hacerse para que el nombre entre en 20 posiciones. */
export type ReglaNombreBancarioPatagonia =
  'SIN_ABREVIACION' | 'NOMBRES_CON_INICIALES' | 'APELLIDOS_CON_INICIALES' | 'RECORTE_FINAL';

export interface NombreBancarioPatagonia {
  /** Apellido y nombre tal como vienen de Finnegans, sin transformar. */
  readonly original: string;
  /** Composición normalizada completa (puede superar 20). */
  readonly normalizado: string;
  /** Valor exacto del campo R2 35–54 (antes del relleno con espacios): 1–20, A–Z/espacio. */
  readonly generado: string;
  /** `true` si `generado` difiere de `normalizado` (se abrevió o recortó). */
  readonly abreviado: boolean;
  readonly regla: ReglaNombreBancarioPatagonia;
}

export type ErrorNombreBancarioPatagonia = 'NOMBRE_VACIO' | 'NOMBRE_CARACTER_NO_RESPALDADO';

/** Conectores que se agrupan con la palabra siguiente; nunca quedan como inicial. */
const CONECTORES: ReadonlySet<string> = new Set([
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

interface Componente {
  readonly texto: string;
  readonly inicial: string;
}

type Forma = 'COMPLETO' | 'INICIAL' | 'OMITIDO';

function tokens(texto: string): readonly string[] {
  const valor = normalizarComponenteNombre(texto)
    .valor.replace(/^ +| +$/g, '')
    .replace(/ {2,}/g, ' ');
  return valor === '' ? [] : valor.split(' ');
}

function componentes(palabras: readonly string[]): readonly Componente[] {
  const resultado: Componente[] = [];
  let conectores: string[] = [];
  for (const palabra of palabras) {
    if (CONECTORES.has(palabra)) {
      conectores.push(palabra);
      continue;
    }
    resultado.push({ texto: [...conectores, palabra].join(' '), inicial: palabra.charAt(0) });
    conectores = [];
  }
  if (conectores.length > 0) {
    // Conectores finales: se agregan al componente anterior (o forman uno solo si no hay
    // ninguno) para no perder palabras ni inventar iniciales.
    const anterior = resultado.pop();
    resultado.push(
      anterior === undefined
        ? { texto: conectores.join(' '), inicial: conectores.join(' ').charAt(0) }
        : { texto: `${anterior.texto} ${conectores.join(' ')}`, inicial: anterior.inicial },
    );
  }
  return resultado;
}

/** Niveles de apellidos: el primero siempre completo; secundarios a inicial y luego omitidos. */
function nivelesApellidos(cantidad: number): readonly (readonly Forma[])[] {
  const niveles: Forma[][] = [Array<Forma>(cantidad).fill('COMPLETO')];
  for (let k = 1; k < cantidad; k += 1) {
    niveles.push(
      Array.from({ length: cantidad }, (_, i): Forma =>
        i >= cantidad - k ? 'INICIAL' : 'COMPLETO',
      ),
    );
  }
  for (let k = 1; k < cantidad; k += 1) {
    niveles.push(
      Array.from({ length: cantidad }, (_, i): Forma => {
        if (i === 0) return 'COMPLETO';
        return i >= cantidad - k ? 'OMITIDO' : 'INICIAL';
      }),
    );
  }
  return niveles;
}

/** Niveles de nombres: completos; secundarios a inicial; primero a inicial; omitir secundarios. */
function nivelesNombres(cantidad: number): readonly (readonly Forma[])[] {
  if (cantidad === 0) return [[]];
  const niveles: Forma[][] = [Array<Forma>(cantidad).fill('COMPLETO')];
  for (let k = 1; k < cantidad; k += 1) {
    niveles.push(
      Array.from({ length: cantidad }, (_, i): Forma =>
        i >= cantidad - k ? 'INICIAL' : 'COMPLETO',
      ),
    );
  }
  niveles.push(Array<Forma>(cantidad).fill('INICIAL'));
  for (let k = 1; k < cantidad; k += 1) {
    niveles.push(
      Array.from({ length: cantidad }, (_, i): Forma => {
        if (i === 0) return 'INICIAL';
        return i >= cantidad - k ? 'OMITIDO' : 'INICIAL';
      }),
    );
  }
  return niveles;
}

function render(lista: readonly Componente[], formas: readonly Forma[]): readonly string[] {
  return lista.flatMap((componente, i) =>
    formas[i] === 'OMITIDO'
      ? []
      : [formas[i] === 'INICIAL' ? componente.inicial : componente.texto],
  );
}

function cambio(formas: readonly Forma[]): boolean {
  return formas.some((forma) => forma !== 'COMPLETO');
}

/**
 * Calcula el nombre bancario que se escribe en R2 35–54 del TXT Patagonia B.2. Es la única
 * función que decide ese valor (D-108). No registra ni devuelve en errores el dato original.
 */
export function nombreBancarioPatagonia(
  apellido: string,
  nombre: string,
): Result<NombreBancarioPatagonia, ErrorNombreBancarioPatagonia> {
  const original = `${apellido} ${nombre}`;
  const palabrasApellido = tokens(apellido);
  const palabrasNombre = tokens(nombre);
  const normalizado = [...palabrasApellido, ...palabrasNombre].join(' ');

  if (normalizado === '') return { ok: false, error: 'NOMBRE_VACIO' };
  if (!/^[A-Z]+(?: [A-Z]+)*$/.test(normalizado)) {
    return { ok: false, error: 'NOMBRE_CARACTER_NO_RESPALDADO' };
  }
  const maximo = MAX_LONGITUD_NOMBRE_PATAGONIA;
  const valor = (generado: string, regla: ReglaNombreBancarioPatagonia) =>
    ({
      ok: true,
      value: { original, normalizado, generado, abreviado: generado !== normalizado, regla },
    }) as const;

  if (normalizado.length <= maximo) return valor(normalizado, 'SIN_ABREVIACION');

  // Sin apellido, el nombre ocupa el lugar del primer componente.
  const principal = componentes(palabrasApellido.length > 0 ? palabrasApellido : palabrasNombre);
  const secundaria = palabrasApellido.length > 0 ? componentes(palabrasNombre) : [];
  const principalEsApellido = palabrasApellido.length > 0;

  for (const formasPrincipal of nivelesApellidos(principal.length)) {
    for (const formasSecundaria of nivelesNombres(secundaria.length)) {
      const generado = [
        ...render(principal, formasPrincipal),
        ...render(secundaria, formasSecundaria),
      ].join(' ');
      if (generado.length <= maximo) {
        // Con todas las formas completas el resultado sería el normalizado (> 20), que nunca
        // llega acá: si no cambió el apellido, cambiaron los nombres.
        return valor(
          generado,
          cambio(formasPrincipal) && principalEsApellido
            ? 'APELLIDOS_CON_INICIALES'
            : 'NOMBRES_CON_INICIALES',
        );
      }
    }
  }

  // Recorte final deliberado del primer componente, dejando la inicial del primer nombre.
  // `principal` tiene al menos un componente (el normalizado no está vacío).
  const cola = secundaria
    .slice(0, 1)
    .map((componente) => ` ${componente.inicial}`)
    .join('');
  const primero = principal
    .slice(0, 1)
    .map((componente) => componente.texto)
    .join('');
  const recortado = primero.slice(0, maximo - cola.length).replace(/ +$/, '');
  return valor(`${recortado}${cola}`, 'RECORTE_FINAL');
}
