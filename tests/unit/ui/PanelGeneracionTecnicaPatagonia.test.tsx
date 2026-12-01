// @vitest-environment jsdom
// F15-H2 · panel de generación técnica Patagonia con el núcleo REAL de H1 (generación,
// instantánea, autorización y entrega). Solo se intercalan «puertas» antes de las llamadas
// asíncronas para cambiar corrida, perfil o parámetros, cancelar o desmontar MIENTRAS la
// operación está pendiente, y se captura la descarga del navegador. Datos sintéticos.
import { act, cleanup, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderConHistorial } from './arnesEntregasTecnicas';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Hallazgo } from '../../../src/domain/incidencias';
import { calcularHuella } from '../../../src/import/huella';
import { conPerfil, type EstadoCorrida } from '../../../src/run/corrida';
import type { ControlVigenciaDescarga } from '../../../src/run/generacionTecnica';
import type { ParametrosEnvioCapturadosPatagonia } from '../../../src/run/parametrosEnvioPatagonia';
import { ESCENARIO_TECNICO_A } from '../../fixtures/synthetic/escenarioGeneracionTecnica';
import {
  corridaTecnicaLista,
  PARAMETROS_PATAGONIA_TECNICOS,
} from '../../integration/helpersGeneracionTecnica';

const mocks = vi.hoisted(() => ({
  downloadBlob: vi.fn(),
  puertaGenerar: null as Promise<void> | null,
  puertaAutorizar: null as Promise<void> | null,
  controles: [] as unknown[],
}));

vi.mock('../../../src/export/download', async (importOriginal) => {
  const original = await importOriginal<typeof import('../../../src/export/download')>();
  return { ...original, downloadBlob: mocks.downloadBlob };
});

vi.mock('../../../src/ui/orquestacion', async (importOriginal) => {
  const original = await importOriginal<typeof import('../../../src/ui/orquestacion')>();
  return {
    ...original,
    generarArchivoTecnico: async (...args: Parameters<typeof original.generarArchivoTecnico>) => {
      if (mocks.puertaGenerar !== null) await mocks.puertaGenerar;
      return original.generarArchivoTecnico(...args);
    },
    autorizarDescargaTecnica: async (
      ...args: Parameters<typeof original.autorizarDescargaTecnica>
    ) => {
      mocks.controles.push(args[1]);
      if (mocks.puertaAutorizar !== null) await mocks.puertaAutorizar;
      return original.autorizarDescargaTecnica(...args);
    },
  };
});

import { PanelGeneracionTecnicaPatagonia } from '../../../src/ui/PanelGeneracionTecnicaPatagonia';

// Identificador con forma de CUIL armado en ejecución (sintético, D-042).
const IDENTIFICADOR_SINTETICO = ['20', '31415926', '5'].join('');

let CORRIDA: EstadoCorrida;

beforeAll(async () => {
  CORRIDA = await corridaTecnicaLista(ESCENARIO_TECNICO_A);
});

function puerta() {
  let abrir: () => void = () => undefined;
  const promesa = new Promise<void>((resolve) => {
    abrir = resolve;
  });
  return { promesa, abrir };
}

function leerBlob(blob: Blob): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    const lector = new FileReader();
    lector.onload = () => {
      resolve(new Uint8Array(lector.result as ArrayBuffer));
    };
    lector.onerror = () => {
      reject(new Error('no se pudo leer el blob'));
    };
    lector.readAsArrayBuffer(blob);
  });
}

function parametros(
  cambios: Partial<ParametrosEnvioCapturadosPatagonia> = {},
): ParametrosEnvioCapturadosPatagonia {
  return { ...PARAMETROS_PATAGONIA_TECNICOS, ...cambios };
}

function conPerfilModificado(corrida: EstadoCorrida): EstadoCorrida {
  const perfil = corrida.perfil;
  if (perfil?.schemaVersion !== '3') throw new Error('perfil v3 esperado');
  return conPerfil(corrida, { ...perfil, nombreEmpresa: 'OTRA EMPRESA SINTETICA' });
}

function conHallazgoBloqueante(corrida: EstadoCorrida): EstadoCorrida {
  const maestro = corrida.maestro;
  if (maestro === null) throw new Error('maestro esperado');
  const hallazgo: Hallazgo = {
    codigo: 'VERSION_MAESTRO_NO_SOPORTADA',
    nivel: 'BLOQUEANTE',
    objetivo: 'GLOBAL',
    refs: [],
    detalle: 'Hallazgo global sintético.',
  };
  return { ...corrida, maestro: { ...maestro, hallazgos: [...maestro.hallazgos, hallazgo] } };
}

