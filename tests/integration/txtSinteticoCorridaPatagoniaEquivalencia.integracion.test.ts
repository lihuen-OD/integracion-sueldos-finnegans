// D-104 (F14-E): núcleo único. Con la compuerta productiva SIMULADA abierta solo dentro de
// este test (vi.mock), `generarPatagonia` —la fachada productiva, sin modificar— produce
// sobre la misma corrida importada exactamente los mismos bytes que la ruta sintética.
// Además, con la compuerta abierta la ruta sintética se niega a generar. La compuerta real
// (`autorizacion.ts`) no se toca: sigue devolviendo `false`.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CONFIGURACION_TECNICA_VISTA_PREVIA_PATAGONIA } from '../../src/run/vistaPreviaPatagonia';
import { generarPatagonia } from '../../src/run/generacionPatagonia';
import { prepararTxtSinteticoCorridaPatagonia } from '../../src/run/txtSinteticoCorridaPatagonia';
import { conciliarCorrida } from '../../src/ui/orquestacion';
import { corridaAutorizadaLista, PARAMETROS_SINTETICOS } from './helpersTxtSinteticoPatagonia';

vi.mock('../../src/banks/patagonia-b2', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/banks/patagonia-b2')>();
  return { ...actual, produccionPatagoniaHabilitada: vi.fn(() => false) };
});

const { produccionPatagoniaHabilitada } = await import('../../src/banks/patagonia-b2');

afterEach(() => {
  vi.mocked(produccionPatagoniaHabilitada).mockReturnValue(false);
});

describe('D-104 · equivalencia con la fachada productiva', () => {
  it('generarPatagonia (compuerta simulada abierta) = TXT sintético de la corrida, byte a byte', async () => {
    const estado = await corridaAutorizadaLista();
    const sintetico = await prepararTxtSinteticoCorridaPatagonia(estado, PARAMETROS_SINTETICOS);
    if (sintetico.estado !== 'PREPARADO') throw new Error(sintetico.codigo);

    vi.mocked(produccionPatagoniaHabilitada).mockReturnValue(true);
    const conciliacion = await conciliarCorrida(estado);
    if (!conciliacion.ok) throw new Error(conciliacion.error);
    const productivo = generarPatagonia({
      perfil: estado.perfil,
      conciliacion: conciliacion.value,
      parametros: { ...CONFIGURACION_TECNICA_VISTA_PREVIA_PATAGONIA, ...PARAMETROS_SINTETICOS },
      seleccionLiquidacionPatagonia: estado.seleccionLiquidacionPatagonia,
      huellaFinnegans: estado.huellaFinnegans,
    });

    expect(productivo.estado).toBe('GENERADO');
    if (productivo.estado !== 'GENERADO') return;
    expect(productivo.bytes).toEqual(sintetico.bytes);
    expect(productivo.totales.totalImporte.toString()).toBe(
      sintetico.manifiesto.importeTotalCentavos,
    );
  });

  it('con la compuerta abierta, la ruta sintética no genera bytes', async () => {
    const estado = await corridaAutorizadaLista();
    vi.mocked(produccionPatagoniaHabilitada).mockReturnValue(true);
    const resultado = await prepararTxtSinteticoCorridaPatagonia(estado, PARAMETROS_SINTETICOS);
    expect(resultado).toMatchObject({
      estado: 'RECHAZADO',
      codigo: 'COMPUERTA_PRODUCTIVA_ABIERTA',
    });
    expect('bytes' in resultado).toBe(false);
  });
});
