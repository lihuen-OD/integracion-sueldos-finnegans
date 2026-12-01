// @vitest-environment jsdom
// Hallazgos Codex P2/P3 (F14-E): ciclo preparación → confirmación → descarga del TXT de prueba.
// La fachada se simula con promesas controladas para cambiar la corrida, los parámetros o
// desmontar el panel MIENTRAS la operación asíncrona está pendiente. Ninguna descarga debe
// completarse con una confirmación caducada, y el manifiesto debe seguir disponible tras
// descargar el TXT sin reactivar esa descarga.
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { nuevaCorrida, type EstadoCorrida } from '../../../src/run/corrida';
import type { ParametrosEnvioCapturadosPatagonia } from '../../../src/run/parametrosEnvioPatagonia';
import type {
  ResultadoTxtSinteticoCorridaPatagonia,
  TxtSinteticoCorridaPatagoniaPreparado,
} from '../../../src/run/txtSinteticoCorridaPatagonia';

const mocks = vi.hoisted(() => ({
  downloadBytes: vi.fn(),
  preparar: vi.fn(),
  escenario: vi.fn(),
}));

vi.mock('../../../src/export/download', async (importOriginal) => {
  const original = await importOriginal<typeof import('../../../src/export/download')>();
  return { ...original, downloadBytes: mocks.downloadBytes };
});

vi.mock('../../../src/ui/orquestacion', async (importOriginal) => {
  const original = await importOriginal<typeof import('../../../src/ui/orquestacion')>();
  return {
    ...original,
    prepararTxtSinteticoCorridaPatagonia: mocks.preparar,
    escenarioAutorizadoDeCorrida: mocks.escenario,
  };
});

import { PanelTxtSinteticoCorridaPatagonia } from '../../../src/ui/PanelTxtSinteticoCorridaPatagonia';

const PARAMETROS: ParametrosEnvioCapturadosPatagonia = {
  fechaPresentacion: '20261201',
  fechaAcreditacion: '20261204',
  numeroEnvio: '01',
  concepto: 'HAB1126',
};

const NOMBRE = 'PRUEBA_SINTETICA_PATAGONIA_TXT_PATAGONIA_01.TXT';
const SHA = 'a'.repeat(64);

function preparado(): TxtSinteticoCorridaPatagoniaPreparado {
  return {
    estado: 'PREPARADO',
    nombreArchivo: NOMBRE,
    bytes: new Uint8Array([48, 49, 50, 13, 10]),
    productivo: false,
    homologado: false,
    manifiesto: {
      etiqueta: 'PRUEBA SINTETICA · NO PRODUCTIVA · NO HOMOLOGADA · NO ENVIAR AL BANCO',
      banco: 'PATAGONIA_B2',
      escenario: 'TXT_PATAGONIA_01',
      nombreArchivo: NOMBRE,
      origen: {
        huellaArchivoFinnegans: 'f',
        huellaArchivoMaestro: 'm',
        huellaRevisionMaestro: 'r',
        huellaPerfil: 'p',
      },
      parametros: { ...PARAMETROS },
      formato: {
        longitudRegistro: 200,
        codificacion: 'ASCII',
        bom: false,
        separador: 'CRLF',
        separadorFinal: true,
        estadoPat14: 'INTERPRETACION_PENDIENTE',
      },
      registros: { total: 9, r0: 1, r1: 1, r2: 7 },
      cantidadLotes: 1,
      cantidadPagos: 7,
      importeTotalCentavos: '467413995',
      importesPorLoteCentavos: ['467413995'],
      cantidadBytes: 5,
      sha256: SHA,
      productivo: false,
      homologado: false,
    },
  };
}

function diferida() {
  let resolver: (valor: ResultadoTxtSinteticoCorridaPatagonia) => void = () => undefined;
  const promesa = new Promise<ResultadoTxtSinteticoCorridaPatagonia>((resolve) => {
    resolver = resolve;
  });
  return { promesa, resolver };
}

function corrida(): EstadoCorrida {
  return nuevaCorrida();
}

beforeEach(() => {
  mocks.escenario.mockResolvedValue({ id: 'TXT_PATAGONIA_01' });
  mocks.preparar.mockImplementation(() => Promise.resolve(preparado()));
});

