// @vitest-environment jsdom
// F16-B · R2 #5 P2-1: reiniciar descarta las preparaciones de prellenado anteriores. Un
// prellenado retenido (importación controlada) que termina después del reinicio no aparece
// en la corrida nueva. Datos 100 % sintéticos.
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

const control = vi.hoisted(() => ({ liberarImportacion: null as null | (() => void) }));

vi.mock('../../../src/import/master/plantillaMaestro', async (importOriginal) => {
  const original =
    await importOriginal<typeof import('../../../src/import/master/plantillaMaestro')>();
  await new Promise<void>((resolver) => {
    control.liberarImportacion = resolver;
  });
  return original;
});

import { App } from '../../../src/ui/App';
import { filaFinnegans, finnegansXlsx, personas } from '../../fixtures/synthetic/escenarios.ts';

const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('R2 #5 P2-1 · reinicio con un prellenado en curso', () => {
  it('el prellenado iniciado antes de reiniciar no aparece en la corrida nueva', async () => {
    const usuario = userEvent.setup();
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    render(<App />);
    const filas = personas(2, 20261510).map((persona) =>
      filaFinnegans(persona, { Banco: 'BANCO DE LA NACION ARGENTINA' }),
    );
    const bytes = finnegansXlsx(filas);
    const copia = new Uint8Array(new ArrayBuffer(bytes.byteLength));
    copia.set(bytes);
    const selector = () => screen.getByLabelText('Archivo de la liquidación', { exact: true });
    await usuario.upload(selector(), new File([copia], 'liquidacion.xlsx', { type: XLSX_MIME }));
    await waitFor(() => {
      expect(control.liberarImportacion).not.toBeNull();
    });

    await usuario.click(screen.getByTestId('boton-reiniciar'));
    await act(async () => {
      control.liberarImportacion?.();
      await new Promise((resolver) => setTimeout(resolver, 50));
    });
    expect(screen.getByTestId('estado-finnegans')).toHaveTextContent('Sin cargar.');
    expect(screen.getByTestId('prellenado')).toHaveTextContent(
      'Cargá la liquidación de Finnegans para prellenar',
    );

    // La corrida nueva prellena su propia liquidación.
    await usuario.upload(selector(), new File([copia], 'liquidacion.xlsx', { type: XLSX_MIME }));
    await waitFor(() => {
      expect(screen.getByTestId('prellenado')).toHaveTextContent('Prellenado listo: 2 filas');
    });
  });
});
