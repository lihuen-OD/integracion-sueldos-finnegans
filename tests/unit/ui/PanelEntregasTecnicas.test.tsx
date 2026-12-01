// @vitest-environment jsdom
// F15-H3 · corrección R2 #5 P2: historial de entregas técnicas de la sesión. Los manifiestos de
// los TXT ya solicitados al navegador sobreviven al desmontaje del panel de generación y a los
// cambios de corrida, no se sobrescriben entre entregas (ni con el mismo nombre de archivo),
// se descartan solo de a uno o con una limpieza explícita, y el historial nunca permite volver a
// descargar un TXT. Núcleo real de H1; datos sintéticos (D-042).
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { calcularHuella } from '../../../src/import/huella';
import type { EstadoCorrida } from '../../../src/run/corrida';
import { ESCENARIO_TECNICO_A } from '../../fixtures/synthetic/escenarioGeneracionTecnica';
import {
  corridaTecnicaLista,
  PARAMETROS_BNA_TECNICOS,
  PARAMETROS_PATAGONIA_TECNICOS,
} from '../../integration/helpersGeneracionTecnica';
import { renderConHistorial } from './arnesEntregasTecnicas';

const mocks = vi.hoisted(() => ({ downloadBlob: vi.fn() }));

vi.mock('../../../src/export/download', async (importOriginal) => {
  const original = await importOriginal<typeof import('../../../src/export/download')>();
  return { ...original, downloadBlob: mocks.downloadBlob };
});

import {
  agregarEntregaTecnica,
  descartarEntregaTecnica,
  HISTORIAL_ENTREGAS_VACIO,
  limpiarHistorialEntregasTecnicas,
  ProveedorEntregasTecnicas,
  useEntregasTecnicas,
  type DatosEntregaTecnica,
} from '../../../src/ui/historialEntregasTecnicas';
import { PanelGeneracionTecnicaBna } from '../../../src/ui/PanelGeneracionTecnicaBna';
import { PanelGeneracionTecnicaPatagonia } from '../../../src/ui/PanelGeneracionTecnicaPatagonia';

let CORRIDA: EstadoCorrida;

beforeAll(async () => {
  CORRIDA = await corridaTecnicaLista(ESCENARIO_TECNICO_A);
});

afterEach(() => {
  cleanup();
  mocks.downloadBlob.mockReset();
  vi.restoreAllMocks();
});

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

type Sufijo = 'nacion' | 'patagonia';

/** Prepara, confirma y descarga el TXT de un panel ya montado. */
async function entregar(usuario: ReturnType<typeof userEvent.setup>, sufijo: Sufijo) {
  const antes = mocks.downloadBlob.mock.calls.length;
  await usuario.click(screen.getByTestId(`preparar-tecnico-${sufijo}`));
  expect(await screen.findByTestId(`resumen-tecnico-${sufijo}`)).toBeVisible();
  await usuario.click(screen.getByTestId(`confirmar-revision-tecnico-${sufijo}`));
  await usuario.click(screen.getByTestId(`descargar-tecnico-${sufijo}`));
  await waitFor(() => {
    expect(mocks.downloadBlob).toHaveBeenCalledTimes(antes + 1);
  });
  const [txt, nombre] = mocks.downloadBlob.mock.calls[antes] as [Blob, string];
  return { txt, nombre };
}

/** Descarga el manifiesto de una entrada del historial y lo devuelve parseado. */
async function manifiestoDe(usuario: ReturnType<typeof userEvent.setup>, id: number) {
  const antes = mocks.downloadBlob.mock.calls.length;
  await usuario.click(screen.getByTestId(`descargar-manifiesto-${String(id)}`));
  expect(mocks.downloadBlob).toHaveBeenCalledTimes(antes + 1);
  const [blob, nombre] = mocks.downloadBlob.mock.calls[antes] as [Blob, string];
  const datos = JSON.parse(new TextDecoder().decode(await leerBlob(blob))) as {
    nombreArchivo: string;
    sha256: string;
    cantidadBytes: number;
    banco: string;
  };
  return { blob, nombre, datos };
}

function panelBna(estado = CORRIDA, parametros = PARAMETROS_BNA_TECNICOS) {
  return <PanelGeneracionTecnicaBna estado={estado} parametros={parametros} />;
}

function panelPatagonia(estado = CORRIDA) {
  return (
    <PanelGeneracionTecnicaPatagonia estado={estado} parametros={PARAMETROS_PATAGONIA_TECNICOS} />
  );
}