afterEach(() => {
  cleanup();
  mocks.downloadBytes.mockReset();
  mocks.preparar.mockReset();
  mocks.escenario.mockReset();
});

async function prepararManifiesto(estado: EstadoCorrida, parametros = PARAMETROS) {
  const usuario = userEvent.setup();
  const vista = render(
    <PanelTxtSinteticoCorridaPatagonia estado={estado} parametros={parametros} />,
  );
  await usuario.click(await screen.findByTestId('preparar-txt-corrida'));
  expect(await screen.findByTestId('manifiesto-txt-corrida')).toBeVisible();
  return { usuario, vista };
}

describe('PanelTxtSinteticoCorridaPatagonia · confirmación y descarga', () => {
  it('flujo normal: descarga el TXT y el manifiesto sigue disponible sin reactivar el TXT (P3)', async () => {
    const estado = corrida();
    const { usuario } = await prepararManifiesto(estado);

    await usuario.click(screen.getByTestId('confirmar-txt-corrida'));
    await waitFor(() => {
      expect(mocks.downloadBytes).toHaveBeenCalledTimes(1);
    });
    expect(mocks.downloadBytes.mock.calls[0]?.[1]).toBe(NOMBRE);
    expect(screen.getByTestId('manifiesto-txt-corrida')).toBeVisible();
    expect(screen.queryByTestId('confirmar-txt-corrida')).not.toBeInTheDocument();

    await usuario.click(screen.getByTestId('descargar-manifiesto-txt-corrida'));
    expect(mocks.downloadBytes).toHaveBeenCalledTimes(2);
    const [bytes, nombre] = mocks.downloadBytes.mock.calls[1] as [Uint8Array, string];
    expect(nombre).toBe('PRUEBA_SINTETICA_PATAGONIA_TXT_PATAGONIA_01_MANIFIESTO.json');
    expect((JSON.parse(new TextDecoder().decode(bytes)) as { sha256: string }).sha256).toBe(SHA);
    // Solo una descarga de TXT en todo el ciclo.
    expect(mocks.downloadBytes.mock.calls.filter((llamada) => llamada[1] === NOMBRE)).toHaveLength(
      1,
    );
  });

  it('la corrida cambia durante la confirmación: la descarga pendiente caduca (P2)', async () => {
    const estado = corrida();
    const { vista } = await prepararManifiesto(estado);
    const pendiente = diferida();
    mocks.preparar.mockImplementationOnce(() => pendiente.promesa);

    await userEvent.setup().click(screen.getByTestId('confirmar-txt-corrida'));
    vista.rerender(
      <PanelTxtSinteticoCorridaPatagonia estado={corrida()} parametros={PARAMETROS} />,
    );
    await act(async () => {
      pendiente.resolver(preparado());
      await pendiente.promesa;
    });

    expect(mocks.downloadBytes).not.toHaveBeenCalled();
    expect(screen.queryByTestId('manifiesto-txt-corrida')).not.toBeInTheDocument();
  });

  it('los parámetros cambian durante la confirmación: la descarga pendiente caduca (P2)', async () => {
    const estado = corrida();
    const { vista } = await prepararManifiesto(estado);
    const pendiente = diferida();
    mocks.preparar.mockImplementationOnce(() => pendiente.promesa);

    await userEvent.setup().click(screen.getByTestId('confirmar-txt-corrida'));
    vista.rerender(
      <PanelTxtSinteticoCorridaPatagonia
        estado={estado}
        parametros={{ ...PARAMETROS, concepto: 'HAB1127' }}
      />,
    );
    await act(async () => {
      pendiente.resolver(preparado());
      await pendiente.promesa;
    });

    expect(mocks.downloadBytes).not.toHaveBeenCalled();
  });

  it('el panel se desmonta durante la confirmación: no hay descarga (P2)', async () => {
    const { vista } = await prepararManifiesto(corrida());
    const pendiente = diferida();
    mocks.preparar.mockImplementationOnce(() => pendiente.promesa);

    await userEvent.setup().click(screen.getByTestId('confirmar-txt-corrida'));
    vista.unmount();
    await act(async () => {
      pendiente.resolver(preparado());
      await pendiente.promesa;
    });

    expect(mocks.downloadBytes).not.toHaveBeenCalled();
  });

  it('la corrida cambia durante la preparación: el resultado viejo no se muestra ni descarga', async () => {
    const pendiente = diferida();
    mocks.preparar.mockImplementationOnce(() => pendiente.promesa);
    const vista = render(
      <PanelTxtSinteticoCorridaPatagonia estado={corrida()} parametros={PARAMETROS} />,
    );
    await userEvent.setup().click(await screen.findByTestId('preparar-txt-corrida'));
    vista.rerender(
      <PanelTxtSinteticoCorridaPatagonia estado={corrida()} parametros={PARAMETROS} />,
    );
    await act(async () => {
      pendiente.resolver(preparado());
      await pendiente.promesa;
    });

    expect(screen.queryByTestId('manifiesto-txt-corrida')).not.toBeInTheDocument();
    expect(mocks.downloadBytes).not.toHaveBeenCalled();
  });

  it('tras descargar el TXT, otra corrida retira también el manifiesto anterior', async () => {
    const estado = corrida();
    const { usuario, vista } = await prepararManifiesto(estado);
    await usuario.click(screen.getByTestId('confirmar-txt-corrida'));
    await waitFor(() => {
      expect(mocks.downloadBytes).toHaveBeenCalledTimes(1);
    });

    vista.rerender(
      <PanelTxtSinteticoCorridaPatagonia estado={corrida()} parametros={PARAMETROS} />,
    );
    expect(screen.queryByTestId('manifiesto-txt-corrida')).not.toBeInTheDocument();
    expect(screen.queryByTestId('descargar-manifiesto-txt-corrida')).not.toBeInTheDocument();
    expect(mocks.downloadBytes).toHaveBeenCalledTimes(1);
  });

  it('si la recomposición da otros bytes, no descarga', async () => {
    const { usuario } = await prepararManifiesto(corrida());
    mocks.preparar.mockImplementationOnce(() =>
      Promise.resolve({ ...preparado(), bytes: new Uint8Array([57]) }),
    );
    await usuario.click(screen.getByTestId('confirmar-txt-corrida'));
    expect(await screen.findByTestId('diagnostico-txt-corrida')).toHaveTextContent(
      'La integridad cambió',
    );
    expect(mocks.downloadBytes).not.toHaveBeenCalled();
  });
});