beforeEach(() => {
  mocks.puertaGenerar = null;
  mocks.puertaAutorizar = null;
  mocks.controles.length = 0;
});

afterEach(() => {
  cleanup();
  mocks.downloadBlob.mockReset();
});

async function prepararResumen(estado: EstadoCorrida, valores = parametros()) {
  const usuario = userEvent.setup();
  const vista = renderConHistorial(
    <PanelGeneracionTecnicaPatagonia estado={estado} parametros={valores} />,
  );
  await usuario.click(screen.getByTestId('preparar-tecnico-patagonia'));
  expect(await screen.findByTestId('resumen-tecnico-patagonia')).toBeVisible();
  return { usuario, vista, valores };
}

async function confirmarYDescargar(usuario: ReturnType<typeof userEvent.setup>) {
  await usuario.click(screen.getByTestId('confirmar-revision-tecnico-patagonia'));
  await usuario.click(screen.getByTestId('descargar-tecnico-patagonia'));
}

describe('PanelGeneracionTecnicaPatagonia · flujo normal', () => {
  it('Excel no registrados: prepara, exige confirmación, descarga el TXT una vez y el manifiesto con un clic separado', async () => {
    const { usuario, vista } = await prepararResumen(CORRIDA);
    const nombre = screen.getByTestId('tecnico-patagonia-nombre').textContent;
    expect(nombre).toMatch(/^PRUEBA_TECNICA_NO_HOMOLOGADA_PATAGONIA_B2_[0-9A-F]{12}\.TXT$/);
    expect(screen.getByTestId('tecnico-patagonia-etiqueta')).toHaveTextContent(
      'PENDIENTE DE HOMOLOGACION',
    );
    expect(screen.getByTestId('tecnico-patagonia-pagos')).toHaveTextContent('5 pagos');
    const shaResumen = screen.getByTestId('tecnico-patagonia-sha256').textContent;
    // Sin la confirmación explícita, la descarga no está habilitada.
    expect(screen.getByTestId('descargar-tecnico-patagonia')).toBeDisabled();

    // R2 #4 P2: una única descarga programática por clic (el TXT).
    await confirmarYDescargar(usuario);
    await waitFor(() => {
      expect(mocks.downloadBlob).toHaveBeenCalledTimes(1);
    });
    const [txt, nombreTxt] = mocks.downloadBlob.mock.calls[0] as [Blob, string];
    expect(nombreTxt).toBe(nombre);
    expect(screen.getByTestId('diagnostico-tecnico-patagonia')).toHaveTextContent(
      'Se solicitó al navegador la descarga',
    );
    // Descarga única: el resumen preparado se retira y no hay otra descarga del TXT.
    expect(screen.queryByTestId('resumen-tecnico-patagonia')).toBeNull();
    expect(screen.queryByTestId('descargar-tecnico-patagonia')).toBeNull();
    expect(screen.getByTestId('entrega-tecnica-1-sha256')).toHaveTextContent(shaResumen);

    // El manifiesto se recupera con un clic explícito, aunque cambien los parámetros, y es el
    // mismo Blob de la entrega (repetible, sin regenerar la corrida).
    vista.rerender(
      <PanelGeneracionTecnicaPatagonia
        estado={CORRIDA}
        parametros={parametros({ numeroEnvio: '09' })}
      />,
    );
    await usuario.click(screen.getByTestId('descargar-manifiesto-1'));
    await usuario.click(screen.getByTestId('descargar-manifiesto-1'));
    expect(mocks.downloadBlob).toHaveBeenCalledTimes(3);
    const [manifiestoBlob, nombreManifiesto] = mocks.downloadBlob.mock.calls[1] as [Blob, string];
    expect(mocks.downloadBlob.mock.calls[2]?.[0]).toBe(manifiestoBlob);
    expect(nombreManifiesto).toBe(`${nombre.replace(/\.TXT$/, '')}.MANIFIESTO.json`);

    const bytes = await leerBlob(txt);
    const manifiesto = JSON.parse(new TextDecoder().decode(await leerBlob(manifiestoBlob))) as {
      sha256: string;
      cantidadBytes: number;
      nombreArchivo: string;
      productivo: boolean;
      aptoParaPresentacionBancaria: boolean;
    };
    expect(bytes.byteLength).toBe(manifiesto.cantidadBytes);
    expect(await calcularHuella(bytes)).toBe(manifiesto.sha256);
    expect(manifiesto.sha256).toBe(shaResumen);
    expect(manifiesto).toMatchObject({
      nombreArchivo: nombre,
      productivo: false,
      aptoParaPresentacionBancaria: false,
    });

    await usuario.click(screen.getByTestId('descartar-entrega-1'));
    expect(screen.queryByTestId('entrega-tecnica-1')).toBeNull();
    expect(mocks.downloadBlob).toHaveBeenCalledTimes(3);
  });

  it('el control de vigencia lee la entrada y la revisión vigentes y se aborta al desmontar', async () => {
    const espera = puerta();
    mocks.puertaAutorizar = espera.promesa;
    const { usuario, vista } = await prepararResumen(CORRIDA);
    await confirmarYDescargar(usuario);
    await waitFor(() => {
      expect(mocks.controles).toHaveLength(1);
    });
    const control = mocks.controles[0] as ControlVigenciaDescarga;
    expect(control.entradaActual().corrida).toBe(CORRIDA);
    expect(control.revisionActual()).toBe(control.revisionEsperada);
    const nuevos = parametros({ numeroEnvio: '02' });
    vista.rerender(<PanelGeneracionTecnicaPatagonia estado={CORRIDA} parametros={nuevos} />);
    expect(control.entradaActual().parametros).toBe(nuevos);
    expect(control.revisionActual()).not.toBe(control.revisionEsperada);
    vista.unmount();
    expect(control.senal.aborted).toBe(true);
    await act(async () => {
      espera.abrir();
      await Promise.resolve();
    });
    expect(mocks.downloadBlob).not.toHaveBeenCalled();
  });
});

