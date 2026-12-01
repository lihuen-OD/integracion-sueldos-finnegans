// F15-H3: decodificador INDEPENDIENTE de un TXT BNA GT200 (Pagos GT Haberes), solo para tests.
// Las posiciones se transcriben a mano desde docs/04 §2.2 (Registros 1, 2 y 3; 1-based,
// inclusivas) y NO se importan de la spec, del motor fixed-width ni del inspector: si la spec
// tuviera un error de posición, este decodificador no lo heredaría.
//
// No es un parser de producción ni valida reglas bancarias: solo corta campos. La
// reconstrucción del CBU (entidad/sucursal desde el propio CBU) sigue la hipótesis BNA-6
// implementada (INTERPRETACION_PENDIENTE): sirve para comprobar que cada registro lleva la
// cuenta de su fila de origen, no para confirmar la regla.

type Rango = readonly [number, number];

const R1 = {
  tipo: [1, 1],
  fechaCompensacion: [32, 39],
  infoCriterioEmpresa: [40, 59],
  tipoPagos: [60, 62],
  clasePagos: [63, 63],
  numeroEnvio: [74, 79],
} as const satisfies Record<string, Rango>;

const R2 = {
  tipo: [1, 1],
  entidad: [2, 5],
  sucursal: [6, 9],
  digitoBloque1: [10, 10],
  bloque2: [11, 24],
  importe: [25, 34],
  referencia: [35, 49],
  identificacion: [50, 71],
} as const satisfies Record<string, Rango>;

const R3 = {
  tipo: [1, 1],
  totalImporte: [2, 16],
  cantidadR2: [17, 23],
} as const satisfies Record<string, Rango>;

function cortar<T extends Record<string, Rango>>(
  linea: string,
  campos: T,
): Record<keyof T, string> {
  const salida: Record<string, string> = {};
  for (const [clave, [desde, hasta]] of Object.entries(campos)) {
    salida[clave] = linea.slice(desde - 1, hasta);
  }
  return salida as Record<keyof T, string>;
}

export interface RegistroR2Bna {
  readonly importe: string;
  readonly referencia: string;
  readonly identificacion: string;
  /** CBU de 22 dígitos reconstruido desde entidad (sin el `0` inicial), sucursal, DV y bloque 2. */
  readonly cbu: string;
}

export interface ArchivoBnaDecodificado {
  readonly r1: Record<keyof typeof R1, string>;
  readonly r2: readonly RegistroR2Bna[];
  readonly r3: Record<keyof typeof R3, string>;
  readonly lineas: readonly string[];
}

const CRLF = '\r\n';

/** Decodifica bytes ASCII con CRLF y CRLF final (hipótesis BNA-9 de D-106). */
export function decodificarBnaIndependiente(bytes: Uint8Array): ArchivoBnaDecodificado {
  const texto = new TextDecoder('ascii').decode(bytes);
  if (!texto.endsWith(CRLF)) throw new Error('falta el separador final');
  const lineas = texto.slice(0, -CRLF.length).split(CRLF);
  if (lineas.some((linea) => linea.length !== 200)) throw new Error('registro de otra longitud');
  const [primera, ...resto] = lineas;
  const ultima = resto.pop();
  if (primera?.startsWith('1') !== true || ultima?.startsWith('3') !== true)
    throw new Error('estructura 1/2/3 inválida');
  if (resto.some((linea) => !linea.startsWith('2'))) throw new Error('registro intermedio no es 2');
  const r2 = resto.map((linea) => {
    const campos = cortar(linea, R2);
    return {
      importe: campos.importe,
      referencia: campos.referencia,
      identificacion: campos.identificacion,
      cbu: `${campos.entidad.slice(1)}${campos.sucursal}${campos.digitoBloque1}${campos.bloque2}`,
    };
  });
  return { r1: cortar(primera, R1), r2, r3: cortar(ultima, R3), lineas };
}

export function centavosBna(campo: string): bigint {
  if (!/^[0-9]+$/.test(campo)) throw new Error('importe no numérico');
  return BigInt(campo);
}
