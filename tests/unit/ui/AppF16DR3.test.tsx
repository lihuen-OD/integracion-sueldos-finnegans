// @vitest-environment jsdom
// F16-D · hallazgos de la revisión R3 (02-12-2026), reproducidos en la App:
// (HIGH) una vista previa anterior no puede seguir disponible mientras se verifica otro
//        archivo, y lecturas que terminan en orden inverso nunca publican ni restauran nada viejo;
// (MEDIUM) abrir o confirmar una recuperación nunca descarta tipos de haberes elegidos y no
//        aplicados; cancelar los conserva.
// Cada verificación se retiene con su propia compuerta. Datos 100 % sintéticos.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

const descargas = vi.hoisted(() => ({ lista: [] as { tipo: string; bytes: Uint8Array }[] }));

vi.mock('../../../src/export/download', async (importOriginal) => {
  const original = await importOriginal<typeof import('../../../src/export/download')>();
  return {
    ...original,
    downloadBytes: (bytes: Uint8Array, _nombre: string, tipo: string) => {
      descargas.lista.push({ tipo, bytes });
    },
  };
});

/** Una compuerta por llamada a la verificación (en orden de llamada). */
const compuertas = vi.hoisted(() => ({
  excederLimites: false,
  retener: false,
  pendientes: [] as (() => void)[],
}));

vi.mock('../../../src/run/archivoSesion', async (importOriginal) => {
  const original = await importOriginal<typeof import('../../../src/run/archivoSesion')>();
  return {
    ...original,
    prepararArchivoAvance: async (...args: Parameters<typeof original.prepararArchivoAvance>) =>
      compuertas.excederLimites
        ? ({ ok: false, error: 'EXCEDE_LIMITES' } as const)
        : original.prepararArchivoAvance(...args),
    planificarRecuperacion: async (...args: Parameters<typeof original.planificarRecuperacion>) => {
      if (compuertas.retener) {
        await new Promise<void>((resolve) => {
          compuertas.pendientes.push(resolve);
        });
      }
      return original.planificarRecuperacion(...args);
    },
  };
});

import { App } from '../../../src/ui/App';
import {
  filaFinnegans,
  finnegansXlsx,
  maestroXlsx,
  personas,
  registroBna,
} from '../../fixtures/synthetic/escenarios.ts';
import { createRandom } from '../../fixtures/synthetic/identities.ts';

const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const NACION = 'BANCO DE LA NACION ARGENTINA';
type Usuario = ReturnType<typeof userEvent.setup>;

function xlsx(bytes: Uint8Array, nombre: string): File {
  const copia = new Uint8Array(new ArrayBuffer(bytes.byteLength));
  copia.set(bytes);
  return new File([copia], nombre, { type: XLSX_MIME });
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  descargas.lista = [];
  compuertas.retener = false;
  compuertas.excederLimites = false;
  compuertas.pendientes = [];
});

function archivos(semilla: number) {
  const [una, otra] = personas(2, semilla);
  if (una === undefined || otra === undefined) throw new Error('personas esperadas');
  const random = createRandom(semilla);
  return {
    finnegans: finnegansXlsx([
      filaFinnegans(una, { Banco: NACION }),
      filaFinnegans(otra, { Banco: null }),
    ]),
    maestro: maestroXlsx([registroBna(una, random), registroBna(otra, random)]),
  };
}

async function cargarExcel(usuario: Usuario, finnegans: Uint8Array, maestro: Uint8Array) {
  await usuario.upload(
    screen.getByLabelText('Archivo de la liquidación', { exact: true }),
    xlsx(finnegans, 'finnegans.xlsx'),
  );
  await usuario.upload(
    screen.getByLabelText('Archivo del maestro', { exact: true }),
    xlsx(maestro, 'maestro.xlsx'),
  );
  await waitFor(() => {
    expect(screen.getByTestId('resumen-carga')).toHaveTextContent(
      'Finnegans: cargada · Maestro: cargado',
    );
  });
}

async function aplicarTiposNacion(usuario: Usuario, codigo: string) {
  for (const selector of screen.getAllByLabelText('Identificador de haberes')) {
    await usuario.selectOptions(selector, codigo);
  }
  await usuario.click(
    screen.getByRole('button', { name: 'Aplicar identificadores de haberes BNA' }),
  );
}

