// @vitest-environment jsdom
// F16-B · correcciones de la revisión Codex R2 #1 (P2-1, P2-2 y P2-3): un reemplazo de archivo
// nunca se aplica con una advertencia desactualizada, el reinicio descarta reemplazos
// pendientes y los borradores de tipos de haberes se advierten antes de perderse.
// Datos 100 % sintéticos.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../../src/ui/App';
import {
  filaFinnegans,
  finnegansXlsx,
  maestroXlsx,
  personas,
  registroBna,
} from '../../fixtures/synthetic/escenarios.ts';
import {
  createRandom,
  syntheticCbu,
  syntheticCuenta,
} from '../../fixtures/synthetic/identities.ts';

const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const NACION = 'BANCO DE LA NACION ARGENTINA';
type Usuario = ReturnType<typeof userEvent.setup>;

function archivo(bytes: Uint8Array, nombre: string): File {
  const copia = new Uint8Array(new ArrayBuffer(bytes.byteLength));
  copia.set(bytes);
  return new File([copia], nombre, { type: XLSX_MIME });
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function insumos(semilla: number) {
  const [una, dos] = personas(2, semilla);
  if (una === undefined || dos === undefined) throw new Error('personas esperadas');
  const random = createRandom(semilla);
  return {
    finnegans: finnegansXlsx([
      filaFinnegans(una, { Banco: NACION }),
      filaFinnegans(dos, { Banco: NACION }),
    ]),
    maestro: maestroXlsx([registroBna(una, random), registroBna(dos, random)]),
  };
}

async function cargar(usuario: Usuario, semilla: number) {
  const datos = insumos(semilla);
  await usuario.upload(
    screen.getByLabelText('Archivo de la liquidación', { exact: true }),
    archivo(datos.finnegans, 'finnegans.xlsx'),
  );
  await usuario.upload(
    screen.getByLabelText('Archivo del maestro', { exact: true }),
    archivo(datos.maestro, 'maestro.xlsx'),
  );
  await waitFor(() => {
    expect(screen.getByTestId('resumen-carga')).toHaveTextContent(
      'Finnegans: cargada · Maestro: cargado',
    );
  });
  return datos;
}

async function conciliar(usuario: Usuario) {
  await usuario.click(screen.getByTestId('boton-conciliar'));
  await waitFor(() => {
    expect(screen.getByTestId('conciliacion-vigente')).toBeInTheDocument();
  });
}

async function editarCbuDelPrimero(usuario: Usuario, semilla: number) {
  await usuario.click(screen.getByTestId('ver-fila-0'));
  await usuario.click(screen.getByTestId('boton-editar-CBU'));
  await usuario.clear(screen.getByTestId('entrada-CBU'));
  await usuario.type(
    screen.getByTestId('entrada-CBU'),
    syntheticCbu('011', '0004', syntheticCuenta(createRandom(semilla))),
  );
  await usuario.click(screen.getByTestId('guardar-CBU'));
}

const revision = () => screen.getByTestId('revision-maestro');

describe('R2 #1 P2-1 · la advertencia de reemplazo se revalida al confirmar', () => {
  it('si la corrida cambió mientras esperaba, no reemplaza y pide confirmar la lista nueva', async () => {
    const usuario = userEvent.setup();
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    render(<App />);
    const { maestro } = await cargar(usuario, 20261210);
    await conciliar(usuario);
    await editarCbuDelPrimero(usuario, 51);
    await waitFor(() => {
      expect(revision()).toHaveTextContent('Versión del maestro: 1');
    });

    // Se elige otro maestro: la advertencia describe 1 cambio.
    await usuario.click(screen.getByTestId('nav-cargar'));
    await usuario.upload(
      screen.getByLabelText('Archivo del maestro', { exact: true }),
      archivo(maestro, 'maestro.xlsx'),
    );
    const aviso = await screen.findByTestId('confirmacion-reemplazo');
    expect(within(aviso).getByTestId('perdidas-reemplazo')).toHaveTextContent(
      'Los 1 cambio(s) hechos en el maestro',
    );

    // Con la confirmación pendiente, el operador hace OTRA corrección.
    await conciliar(usuario);
    await usuario.click(screen.getByTestId('nav-revisar'));
    await editarCbuDelPrimero(usuario, 52);
    await waitFor(() => {
      expect(revision()).toHaveTextContent('Versión del maestro: 2');
    });

    // Confirmar la advertencia vieja NO aplica el reemplazo: muestra la lista actualizada.
    await usuario.click(screen.getByTestId('nav-cargar'));
    await usuario.click(screen.getByTestId('confirmar-reemplazo'));
    expect(screen.getByTestId('reemplazo-actualizado')).toBeInTheDocument();
    expect(screen.getByTestId('perdidas-reemplazo')).toHaveTextContent(
      'Los 2 cambio(s) hechos en el maestro',
    );
    expect(revision()).toHaveTextContent('Versión del maestro: 2');

    // Cancelar conserva las dos correcciones.
    await usuario.click(screen.getByTestId('cancelar-reemplazo'));
    expect(screen.queryByTestId('confirmacion-reemplazo')).not.toBeInTheDocument();
    expect(revision()).toHaveTextContent('Versión del maestro: 2');
  });

  it('con la lista vigente, una nueva confirmación explícita sí reemplaza', async () => {
    const usuario = userEvent.setup();
    render(<App />);
    const { maestro } = await cargar(usuario, 20261211);
    await conciliar(usuario);
    await editarCbuDelPrimero(usuario, 53);
    await usuario.click(screen.getByTestId('nav-cargar'));
    await usuario.upload(
      screen.getByLabelText('Archivo del maestro', { exact: true }),
      archivo(maestro, 'maestro.xlsx'),
    );
    await screen.findByTestId('confirmacion-reemplazo');
    // Sin cambios en la corrida desde la advertencia, la confirmación se aplica.
    await usuario.click(screen.getByTestId('confirmar-reemplazo'));
    await waitFor(() => {
      expect(revision()).toHaveTextContent('Versión del maestro: 0');
    });
    expect(screen.queryByTestId('reemplazo-actualizado')).not.toBeInTheDocument();
  });
});

describe('R2 #1 P2-2 · reiniciar descarta reemplazos pendientes', () => {
  it('el reemplazo pendiente desaparece y no puede aplicarse sobre la corrida nueva', async () => {
    const usuario = userEvent.setup();
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    render(<App />);
    const { maestro } = await cargar(usuario, 20261212);
    await conciliar(usuario);
    await editarCbuDelPrimero(usuario, 54);
    await usuario.click(screen.getByTestId('nav-cargar'));
    await usuario.upload(
      screen.getByLabelText('Archivo del maestro', { exact: true }),
      archivo(maestro, 'maestro.xlsx'),
    );
    await screen.findByTestId('confirmacion-reemplazo');

    await usuario.click(screen.getByTestId('boton-reiniciar'));
    expect(screen.queryByTestId('confirmacion-reemplazo')).not.toBeInTheDocument();
    expect(screen.queryByTestId('confirmar-reemplazo')).not.toBeInTheDocument();
    expect(screen.getByTestId('resumen-carga')).toHaveTextContent(
      'Finnegans: pendiente · Maestro: pendiente',
    );
    expect(screen.queryByTestId('revision-maestro')).not.toBeInTheDocument();
  });
});

describe('R2 #1 P2-3 · borradores de tipos de haberes', () => {
  it('un identificador elegido y no aplicado se advierte; cancelar lo conserva exactamente', async () => {
    const usuario = userEvent.setup();
    render(<App />);
    const { finnegans } = await cargar(usuario, 20261213);
    const selector = screen.getAllByLabelText('Identificador de haberes')[0];
    if (selector === undefined) throw new Error('selector esperado');
    await usuario.selectOptions(selector, '0003');

    await usuario.upload(
      screen.getByLabelText('Archivo de la liquidación', { exact: true }),
      archivo(finnegans, 'finnegans.xlsx'),
    );
    const aviso = await screen.findByTestId('confirmacion-reemplazo');
    const lista = within(aviso).getByTestId('perdidas-reemplazo');
    expect(lista).toHaveTextContent(
      'Los identificadores de haberes de Banco Nación elegidos y todavía no aplicados.',
    );
    // No se confunde con una selección aplicada.
    expect(lista).not.toHaveTextContent('Las selecciones aplicadas');

    await usuario.click(screen.getByTestId('cancelar-reemplazo'));
    expect(screen.getAllByLabelText('Identificador de haberes')[0]).toHaveValue('0003');
  });

  it('aplicada y sin cambios no es borrador; aplicar parcialmente tampoco cuenta como borrador', async () => {
    const usuario = userEvent.setup();
    render(<App />);
    const { finnegans } = await cargar(usuario, 20261214);
    for (const selector of screen.getAllByLabelText('Identificador de haberes')) {
      await usuario.selectOptions(selector, '0003');
    }
    await usuario.click(
      screen.getByRole('button', { name: 'Aplicar identificadores de haberes BNA' }),
    );
    await usuario.upload(
      screen.getByLabelText('Archivo de la liquidación', { exact: true }),
      archivo(finnegans, 'finnegans.xlsx'),
    );
    const lista = within(await screen.findByTestId('confirmacion-reemplazo')).getByTestId(
      'perdidas-reemplazo',
    );
    expect(lista).toHaveTextContent(
      'Las selecciones aplicadas de identificador de haberes de Banco Nación.',
    );
    expect(lista).not.toHaveTextContent('elegidos y todavía no aplicados');
  });

  it('sin selecciones ni borradores, reemplazar la liquidación no pide confirmación', async () => {
    const usuario = userEvent.setup();
    render(<App />);
    const { finnegans } = await cargar(usuario, 20261215);
    await usuario.upload(
      screen.getByLabelText('Archivo de la liquidación', { exact: true }),
      archivo(finnegans, 'finnegans.xlsx'),
    );
    await waitFor(() => {
      expect(screen.getByTestId('estado-finnegans')).toHaveTextContent('Cargada');
    });
    expect(screen.queryByTestId('confirmacion-reemplazo')).not.toBeInTheDocument();
  });
});
