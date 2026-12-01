// @vitest-environment jsdom
// F15-H2 · panel de generación técnica Patagonia con el núcleo REAL de H1 (generación,
// instantánea, autorización y entrega). Solo se intercalan «puertas» antes de las llamadas
// asíncronas para cambiar corrida, perfil o parámetros, cancelar o desmontar MIENTRAS la
// operación está pendiente, y se captura la descarga del navegador. Datos sintéticos.
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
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
  const vista = render(<PanelGeneracionTecnicaPatagonia estado={estado} parametros={valores} />);
  await usuario.click(screen.getByTestId('preparar-tecnico-patagonia'));
  expect(await screen.findByTestId('resumen-tecnico-patagonia')).toBeVisible();
  return { usuario, vista, valores };
}

async function confirmarYDescargar(usuario: ReturnType<typeof userEvent.setup>) {
  await usuario.click(screen.getByTestId('confirmar-revision-tecnico-patagonia'));
  await usuario.click(screen.getByTestId('descargar-tecnico-patagonia'));
}

describe('PanelGeneracionTecnicaPatagonia · flujo normal', () => {
  it('Excel no registrados: prepara, exige confirmación y descarga TXT + manifiesto una sola vez', async () => {
    const { usuario } = await prepararResumen(CORRIDA);
    const nombre = screen.getByTestId('tecnico-patagonia-nombre').textContent;
    expect(nombre).toMatch(/^PRUEBA_TECNICA_NO_HOMOLOGADA_PATAGONIA_B2_[0-9A-F]{12}\.TXT$/);
    expect(screen.getByTestId('tecnico-patagonia-etiqueta')).toHaveTextContent(
      'PENDIENTE DE HOMOLOGACION',
    );
    expect(screen.getByTestId('tecnico-patagonia-pagos')).toHaveTextContent('5 pagos');
    // Sin la confirmación explícita, la descarga no está habilitada.
    expect(screen.getByTestId('descargar-tecnico-patagonia')).toBeDisabled();

    await confirmarYDescargar(usuario);
    await waitFor(() => {
      expect(mocks.downloadBlob).toHaveBeenCalledTimes(2);
    });
    const [txt, nombreTxt] = mocks.downloadBlob.mock.calls[0] as [Blob, string];
    const [manifiestoBlob, nombreManifiesto] = mocks.downloadBlob.mock.calls[1] as [Blob, string];
    expect(nombreTxt).toBe(nombre);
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
    expect(screen.getByTestId('tecnico-patagonia-sha256')).toHaveTextContent(manifiesto.sha256);
    expect(manifiesto).toMatchObject({
      nombreArchivo: nombre,
      productivo: false,
      aptoParaPresentacionBancaria: false,
    });

    // Descarga única: no se ofrece otra descarga del mismo archivo.
    expect(screen.queryByTestId('descargar-tecnico-patagonia')).toBeNull();
    expect(screen.getByTestId('diagnostico-tecnico-patagonia')).toHaveTextContent(
      'Descarga técnica iniciada',
    );
    await usuario.click(screen.getByTestId('cerrar-tecnico-patagonia'));
    expect(screen.queryByTestId('resumen-tecnico-patagonia')).toBeNull();
    expect(mocks.downloadBlob).toHaveBeenCalledTimes(2);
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
    render(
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
    render(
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
    const vista = render(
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