describe('PanelGeneracionTecnicaPatagonia · errores bloqueantes', () => {
  it('corrida con un error bloqueante: no genera y lo informa', async () => {
    const usuario = userEvent.setup();
    renderConHistorial(
      <PanelGeneracionTecnicaPatagonia
        estado={conHallazgoBloqueante(CORRIDA)}
        parametros={parametros()}
      />,
    );
    await usuario.click(screen.getByTestId('preparar-tecnico-patagonia'));
    expect(await screen.findByTestId('diagnostico-tecnico-patagonia')).toHaveTextContent(
      'errores bloqueantes',
    );
    expect(screen.queryByTestId('resumen-tecnico-patagonia')).toBeNull();
    expect(mocks.downloadBlob).not.toHaveBeenCalled();
  });

  it('parámetros inválidos: no genera', async () => {
    const usuario = userEvent.setup();
    renderConHistorial(
      <PanelGeneracionTecnicaPatagonia
        estado={CORRIDA}
        parametros={parametros({ fechaAcreditacion: '' })}
      />,
    );
    await usuario.click(screen.getByTestId('preparar-tecnico-patagonia'));
    expect(await screen.findByTestId('diagnostico-tecnico-patagonia')).toHaveTextContent(
      'parámetros de envío',
    );
    expect(screen.queryByTestId('resumen-tecnico-patagonia')).toBeNull();
  });
});