// Hallazgo Codex P2 (tercera revisión R2): una operación caducada no debe dejar el panel
// bloqueado ni interferir con la operación siguiente.
describe('PanelTxtSinteticoCorridaPatagonia · ciclo de vida de operaciones (P2)', () => {
  it('los parámetros cambian durante la confirmación: «Preparar TXT» se libera y la nueva preparación descarga sus propios bytes', async () => {
    const estado = corrida();
    const { usuario, vista } = await prepararManifiesto(estado);
    const pendiente = diferida();
    mocks.preparar.mockImplementationOnce(() => pendiente.promesa);

    await usuario.click(screen.getByTestId('confirmar-txt-corrida'));
    expect(screen.getByTestId('preparar-txt-corrida')).toBeDisabled();
    const nuevos = { ...PARAMETROS, concepto: 'HAB1127' };
    vista.rerender(<PanelTxtSinteticoCorridaPatagonia estado={estado} parametros={nuevos} />);
    // La operación anterior queda invalidada de inmediato, sin esperar a que termine.
    expect(screen.getByTestId('preparar-txt-corrida')).toBeEnabled();

    await act(async () => {
      pendiente.resolver(preparado());
      await pendiente.promesa;
    });
    expect(screen.getByTestId('preparar-txt-corrida')).toBeEnabled();
    expect(mocks.downloadBytes).not.toHaveBeenCalled();

    await usuario.click(screen.getByTestId('preparar-txt-corrida'));
    expect(await screen.findByTestId('manifiesto-txt-corrida')).toBeVisible();
    await usuario.click(screen.getByTestId('confirmar-txt-corrida'));
    await waitFor(() => {
      expect(mocks.downloadBytes).toHaveBeenCalledTimes(1);
    });
    expect(mocks.preparar).toHaveBeenLastCalledWith(estado, nuevos);
  });

  it('la corrida cambia durante la preparación: se libera el botón y la operación vieja no desbloquea ni sobrescribe la nueva', async () => {
    const vieja = diferida();
    const nueva = diferida();
    mocks.preparar.mockImplementationOnce(() => vieja.promesa);
    const usuario = userEvent.setup();
    const vista = render(
      <PanelTxtSinteticoCorridaPatagonia estado={corrida()} parametros={PARAMETROS} />,
    );
    await usuario.click(await screen.findByTestId('preparar-txt-corrida'));
    expect(screen.getByTestId('preparar-txt-corrida')).toBeDisabled();

    const estadoNuevo = corrida();
    vista.rerender(
      <PanelTxtSinteticoCorridaPatagonia estado={estadoNuevo} parametros={PARAMETROS} />,
    );
    const preparar = await screen.findByTestId('preparar-txt-corrida');
    expect(preparar).toBeEnabled();

    mocks.preparar.mockImplementationOnce(() => nueva.promesa);
    await usuario.click(preparar);
    expect(screen.getByTestId('preparar-txt-corrida')).toBeDisabled();

    // La operación vieja termina con un resultado distinto: no libera ni reemplaza a la nueva.
    await act(async () => {
      vieja.resolver({ ...preparado(), nombreArchivo: 'VIEJO.TXT' });
      await vieja.promesa;
    });
    expect(screen.getByTestId('preparar-txt-corrida')).toBeDisabled();
    expect(screen.queryByTestId('manifiesto-txt-corrida')).not.toBeInTheDocument();

    await act(async () => {
      nueva.resolver(preparado());
      await nueva.promesa;
    });
    expect(screen.getByTestId('preparar-txt-corrida')).toBeEnabled();
    expect(screen.getByTestId('txt-corrida-nombre')).toHaveTextContent(NOMBRE);
    expect(mocks.downloadBytes).not.toHaveBeenCalled();
  });

  it('el panel se desmonta durante la preparación: la operación pendiente caduca sin efectos', async () => {
    const pendiente = diferida();
    mocks.preparar.mockImplementationOnce(() => pendiente.promesa);
    const vista = render(
      <PanelTxtSinteticoCorridaPatagonia estado={corrida()} parametros={PARAMETROS} />,
    );
    await userEvent.setup().click(await screen.findByTestId('preparar-txt-corrida'));
    vista.unmount();
    await act(async () => {
      pendiente.resolver(preparado());
      await pendiente.promesa;
    });
    expect(mocks.downloadBytes).not.toHaveBeenCalled();
  });
});