describe('historial de entregas técnicas · funciones puras', () => {
  const datos = (nombre: string): DatosEntregaTecnica => ({
    banco: 'BNA_GT_HABERES',
    nombreTxt: nombre,
    sha256: 'a'.repeat(64),
    cantidadBytes: 1206,
    manifiesto: new Blob(['{}'], { type: 'application/json' }),
    nombreManifiesto: `${nombre}.MANIFIESTO.json`,
  });

  it('ids secuenciales que nunca se reutilizan, aun tras descartar o limpiar', () => {
    let historial = agregarEntregaTecnica(HISTORIAL_ENTREGAS_VACIO, datos('X.TXT'));
    historial = agregarEntregaTecnica(historial, datos('X.TXT'));
    expect(historial.entregas.map((entrega) => entrega.id)).toEqual([2, 1]);
    historial = descartarEntregaTecnica(historial, 2);
    expect(historial.entregas.map((entrega) => entrega.id)).toEqual([1]);
    historial = limpiarHistorialEntregasTecnicas(historial, historial.version, 1);
    expect(historial.entregas).toEqual([]);
    historial = agregarEntregaTecnica(historial, datos('Y.TXT'));
    expect(historial.entregas.map((entrega) => entrega.id)).toEqual([3]);
  });

  it('R2 #6 P2: la versión cambia con cada alta, descarte o limpieza', () => {
    const h1 = agregarEntregaTecnica(HISTORIAL_ENTREGAS_VACIO, datos('X.TXT'));
    const h2 = agregarEntregaTecnica(h1, datos('Y.TXT'));
    const h3 = descartarEntregaTecnica(h2, 1);
    const h4 = limpiarHistorialEntregasTecnicas(h3, h3.version, 1);
    const versiones = [HISTORIAL_ENTREGAS_VACIO, h1, h2, h3, h4].map((h) => h.version);
    expect(new Set(versiones).size).toBe(versiones.length);
    expect(versiones).toEqual([...versiones].sort((a, b) => a - b));
    // Descartar un id inexistente no es un cambio.
    expect(descartarEntregaTecnica(h4, 99)).toBe(h4);
  });

  it('R2 #6 P2: una limpieza con versión obsoleta no borra nada, aunque se ejecute', () => {
    const vista = agregarEntregaTecnica(HISTORIAL_ENTREGAS_VACIO, datos('VIEJO.TXT'));
    const versionVista = vista.version;
    // Tras pedir la limpieza: se descarta la última entrega y se registra otra.
    const sinEntregas = descartarEntregaTecnica(vista, 1);
    const conNueva = agregarEntregaTecnica(sinEntregas, datos('NUEVO.TXT'));
    for (const [actual, solicitud] of [
      [conNueva, 1],
      [sinEntregas, 2],
    ] as const) {
      const resultado = limpiarHistorialEntregasTecnicas(actual, versionVista, solicitud);
      expect(resultado.entregas).toBe(actual.entregas);
      expect(resultado.version).toBe(actual.version);
      expect(resultado.siguienteId).toBe(actual.siguienteId);
      // R2 #7 P3: el rechazo queda registrado para esa solicitud.
      expect(resultado.ultimaLimpieza).toEqual({ solicitud, resultado: 'RECHAZADA' });
    }
    const limpio = limpiarHistorialEntregasTecnicas(conNueva, conNueva.version, 3);
    expect(limpio.entregas).toEqual([]);
    expect(limpio.ultimaLimpieza).toEqual({ solicitud: 3, resultado: 'LIMPIADO' });
    // Pura: aplicarla dos veces sobre el mismo estado da el mismo resultado.
    expect(limpiarHistorialEntregasTecnicas(conNueva, versionVista, 4)).toEqual(
      limpiarHistorialEntregasTecnicas(conNueva, versionVista, 4),
    );
  });

  it('R2 #6 P2: por el contexto, limpiar con una versión obsoleta conserva los manifiestos nuevos', () => {
    let acciones: ReturnType<typeof useEntregasTecnicas> | null = null;
    function Consumidor() {
      acciones = useEntregasTecnicas();
      return null;
    }
    render(
      <ProveedorEntregasTecnicas>
        <Consumidor />
      </ProveedorEntregasTecnicas>,
    );
    const actual = () => {
      if (acciones === null) throw new Error('sin contexto');
      return acciones;
    };
    act(() => {
      actual().registrar(datos('VIEJO.TXT'));
    });
    const versionVista = actual().historial.version;
    act(() => {
      actual().descartar(1);
      actual().registrar({ ...datos('NUEVO.TXT'), banco: 'PATAGONIA_B2' });
    });
    act(() => {
      actual().limpiar(versionVista);
    });
    expect(actual().historial.entregas.map((entrega) => entrega.nombreTxt)).toEqual(['NUEVO.TXT']);
    act(() => {
      actual().limpiar(actual().historial.version);
    });
    expect(actual().historial.entregas).toEqual([]);
  });

  it('copia solo los campos conocidos: ni TXT ni propiedades extra; inmutable', () => {
    const conExtra = { ...datos('X.TXT'), txt: new Blob(['TXT']), bytes: new Uint8Array(3) };
    const historial = agregarEntregaTecnica(HISTORIAL_ENTREGAS_VACIO, conExtra);
    const [entrega] = historial.entregas;
    expect(Object.keys(entrega ?? {}).sort()).toEqual([
      'banco',
      'cantidadBytes',
      'id',
      'manifiesto',
      'nombreManifiesto',
      'nombreTxt',
      'sha256',
    ]);
    expect(Object.isFrozen(entrega)).toBe(true);
    expect(Object.isFrozen(historial.entregas)).toBe(true);
    expect(HISTORIAL_ENTREGAS_VACIO.entregas).toEqual([]);
  });

  it('sin proveedor, el panel de generación no puede montarse (no descarta manifiestos en silencio)', () => {
    function Consumidor() {
      useEntregasTecnicas();
      return null;
    }
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    expect(() => render(<Consumidor />)).toThrow(/ProveedorEntregasTecnicas/);
  });
});