describe('PanelGeneracionTecnicaPatagonia · vigencia durante operaciones asíncronas', () => {
  it('los parámetros cambian durante la preparación: el resultado viejo no se muestra', async () => {
    const espera = puerta();
    mocks.puertaGenerar = espera.promesa;
    const usuario = userEvent.setup();
    const vista = renderConHistorial(
      <PanelGeneracionTecnicaPatagonia estado={CORRIDA} parametros={parametros()} />,
    );
    await usuario.click(screen.getByTestId('preparar-tecnico-patagonia'));
    vista.rerender(
      <PanelGeneracionTecnicaPatagonia
        estado={CORRIDA}
        parametros={parametros({ concepto: 'HAB0127' })}
      />,
    );
    // El botón se libera de inmediato para los insumos nuevos.
    expect(screen.getByTestId('preparar-tecnico-patagonia')).toBeEnabled();
    await act(async () => {
      espera.abrir();
      await new Promise((resolve) => setTimeout(resolve, 50));
    });
    expect(screen.queryByTestId('resumen-tecnico-patagonia')).toBeNull();
  });

  it.each<[string, (estado: EstadoCorrida) => [EstadoCorrida, ParametrosEnvioCapturadosPatagonia]]>(
    [
      ['parámetros', (estado) => [estado, parametros({ numeroEnvio: '02' })]],
      ['texto libre (concepto)', (estado) => [estado, parametros({ concepto: 'HAB0127' })]],
      ['corrida', (estado) => [{ ...estado }, parametros()]],
      ['perfil', (estado) => [conPerfilModificado(estado), parametros()]],
      ['hallazgos del maestro', (estado) => [conHallazgoBloqueante(estado), parametros()]],
    ],
  )('cambio de %s durante la autorización: no descarga', async (_caso, cambiar) => {
    const espera = puerta();
    mocks.puertaAutorizar = espera.promesa;
    const { usuario, vista } = await prepararResumen(CORRIDA);
    await confirmarYDescargar(usuario);
    await waitFor(() => {
      expect(mocks.controles).toHaveLength(1);
    });
    const [estado, valores] = cambiar(CORRIDA);
    vista.rerender(<PanelGeneracionTecnicaPatagonia estado={estado} parametros={valores} />);
    expect(screen.queryByTestId('resumen-tecnico-patagonia')).toBeNull();
    await act(async () => {
      espera.abrir();
      await new Promise((resolve) => setTimeout(resolve, 50));
    });
    expect(mocks.downloadBlob).not.toHaveBeenCalled();
    expect(screen.queryByTestId('resumen-tecnico-patagonia')).toBeNull();
  });

  it('desmontaje durante la autorización: no descarga', async () => {
    const espera = puerta();
    mocks.puertaAutorizar = espera.promesa;
    const { usuario, vista } = await prepararResumen(CORRIDA);
    await confirmarYDescargar(usuario);
    await waitFor(() => {
      expect(mocks.controles).toHaveLength(1);
    });
    vista.unmount();
    await act(async () => {
      espera.abrir();
      await new Promise((resolve) => setTimeout(resolve, 50));
    });
    expect(mocks.downloadBlob).not.toHaveBeenCalled();
  });

  it('cancelación durante la autorización: no descarga e informa', async () => {
    const espera = puerta();
    mocks.puertaAutorizar = espera.promesa;
    const { usuario } = await prepararResumen(CORRIDA);
    await confirmarYDescargar(usuario);
    await waitFor(() => {
      expect(mocks.controles).toHaveLength(1);
    });
    const control = mocks.controles[0] as ControlVigenciaDescarga;
    await usuario.click(screen.getByTestId('cancelar-tecnico-patagonia'));
    expect(control.senal.aborted).toBe(true);
    await act(async () => {
      espera.abrir();
      await new Promise((resolve) => setTimeout(resolve, 50));
    });
    expect(mocks.downloadBlob).not.toHaveBeenCalled();
    expect(screen.getByTestId('diagnostico-tecnico-patagonia')).toHaveTextContent('cancelada');
  });

  it('un cambio de parámetros después de preparar retira el resumen y exige preparar de nuevo', async () => {
    const { vista } = await prepararResumen(CORRIDA);
    vista.rerender(
      <PanelGeneracionTecnicaPatagonia
        estado={CORRIDA}
        parametros={parametros({ numeroEnvio: '03' })}
      />,
    );
    expect(screen.queryByTestId('resumen-tecnico-patagonia')).toBeNull();
    expect(mocks.downloadBlob).not.toHaveBeenCalled();
  });
});