/** Trabajo: tipos de Nación, conciliar, asignar Nación a la fila sin banco y reaplicar. */
async function trabajar(usuario: Usuario) {
  await aplicarTiposNacion(usuario, '0003');
  await usuario.click(screen.getByTestId('boton-conciliar'));
  await screen.findByTestId('conciliacion-vigente');
  await usuario.click(screen.getByTestId('asignar-bna'));
  await screen.findByTestId('nota-actualizacion');
  await usuario.click(screen.getByTestId('nota-ir-tipos-haberes'));
  await aplicarTiposNacion(usuario, '0003');
  await usuario.click(screen.getByTestId('boton-conciliar'));
  await screen.findByTestId('conciliacion-vigente');
}

async function guardar(usuario: Usuario): Promise<string> {
  descargas.lista = [];
  await usuario.click(screen.getByTestId('boton-ir-avance'));
  await usuario.click(screen.getByTestId('boton-guardar-avance'));
  await waitFor(() => {
    expect(descargas.lista.some((d) => d.tipo === 'application/json')).toBe(true);
  });
  const avance = descargas.lista.find((d) => d.tipo === 'application/json');
  if (avance === undefined) throw new Error('avance esperado');
  return new TextDecoder().decode(avance.bytes);
}

async function reiniciar(usuario: Usuario) {
  await usuario.click(screen.getByTestId('boton-reiniciar'));
  await waitFor(() => {
    expect(screen.getByTestId('resumen-carga')).toHaveTextContent('Finnegans: pendiente');
  });
}

async function elegir(usuario: Usuario, texto: string, nombre: string) {
  await usuario.upload(
    screen.getByTestId('entrada-avance'),
    new File([texto], nombre, { type: 'application/json' }),
  );
}

/** Avance válido de los archivos `a` y avance de OTRA liquidación (`b`). */
async function prepararDosAvances(usuario: Usuario) {
  const a = archivos(20261801);
  const b = archivos(20261802);
  await cargarExcel(usuario, b.finnegans, b.maestro);
  await trabajar(usuario);
  const avanceOtro = await guardar(usuario);
  await reiniciar(usuario);
  await cargarExcel(usuario, a.finnegans, a.maestro);
  await trabajar(usuario);
  const avanceValido = await guardar(usuario);
  await reiniciar(usuario);
  await cargarExcel(usuario, a.finnegans, a.maestro);
  return { avanceValido, avanceOtro };
}

async function liberar(indice: number) {
  const soltar = compuertas.pendientes[indice];
  if (soltar === undefined) throw new Error('verificación retenida esperada');
  soltar();
  await new Promise((resolve) => setTimeout(resolve, 30));
}

describe('R3 HIGH · vista previa de un avance anterior', () => {
  it('elegir otro archivo invalida al instante la vista previa anterior y no se puede recuperar', async () => {
    const usuario = userEvent.setup();
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    render(<App />);
    const { avanceValido, avanceOtro } = await prepararDosAvances(usuario);

    await elegir(usuario, avanceValido, 'a.json');
    expect(await screen.findByTestId('aplicar-avance')).toBeEnabled();

    compuertas.retener = true;
    await elegir(usuario, avanceOtro, 'b.json');
    await waitFor(() => {
      expect(compuertas.pendientes).toHaveLength(1);
    });
    // Mientras se verifica el segundo, la vista previa del primero ya no está disponible.
    expect(screen.queryByTestId('previa-avance')).not.toBeInTheDocument();
    expect(screen.queryByTestId('aplicar-avance')).not.toBeInTheDocument();

    await liberar(0);
    expect(await screen.findByTestId('error-avance')).toHaveTextContent(
      'El avance es de otra liquidación',
    );
    expect(screen.queryByTestId('avance-recuperado')).not.toBeInTheDocument();
    expect(screen.getByTestId('estado-tipos-haberes')).not.toHaveTextContent('Completo');
  });

  it('dos verificaciones que terminan en orden inverso: solo la última publica y nada se restaura', async () => {
    const usuario = userEvent.setup();
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    render(<App />);
    const { avanceValido, avanceOtro } = await prepararDosAvances(usuario);

    compuertas.retener = true;
    await elegir(usuario, avanceValido, 'a.json'); // primera: válida
    await elegir(usuario, avanceOtro, 'b.json'); // segunda: otra liquidación
    await waitFor(() => {
      expect(compuertas.pendientes).toHaveLength(2);
    });
    await liberar(1); // termina primero la segunda
    expect(await screen.findByTestId('error-avance')).toHaveTextContent(
      'El avance es de otra liquidación',
    );
    await liberar(0); // la primera termina después: no publica
    expect(screen.getByTestId('error-avance')).toHaveTextContent(
      'El avance es de otra liquidación',
    );
    expect(screen.queryByTestId('previa-avance')).not.toBeInTheDocument();
    expect(screen.queryByTestId('avance-recuperado')).not.toBeInTheDocument();
    expect(screen.getByTestId('estado-tipos-haberes')).not.toHaveTextContent('Completo');
  });

  it('cambiar la corrida con una vista previa abierta la deja sin efecto', async () => {
    const usuario = userEvent.setup();
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    render(<App />);
    const { avanceValido } = await prepararDosAvances(usuario);
    await elegir(usuario, avanceValido, 'a.json');
    await screen.findByTestId('previa-avance');
    // Cambia la corrida: se aplican tipos de haberes a mano.
    await aplicarTiposNacion(usuario, '0000');
    expect(screen.getByTestId('aplicar-avance')).toBeDisabled();
    expect(screen.getByTestId('bloqueo-avance')).toHaveTextContent('Volvé a elegirlo');
    await usuario.click(screen.getByTestId('aplicar-avance'));
    expect(screen.queryByTestId('avance-recuperado')).not.toBeInTheDocument();
    expect(screen.getAllByLabelText('Identificador de haberes')[0]).toHaveValue('0000');
  });
});

