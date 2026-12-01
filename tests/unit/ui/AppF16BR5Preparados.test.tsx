// @vitest-environment jsdom
// F16-B · R2 #5 P2-2: reemplazar la liquidación o el maestro con un TXT preparado y todavía
// no descargado pide confirmación y lo advierte (ambos bancos). Cancelar conserva la
// preparación; confirmar la descarta. Los paneles de generación se sustituyen por dobles que
// solo informan «preparado / no preparado» a la App (la vigencia y la entrega de un solo uso
// del panel real se prueban en `PanelGeneracionTecnicaPreparacion.test.tsx` y en E2E).
// Datos 100 % sintéticos.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useEffect } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const montados = vi.hoisted(() => ({ nacion: 0, patagonia: 0 }));

vi.mock('../../../src/ui/PanelGeneracionTecnicaBna', () => ({
  PanelGeneracionTecnicaBna: (props: {
    readonly notificarPreparacion?: (preparada: boolean) => void;
  }) => <DobleGeneracion sufijo="nacion" notificar={props.notificarPreparacion} />,
}));
vi.mock('../../../src/ui/PanelGeneracionTecnicaPatagonia', () => ({
  PanelGeneracionTecnicaPatagonia: (props: {
    readonly notificarPreparacion?: (preparada: boolean) => void;
  }) => <DobleGeneracion sufijo="patagonia" notificar={props.notificarPreparacion} />,
}));

function DobleGeneracion({
  sufijo,
  notificar,
}: {
  readonly sufijo: 'nacion' | 'patagonia';
  readonly notificar: ((preparada: boolean) => void) | undefined;
}) {
  useEffect(() => {
    montados[sufijo] += 1;
    return () => {
      montados[sufijo] -= 1;
    };
  }, [sufijo]);
  return (
    <div>
      <button
        type="button"
        data-testid={`doble-preparar-${sufijo}`}
        onClick={() => notificar?.(true)}
      >
        preparar
      </button>
      <button
        type="button"
        data-testid={`doble-descargar-${sufijo}`}
        onClick={() => notificar?.(false)}
      >
        descargar
      </button>
    </div>
  );
}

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

const AVISO_NACION = 'El TXT de Banco Nación preparado y todavía no descargado';
const AVISO_PATAGONIA = 'El TXT de Banco Patagonia preparado y todavía no descargado';

