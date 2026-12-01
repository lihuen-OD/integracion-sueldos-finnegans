// @vitest-environment jsdom
// F16-B · R2 #5 P2-1: el maestro prellenado corresponde SIEMPRE a la última liquidación
// efectivamente aplicada. Elegir otro Excel (que se lee, falla o espera confirmación) no
// descarta el prellenado vigente; confirmar el reemplazo lo actualiza. La importación del
// módulo de prellenado y la lectura del segundo Excel se retienen de forma controlada.
// El orden de las pruebas importa: la importación solo se retiene en la primera carga del
// módulo (después queda en caché). Datos 100 % sintéticos.
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

const control = vi.hoisted(() => ({
  liberarImportacion: null as null | (() => void),
  retenerLectura: false,
  liberarLectura: null as null | (() => void),
}));

vi.mock('../../../src/import/master/plantillaMaestro', async (importOriginal) => {
  const original =
    await importOriginal<typeof import('../../../src/import/master/plantillaMaestro')>();
  await new Promise<void>((resolver) => {
    control.liberarImportacion = resolver;
  });
  return original;
});

vi.mock('../../../src/ui/orquestacion', async (importOriginal) => {
  const original = await importOriginal<typeof import('../../../src/ui/orquestacion')>();
  return {
    ...original,
    leerFinnegansDeArchivo: async (bytes: Uint8Array) => {
      if (control.retenerLectura) {
        await new Promise<void>((resolver) => {
          control.liberarLectura = resolver;
        });
      }
      return original.leerFinnegansDeArchivo(bytes);
    },
  };
});

import { App } from '../../../src/ui/App';
import { filaFinnegans, finnegansXlsx, personas } from '../../fixtures/synthetic/escenarios.ts';

const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const NACION = 'BANCO DE LA NACION ARGENTINA';

function archivo(bytes: Uint8Array, nombre: string): File {
  const copia = new Uint8Array(new ArrayBuffer(bytes.byteLength));
  copia.set(bytes);
  return new File([copia], nombre, { type: XLSX_MIME });
}

/** Liquidación sintética con `cantidad` empleados de Banco Nación. */
function liquidacion(cantidad: number, semilla: number): File {
  const filas = personas(cantidad, semilla).map((persona) =>
    filaFinnegans(persona, { Banco: NACION }),
  );
  return archivo(finnegansXlsx(filas), `liquidacion-${String(cantidad)}.xlsx`);
}

const selectorFinnegans = () => screen.getByLabelText('Archivo de la liquidación', { exact: true });

async function esperarPrellenado(filas: number) {
  await waitFor(() => {
    expect(screen.getByTestId('prellenado')).toHaveTextContent(
      `Prellenado listo: ${String(filas)} filas`,
    );
  });
}

async function soltar() {
  await act(async () => {
    await new Promise((resolver) => setTimeout(resolver, 50));
  });
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  control.retenerLectura = false;
  control.liberarLectura = null;
});

describe('R2 #5 P2-1 · maestro prellenado de la liquidación vigente', () => {
  it('una selección posterior no cancela el prellenado de la liquidación que sigue aplicada', async () => {
    const usuario = userEvent.setup();
    render(<App />);
    await usuario.upload(selectorFinnegans(), liquidacion(1, 20261501));
    await waitFor(() => {
      expect(screen.getByTestId('resumen-carga')).toHaveTextContent('Finnegans: cargada');
    });
    // El prellenado de la liquidación aplicada está en curso (importación retenida).
    await waitFor(() => {
      expect(control.liberarImportacion).not.toBeNull();
    });

    // Se elige otro Excel; su lectura queda retenida.
    control.retenerLectura = true;
    await usuario.upload(selectorFinnegans(), liquidacion(2, 20261502));
    await waitFor(() => {
      expect(control.liberarLectura).not.toBeNull();
    });

    // Termina la preparación del prellenado: corresponde a la liquidación que sigue vigente.
    await act(async () => {
      control.liberarImportacion?.();
      await new Promise((resolver) => setTimeout(resolver, 50));
    });
    await esperarPrellenado(1);

    // Termina la lectura del Excel nuevo (sin trabajo que perder: se aplica directamente).
    await act(async () => {
      control.liberarLectura?.();
      await new Promise((resolver) => setTimeout(resolver, 50));
    });
    await waitFor(() => {
      expect(screen.getByTestId('estado-finnegans')).toHaveTextContent('Cargada: 2 filas');
    });
    await esperarPrellenado(2);
  });

  it('cancelar un reemplazo o un Excel que falla conservan el prellenado; confirmar lo actualiza', async () => {
    const usuario = userEvent.setup();
    render(<App />);
    await usuario.upload(selectorFinnegans(), liquidacion(1, 20261503));
    await esperarPrellenado(1);
    // Un borrador de tipo de haberes hace que el reemplazo pida confirmación.
    const selector = screen.getAllByLabelText('Identificador de haberes')[0];
    if (selector === undefined) throw new Error('selector esperado');
    await usuario.selectOptions(selector, '0003');

    // Reemplazo pendiente: el prellenado vigente no se toca mientras espera.
    await usuario.upload(selectorFinnegans(), liquidacion(2, 20261504));
    await screen.findByTestId('confirmacion-reemplazo');
    await soltar();
    await esperarPrellenado(1);

    // Cancelar conserva el prellenado.
    await usuario.click(screen.getByTestId('cancelar-reemplazo'));
    await soltar();
    await esperarPrellenado(1);
    expect(screen.getByTestId('estado-finnegans')).toHaveTextContent('Cargada: 1 filas');

    // Un Excel ilegible falla y el archivo vigente (y su prellenado) siguen funcionando.
    await usuario.upload(selectorFinnegans(), archivo(new Uint8Array([1, 2, 3]), 'roto.xlsx'));
    await screen.findByTestId('error-finnegans');
    await soltar();
    await esperarPrellenado(1);
    expect(screen.getByTestId('estado-finnegans')).toHaveTextContent('Cargada: 1 filas');

    // Confirmar el reemplazo actualiza el prellenado a la liquidación nueva.
    await usuario.upload(selectorFinnegans(), liquidacion(2, 20261505));
    await usuario.click(await screen.findByTestId('confirmar-reemplazo'));
    await waitFor(() => {
      expect(screen.getByTestId('estado-finnegans')).toHaveTextContent('Cargada: 2 filas');
    });
    await esperarPrellenado(2);
  });
});