describe('historial de entregas técnicas · integración con el panel de generación', () => {
  it('desmontar el panel de generación conserva el manifiesto del TXT entregado', async () => {
    const usuario = userEvent.setup();
    const vista = renderConHistorial(panelBna());
    const { txt, nombre } = await entregar(usuario, 'nacion');
    vista.rerender(<></>);
    expect(screen.queryByTestId('panel-generacion-tecnica-nacion')).toBeNull();
    expect(screen.getByTestId('entrega-tecnica-1-nombre')).toHaveTextContent(nombre);
    const { datos, nombre: nombreManifiesto } = await manifiestoDe(usuario, 1);
    const bytes = await leerBlob(txt);
    expect(datos).toMatchObject({
      nombreArchivo: nombre,
      cantidadBytes: bytes.byteLength,
      banco: 'BNA_GT_HABERES',
    });
    expect(datos.sha256).toBe(await calcularHuella(bytes));
    expect(nombreManifiesto).toBe(`${nombre.replace(/\.TXT$/, '')}.MANIFIESTO.json`);
  });

  it('cambiar la corrida conserva el manifiesto y no reactiva el TXT', async () => {
    const usuario = userEvent.setup();
    const vista = renderConHistorial(panelBna());
    const { nombre } = await entregar(usuario, 'nacion');
    vista.rerender(panelBna({ ...CORRIDA }));
    expect(screen.getByTestId('entrega-tecnica-1-nombre')).toHaveTextContent(nombre);
    expect(screen.queryByTestId('descargar-tecnico-nacion')).toBeNull();
    const { datos } = await manifiestoDe(usuario, 1);
    expect(datos.nombreArchivo).toBe(nombre);
  });

  it('dos entregas del mismo banco con el mismo nombre no se sobrescriben ni se confunden', async () => {
    const usuario = userEvent.setup();
    renderConHistorial(panelBna());
    const primera = await entregar(usuario, 'nacion');
    const segunda = await entregar(usuario, 'nacion');
    // Misma corrida y parámetros: mismo contenido y mismo nombre, dos entregas distintas.
    expect(segunda.nombre).toBe(primera.nombre);
    expect(screen.getByTestId('entrega-tecnica-1')).toBeVisible();
    expect(screen.getByTestId('entrega-tecnica-2')).toBeVisible();
    const m1 = await manifiestoDe(usuario, 1);
    const m2 = await manifiestoDe(usuario, 2);
    expect(m1.blob).not.toBe(m2.blob);
    for (const [manifiesto, txt] of [
      [m1, primera.txt],
      [m2, segunda.txt],
    ] as const) {
      const bytes = await leerBlob(txt);
      expect(manifiesto.datos.sha256).toBe(await calcularHuella(bytes));
      expect(manifiesto.datos.cantidadBytes).toBe(bytes.byteLength);
    }
  });

  it('dos entregas del mismo banco con parámetros distintos conservan cada una su manifiesto', async () => {
    const usuario = userEvent.setup();
    const vista = renderConHistorial(panelBna());
    const primera = await entregar(usuario, 'nacion');
    vista.rerender(panelBna(CORRIDA, { ...PARAMETROS_BNA_TECNICOS, numeroEnvio: '2' }));
    const segunda = await entregar(usuario, 'nacion');
    expect(segunda.nombre).not.toBe(primera.nombre);
    expect((await manifiestoDe(usuario, 1)).datos.nombreArchivo).toBe(primera.nombre);
    expect((await manifiestoDe(usuario, 2)).datos.nombreArchivo).toBe(segunda.nombre);
    expect(screen.getByTestId('entrega-tecnica-1-sha256')).toHaveTextContent(
      (await manifiestoDe(usuario, 1)).datos.sha256,
    );
  });

  it('entregas de Nación y Patagonia coexisten; descartar una no elimina las otras', async () => {
    const usuario = userEvent.setup();
    renderConHistorial(
      <>
        {panelPatagonia()}
        {panelBna()}
      </>,
    );
    const pat = await entregar(usuario, 'patagonia');
    const bna = await entregar(usuario, 'nacion');
    expect(screen.getByTestId('entrega-tecnica-1')).toHaveAttribute('data-banco', 'PATAGONIA_B2');
    expect(screen.getByTestId('entrega-tecnica-2')).toHaveAttribute('data-banco', 'BNA_GT_HABERES');
    await usuario.click(screen.getByTestId('descartar-entrega-1'));
    expect(screen.queryByTestId('entrega-tecnica-1')).toBeNull();
    expect(screen.getByTestId('entrega-tecnica-2-nombre')).toHaveTextContent(bna.nombre);
    expect((await manifiestoDe(usuario, 2)).datos.nombreArchivo).toBe(bna.nombre);
    expect(pat.nombre).toMatch(/PATAGONIA_B2/);
  });

  it('limpiar el historial exige confirmación explícita', async () => {
    const usuario = userEvent.setup();
    renderConHistorial(panelBna());
    await entregar(usuario, 'nacion');
    await usuario.click(screen.getByTestId('limpiar-historial-entregas'));
    await usuario.click(screen.getByTestId('cancelar-limpiar-historial-entregas'));
    expect(screen.getByTestId('entrega-tecnica-1')).toBeVisible();
    await usuario.click(screen.getByTestId('limpiar-historial-entregas'));
    await usuario.click(screen.getByTestId('confirmar-limpiar-historial-entregas'));
    expect(screen.queryByTestId('entrega-tecnica-1')).toBeNull();
    expect(screen.getByTestId('historial-entregas-vacio')).toBeVisible();
  });

  it('R2 #6 P2: abrir la confirmación, descartar la última entrega y registrar otra no permite borrarla', async () => {
    const usuario = userEvent.setup();
    renderConHistorial(panelBna());
    await entregar(usuario, 'nacion');
    await usuario.click(screen.getByTestId('limpiar-historial-entregas'));
    expect(screen.getByTestId('confirmar-limpiar-historial-entregas')).toBeVisible();
    await usuario.click(screen.getByTestId('descartar-entrega-1'));
    const { nombre } = await entregar(usuario, 'nacion');
    // La confirmación abierta para el historial anterior no reaparece para el nuevo.
    expect(screen.queryByTestId('confirmar-limpiar-historial-entregas')).toBeNull();
    expect(screen.getByTestId('limpiar-historial-entregas')).toBeVisible();
    expect(screen.getByTestId('entrega-tecnica-2-nombre')).toHaveTextContent(nombre);
  });

  it('R2 #6 P2: abrir la confirmación y registrar otra entrega invalida la limpieza', async () => {
    const usuario = userEvent.setup();
    renderConHistorial(
      <>
        {panelPatagonia()}
        {panelBna()}
      </>,
    );
    await entregar(usuario, 'patagonia');
    await usuario.click(screen.getByTestId('limpiar-historial-entregas'));
    await entregar(usuario, 'nacion');
    expect(screen.queryByTestId('confirmar-limpiar-historial-entregas')).toBeNull();
    expect(screen.getByTestId('entrega-tecnica-1')).toHaveAttribute('data-banco', 'PATAGONIA_B2');
    expect(screen.getByTestId('entrega-tecnica-2')).toHaveAttribute('data-banco', 'BNA_GT_HABERES');
    // Cada banco conserva su manifiesto.
    expect((await manifiestoDe(usuario, 1)).datos.banco).toBe('PATAGONIA_B2');
    expect((await manifiestoDe(usuario, 2)).datos.banco).toBe('BNA_GT_HABERES');
  });

  it('R2 #6 P2: abrir la confirmación y descartar una entrega invalida la limpieza', async () => {
    const usuario = userEvent.setup();
    renderConHistorial(panelBna());
    await entregar(usuario, 'nacion');
    await entregar(usuario, 'nacion');
    await usuario.click(screen.getByTestId('limpiar-historial-entregas'));
    await usuario.click(screen.getByTestId('descartar-entrega-2'));
    expect(screen.queryByTestId('confirmar-limpiar-historial-entregas')).toBeNull();
    expect(screen.getByTestId('entrega-tecnica-1')).toBeVisible();
    // Descargas individuales siguen funcionando y una nueva solicitud explícita limpia.
    await manifiestoDe(usuario, 1);
    await usuario.click(screen.getByTestId('limpiar-historial-entregas'));
    await usuario.click(screen.getByTestId('confirmar-limpiar-historial-entregas'));
    expect(screen.queryByTestId('entrega-tecnica-1')).toBeNull();
  });

  it('el historial solo descarga manifiestos: un TXT consumido no puede repetirse', async () => {
    const usuario = userEvent.setup();
    renderConHistorial(panelBna());
    const { nombre } = await entregar(usuario, 'nacion');
    const historial = screen.getByTestId('historial-entregas-tecnicas');
    const botones = Array.from(historial.querySelectorAll('button')).map(
      (boton) => boton.textContent,
    );
    expect(botones).toEqual(['Descargar manifiesto', 'Descartar', 'Limpiar historial']);
    await manifiestoDe(usuario, 1);
    await manifiestoDe(usuario, 1);
    const nombres = mocks.downloadBlob.mock.calls.map((llamada) => llamada[1] as string);
    expect(nombres.filter((descargado) => descargado === nombre)).toHaveLength(1);
    expect(nombres.slice(1).every((descargado) => descargado.endsWith('.MANIFIESTO.json'))).toBe(
      true,
    );
  });
});