describe('PanelGeneracionTecnicaPatagonia · fallas asíncronas (R2 #4 P2)', () => {
  it('una falla de Web Crypto al preparar libera el panel, informa sin detalles y permite reintentar', async () => {
    const digest = vi
      .spyOn(globalThis.crypto.subtle, 'digest')
      .mockRejectedValueOnce(new Error(`falla simulada con dato ${IDENTIFICADOR_SINTETICO}`));
    const usuario = userEvent.setup();
    renderConHistorial(
      <PanelGeneracionTecnicaPatagonia estado={CORRIDA} parametros={parametros()} />,
    );
    await usuario.click(screen.getByTestId('preparar-tecnico-patagonia'));
    const aviso = await screen.findByTestId('diagnostico-tecnico-patagonia');
    expect(aviso).toHaveTextContent('error interno');
    expect(aviso).not.toHaveTextContent(IDENTIFICADOR_SINTETICO);
    expect(screen.queryByTestId('tecnico-patagonia-ocupado')).toBeNull();
    expect(screen.getByTestId('preparar-tecnico-patagonia')).toBeEnabled();
    expect(digest).toHaveBeenCalled();

    // Reintento manual: prepara normalmente.
    await usuario.click(screen.getByTestId('preparar-tecnico-patagonia'));
    expect(await screen.findByTestId('resumen-tecnico-patagonia')).toBeVisible();
    expect(mocks.downloadBlob).not.toHaveBeenCalled();
  });

  it('una falla durante la autorización libera la interfaz y el reintento descarga una sola vez', async () => {
    const { usuario } = await prepararResumen(CORRIDA);
    vi.spyOn(globalThis.crypto.subtle, 'digest').mockRejectedValueOnce(new Error('falla'));
    await confirmarYDescargar(usuario);
    expect(await screen.findByTestId('diagnostico-tecnico-patagonia')).toHaveTextContent(
      'error interno',
    );
    expect(mocks.downloadBlob).not.toHaveBeenCalled();
    expect(screen.queryByTestId('tecnico-patagonia-ocupado')).toBeNull();
    // Nada se entregó: la misma preparación sigue disponible y el reintento es explícito.
    expect(screen.getByTestId('descargar-tecnico-patagonia')).toBeEnabled();
    await usuario.click(screen.getByTestId('descargar-tecnico-patagonia'));
    await waitFor(() => {
      expect(mocks.downloadBlob).toHaveBeenCalledTimes(1);
    });
    expect(screen.queryByTestId('descargar-tecnico-patagonia')).toBeNull();
  });

  it('una preparación obsoleta que falla no modifica el estado vigente', async () => {
    let fallar: () => void = () => undefined;
    mocks.puertaGenerar = new Promise<void>((_resolve, reject) => {
      fallar = () => {
        reject(new Error('falla tardía'));
      };
    });
    const usuario = userEvent.setup();
    const vista = renderConHistorial(
      <PanelGeneracionTecnicaPatagonia estado={CORRIDA} parametros={parametros()} />,
    );
    await usuario.click(screen.getByTestId('preparar-tecnico-patagonia'));
    vista.rerender(
      <PanelGeneracionTecnicaPatagonia
        estado={CORRIDA}
        parametros={parametros({ numeroEnvio: '04' })}
      />,
    );
    await act(async () => {
      fallar();
      await new Promise((resolve) => setTimeout(resolve, 50));
    });
    expect(screen.queryByTestId('diagnostico-tecnico-patagonia')).toBeNull();
    expect(screen.queryByTestId('resumen-tecnico-patagonia')).toBeNull();
    expect(screen.getByTestId('preparar-tecnico-patagonia')).toBeEnabled();
  });

  it('una autorización obsoleta que falla no modifica el estado vigente', async () => {
    let fallar: () => void = () => undefined;
    mocks.puertaAutorizar = new Promise<void>((_resolve, reject) => {
      fallar = () => {
        reject(new Error('falla tardía'));
      };
    });
    const { usuario, vista } = await prepararResumen(CORRIDA);
    await confirmarYDescargar(usuario);
    await waitFor(() => {
      expect(mocks.controles).toHaveLength(1);
    });
    const nuevos = parametros({ numeroEnvio: '05' });
    vista.rerender(<PanelGeneracionTecnicaPatagonia estado={CORRIDA} parametros={nuevos} />);
    await act(async () => {
      fallar();
      await new Promise((resolve) => setTimeout(resolve, 50));
    });
    expect(screen.queryByTestId('diagnostico-tecnico-patagonia')).toBeNull();
    expect(mocks.downloadBlob).not.toHaveBeenCalled();
    expect(screen.getByTestId('preparar-tecnico-patagonia')).toBeEnabled();
  });

  it('si el navegador falla al iniciar la descarga, no se reintenta solo y exige preparar de nuevo', async () => {
    mocks.downloadBlob.mockImplementationOnce(() => {
      throw new Error('descarga bloqueada');
    });
    const { usuario } = await prepararResumen(CORRIDA);
    await confirmarYDescargar(usuario);
    expect(await screen.findByTestId('diagnostico-tecnico-patagonia')).toHaveTextContent(
      'No se pudo confirmar que el navegador iniciara la descarga',
    );
    expect(mocks.downloadBlob).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('resumen-tecnico-patagonia')).toBeNull();
    expect(screen.queryByTestId('entrega-tecnica-1')).toBeNull();
    expect(screen.queryByTestId('tecnico-patagonia-ocupado')).toBeNull();
  });
});