function archivo(bytes: Uint8Array, nombre: string): File {
  const copia = new Uint8Array(new ArrayBuffer(bytes.byteLength));
  copia.set(bytes);
  return new File([copia], nombre, { type: XLSX_MIME });
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

async function prepararCorrida(usuario: Usuario, semilla: number) {
  const [una, dos] = personas(2, semilla);
  if (una === undefined || dos === undefined) throw new Error('personas esperadas');
  const random = createRandom(semilla);
  const finnegans = finnegansXlsx([
    filaFinnegans(una, { Banco: NACION }),
    filaFinnegans(dos, { Banco: NACION }),
  ]);
  const maestro = maestroXlsx([registroBna(una, random), registroBna(dos, random)]);
  await usuario.upload(
    screen.getByLabelText('Archivo de la liquidación', { exact: true }),
    archivo(finnegans, 'finnegans.xlsx'),
  );
  await usuario.upload(
    screen.getByLabelText('Archivo del maestro', { exact: true }),
    archivo(maestro, 'maestro.xlsx'),
  );
  await waitFor(() => {
    expect(screen.getByTestId('resumen-carga')).toHaveTextContent(
      'Finnegans: cargada · Maestro: cargado',
    );
  });
  await usuario.click(screen.getByTestId('boton-conciliar'));
  await screen.findByTestId('conciliacion-vigente');
  await usuario.click(screen.getByTestId('nav-descargar'));
  return { finnegans, maestro };
}

async function reemplazar(usuario: Usuario, origen: 'finnegans' | 'maestro', bytes: Uint8Array) {
  await usuario.click(screen.getByTestId('nav-cargar'));
  await usuario.upload(
    screen.getByLabelText(
      origen === 'finnegans' ? 'Archivo de la liquidación' : 'Archivo del maestro',
      { exact: true },
    ),
    archivo(bytes, `${origen}.xlsx`),
  );
}

describe('R2 #5 P2-2 · TXT preparado y no descargado', () => {
  it('maestro: el TXT de Banco Nación preparado se advierte; cancelar lo conserva y confirmar lo descarta', async () => {
    const usuario = userEvent.setup();
    render(<App />);
    const { maestro } = await prepararCorrida(usuario, 20261520);
    await usuario.click(screen.getByTestId('doble-preparar-nacion'));

    // Sin cambios en el maestro ni decisiones: el único trabajo en juego es el TXT.
    await reemplazar(usuario, 'maestro', maestro);
    const aviso = await screen.findByTestId('confirmacion-reemplazo-maestro');
    const perdidas = within(aviso).getByTestId('perdidas-reemplazo');
    expect(perdidas).toHaveTextContent(AVISO_NACION);
    expect(perdidas).not.toHaveTextContent(AVISO_PATAGONIA);

    await usuario.click(within(aviso).getByTestId('cancelar-reemplazo'));
    // La corrida y la preparación siguen vigentes.
    expect(screen.getByTestId('conciliacion-vigente')).toBeInTheDocument();
    expect(montados.nacion).toBe(1);

    await reemplazar(usuario, 'maestro', maestro);
    await usuario.click(await screen.findByTestId('confirmar-reemplazo'));
    await waitFor(() => {
      expect(screen.queryByTestId('conciliacion-vigente')).not.toBeInTheDocument();
    });
    // El panel (y su preparación) se desmonta: no hay TXT obsoleto reutilizable.
    expect(montados.nacion).toBe(0);
    expect(screen.queryByTestId('doble-preparar-nacion')).not.toBeInTheDocument();
  });

  it('liquidación: el TXT de Banco Patagonia preparado se advierte junto con el resto', async () => {
    const usuario = userEvent.setup();
    render(<App />);
    const { finnegans } = await prepararCorrida(usuario, 20261521);
    await usuario.click(screen.getByTestId('doble-preparar-patagonia'));

    await reemplazar(usuario, 'finnegans', finnegans);
    const aviso = await screen.findByTestId('confirmacion-reemplazo-finnegans');
    const perdidas = within(aviso).getByTestId('perdidas-reemplazo');
    expect(perdidas).toHaveTextContent(AVISO_PATAGONIA);
    expect(perdidas).not.toHaveTextContent(AVISO_NACION);

    await usuario.click(within(aviso).getByTestId('cancelar-reemplazo'));
    expect(screen.getByTestId('conciliacion-vigente')).toBeInTheDocument();
    expect(montados.patagonia).toBe(1);

    await reemplazar(usuario, 'finnegans', finnegans);
    await usuario.click(await screen.findByTestId('confirmar-reemplazo'));
    await waitFor(() => {
      expect(screen.queryByTestId('conciliacion-vigente')).not.toBeInTheDocument();
    });
    expect(montados.patagonia).toBe(0);
  });

  it('ambos bancos preparados se advierten; un TXT ya descargado no se advierte', async () => {
    const usuario = userEvent.setup();
    render(<App />);
    const { maestro } = await prepararCorrida(usuario, 20261522);
    await usuario.click(screen.getByTestId('doble-preparar-nacion'));
    await usuario.click(screen.getByTestId('doble-preparar-patagonia'));
    await reemplazar(usuario, 'maestro', maestro);
    const perdidas = within(
      await screen.findByTestId('confirmacion-reemplazo-maestro'),
    ).getByTestId('perdidas-reemplazo');
    expect(perdidas).toHaveTextContent(AVISO_NACION);
    expect(perdidas).toHaveTextContent(AVISO_PATAGONIA);
    // El mensaje no incluye datos de la corrida (solo texto fijo).
    expect(perdidas.textContent).not.toMatch(/\d{11}/);
    await usuario.click(screen.getByTestId('cancelar-reemplazo'));

    // Descargados (la preparación se consume): reemplazar ya no pide confirmación.
    await usuario.click(screen.getByTestId('nav-descargar'));
    await usuario.click(screen.getByTestId('doble-descargar-nacion'));
    await usuario.click(screen.getByTestId('doble-descargar-patagonia'));
    await reemplazar(usuario, 'maestro', maestro);
    await waitFor(() => {
      expect(screen.queryByTestId('conciliacion-vigente')).not.toBeInTheDocument();
    });
    expect(screen.queryByTestId('confirmacion-reemplazo')).not.toBeInTheDocument();
  });

  it('una preparación hecha mientras espera la confirmación obliga a confirmar de nuevo', async () => {
    const usuario = userEvent.setup();
    render(<App />);
    const { maestro } = await prepararCorrida(usuario, 20261523);
    await usuario.click(screen.getByTestId('doble-preparar-nacion'));
    await reemplazar(usuario, 'maestro', maestro);
    await screen.findByTestId('confirmacion-reemplazo-maestro');
    expect(screen.getByTestId('perdidas-reemplazo')).not.toHaveTextContent(AVISO_PATAGONIA);

    // Mientras espera, se prepara el TXT del otro banco.
    await usuario.click(screen.getByTestId('nav-descargar'));
    await usuario.click(screen.getByTestId('doble-preparar-patagonia'));
    await usuario.click(screen.getByTestId('nav-cargar'));
    await usuario.click(screen.getByTestId('confirmar-reemplazo'));
    // La lista se recalcula con el TXT nuevo y exige una confirmación nueva.
    expect(await screen.findByTestId('reemplazo-actualizado')).toBeInTheDocument();
    expect(screen.getByTestId('perdidas-reemplazo')).toHaveTextContent(AVISO_PATAGONIA);
    expect(screen.getByTestId('conciliacion-vigente')).toBeInTheDocument();
    expect(montados.patagonia).toBe(1);
  });
});