describe('historial de entregas técnicas · operaciones fallidas no registran entregas', () => {
  it('falla del navegador al iniciar la descarga: no hay entrada en el historial', async () => {
    mocks.downloadBlob.mockImplementationOnce(() => {
      throw new Error('descarga bloqueada');
    });
    const usuario = userEvent.setup();
    renderConHistorial(panelBna());
    await usuario.click(screen.getByTestId('preparar-tecnico-nacion'));
    await screen.findByTestId('resumen-tecnico-nacion');
    await usuario.click(screen.getByTestId('confirmar-revision-tecnico-nacion'));
    await usuario.click(screen.getByTestId('descargar-tecnico-nacion'));
    expect(await screen.findByTestId('diagnostico-tecnico-nacion')).toHaveTextContent(
      'No se pudo confirmar',
    );
    expect(screen.queryByTestId('historial-entregas-tecnicas')).toBeNull();
  });

  it('falla de Web Crypto durante la autorización: no hay entrada en el historial', async () => {
    const usuario = userEvent.setup();
    renderConHistorial(panelPatagonia());
    await usuario.click(screen.getByTestId('preparar-tecnico-patagonia'));
    await screen.findByTestId('resumen-tecnico-patagonia');
    vi.spyOn(globalThis.crypto.subtle, 'digest').mockRejectedValueOnce(new Error('falla'));
    await usuario.click(screen.getByTestId('confirmar-revision-tecnico-patagonia'));
    await usuario.click(screen.getByTestId('descargar-tecnico-patagonia'));
    expect(await screen.findByTestId('diagnostico-tecnico-patagonia')).toHaveTextContent(
      'error interno',
    );
    expect(mocks.downloadBlob).not.toHaveBeenCalled();
    expect(screen.queryByTestId('historial-entregas-tecnicas')).toBeNull();
  });

  it('cancelación: no hay entrada en el historial', async () => {
    const usuario = userEvent.setup();
    renderConHistorial(panelBna());
    await usuario.click(screen.getByTestId('preparar-tecnico-nacion'));
    await screen.findByTestId('resumen-tecnico-nacion');
    await usuario.click(screen.getByTestId('cancelar-tecnico-nacion'));
    expect(screen.queryByTestId('historial-entregas-tecnicas')).toBeNull();
  });
});