// Hallazgo Codex P3: una descarga ya solicitada al navegador no puede cancelarse
// retroactivamente; el manifiesto conservado solo se puede cerrar.
describe('PanelTxtSinteticoCorridaPatagonia · cancelar vs. cerrar (P3)', () => {
  it('antes de confirmar, «Cancelar» descarta la preparación sin crear archivos', async () => {
    const { usuario } = await prepararManifiesto(corrida());
    expect(screen.queryByTestId('cerrar-manifiesto-txt-corrida')).not.toBeInTheDocument();
    await usuario.click(screen.getByTestId('cancelar-txt-corrida'));
    expect(screen.queryByTestId('manifiesto-txt-corrida')).not.toBeInTheDocument();
    expect(screen.getByTestId('diagnostico-txt-corrida')).toHaveTextContent(
      'No se creó ningún archivo',
    );
    expect(mocks.downloadBytes).not.toHaveBeenCalled();
  });

  it('después de solicitar la descarga no se ofrece cancelar: solo cerrar el manifiesto', async () => {
    const { usuario } = await prepararManifiesto(corrida());
    await usuario.click(screen.getByTestId('confirmar-txt-corrida'));
    await waitFor(() => {
      expect(mocks.downloadBytes).toHaveBeenCalledTimes(1);
    });

    expect(screen.queryByTestId('cancelar-txt-corrida')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /cancelar/i })).not.toBeInTheDocument();
    expect(screen.getByTestId('descargar-manifiesto-txt-corrida')).toBeEnabled();

    await usuario.click(screen.getByTestId('cerrar-manifiesto-txt-corrida'));
    expect(screen.queryByTestId('manifiesto-txt-corrida')).not.toBeInTheDocument();
    const diagnostico = screen.getByTestId('diagnostico-txt-corrida');
    expect(diagnostico).not.toHaveTextContent(/no se cre[oó]/i);
    expect(diagnostico).not.toHaveTextContent(/cancelad/i);
    expect(diagnostico).toHaveTextContent('ya fue solicitada al navegador');
    expect(mocks.downloadBytes).toHaveBeenCalledTimes(1);
  });
});
