// D-104 (F14-E): lista CERRADA de escenarios sintéticos autorizados para generar un TXT
// Patagonia B.2 desde una corrida importada. Es la única puerta por la que la fachada
// `txtSinteticoCorridaPatagonia.ts` acepta producir bytes desde Excel cargados por el
// operador: la corrida debe coincidir, por huellas SHA-256 y por agregados, con un escenario
// de esta lista. Una nómina real nunca coincide (otra huella), y cualquier cambio en un
// archivo sintético (aunque sea un importe) también lo excluye.
//
// No es una compuerta productiva ni la reemplaza: `produccionPatagoniaHabilitada()` sigue en
// `false` y la fachada exige que siga cerrada. Agregar o cambiar una entrada requiere una
// decisión documentada (D-104) y revisión; el test de determinismo regenera los archivos del
// escenario y compara cada valor registrado.
//
// Solo contiene huellas, conteos e importes agregados de datos ficticios: ningún CUIL, CBU,
// cuenta, nombre ni importe individual.
//
// La huella del ARCHIVO no alcanza: la corrida guarda el texto de la huella junto a la lectura y
// la fachada no puede releer los bytes. Por eso también se registran huellas canónicas del
// CONTENIDO completo (cada fila Finnegans con todos sus campos y la lista exacta de pagos que
// se serializa): cualquier cambio de identidad, legajo, banco, descripción o importe —aunque
// conserve cantidades y sumas— produce otra huella.
import { calcularHuella } from '../import/huella';

export interface EscenarioSinteticoAutorizadoPatagonia {
  /** Identificador estable; aparece en el nombre del archivo descargado y en el manifiesto. */
  readonly id: string;
  /** SHA-256 de los bytes del XLSX Finnegans sintético (`FileFingerprint`). */
  readonly huellaArchivoFinnegans: string;
  /** `huellaCanonica` de la `LecturaFinnegans` completa (filas, campos, hallazgos). */
  readonly huellaContenidoFinnegans: string;
  /** SHA-256 de los bytes del XLSX maestro sintético (`FileFingerprint`). */
  readonly huellaArchivoMaestro: string;
  /** `MasterRevisionFingerprint` de la revisión 0 (contenido lógico del maestro importado). */
  readonly huellaRevisionMaestro: string;
  /** SHA-256 de `serializarPerfilV3(perfil)` del perfil sintético del escenario. */
  readonly huellaPerfil: string;
  /** Filas de la liquidación Finnegans (todos los bancos). */
  readonly filasFinnegans: number;
  /** Pagos Patagonia esperados en el TXT. */
  readonly pagosPatagonia: number;
  /** Suma de los netos Patagonia, en centavos enteros. */
  readonly importeTotalPatagoniaCentavos: bigint;
  /** `huellaCanonica` de los `PagoPatagonia` exactos que recibe el serializador. */
  readonly huellaPagosPatagonia: string;
}

export const ESCENARIOS_SINTETICOS_AUTORIZADOS_PATAGONIA: readonly EscenarioSinteticoAutorizadoPatagonia[] =
  Object.freeze([
    Object.freeze({
      id: 'TXT_PATAGONIA_01',
      huellaArchivoFinnegans: '94fa2ecc3af62ca79adfb1cb3419325d1c25a1c17487322328bf7aa121700204',
      huellaContenidoFinnegans: '06c1ce16c5ea8301ede547cf836d6be74e35ba562eef6868d3dadb64c84dab83',
      huellaArchivoMaestro: 'd4537cf4859c428eae88fca278ac118e3580a78d6414ec5e4d1c1df7371603cd',
      huellaRevisionMaestro: '9f01f0aeb4930f7eb6446a521a36767bdf4773c628a814d1408fd7b2c5a28c4a',
      huellaPerfil: '1481a0fe624fe88a1a86d5e1f60191c1a683392193d379943659a17dc12638a0',
      filasFinnegans: 10,
      pagosPatagonia: 7,
      importeTotalPatagoniaCentavos: 467413995n,
      huellaPagosPatagonia: '3a3279d548b51fa7a7fa94f088ff9e5305b98ee169e8269758276ad0b8b37b37',
    }),
  ]);

/** Escenario cuyo XLSX Finnegans tiene exactamente esta huella; `null` si no hay ninguno. */
export function escenarioSinteticoPorHuellaFinnegans(
  huella: string | null,
): EscenarioSinteticoAutorizadoPatagonia | null {
  if (huella === null) return null;
  return (
    ESCENARIOS_SINTETICOS_AUTORIZADOS_PATAGONIA.find(
      (escenario) => escenario.huellaArchivoFinnegans === huella,
    ) ?? null
  );
}

function comparar(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/**
 * Forma canónica determinista: claves ordenadas, `bigint` etiquetado, `undefined` omitido.
 * No depende del orden de inserción de las propiedades.
 */
function canonico(valor: unknown): unknown {
  if (typeof valor === 'bigint') return { $bigint: valor.toString() };
  if (Array.isArray(valor)) return valor.map(canonico);
  if (valor !== null && typeof valor === 'object') {
    const salida: Record<string, unknown> = {};
    const registro = valor as Record<string, unknown>;
    for (const clave of Object.keys(registro).sort(comparar)) {
      const campo = registro[clave];
      if (campo !== undefined) salida[clave] = canonico(campo);
    }
    return salida;
  }
  return valor;
}

/** SHA-256 de la forma canónica de un valor (lectura, pagos…). */
export async function huellaCanonica(valor: unknown): Promise<string> {
  return calcularHuella(new TextEncoder().encode(JSON.stringify(canonico(valor))));
}
