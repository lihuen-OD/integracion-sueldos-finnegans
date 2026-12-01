// F15-H1 (D-106 punto 6): escenarios sintéticos PARAMETRIZABLES para la generación técnica
// general. Todo es ficticio y se genera en ejecución (D-042): identidades, CUIL, cuentas,
// documentos, importes, CUIT y CBU. A diferencia de `TXT_PATAGONIA_01` (D-104), estos
// escenarios NO están registrados en ninguna lista de huellas: sirven para probar que la
// generación técnica acepta corridas válidas distintas de los escenarios cerrados.
//
// Nombres cortos (≤ 20 posiciones como «APELLIDO NOMBRE») para no depender de PAT-9.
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
import { perfilTxtPatagoniaJson } from './escenarioTxtPatagonia.ts';

export interface OpcionesEscenarioTecnico {
  readonly semilla: number;
  readonly patagonia: number;
  readonly nacion: number;
  /** Descripciones Patagonia; se asignan en rotación a las filas Patagonia. */
  readonly descripcionesPatagonia: readonly string[];
  /** Descripciones Nación; se asignan en rotación a las filas Nación. */
  readonly descripcionesNacion: readonly string[];
  /** Número de EMPRESA Patagonia del perfil (ficticio). */
  readonly numeroEmpresa: string;
  /** Convenio BNA del perfil (ficticio; 4 u 8 dígitos según BNA-5). */
  readonly codigoConvenio: string;
}

export const ESCENARIO_TECNICO_A: OpcionesEscenarioTecnico = Object.freeze({
  semilla: 20261202,
  patagonia: 5,
  nacion: 4,
  descripcionesPatagonia: Object.freeze(['DICIEMBRE Comercio', 'SAC Comercio']),
  descripcionesNacion: Object.freeze(['DICIEMBRE Comercio']),
  numeroEmpresa: '5678',
  codigoConvenio: '12345678',
});

export const ESCENARIO_TECNICO_B: OpcionesEscenarioTecnico = Object.freeze({
  semilla: 20261203,
  patagonia: 12,
  nacion: 2,
  descripcionesPatagonia: Object.freeze(['ENERO Agrario']),
  descripcionesNacion: Object.freeze(['ENERO Agrario', 'ENERO Varios']),
  numeroEmpresa: '0042',
  codigoConvenio: '7788',
});

const APELLIDOS = ['Prueba', 'Ejemplo', 'Ficticio', 'Muestra', 'Ensayo', 'Simulado'] as const;
const NOMBRES = ['Ana', 'Tomás', 'Inés', 'Luis', 'Zoe', 'Bruno', 'Clara', 'Darío'] as const;

function textoImporte(centavos: bigint): string {
  const enteros = centavos / 100n;
  const decimales = centavos % 100n;
  return `${enteros.toString()}.${decimales.toString().padStart(2, '0')}`;
}

export interface EscenarioTecnico {
  readonly filas: readonly FilaFinnegans[];
  readonly registros: readonly RegistroMaestro[];
}

/** Filas Finnegans y registros del maestro: primero Patagonia, después Nación. */
export function escenarioTecnico(opciones: OpcionesEscenarioTecnico): EscenarioTecnico {
  const random = createRandom(opciones.semilla);
  const base = personas(opciones.patagonia + opciones.nacion, opciones.semilla);
  const filas: FilaFinnegans[] = [];
  const registros: RegistroMaestro[] = [];

  base.forEach((persona, indice) => {
    const apellido = APELLIDOS[(indice + opciones.semilla) % APELLIDOS.length] ?? 'Prueba';
    const nombre = NOMBRES[indice % NOMBRES.length] ?? 'Ana';
    const identidad = { ...persona, apellido, nombre };
    const esPatagonia = indice < opciones.patagonia;
    const indiceBanco = esPatagonia ? indice : indice - opciones.patagonia;
    const descripciones = esPatagonia
      ? opciones.descripcionesPatagonia
      : opciones.descripcionesNacion;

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
        Descripcion: descripciones[indiceBanco % descripciones.length] ?? '',
        Centrodecosto: `Centro de prueba ${String((indice % 3) + 1)}`,
      }),
    );
    const registro = esPatagonia
      ? registroPatagonia(identidad, random)
      : registroBna(identidad, random);
    registros.push({ ...registro, APELLIDO_NOMBRE_REF: `${apellido}, ${nombre}` });
  });

  return { filas, registros };
}

export interface ArchivosEscenarioTecnico {
  readonly finnegans: Uint8Array;
  readonly maestro: Uint8Array;
  readonly perfil: string;
}

/** XLSX Finnegans, XLSX maestro y configuración v3 del escenario (todo ficticio). */
export function archivosEscenarioTecnico(
  opciones: OpcionesEscenarioTecnico,
): ArchivosEscenarioTecnico {
  const { filas, registros } = escenarioTecnico(opciones);
  // Mismo catálogo y forma que el perfil de F14-E; cambian empresa, convenio y CBU.
  const perfil = JSON.parse(perfilTxtPatagoniaJson()) as Record<string, unknown> & {
    bna: Record<string, unknown>;
    patagonia: Record<string, unknown>;
  };
  const random = createRandom(opciones.semilla + 7);
  const documento = {
    ...perfil,
    nombreEmpresa: 'EMPRESA SINTETICA GENERACION TECNICA',
    bna: {
      ...perfil.bna,
      cbuEmpresa: syntheticCbu('011', '0002', syntheticCuenta(random)),
      codigoConvenio: opciones.codigoConvenio,
    },
    patagonia: { ...perfil.patagonia, numeroEmpresa: opciones.numeroEmpresa },
  };
  return {
    finnegans: finnegansXlsx(filas),
    maestro: maestroXlsx(registros),
    perfil: `${JSON.stringify(documento, null, 2)}\n`,
  };
}