describe('historial de entregas técnicas · aviso de limpieza según el resultado real (R2 #7 P3)', () => {
  const datosDe = (nombre: string, banco: DatosEntregaTecnica['banco']): DatosEntregaTecnica => ({
    banco,
    nombreTxt: nombre,
    sha256: 'b'.repeat(64),
    cantidadBytes: 1206,
    manifiesto: new Blob(['{}'], { type: 'application/json' }),
    nombreManifiesto: `${nombre}.MANIFIESTO.json`,
  });

  /** Monta el historial con un consumidor que expone las acciones del contexto. */
  function montar() {
    const ref: { actual: ReturnType<typeof useEntregasTecnicas> | null } = { actual: null };
    function Consumidor() {
      ref.actual = useEntregasTecnicas();
      return null;
    }
    renderConHistorial(<Consumidor />);
    return () => {
      if (ref.actual === null) throw new Error('sin contexto');
      return ref.actual;
    };
  }

  it('limpieza exitosa: informa que se limpió y no quedan entregas', async () => {
    const acciones = montar();
    act(() => {
      acciones().registrar(datosDe('PAT.TXT', 'PATAGONIA_B2'));
      acciones().registrar(datosDe('BNA.TXT', 'BNA_GT_HABERES'));
    });
    const usuario = userEvent.setup();
    await usuario.click(screen.getByTestId('limpiar-historial-entregas'));
    await usuario.click(screen.getByTestId('confirmar-limpiar-historial-entregas'));
    expect(acciones().historial.entregas).toEqual([]);
    expect(screen.getByTestId('historial-entregas-aviso')).toHaveTextContent(
      'Se limpió el historial',
    );
  });

  it('una entrega registrada antes de aplicar la confirmación: no borra nada y no anuncia éxito', async () => {
    const acciones = montar();
    act(() => {
      acciones().registrar(datosDe('PAT.TXT', 'PATAGONIA_B2'));
    });
    const usuario = userEvent.setup();
    await usuario.click(screen.getByTestId('limpiar-historial-entregas'));
    const confirmar = screen.getByTestId('confirmar-limpiar-historial-entregas');
    // Alta y confirmación en el mismo lote: el clic usa la versión que vio el operador.
    act(() => {
      acciones().registrar(datosDe('BNA.TXT', 'BNA_GT_HABERES'));
      fireEvent.click(confirmar);
    });
    expect(acciones().historial.entregas.map((entrega) => entrega.banco)).toEqual([
      'BNA_GT_HABERES',
      'PATAGONIA_B2',
    ]);
    const aviso = screen.getByTestId('historial-entregas-aviso');
    expect(aviso).not.toHaveTextContent('Se limpió');
    expect(aviso).toHaveTextContent('No se eliminó ninguna entrega');
    expect(aviso).toHaveTextContent('volvé a solicitar');
    expect(screen.queryByTestId('confirmar-limpiar-historial-entregas')).toBeNull();
    expect(screen.getByTestId('entrega-tecnica-2')).toHaveAttribute('data-banco', 'BNA_GT_HABERES');
    expect(screen.getByTestId('entrega-tecnica-1')).toHaveAttribute('data-banco', 'PATAGONIA_B2');
  });

  it('tras un rechazo, una nueva solicitud explícita limpia e informa el éxito', async () => {
    const acciones = montar();
    act(() => {
      acciones().registrar(datosDe('PAT.TXT', 'PATAGONIA_B2'));
    });
    const usuario = userEvent.setup();
    await usuario.click(screen.getByTestId('limpiar-historial-entregas'));
    const confirmar = screen.getByTestId('confirmar-limpiar-historial-entregas');
    act(() => {
      acciones().registrar(datosDe('BNA.TXT', 'BNA_GT_HABERES'));
      fireEvent.click(confirmar);
    });
    expect(screen.getByTestId('historial-entregas-aviso')).toHaveTextContent(
      'No se eliminó ninguna entrega',
    );
    await usuario.click(screen.getByTestId('limpiar-historial-entregas'));
    await usuario.click(screen.getByTestId('confirmar-limpiar-historial-entregas'));
    expect(acciones().historial.entregas).toEqual([]);
    expect(screen.getByTestId('historial-entregas-aviso')).toHaveTextContent(
      'Se limpió el historial',
    );
  });
});
