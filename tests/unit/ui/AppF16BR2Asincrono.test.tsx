// @vitest-environment jsdom
// F16-B · R2 #1 P2-2: una lectura de Excel iniciada antes de reiniciar la corrida no puede
// repoblar la corrida nueva, aunque termine después del reinicio. Datos 100 % sintéticos.
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

const control = vi.hoisted(() => ({ liberar: null as null | (() => void) }));

vi.mock('../../../src/ui/orquestacion', async (importOriginal) => {
  const original = await importOriginal<typeof import('../../../src/ui/orquestacion')>();
  return {
    ...original,
    // La lectura real queda retenida hasta que la prueba la libere.
    leerFinnegansDeArchivo: async (bytes: Uint8Array) => {
      await new Promise<void>((resolver) => {
        control.liberar = resolver;
      });
      return original.leerFinnegansDeArchivo(bytes);
    },
  };
});

import { App } from '../../../src/ui/App';
import { filaFinnegans, finnegansXlsx, personas } from '../../fixtures/synthetic/escenarios.ts';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  control.liberar = null;
});

describe('R2 #1 P2-2 · lectura asíncrona en curso al reiniciar', () => {
  it('la lectura iniciada antes del reinicio no carga nada en la corrida nueva', async () => {
    const usuario = userEvent.setup();
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    render(<App />);
    const [una] = personas(1, 20261216);
    if (una === undefined) throw new Error('persona esperada');
    const bytes = finnegansXlsx([filaFinnegans(una, { Banco: 'BANCO DE LA NACION ARGENTINA' })]);
    const copia = new Uint8Array(new ArrayBuffer(bytes.byteLength));
    copia.set(bytes);
    await usuario.upload(
      screen.getByLabelText('Archivo de la liquidación', { exact: true }),
      new File([copia], 'finnegans.xlsx'),
    );
    await waitFor(() => {
      expect(control.liberar).not.toBeNull();
    });

    await usuario.click(screen.getByTestId('boton-reiniciar'));
    await act(async () => {
      control.liberar?.();
      await new Promise((resolver) => setTimeout(resolver, 50));
    });

    expect(screen.getByTestId('resumen-carga')).toHaveTextContent('Finnegans: pendiente');
    expect(screen.getByTestId('estado-finnegans')).toHaveTextContent('Sin cargar.');
    expect(screen.queryByTestId('confirmacion-reemplazo')).not.toBeInTheDocument();
  });

  it('control: sin reinicio, la misma lectura retenida sí se carga al liberarse', async () => {
    const usuario = userEvent.setup();
    render(<App />);
    const [una] = personas(1, 20261217);
    if (una === undefined) throw new Error('persona esperada');
    const bytes = finnegansXlsx([filaFinnegans(una, { Banco: 'BANCO DE LA NACION ARGENTINA' })]);
    const copia = new Uint8Array(new ArrayBuffer(bytes.byteLength));
    copia.set(bytes);
    await usuario.upload(
      screen.getByLabelText('Archivo de la liquidación', { exact: true }),
      new File([copia], 'finnegans.xlsx'),
    );
    await waitFor(() => {
      expect(control.liberar).not.toBeNull();
    });
    await act(async () => {
      control.liberar?.();
      await new Promise((resolver) => setTimeout(resolver, 50));
    });
    await waitFor(() => {
      expect(screen.getByTestId('resumen-carga')).toHaveTextContent('Finnegans: cargada');
    });
  });
});
