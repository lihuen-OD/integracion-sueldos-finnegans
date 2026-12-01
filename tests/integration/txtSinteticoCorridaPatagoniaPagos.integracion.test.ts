// Hallazgo Codex P2 (F14-E), defensa en profundidad: aunque filas, maestro y perfil sean los
// autorizados, la lista EXACTA de pagos que recibe el serializador se compara con la registrada
// inmediatamente antes de generar. Este test intercepta solo la salida de la aptitud (vi.mock)
// para simular pagos alterados con la misma cantidad y la misma suma.
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PagoPatagonia } from '../../src/banks/patagonia-b2';
import { prepararTxtSinteticoCorridaPatagonia } from '../../src/run/txtSinteticoCorridaPatagonia';
import { corridaAutorizadaLista, PARAMETROS_SINTETICOS } from './helpersTxtSinteticoPatagonia';

const control = vi.hoisted(() => ({
  alterar: null as null | ((pagos: readonly PagoPatagonia[]) => readonly PagoPatagonia[]),
}));

vi.mock('../../src/run/generacionPatagonia', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/run/generacionPatagonia')>();
  return {
    ...actual,
    evaluarAptitudTecnicaPatagonia: (
      ...args: Parameters<typeof actual.evaluarAptitudTecnicaPatagonia>
    ) => {
      const resultado = actual.evaluarAptitudTecnicaPatagonia(...args);
      const alterar = control.alterar;
      return resultado.estado === 'APTO_TECNICAMENTE' && alterar !== null
        ? { ...resultado, pagos: alterar(resultado.pagos) }
        : resultado;
    },
  };
});

afterEach(() => {
  control.alterar = null;
});

function intercambiarImportes(pagos: readonly PagoPatagonia[]): readonly PagoPatagonia[] {
  const [primero, segundo, ...resto] = pagos;
  if (primero === undefined || segundo === undefined) throw new Error('faltan pagos');
  return [{ ...primero, neto: segundo.neto }, { ...segundo, neto: primero.neto }, ...resto];
}

describe('D-104 · pagos serializados ligados al escenario autorizado', () => {
  it('sin alteración, la ruta genera (control del propio test)', async () => {
    const resultado = await prepararTxtSinteticoCorridaPatagonia(
      await corridaAutorizadaLista(),
      PARAMETROS_SINTETICOS,
    );
    expect(resultado.estado).toBe('PREPARADO');
  });

  it('pagos con importes intercambiados (misma cantidad y suma) no generan bytes', async () => {
    control.alterar = intercambiarImportes;
    const resultado = await prepararTxtSinteticoCorridaPatagonia(
      await corridaAutorizadaLista(),
      PARAMETROS_SINTETICOS,
    );
    expect(resultado).toMatchObject({
      estado: 'RECHAZADO',
      codigo: 'CONTENIDO_NO_AUTORIZADO',
      detalle: 'PAGOS_PATAGONIA',
    });
    expect('bytes' in resultado).toBe(false);
  });

  it('un pago con otra cuenta no genera bytes', async () => {
    control.alterar = (pagos) =>
      pagos.map((pago, i) => (i === 0 ? { ...pago, numeroCuenta: '0000000001' } : pago));
    const resultado = await prepararTxtSinteticoCorridaPatagonia(
      await corridaAutorizadaLista(),
      PARAMETROS_SINTETICOS,
    );
    expect(resultado).toMatchObject({ estado: 'RECHAZADO', codigo: 'CONTENIDO_NO_AUTORIZADO' });
  });
});
