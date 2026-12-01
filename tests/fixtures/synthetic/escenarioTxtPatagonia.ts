// D-104 (F14-E): escenario sintético AUTORIZADO para el circuito completo Excel → TXT
// Patagonia B.2. Todo es ficticio y se genera en ejecución (D-042): identidades, CUIL,
// cuentas, documentos, importes, CUIT y CBU de la empresa. Este módulo no importa `src/`
// (salvo tipos) para que `scripts/make-synthetic-fixtures.ts` pueda escribir los archivos.
//
// Las huellas SHA-256 de los dos XLSX y del perfil canónico están registradas en
// `src/run/escenariosSinteticosAutorizados.ts`. Cambiar CUALQUIER dato de este módulo cambia
// esas huellas y el test de determinismo falla: no se corrige el registro sin una decisión
// documentada.
//
// Nombres: todos representables en 20 posiciones tras la normalización aprobada (PAT-9/P-14).
// PAT-9 sigue pendiente; este escenario no aplica abreviaciones ni nombres alternativos.
import { BANCO_NACION, BANCO_PATAGONIA } from './finnegansLike.ts';
import { createRandom, randomInt, syntheticCbu, syntheticCuenta } from './identities.ts';
import {
  filaFinnegans,
  finnegansXlsx,
  maestroXlsx,
  personas,
  registroBna,
  registroPatagonia,
  type FilaFinnegans,
  type RegistroMaestro,
} from './escenarios.ts';

/** Identificador del escenario; debe coincidir con el registro de `src/run`. */
export const ID_ESCENARIO_TXT_PATAGONIA = 'TXT_PATAGONIA_01' as const;

/** Nombres sugeridos de los archivos que escribe `npm run fixtures:synthetic`. */
export const ARCHIVOS_ESCENARIO_TXT_PATAGONIA = Object.freeze({
  finnegans: 'PRUEBA_SINTETICA_PATAGONIA_TXT_PATAGONIA_01_finnegans.xlsx',
  maestro: 'PRUEBA_SINTETICA_PATAGONIA_TXT_PATAGONIA_01_maestro.xlsx',
  perfil: 'PRUEBA_SINTETICA_PATAGONIA_TXT_PATAGONIA_01_configuracion.json',
});

const SEMILLA = 20261201;

/** Cantidad de filas por banco: separación visible entre destinos. */
const CANTIDAD_PATAGONIA = 7;
const CANTIDAD_NACION = 3;

// Nombres cortos y ficticios (≤ 20 posiciones como «APELLIDO NOMBRE»); incluyen tildes para
// ejercitar la normalización aprobada, nunca nombres largos.
const APELLIDOS = ['Prueba', 'Ejemplo', 'Ficticio', 'Muestra', 'Ensayo', 'Simulado'] as const;
const NOMBRES = ['Ana', 'Tomás', 'Inés', 'Luis', 'Zoe', 'Bruno', 'Clara', 'Darío'] as const;

const DESCRIPCION_AGRARIO = 'NOVIEMBRE Agrario';
const DESCRIPCION_COMERCIO = 'NOVIEMBRE Comercio';

/** Descripciones Patagonia del escenario, en el orden en que la UI las presenta. */
export const DESCRIPCIONES_PATAGONIA_TXT = Object.freeze([
  DESCRIPCION_AGRARIO,
  DESCRIPCION_COMERCIO,
] as const);

export interface EscenarioTxtPatagonia {
  readonly filas: readonly FilaFinnegans[];
  readonly registros: readonly RegistroMaestro[];
  /** Netos Patagonia en centavos enteros, en el orden de las filas. */
  readonly netosPatagoniaCentavos: readonly bigint[];
}

/** Importe en centavos enteros → texto decimal con punto (como lo exporta Finnegans). */
function textoImporte(centavos: bigint): string {
  const enteros = centavos / 100n;
  const decimales = centavos % 100n;
  return `${enteros.toString()}.${decimales.toString().padStart(2, '0')}`;
}

/**
 * Filas y registros del escenario autorizado: 7 Patagonia (dos descripciones) y 3 Nación,
 * sin bancos vacíos, netos positivos con centavos y coherentes con sus componentes.
 */
