// @vitest-environment jsdom
// F16-D (D-107) — guardar y recuperar el avance desde la App: guardar → reiniciar → volver a
// cargar los Excel → elegir el avance → vista previa → recuperar (tipos de haberes y decisión
// aplicados, conciliación automática, nada de TXT). Errores: otra liquidación, archivo dañado,
// corrida con trabajo, archivos cambiados entre la vista previa y la confirmación, cancelar.
// Datos 100 % sintéticos.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

const descargas = vi.hoisted(() => ({
  lista: [] as { nombre: string; tipo: string; bytes: Uint8Array }[],
}));

vi.mock('../../../src/export/download', async (importOriginal) => {
  const original = await importOriginal<typeof import('../../../src/export/download')>();
  return {
    ...original,
    downloadBytes: (bytes: Uint8Array, nombre: string, tipo: string) => {
      descargas.lista.push({ nombre, tipo, bytes });
    },
  };
});

const plan = vi.hoisted(() => ({ compuerta: null as Promise<void> | null }));

vi.mock('../../../src/run/archivoSesion', async (importOriginal) => {
  const original = await importOriginal<typeof import('../../../src/run/archivoSesion')>();
  return {
    ...original,
    planificarRecuperacion: async (...args: Parameters<typeof original.planificarRecuperacion>) => {
      const compuerta = plan.compuerta;
      if (compuerta !== null) await compuerta;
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
  plan.compuerta = null;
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

/** Trabajo del operador: tipo de haberes de Nación, conciliar y asignar Nación a la fila sin banco. */
async function trabajar(usuario: Usuario) {
  for (const selector of screen.getAllByLabelText('Identificador de haberes')) {
    await usuario.selectOptions(selector, '0003');
  }
  await usuario.click(
    screen.getByRole('button', { name: 'Aplicar identificadores de haberes BNA' }),
  );
  await usuario.click(screen.getByTestId('boton-conciliar'));
  await screen.findByTestId('conciliacion-vigente');
  await usuario.click(screen.getByTestId('asignar-bna'));
  await screen.findByTestId('nota-actualizacion');
  // Tras asignar el banco, se reaplican los tipos (ahora con la fila nueva) y se concilia.
  await usuario.click(screen.getByTestId('nota-ir-tipos-haberes'));
  for (const selector of screen.getAllByLabelText('Identificador de haberes')) {
    await usuario.selectOptions(selector, '0003');
  }
  await usuario.click(
    screen.getByRole('button', { name: 'Aplicar identificadores de haberes BNA' }),
  );
  await usuario.click(screen.getByTestId('boton-conciliar'));
  await screen.findByTestId('conciliacion-vigente');
}

async function guardarAvance(usuario: Usuario): Promise<string> {
  await usuario.click(screen.getByTestId('boton-ir-avance'));
  expect(screen.getByTestId('pantalla-cargar')).toBeVisible();
  await usuario.click(screen.getByTestId('boton-guardar-avance'));
  await waitFor(() => {
    expect(descargas.lista.some((d) => d.tipo === 'application/json')).toBe(true);
  });
  const avance = descargas.lista.find((d) => d.tipo === 'application/json');
  if (avance === undefined) throw new Error('avance esperado');
  expect(avance.nombre).toMatch(/^avance-conciliacion-\d{4}-\d{2}-\d{2}-\d{4}\.json$/);
  return new TextDecoder().decode(avance.bytes);
}

async function elegirAvance(usuario: Usuario, texto: string) {
  await usuario.upload(
    screen.getByTestId('entrada-avance'),
    new File([texto], 'avance.json', { type: 'application/json' }),
  );
}

async function reiniciar(usuario: Usuario) {
  await usuario.click(screen.getByTestId('boton-reiniciar'));
  await waitFor(() => {
    expect(screen.getByTestId('resumen-carga')).toHaveTextContent('Finnegans: pendiente');
  });
}

describe('F16-D · guardar y recuperar el avance', () => {
  it('recupera tipos de haberes y decisiones sobre los mismos Excel, con vista previa y sin TXT', async () => {
    const usuario = userEvent.setup();
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    render(<App />);
    const { finnegans, maestro } = archivos(20261701);
    await cargarExcel(usuario, finnegans, maestro);
    await trabajar(usuario);
    const texto = await guardarAvance(usuario);

    await reiniciar(usuario);
    expect(screen.getByTestId('entrada-avance')).toBeDisabled();
    await cargarExcel(usuario, finnegans, maestro);
    expect(screen.getByTestId('estado-tipos-haberes')).not.toHaveTextContent('Completo');
    await elegirAvance(usuario, texto);

    const previa = await screen.findByTestId('previa-avance');
    expect(within(previa).getByTestId('avance-se-recupera')).toHaveTextContent(
      'Tipos de haberes de Banco Nación (1).',
    );
    expect(within(previa).getByTestId('avance-se-recupera')).toHaveTextContent(
      'Decisiones tomadas (1).',
    );
    expect(within(previa).getByTestId('avance-se-recupera')).toHaveTextContent(
      'Empleados sin banco en Finnegans asignados a Banco Nación (1).',
    );
    expect(within(previa).getByTestId('avance-no-se-recupera')).toHaveTextContent(
      'Nunca se guardan: configuración de la empresa, datos de envío, TXT ni manifiestos.',
    );
    // Nada se aplicó todavía.
    expect(screen.getByTestId('estado-tipos-haberes')).not.toHaveTextContent('Completo');

    await usuario.click(within(previa).getByTestId('aplicar-avance'));
    const recuperado = await screen.findByTestId('avance-recuperado');
    expect(recuperado).toHaveTextContent('Recuperar no prepara ni habilita pagos');
    expect(screen.getByTestId('estado-tipos-haberes')).toHaveTextContent('Completo');
    // El panel de Nación muestra la aplicación recuperada como aplicada.
    expect(screen.getByTestId('resultado-identificador-haberes-bna')).toBeInTheDocument();
    expect(screen.getAllByLabelText('Identificador de haberes')[0]).toHaveValue('0003');
    // Se concilia solo y la decisión quedó aplicada (no vuelve a pedirse).
    await screen.findByTestId('conciliacion-vigente');
    expect(screen.queryByTestId('asignar-bna')).not.toBeInTheDocument();
    expect(screen.getByTestId('decisiones-aplicadas').querySelectorAll('[data-id]')).toHaveLength(
      1,
    );
    // Ningún TXT ni manifiesto se restaura.
    expect(screen.queryByTestId('tecnico-nacion-preparado')).not.toBeInTheDocument();
    expect(screen.getByTestId('entrada-avance')).toBeDisabled();
  });

  it('cancelar la vista previa no aplica nada', async () => {
    const usuario = userEvent.setup();
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    render(<App />);
    const { finnegans, maestro } = archivos(20261702);
    await cargarExcel(usuario, finnegans, maestro);
    await trabajar(usuario);
    const texto = await guardarAvance(usuario);
    await reiniciar(usuario);
    await cargarExcel(usuario, finnegans, maestro);
    await elegirAvance(usuario, texto);
    await usuario.click(await screen.findByTestId('cancelar-avance'));
    expect(screen.queryByTestId('previa-avance')).not.toBeInTheDocument();
    expect(screen.getByTestId('estado-tipos-haberes')).not.toHaveTextContent('Completo');
    expect(screen.getByTestId('entrada-avance')).toBeEnabled();
  });

  it('rechaza el avance de otra liquidación y un archivo editado, sin aplicar nada', async () => {
    const usuario = userEvent.setup();
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    render(<App />);
    const { finnegans, maestro } = archivos(20261703);
    await cargarExcel(usuario, finnegans, maestro);
    await trabajar(usuario);
    const texto = await guardarAvance(usuario);
    await reiniciar(usuario);

    const otros = archivos(20261704);
    await cargarExcel(usuario, otros.finnegans, maestro);
    await elegirAvance(usuario, texto);
    expect(await screen.findByTestId('error-avance')).toHaveTextContent(
      'El avance es de otra liquidación',
    );

    await reiniciar(usuario);
    await cargarExcel(usuario, finnegans, maestro);
    await elegirAvance(usuario, texto.replace('"0003"', '"0000"'));
    expect(await screen.findByTestId('error-avance')).toHaveTextContent(
      'está dañado o fue modificado',
    );
    await elegirAvance(usuario, '{"hola": 1}');
    expect(await screen.findByTestId('error-avance')).toHaveTextContent(
      'no es un archivo de avance',
    );
    expect(screen.getByTestId('estado-tipos-haberes')).not.toHaveTextContent('Completo');
  });

  it('no se recupera sobre una corrida con trabajo ni si los archivos cambian antes de confirmar', async () => {
    const usuario = userEvent.setup();
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    render(<App />);
    const { finnegans, maestro } = archivos(20261705);
    await cargarExcel(usuario, finnegans, maestro);
    await trabajar(usuario);
    const texto = await guardarAvance(usuario);
    // Con trabajo: deshabilitado y explicado.
    expect(screen.getByTestId('entrada-avance')).toBeDisabled();
    expect(screen.getByTestId('motivo-recuperar-avance')).toHaveTextContent(
      'Solo sobre archivos recién cargados',
    );

    await reiniciar(usuario);
    await cargarExcel(usuario, finnegans, maestro);
    await elegirAvance(usuario, texto);
    await screen.findByTestId('previa-avance');
    // Entre la vista previa y la confirmación cambia la corrida (configuración de tipos).
    const selector = screen.getAllByLabelText('Identificador de haberes')[0];
    if (selector === undefined) throw new Error('selector esperado');
    await usuario.selectOptions(selector, '0000');
    await usuario.click(
      screen.getByRole('button', { name: 'Aplicar identificadores de haberes BNA' }),
    );
    // R3: la vista previa queda bloqueada antes de confirmar y explica qué hacer.
    expect(screen.getByTestId('aplicar-avance')).toBeDisabled();
    expect(screen.getByTestId('bloqueo-avance')).toHaveTextContent(
      'La corrida cambió después de elegir el avance',
    );
    await usuario.click(screen.getByTestId('aplicar-avance'));
    expect(screen.queryByTestId('avance-recuperado')).not.toBeInTheDocument();
  });

  it('guardar exige resultados al día si hay decisiones y avisa los cambios del maestro', async () => {
    const usuario = userEvent.setup();
    render(<App />);
    await usuario.click(screen.getByTestId('boton-ir-avance'));
    expect(screen.getByTestId('boton-guardar-avance')).toBeDisabled();
    expect(screen.getByTestId('motivo-guardar-avance')).toHaveTextContent(
      'Cargá la liquidación y el maestro.',
    );
    const { finnegans, maestro } = archivos(20261706);
    await cargarExcel(usuario, finnegans, maestro);
    await trabajar(usuario);
    // Un cambio de configuración invalida el resultado: con decisiones, no se guarda.
    const selector = screen.getAllByLabelText('Identificador de haberes')[0];
    if (selector === undefined) throw new Error('selector esperado');
    await usuario.selectOptions(selector, '0000');
    expect(screen.getByTestId('boton-guardar-avance')).toBeDisabled();
    expect(screen.getByTestId('motivo-guardar-avance')).toHaveTextContent('Conciliá antes');
    expect(screen.queryByTestId('aviso-avance-maestro')).not.toBeInTheDocument();
  });

  it('si cambia un Excel mientras se verifica el avance, no aparece una vista previa vieja', async () => {
    const usuario = userEvent.setup();
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    render(<App />);
    const { finnegans, maestro } = archivos(20261707);
    await cargarExcel(usuario, finnegans, maestro);
    await trabajar(usuario);
    const texto = await guardarAvance(usuario);
    await reiniciar(usuario);
    await cargarExcel(usuario, finnegans, maestro);

    let liberar!: () => void;
    plan.compuerta = new Promise<void>((resolve) => {
      liberar = resolve;
    });
    await elegirAvance(usuario, texto);
    expect(await screen.findByText(/Verificando el avance/)).toBeInTheDocument();
    // Se reemplaza el maestro (sin trabajo: no pide confirmación) antes de terminar.
    await usuario.upload(
      screen.getByLabelText('Archivo del maestro', { exact: true }),
      xlsx(archivos(20261708).maestro, 'otro.xlsx'),
    );
    await waitFor(() => {
      expect(screen.queryByText(/Verificando el avance/)).not.toBeInTheDocument();
    });
    plan.compuerta = null;
    liberar();
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(screen.queryByTestId('previa-avance')).not.toBeInTheDocument();
    expect(screen.queryByTestId('error-avance')).not.toBeInTheDocument();
  });
});
