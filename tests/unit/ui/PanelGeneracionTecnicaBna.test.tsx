// @vitest-environment jsdom
// F15-H3 · panel de generación técnica Banco Nación GT200 con el núcleo REAL de H1
// (generación, instantánea, autorización y entrega). Igual que en H2, solo se intercalan
// «puertas» antes de las llamadas asíncronas para cambiar corrida, perfil o parámetros,
// cancelar o desmontar MIENTRAS la operación está pendiente, y se captura la descarga del
// navegador. Los bytes se validan con un decodificador independiente (docs/04 §2.2) contra las
// filas de origen. Datos sintéticos generados en ejecución (D-042).
import { act, cleanup, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderConHistorial } from './arnesEntregasTecnicas';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Hallazgo } from '../../../src/domain/incidencias';
import { calcularHuella } from '../../../src/import/huella';
import { conPerfil, type EstadoCorrida } from '../../../src/run/corrida';
import type {
  ControlVigenciaDescarga,
  ParametrosTecnicosBna,
  RechazoGeneracionTecnica,
} from '../../../src/run/generacionTecnica';
import {
  ESCENARIO_TECNICO_A,
  escenarioTecnico,
} from '../../fixtures/synthetic/escenarioGeneracionTecnica';
import { textoDeCelda } from '../../fixtures/synthetic/escenarios';
import {
  centavosBna,
  decodificarBnaIndependiente,
} from '../../integration/decodificadorBnaIndependiente';
import {
  conSeleccionPatagonia,
  corridaTecnicaImportada,
  corridaTecnicaLista,
  PARAMETROS_BNA_TECNICOS,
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

import { detalleRechazoTecnico } from '../../../src/ui/PanelGeneracionTecnica';
import { PanelGeneracionTecnicaBna } from '../../../src/ui/PanelGeneracionTecnicaBna';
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

function parametros(cambios: Partial<ParametrosTecnicosBna> = {}): ParametrosTecnicosBna {
  return { ...PARAMETROS_BNA_TECNICOS, ...cambios };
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

/** Cuenta, importe e identificación esperados de cada fila Nación del escenario A. */
function esperadoNacion(): string[] {
  const { filas, registros } = escenarioTecnico(ESCENARIO_TECNICO_A);
  const desde = ESCENARIO_TECNICO_A.patagonia;
  return filas.slice(desde).map((fila, indice) => {
    const centavos = BigInt(textoDeCelda(fila.Neto).replace('.', ''));
    const cbu = textoDeCelda(registros[desde + indice]?.CBU);
    return `${cbu}|${centavos.toString()}|${textoDeCelda(fila.Cuil).replace(/[^0-9]/g, '')}`;
  });
}

beforeEach(() => {
  mocks.puertaGenerar = null;
  mocks.puertaAutorizar = null;
  mocks.controles.length = 0;
});

afterEach(() => {
  cleanup();
  mocks.downloadBlob.mockReset();
  vi.restoreAllMocks();
});

async function prepararResumen(estado: EstadoCorrida, valores = parametros()) {
  const usuario = userEvent.setup();
  const vista = renderConHistorial(
    <PanelGeneracionTecnicaBna estado={estado} parametros={valores} />,
  );
  await usuario.click(screen.getByTestId('preparar-tecnico-nacion'));
  expect(await screen.findByTestId('resumen-tecnico-nacion')).toBeVisible();
  return { usuario, vista, valores };
}

async function confirmarYDescargar(usuario: ReturnType<typeof userEvent.setup>) {
  await usuario.click(screen.getByTestId('confirmar-revision-tecnico-nacion'));
  await usuario.click(screen.getByTestId('descargar-tecnico-nacion'));
}

describe('PanelGeneracionTecnicaBna · flujo normal', () => {
  it('Excel no registrados: prepara, exige confirmación, descarga el TXT una vez y el manifiesto con un clic separado', async () => {
    const { usuario, vista } = await prepararResumen(CORRIDA);
    const nombre = screen.getByTestId('tecnico-nacion-nombre').textContent;
    expect(nombre).toMatch(/^PRUEBA_TECNICA_NO_HOMOLOGADA_BNA_GT200_[0-9A-F]{12}\.TXT$/);
    expect(screen.getByTestId('tecnico-nacion-etiqueta')).toHaveTextContent(
      'PENDIENTE DE HOMOLOGACION',
    );
    expect(screen.getByTestId('tecnico-nacion-destino')).toHaveTextContent('Banco Nación');
    expect(screen.getByTestId('tecnico-nacion-pagos')).toHaveTextContent('4 pagos');
    expect(screen.getByTestId('tecnico-nacion-registros')).toHaveTextContent(
      '6 (R1 1 · R2 4 · R3 1)',
    );
    expect(screen.getByTestId('tecnico-nacion-formato')).toHaveTextContent('BNA-9');
    expect(screen.getByTestId('tecnico-nacion-parametros')).toHaveTextContent(
      'Compensación 20261203',
    );
    // Los campos libres no se muestran en el resumen del manifiesto.
    expect(screen.getByTestId('resumen-tecnico-nacion')).not.toHaveTextContent(
      PARAMETROS_BNA_TECNICOS.infoCriterioEmpresa,
    );
    const shaResumen = screen.getByTestId('tecnico-nacion-sha256').textContent;
    expect(screen.getByTestId('descargar-tecnico-nacion')).toBeDisabled();

    await confirmarYDescargar(usuario);
    await waitFor(() => {
      expect(mocks.downloadBlob).toHaveBeenCalledTimes(1);
    });
    const [txt, nombreTxt] = mocks.downloadBlob.mock.calls[0] as [Blob, string];
    expect(nombreTxt).toBe(nombre);
    expect(screen.getByTestId('diagnostico-tecnico-nacion')).toHaveTextContent(
      'Se solicitó al navegador la descarga',
    );
    expect(screen.queryByTestId('resumen-tecnico-nacion')).toBeNull();
    expect(screen.queryByTestId('descargar-tecnico-nacion')).toBeNull();
    expect(screen.getByTestId('entrega-tecnica-1-sha256')).toHaveTextContent(shaResumen);

    // Manifiesto: clic explícito, repetible, mismo Blob aun tras cambiar parámetros.
    vista.rerender(
      <PanelGeneracionTecnicaBna estado={CORRIDA} parametros={parametros({ numeroEnvio: '2' })} />,
    );
    await usuario.click(screen.getByTestId('descargar-manifiesto-1'));
    await usuario.click(screen.getByTestId('descargar-manifiesto-1'));
    expect(mocks.downloadBlob).toHaveBeenCalledTimes(3);
    const [manifiestoBlob, nombreManifiesto] = mocks.downloadBlob.mock.calls[1] as [Blob, string];
    expect(mocks.downloadBlob.mock.calls[2]?.[0]).toBe(manifiestoBlob);
    expect(nombreManifiesto).toBe(`${nombre.replace(/\.TXT$/, '')}.MANIFIESTO.json`);

    const bytes = await leerBlob(txt);
    const textoManifiesto = new TextDecoder().decode(await leerBlob(manifiestoBlob));
    const manifiesto = JSON.parse(textoManifiesto) as {
      sha256: string;
      cantidadBytes: number;
      nombreArchivo: string;
      cantidadPagos: number;
      importeTotalCentavos: string;
      productivo: boolean;
      aptoParaPresentacionBancaria: boolean;
      homologacion: { estado: string };
    };
    expect(bytes.byteLength).toBe(manifiesto.cantidadBytes);
    expect(await calcularHuella(bytes)).toBe(manifiesto.sha256);
    expect(manifiesto.sha256).toBe(shaResumen);
    expect(manifiesto).toMatchObject({
      nombreArchivo: nombre,
      cantidadPagos: ESCENARIO_TECNICO_A.nacion,
      productivo: false,
      aptoParaPresentacionBancaria: false,
      homologacion: { estado: 'PENDIENTE_DE_HOMOLOGACION' },
    });
    // Privacidad: los campos libres no salen en el manifiesto.
    expect(textoManifiesto).not.toContain(PARAMETROS_BNA_TECNICOS.infoCriterioEmpresa);
    expect(textoManifiesto).not.toContain(PARAMETROS_BNA_TECNICOS.referenciaUnivoca);

    // Correspondencia independiente: cada R2 lleva la cuenta, el importe y el CUIL de su fila.
    const archivo = decodificarBnaIndependiente(bytes);
    const obtenido = archivo.r2.map(
      (registro) =>
        `${registro.cbu}|${centavosBna(registro.importe).toString()}|${registro.identificacion.trimEnd()}`,
    );
    expect([...obtenido].sort()).toEqual([...esperadoNacion()].sort());
    const total = archivo.r2.reduce((suma, registro) => suma + centavosBna(registro.importe), 0n);
    expect(total.toString()).toBe(manifiesto.importeTotalCentavos);
    expect(centavosBna(archivo.r3.totalImporte)).toBe(total);
    expect(Number(archivo.r3.cantidadR2)).toBe(ESCENARIO_TECNICO_A.nacion);
    expect(archivo.r1).toMatchObject({
      fechaCompensacion: PARAMETROS_BNA_TECNICOS.fechaCompensacion,
      tipoPagos: 'SUE',
      clasePagos: '1',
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
    expect(control.entradaActual()).toMatchObject({ banco: 'BNA_GT_HABERES', corrida: CORRIDA });
    expect(control.revisionActual()).toBe(control.revisionEsperada);
    const nuevos = parametros({ numeroEnvio: '2' });
    vista.rerender(<PanelGeneracionTecnicaBna estado={CORRIDA} parametros={nuevos} />);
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

  it('información criterio empresa y referencia vacías: el validador vigente las admite', async () => {
    await prepararResumen(CORRIDA, parametros({ infoCriterioEmpresa: '', referenciaUnivoca: '' }));
    expect(screen.getByTestId('tecnico-nacion-pagos')).toHaveTextContent('4 pagos');
  });
});

describe('PanelGeneracionTecnicaBna · validaciones y errores bloqueantes', () => {
  it('corrida con un error bloqueante: no genera y lo informa', async () => {
    const usuario = userEvent.setup();
    renderConHistorial(
      <PanelGeneracionTecnicaBna
        estado={conHallazgoBloqueante(CORRIDA)}
        parametros={parametros()}
      />,
    );
    await usuario.click(screen.getByTestId('preparar-tecnico-nacion'));
    const aviso = await screen.findByTestId('diagnostico-tecnico-nacion');
    expect(aviso).toHaveTextContent('errores bloqueantes');
    expect(aviso).toHaveTextContent('Banco Nación');
    expect(screen.queryByTestId('resumen-tecnico-nacion')).toBeNull();
    expect(mocks.downloadBlob).not.toHaveBeenCalled();
  });

  it('sin identificador de haberes aplicado: no genera e informa el estado de la fachada', async () => {
    const importada = await corridaTecnicaImportada(ESCENARIO_TECNICO_A);
    const sinNacion = conSeleccionPatagonia(importada, ESCENARIO_TECNICO_A.descripcionesPatagonia);
    const usuario = userEvent.setup();
    renderConHistorial(<PanelGeneracionTecnicaBna estado={sinNacion} parametros={parametros()} />);
    await usuario.click(screen.getByTestId('preparar-tecnico-nacion'));
    const aviso = await screen.findByTestId('diagnostico-tecnico-nacion');
    expect(aviso).toHaveTextContent('identificador de haberes');
    expect(aviso.textContent).toMatch(/\([A-Z_]+/);
    expect(screen.queryByTestId('resumen-tecnico-nacion')).toBeNull();
  });

  it.each<[string, Partial<ParametrosTecnicosBna>]>([
    ['fecha inexistente', { fechaCompensacion: '20260231' }],
    ['fecha vacía', { fechaCompensacion: '' }],
    ['número de envío vacío', { numeroEnvio: '' }],
    ['número de envío no numérico', { numeroEnvio: '1A' }],
    ['criterio con minúsculas (BNA-8, sin transformar)', { infoCriterioEmpresa: 'Haberes' }],
    ['referencia demasiado larga', { referenciaUnivoca: 'R'.repeat(16) }],
  ])('parámetros inválidos (%s): no genera', async (_caso, cambios) => {
    const usuario = userEvent.setup();
    renderConHistorial(
      <PanelGeneracionTecnicaBna estado={CORRIDA} parametros={parametros(cambios)} />,
    );
    await usuario.click(screen.getByTestId('preparar-tecnico-nacion'));
    expect(await screen.findByTestId('diagnostico-tecnico-nacion')).toHaveTextContent(
      'parámetros de envío de Banco Nación',
    );
    expect(screen.queryByTestId('resumen-tecnico-nacion')).toBeNull();
  });

  it('el detalle del rechazo muestra códigos, nunca valores de la corrida', () => {
    const rechazo = {
      estado: 'RECHAZADO',
      banco: 'BNA_GT_HABERES',
      codigo: 'CORRIDA_NO_APTA',
      detalle: 'CONCILIACION_NO_LISTA',
      diagnostico: {
        estado: 'CONCILIACION_NO_LISTA',
        motivo: 'BLOQUEANTES_BNA',
        motivosGlobales: [],
        motivosReadiness: [],
        incidencias: [
          { id: 'i1', codigo: 'CBU_INVALIDO', nivel: 'BLOQUEANTE', refs: [] },
          { id: 'i2', codigo: 'CBU_INVALIDO', nivel: 'BLOQUEANTE', refs: [] },
        ],
        pendienteHomologacion: true,
      },
      homologacion: 'PENDIENTE_DE_HOMOLOGACION',
      productivo: false,
      aptoParaPresentacionBancaria: false,
    } as unknown as RechazoGeneracionTecnica;
    expect(detalleRechazoTecnico(rechazo)).toBe(
      'CONCILIACION_NO_LISTA · BLOQUEANTES_BNA · 2 incidencia(s): CBU_INVALIDO',
    );
  });
});

describe('PanelGeneracionTecnicaBna · vigencia durante operaciones asíncronas', () => {
  it('los parámetros cambian durante la preparación: el resultado viejo no se muestra', async () => {
    const espera = puerta();
    mocks.puertaGenerar = espera.promesa;
    const usuario = userEvent.setup();
    const vista = renderConHistorial(
      <PanelGeneracionTecnicaBna estado={CORRIDA} parametros={parametros()} />,
    );
    await usuario.click(screen.getByTestId('preparar-tecnico-nacion'));
    vista.rerender(
      <PanelGeneracionTecnicaBna
        estado={CORRIDA}
        parametros={parametros({ referenciaUnivoca: 'OTRA REF' })}
      />,
    );
    expect(screen.getByTestId('preparar-tecnico-nacion')).toBeEnabled();
    await act(async () => {
      espera.abrir();
      await new Promise((resolve) => setTimeout(resolve, 50));
    });
    expect(screen.queryByTestId('resumen-tecnico-nacion')).toBeNull();
  });

  it.each<[string, (estado: EstadoCorrida) => [EstadoCorrida, ParametrosTecnicosBna]]>([
    ['número de envío', (estado) => [estado, parametros({ numeroEnvio: '2' })]],
    ['fecha de compensación', (estado) => [estado, parametros({ fechaCompensacion: '20261204' })]],
    ['texto libre (criterio)', (estado) => [estado, parametros({ infoCriterioEmpresa: 'OTRO' })]],
    ['texto libre (referencia)', (estado) => [estado, parametros({ referenciaUnivoca: 'OTRA' })]],
    ['corrida', (estado) => [{ ...estado }, parametros()]],
    ['perfil', (estado) => [conPerfilModificado(estado), parametros()]],
    ['hallazgos del maestro', (estado) => [conHallazgoBloqueante(estado), parametros()]],
  ])('cambio de %s durante la autorización: no descarga', async (_caso, cambiar) => {
    const espera = puerta();
    mocks.puertaAutorizar = espera.promesa;
    const { usuario, vista } = await prepararResumen(CORRIDA);
    await confirmarYDescargar(usuario);
    await waitFor(() => {
      expect(mocks.controles).toHaveLength(1);
    });
    const [estado, valores] = cambiar(CORRIDA);
    vista.rerender(<PanelGeneracionTecnicaBna estado={estado} parametros={valores} />);
    expect(screen.queryByTestId('resumen-tecnico-nacion')).toBeNull();
    await act(async () => {
      espera.abrir();
      await new Promise((resolve) => setTimeout(resolve, 50));
    });
    expect(mocks.downloadBlob).not.toHaveBeenCalled();
    expect(screen.queryByTestId('resumen-tecnico-nacion')).toBeNull();
  });

  it('desmontaje durante la preparación y la autorización: no descarga', async () => {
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
    await usuario.click(screen.getByTestId('cancelar-tecnico-nacion'));
    expect(control.senal.aborted).toBe(true);
    await act(async () => {
      espera.abrir();
      await new Promise((resolve) => setTimeout(resolve, 50));
    });
    expect(mocks.downloadBlob).not.toHaveBeenCalled();
    expect(screen.getByTestId('diagnostico-tecnico-nacion')).toHaveTextContent('cancelada');
  });

  it('un cambio de parámetros después de preparar retira el resumen y exige preparar de nuevo', async () => {
    const { vista } = await prepararResumen(CORRIDA);
    vista.rerender(
      <PanelGeneracionTecnicaBna estado={CORRIDA} parametros={parametros({ numeroEnvio: '3' })} />,
    );
    expect(screen.queryByTestId('resumen-tecnico-nacion')).toBeNull();
    expect(mocks.downloadBlob).not.toHaveBeenCalled();
  });
});

describe('PanelGeneracionTecnicaBna · fallas asíncronas', () => {
  it('una falla de Web Crypto al preparar libera el panel, informa sin detalles y permite reintentar', async () => {
    const digest = vi
      .spyOn(globalThis.crypto.subtle, 'digest')
      .mockRejectedValueOnce(new Error(`falla simulada con dato ${IDENTIFICADOR_SINTETICO}`));
    const usuario = userEvent.setup();
    renderConHistorial(<PanelGeneracionTecnicaBna estado={CORRIDA} parametros={parametros()} />);
    await usuario.click(screen.getByTestId('preparar-tecnico-nacion'));
    const aviso = await screen.findByTestId('diagnostico-tecnico-nacion');
    expect(aviso).toHaveTextContent('error interno');
    expect(aviso).not.toHaveTextContent(IDENTIFICADOR_SINTETICO);
    expect(screen.queryByTestId('tecnico-nacion-ocupado')).toBeNull();
    expect(screen.getByTestId('preparar-tecnico-nacion')).toBeEnabled();
    expect(digest).toHaveBeenCalled();

    await usuario.click(screen.getByTestId('preparar-tecnico-nacion'));
    expect(await screen.findByTestId('resumen-tecnico-nacion')).toBeVisible();
    expect(mocks.downloadBlob).not.toHaveBeenCalled();
  });

  it('una falla durante la autorización libera la interfaz y el reintento descarga una sola vez', async () => {
    const { usuario } = await prepararResumen(CORRIDA);
    vi.spyOn(globalThis.crypto.subtle, 'digest').mockRejectedValueOnce(new Error('falla'));
    await confirmarYDescargar(usuario);
    expect(await screen.findByTestId('diagnostico-tecnico-nacion')).toHaveTextContent(
      'error interno',
    );
    expect(mocks.downloadBlob).not.toHaveBeenCalled();
    expect(screen.queryByTestId('tecnico-nacion-ocupado')).toBeNull();
    expect(screen.getByTestId('descargar-tecnico-nacion')).toBeEnabled();
    await usuario.click(screen.getByTestId('descargar-tecnico-nacion'));
    await waitFor(() => {
      expect(mocks.downloadBlob).toHaveBeenCalledTimes(1);
    });
    expect(screen.queryByTestId('descargar-tecnico-nacion')).toBeNull();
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
      <PanelGeneracionTecnicaBna estado={CORRIDA} parametros={parametros()} />,
    );
    await usuario.click(screen.getByTestId('preparar-tecnico-nacion'));
    vista.rerender(
      <PanelGeneracionTecnicaBna estado={CORRIDA} parametros={parametros({ numeroEnvio: '4' })} />,
    );
    await act(async () => {
      fallar();
      await new Promise((resolve) => setTimeout(resolve, 50));
    });
    expect(screen.queryByTestId('diagnostico-tecnico-nacion')).toBeNull();
    expect(screen.queryByTestId('resumen-tecnico-nacion')).toBeNull();
    expect(screen.getByTestId('preparar-tecnico-nacion')).toBeEnabled();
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
    vista.rerender(
      <PanelGeneracionTecnicaBna estado={CORRIDA} parametros={parametros({ numeroEnvio: '5' })} />,
    );
    await act(async () => {
      fallar();
      await new Promise((resolve) => setTimeout(resolve, 50));
    });
    expect(screen.queryByTestId('diagnostico-tecnico-nacion')).toBeNull();
    expect(mocks.downloadBlob).not.toHaveBeenCalled();
    expect(screen.getByTestId('preparar-tecnico-nacion')).toBeEnabled();
  });

  it('si el navegador falla al iniciar la descarga, no se reintenta solo y exige preparar de nuevo', async () => {
    mocks.downloadBlob.mockImplementationOnce(() => {
      throw new Error('descarga bloqueada');
    });
    const { usuario } = await prepararResumen(CORRIDA);
    await confirmarYDescargar(usuario);
    expect(await screen.findByTestId('diagnostico-tecnico-nacion')).toHaveTextContent(
      'No se pudo confirmar que el navegador iniciara la descarga',
    );
    expect(mocks.downloadBlob).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('resumen-tecnico-nacion')).toBeNull();
    expect(screen.queryByTestId('entrega-tecnica-1')).toBeNull();
    expect(screen.queryByTestId('tecnico-nacion-ocupado')).toBeNull();
  });
});

describe('Paneles Nación y Patagonia juntos (compatibilidad)', () => {
  it('cada panel prepara y entrega su propio archivo sin afectar al otro', async () => {
    const usuario = userEvent.setup();
    renderConHistorial(
      <>
        <PanelGeneracionTecnicaPatagonia
          estado={CORRIDA}
          parametros={PARAMETROS_PATAGONIA_TECNICOS}
        />
        <PanelGeneracionTecnicaBna estado={CORRIDA} parametros={parametros()} />
      </>,
    );
    await usuario.click(screen.getByTestId('preparar-tecnico-patagonia'));
    await usuario.click(screen.getByTestId('preparar-tecnico-nacion'));
    expect(await screen.findByTestId('resumen-tecnico-patagonia')).toBeVisible();
    expect(await screen.findByTestId('resumen-tecnico-nacion')).toBeVisible();

    await usuario.click(screen.getByTestId('confirmar-revision-tecnico-nacion'));
    await usuario.click(screen.getByTestId('descargar-tecnico-nacion'));
    await waitFor(() => {
      expect(mocks.downloadBlob).toHaveBeenCalledTimes(1);
    });
    // La entrega Nación no retira ni habilita la preparación Patagonia.
    expect(screen.getByTestId('resumen-tecnico-patagonia')).toBeVisible();
    expect(screen.getByTestId('descargar-tecnico-patagonia')).toBeDisabled();

    await usuario.click(screen.getByTestId('confirmar-revision-tecnico-patagonia'));
    await usuario.click(screen.getByTestId('descargar-tecnico-patagonia'));
    await waitFor(() => {
      expect(mocks.downloadBlob).toHaveBeenCalledTimes(2);
    });
    const nombres = mocks.downloadBlob.mock.calls.map((llamada) => llamada[1] as string);
    expect(nombres[0]).toMatch(/^PRUEBA_TECNICA_NO_HOMOLOGADA_BNA_GT200_/);
    expect(nombres[1]).toMatch(/^PRUEBA_TECNICA_NO_HOMOLOGADA_PATAGONIA_B2_/);
  });
});