describe('R3 MEDIUM · tipos de haberes elegidos y no aplicados', () => {
  it('con una vista previa abierta, elegir un tipo sin aplicar impide recuperar y cancelar lo conserva', async () => {
    const usuario = userEvent.setup();
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    render(<App />);
    const { avanceValido } = await prepararDosAvances(usuario);
    await elegir(usuario, avanceValido, 'a.json');
    const previa = await screen.findByTestId('previa-avance');
    expect(within(previa).getByTestId('aplicar-avance')).toBeEnabled();

    // Borrador: se elige un tipo y NO se pulsa «Aplicar».
    const selector = screen.getAllByLabelText('Identificador de haberes')[0];
    if (selector === undefined) throw new Error('selector esperado');
    await usuario.selectOptions(selector, '0000');

    expect(screen.getByTestId('aplicar-avance')).toBeDisabled();
    expect(screen.getByTestId('bloqueo-avance')).toHaveTextContent(
      'tipos de haberes elegidos sin aplicar',
    );
    await usuario.click(screen.getByTestId('aplicar-avance'));
    expect(screen.queryByTestId('avance-recuperado')).not.toBeInTheDocument();
    // El borrador sigue intacto.
    expect(screen.getAllByLabelText('Identificador de haberes')[0]).toHaveValue('0000');

    await usuario.click(screen.getByTestId('cancelar-avance'));
    expect(screen.queryByTestId('previa-avance')).not.toBeInTheDocument();
    expect(screen.getAllByLabelText('Identificador de haberes')[0]).toHaveValue('0000');
  });

  it('si el borrador se deja sin elegir, la misma vista previa vuelve a poder recuperarse', async () => {
    const usuario = userEvent.setup();
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    render(<App />);
    const { avanceValido } = await prepararDosAvances(usuario);
    await elegir(usuario, avanceValido, 'a.json');
    await screen.findByTestId('previa-avance');
    const selector = screen.getAllByLabelText('Identificador de haberes')[0];
    if (selector === undefined) throw new Error('selector esperado');
    await usuario.selectOptions(selector, '0000');
    expect(screen.getByTestId('aplicar-avance')).toBeDisabled();
    await usuario.selectOptions(selector, '');
    expect(screen.getByTestId('aplicar-avance')).toBeEnabled();
    await usuario.click(screen.getByTestId('aplicar-avance'));
    expect(await screen.findByTestId('avance-recuperado')).toBeInTheDocument();
    expect(screen.getByTestId('estado-tipos-haberes')).toHaveTextContent('Completo');
  });
});

describe('R3 MEDIUM · no se entrega un avance que no se podría recuperar', () => {
  it('si excede los límites, no descarga nada y lo explica', async () => {
    const usuario = userEvent.setup();
    render(<App />);
    const a = archivos(20261803);
    await cargarExcel(usuario, a.finnegans, a.maestro);
    compuertas.excederLimites = true;
    await usuario.click(screen.getByTestId('boton-ir-avance'));
    await usuario.click(screen.getByTestId('boton-guardar-avance'));
    expect(await screen.findByTestId('error-guardar-avance')).toHaveTextContent(
      'No se descargó ningún archivo',
    );
    expect(descargas.lista).toHaveLength(0);
  });
});
