// F15-H1 (D-106): núcleo único de bytes. Con las compuertas productivas SIMULADAS abiertas
// solo dentro de este test (vi.mock), `generarPatagonia` y `generarBna` —las fachadas
// productivas— producen exactamente los mismos bytes que la generación técnica para la misma
// corrida y parámetros. Las compuertas reales (`autorizacion.ts`) no se tocan.
// Además: la generación técnica no depende de la compuerta (abierta o cerrada da lo mismo) y
// las rutas sintéticas F8/F14-E siguen exigiendo la compuerta cerrada.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { conciliarCorrida } from '../../src/run/conciliacionCorrida';
import type { EstadoCorrida } from '../../src/run/corrida';
import { generarBna } from '../../src/run/generacionBna';
import { generarPatagonia } from '../../src/run/generacionPatagonia';
import {
  copiaBytesArchivoTecnico,
  FORMATO_FISICO_TECNICO_BNA,
  generarArchivoTecnico,
  type ResultadoGeneracionTecnica,
} from '../../src/run/generacionTecnica';
import { prepararTxtSinteticoCorridaPatagonia } from '../../src/run/txtSinteticoCorridaPatagonia';
import { CONFIGURACION_TECNICA_VISTA_PREVIA_PATAGONIA } from '../../src/run/vistaPreviaPatagonia';
import {
  ESCENARIO_TECNICO_A,
  ESCENARIO_TECNICO_B,
} from '../fixtures/synthetic/escenarioGeneracionTecnica';
import {
  corridaTecnicaLista,
  PARAMETROS_BNA_TECNICOS,
  PARAMETROS_PATAGONIA_TECNICOS,
} from './helpersGeneracionTecnica';
import { corridaAutorizadaLista, PARAMETROS_SINTETICOS } from './helpersTxtSinteticoPatagonia';

vi.mock('../../src/banks/patagonia-b2', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/banks/patagonia-b2')>();
  return { ...actual, produccionPatagoniaHabilitada: vi.fn(() => false) };
});
vi.mock('../../src/banks/bna', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/banks/bna')>();
  return { ...actual, produccionBnaHabilitada: vi.fn(() => false) };
});

const { produccionPatagoniaHabilitada } = await import('../../src/banks/patagonia-b2');
const { produccionBnaHabilitada } = await import('../../src/banks/bna');

afterEach(() => {
  vi.mocked(produccionPatagoniaHabilitada).mockReturnValue(false);
  vi.mocked(produccionBnaHabilitada).mockReturnValue(false);
});

function bytesTecnicos(resultado: ResultadoGeneracionTecnica): Uint8Array {
  if (resultado.estado !== 'GENERADO_TECNICO') throw new Error(resultado.codigo);
  const bytes = copiaBytesArchivoTecnico(resultado);
  if (bytes === null) throw new Error('archivo sin contenido registrado');
  return bytes;
}

async function conciliacion(corrida: EstadoCorrida) {
  const resultado = await conciliarCorrida(corrida);
  if (!resultado.ok) throw new Error(resultado.error);
  return resultado.value;
}

describe.each([
  ['TXT_PATAGONIA_01 (F14-E)', corridaAutorizadaLista],
  ['A (no registrada)', () => corridaTecnicaLista(ESCENARIO_TECNICO_A)],
  ['B (no registrada)', () => corridaTecnicaLista(ESCENARIO_TECNICO_B)],
])('F15-H1 · equivalencia byte a byte · corrida %s', (_nombre, crearCorrida) => {
  it('Patagonia: generarPatagonia (compuerta simulada abierta) = generación técnica', async () => {
    const corrida = await crearCorrida();
    const tecnico = bytesTecnicos(
      await generarArchivoTecnico({
        banco: 'PATAGONIA_B2',
        corrida,
        parametros: PARAMETROS_PATAGONIA_TECNICOS,
      }),
    );
    vi.mocked(produccionPatagoniaHabilitada).mockReturnValue(true);
    const productivo = generarPatagonia({
      perfil: corrida.perfil,
      conciliacion: await conciliacion(corrida),
      parametros: {
        ...CONFIGURACION_TECNICA_VISTA_PREVIA_PATAGONIA,
        ...PARAMETROS_PATAGONIA_TECNICOS,
      },
      seleccionLiquidacionPatagonia: corrida.seleccionLiquidacionPatagonia,
      huellaFinnegans: corrida.huellaFinnegans,
    });
    expect(productivo.estado).toBe('GENERADO');
    if (productivo.estado !== 'GENERADO') return;
    expect(productivo.bytes).toEqual(tecnico);
  });

  it('Nación: generarBna (compuerta simulada abierta) = generación técnica', async () => {
    const corrida = await crearCorrida();
    const tecnico = bytesTecnicos(
      await generarArchivoTecnico({
        banco: 'BNA_GT_HABERES',
        corrida,
        parametros: PARAMETROS_BNA_TECNICOS,
      }),
    );
    vi.mocked(produccionBnaHabilitada).mockReturnValue(true);
    const productivo = generarBna({
      perfil: corrida.perfil,
      conciliacion: await conciliacion(corrida),
      parametros: { ...FORMATO_FISICO_TECNICO_BNA, ...PARAMETROS_BNA_TECNICOS },
      seleccionIdentificadorHaberesBna: corrida.seleccionIdentificadorHaberesBna,
      huellaFinnegans: corrida.huellaFinnegans,
    });
    expect(productivo.estado).toBe('GENERADO');
    if (productivo.estado !== 'GENERADO') return;
    expect(productivo.bytes).toEqual(tecnico);
  });

  it('la generación técnica no depende de la compuerta productiva', async () => {
    const corrida = await crearCorrida();
    const entrada = {
      banco: 'PATAGONIA_B2' as const,
      corrida,
      parametros: PARAMETROS_PATAGONIA_TECNICOS,
    };
    const cerrada = bytesTecnicos(await generarArchivoTecnico(entrada));
    vi.mocked(produccionPatagoniaHabilitada).mockReturnValue(true);
    vi.mocked(produccionBnaHabilitada).mockReturnValue(true);
    const abierta = await generarArchivoTecnico(entrada);
    expect(bytesTecnicos(abierta)).toEqual(cerrada);
    if (abierta.estado === 'GENERADO_TECNICO') {
      // Aun con la compuerta abierta, el archivo técnico nunca se declara productivo.
      expect(abierta.productivo).toBe(false);
      expect(abierta.manifiesto.homologacion.estado).toBe('PENDIENTE_DE_HOMOLOGACION');
    }
  });
});

describe('F15-H1 · compatibilidad F14-E', () => {
  it('con la compuerta abierta la ruta sintética F14-E sigue sin generar bytes', async () => {
    const corrida = await corridaAutorizadaLista();
    vi.mocked(produccionPatagoniaHabilitada).mockReturnValue(true);
    const resultado = await prepararTxtSinteticoCorridaPatagonia(corrida, PARAMETROS_SINTETICOS);
    expect(resultado).toMatchObject({
      estado: 'RECHAZADO',
      codigo: 'COMPUERTA_PRODUCTIVA_ABIERTA',
    });
  });
});