export function escenarioTxtPatagonia(): EscenarioTxtPatagonia {
  const random = createRandom(SEMILLA);
  const base = personas(CANTIDAD_PATAGONIA + CANTIDAD_NACION, SEMILLA);
  const filas: FilaFinnegans[] = [];
  const registros: RegistroMaestro[] = [];
  const netosPatagoniaCentavos: bigint[] = [];

  base.forEach((persona, indice) => {
    const apellido = APELLIDOS[indice % APELLIDOS.length] ?? 'Prueba';
    const nombre = NOMBRES[indice % NOMBRES.length] ?? 'Ana';
    const identidad = { ...persona, apellido, nombre };
    const esPatagonia = indice < CANTIDAD_PATAGONIA;

    // Todo en centavos enteros: neto = remunerativo + no remunerativo − descuento.
    const remunerativo = BigInt(randomInt(random, 30_000_000, 150_000_000));
    const noRemunerativo = BigInt(randomInt(random, 0, 8_000_000));
    const descuento = BigInt(randomInt(random, 5_000_000, 25_000_000));
    const neto = remunerativo + noRemunerativo - descuento;

    filas.push(
      filaFinnegans(identidad, {
        Banco: esPatagonia ? BANCO_PATAGONIA : BANCO_NACION,
        Remunerativo: textoImporte(remunerativo),
        'No remunerativo': textoImporte(noRemunerativo),
        Descuento: textoImporte(descuento),
        Contribucion: textoImporte(BigInt(randomInt(random, 5_000_000, 30_000_000))),
        Neto: textoImporte(neto),
        Descripcion: esPatagonia && indice >= 4 ? DESCRIPCION_COMERCIO : DESCRIPCION_AGRARIO,
        Centrodecosto: `Centro de prueba ${String((indice % 3) + 1)}`,
      }),
    );
    const registro = esPatagonia
      ? registroPatagonia(identidad, random)
      : registroBna(identidad, random);
    registros.push({ ...registro, APELLIDO_NOMBRE_REF: `${apellido}, ${nombre}` });
    if (esPatagonia) netosPatagoniaCentavos.push(neto);
  });

  return { filas, registros, netosPatagoniaCentavos };
}

/** XLSX Finnegans del escenario autorizado (bytes deterministas). */
export function finnegansTxtPatagoniaXlsx(): Uint8Array {
  return finnegansXlsx(escenarioTxtPatagonia().filas);
}

/** XLSX maestro del escenario autorizado (bytes deterministas, sin ediciones). */
export function maestroTxtPatagoniaXlsx(): Uint8Array {
  return maestroXlsx(escenarioTxtPatagonia().registros);
}

// Catálogo de bancos del perfil, igual al `CATALOGO_BANCOS` vigente. Se escribe acá para no
// importar `src/` desde el script de fixtures; un test verifica la igualdad exacta.
const CATALOGO_BANCOS_PERFIL = [
  {
    textoFinnegans: 'BANCO DE LA NACION ARGENTINA',
    destino: 'BNA_GT_HABERES',
    entidadEsperada: '011',
    fuente: 'D-012; entidad: BNA p.11 ("Entidad: 011 Banco Nación")',
  },
  {
    textoFinnegans: 'BANCO PATAGONIA S.A.',
    destino: 'PATAGONIA_B2',
    entidadEsperada: '034',
    fuente: 'D-012; entidad: PAT-DR p.8 (código de banco fijo 034)',
  },
] as const;

/**
 * Configuración de empresa v3 del escenario, como texto JSON importable desde la UI. CUIT y
 * CBU se arman por partes en ejecución (D-042); son estructuralmente válidos y ficticios.
 */
export function perfilTxtPatagoniaJson(): string {
  const random = createRandom(SEMILLA + 1);
  const cuit = ['30', '71000002', '9'].join('-');
  const cbuEmpresa = syntheticCbu('011', '0001', syntheticCuenta(random));
  const documento = {
    schemaVersion: '3',
    cuitEmpresa: cuit,
    nombreEmpresa: 'EMPRESA SINTETICA TXT PATAGONIA',
    catalogoBancos: CATALOGO_BANCOS_PERFIL,
    bna: { cbuEmpresa, codigoConvenio: '4455', moneda: '0' },
    patagonia: { numeroEmpresa: '1234' },
    mapeosLiquidacion: [],
  };
  return `${JSON.stringify(documento, null, 2)}\n`;
}
