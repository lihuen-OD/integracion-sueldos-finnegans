// D-104 (F14-E): decodificador INDEPENDIENTE de un TXT Patagonia B.2, solo para tests.
// Las posiciones se transcriben a mano desde docs/04 §3 (Registro 0, 1 y 2; 1-based,
// inclusivas) y NO se importan de la spec, del motor fixed-width ni del inspector: si la spec
// tuviera un error de posición, este decodificador no lo heredaría.
//
// No es un parser de producción ni valida reglas bancarias: solo corta campos.

/** Campo [desde, hasta] 1-based inclusivo, como en las tablas de docs/04 §3. */
type Rango = readonly [number, number];

const R0 = {
  tipo: [1, 1],
  codigoBanco: [2, 4],
  espacios1: [5, 9],
  numeroEmpresa: [10, 13],
  fechaPresentacion: [14, 21],
  numeroEnvio: [22, 23],
  cantidadLotes: [24, 27],
  espacios2: [28, 29],
  importeLotes: [30, 44],
  espacios3: [45, 54],
  tipoAcreditacion: [55, 55],
  espacios4: [56, 188],
  version: [189, 196],
  numeroEmpresaFinal: [197, 200],
} as const satisfies Record<string, Rango>;

const R1 = {
  tipo: [1, 1],
  numeroLote: [2, 5],
  tipoMovimiento: [6, 6],
  concepto: [7, 16],
  cantidadLote: [17, 19],
  importeLote: [20, 34],
  fechaAcreditacion: [35, 42],
  numeroEnvio: [43, 44],
  espacios: [45, 188],
  version: [189, 196],
  numeroEmpresa: [197, 200],
} as const satisfies Record<string, Rango>;

const R2 = {
  tipo: [1, 1],
  numeroLote: [2, 5],
  tipoCuenta: [6, 6],
  numeroCuenta: [7, 16],
  importe: [17, 27],
  comprobante: [28, 34],
  apellidoNombre: [35, 54],
  codigoBanco: [55, 57],
  codigoSucursal: [58, 62],
  tipoDocumento: [63, 65],
  numeroDocumento: [66, 82],
  provinciaDocumento: [83, 84],
  codigoDependencia: [85, 99],
  espacio: [100, 100],
  tipoLiquidacion: [101, 103],
  espacios: [104, 196],
  numeroEmpresa: [197, 200],
} as const satisfies Record<string, Rango>;

type Campos<T extends Record<string, Rango>> = { readonly [K in keyof T]: string };

function cortar<T extends Record<string, Rango>>(linea: string, rangos: T): Campos<T> {
  const salida: Record<string, string> = {};
  for (const [nombre, [desde, hasta]] of Object.entries(rangos)) {
    salida[nombre] = linea.slice(desde - 1, hasta);
  }
  return salida as Campos<T>;
}

export interface ArchivoPatagoniaDecodificado {
  readonly lineas: readonly string[];
  readonly separadorFinal: boolean;
  readonly r0: Campos<typeof R0>;
  readonly lotes: readonly {
    readonly r1: Campos<typeof R1>;
    readonly r2: readonly Campos<typeof R2>[];
  }[];
}

/**
 * Decodifica un archivo con registros separados por CRLF. Falla si un registro no mide 200,
 * si aparece un LF o CR suelto, un byte fuera de ASCII imprimible, BOM, o un orden distinto
 * de `0 (1 2+)+`.
 */
export function decodificarPatagoniaIndependiente(bytes: Uint8Array): ArchivoPatagoniaDecodificado {
  if (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    throw new Error('BOM presente');
  }
  const texto = String.fromCharCode(...bytes);
  const separadorFinal = texto.endsWith('\r\n');
  const cuerpo = separadorFinal ? texto.slice(0, -2) : texto;
  const lineas = cuerpo.split('\r\n');
  for (const linea of lineas) {
    if (linea.length !== 200) throw new Error('registro de longitud distinta de 200');
    if (!/^[\x20-\x7e]+$/.test(linea))
      throw new Error('byte fuera de ASCII imprimible o CR/LF suelto');
  }
  const [primera, ...resto] = lineas;
  if (primera?.startsWith('0') !== true) throw new Error('el archivo no empieza con R0');
  const lotes: { r1: Campos<typeof R1>; r2: Campos<typeof R2>[] }[] = [];
  for (const linea of resto) {
    if (linea.startsWith('1')) {
      lotes.push({ r1: cortar(linea, R1), r2: [] });
    } else if (linea.startsWith('2')) {
      const lote = lotes.at(-1);
      if (lote === undefined) throw new Error('R2 sin R1');
      lote.r2.push(cortar(linea, R2));
    } else {
      throw new Error('tipo de registro inesperado');
    }
  }
  if (lotes.length === 0 || lotes.some((lote) => lote.r2.length === 0)) {
    throw new Error('estructura distinta de 0 (1 2+)+');
  }
  return { lineas, separadorFinal, r0: cortar(primera, R0), lotes };
}

/** Importe con decimales implícitos (13+2 o 9+2) → centavos enteros. */
export function centavosDeCampo(campo: string): bigint {
  if (!/^[0-9]+$/.test(campo)) throw new Error('importe no numérico');
  return BigInt(campo);
}
