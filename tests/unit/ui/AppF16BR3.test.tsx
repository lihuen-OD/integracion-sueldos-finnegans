// @vitest-environment jsdom
// F16-B · correcciones de la revisión Codex R2 #2: (P2-2) lecturas de archivo que terminan en
// otro orden que el de selección y (P3) estado real del paso Cargar. Datos 100 % sintéticos.
import { createHash } from 'node:crypto';
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

/** Lecturas de Finnegans retenidas en orden de llamada; la prueba decide cuándo liberarlas. */
const retenidas = vi.hoisted(() => ({ activo: false, liberar: [] as (() => void)[] }));

vi.mock('../../../src/ui/orquestacion', async (importOriginal) => {
  const original = await importOriginal<typeof import('../../../src/ui/orquestacion')>();
  return {
    ...original,
    leerFinnegansDeArchivo: async (bytes: Uint8Array) => {
      if (retenidas.activo) {
        await new Promise<void>((resolver) => {
          retenidas.liberar.push(resolver);
        });
      }
      return original.leerFinnegansDeArchivo(bytes);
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

const NACION = 'BANCO DE LA NACION ARGENTINA';

/** Identificador breve que muestra la app: primeros 8 caracteres del SHA-256 del archivo. */
function identificador(bytes: Uint8Array): string {
  return createHash('sha256').update(bytes).digest('hex').slice(0, 8);
}
type Usuario = ReturnType<typeof userEvent.setup>;

function archivo(bytes: Uint8Array, nombre: string): File {
  const copia = new Uint8Array(new ArrayBuffer(bytes.byteLength));
  copia.set(bytes);
  return new File([copia], nombre);
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  retenidas.activo = false;
  retenidas.liberar = [];
});

function liquidacion(cantidad: number, semilla: number): Uint8Array {
  return finnegansXlsx(
    personas(cantidad, semilla).map((persona) => filaFinnegans(persona, { Banco: NACION })),
  );
}

async function liberar(indice: number) {
  await act(async () => {
    retenidas.liberar[indice]?.();
    await new Promise((resolver) => setTimeout(resolver, 50));
  });
}

async function subirFinnegans(usuario: Usuario, bytes: Uint8Array, nombre: string) {
  await usuario.upload(
    screen.getByLabelText('Archivo de la liquidación', { exact: true }),
    archivo(bytes, nombre),
  );
}

describe('R2 #2 P2-2 · lecturas fuera de orden', () => {
  it('primera carga: si la lectura vieja termina última, igual queda la selección más reciente', async () => {
    const usuario = userEvent.setup();
    render(<App />);
    retenidas.activo = true;
    await subirFinnegans(usuario, liquidacion(1, 20261220), 'primera.xlsx');
    await subirFinnegans(usuario, liquidacion(2, 20261221), 'segunda.xlsx');
    await waitFor(() => {
      expect(retenidas.liberar).toHaveLength(2);
    });

    await liberar(1); // termina la segunda selección
    await waitFor(() => {
      expect(screen.getByTestId('estado-finnegans')).toHaveTextContent('Cargada: 2 filas');
    });
    await liberar(0); // la primera termina tarde y no debe pisarla
    expect(screen.getByTestId('estado-finnegans')).toHaveTextContent('Cargada: 2 filas');
  });

  it('con trabajo cargado: solo el segundo archivo queda pendiente de confirmación', async () => {
    const usuario = userEvent.setup();
    render(<App />);
    await subirFinnegans(usuario, liquidacion(2, 20261222), 'vigente.xlsx');
    await waitFor(() => {
      expect(screen.getByTestId('estado-finnegans')).toHaveTextContent('Cargada: 2 filas');
    });
    // Trabajo que se perdería: identificadores de haberes aplicados.
    for (const selector of screen.getAllByLabelText('Identificador de haberes')) {
      await usuario.selectOptions(selector, '0003');
    }
    await usuario.click(
      screen.getByRole('button', { name: 'Aplicar identificadores de haberes BNA' }),
    );

    retenidas.activo = true;
    await subirFinnegans(usuario, liquidacion(1, 20261223), 'reemplazo-a.xlsx');
    await subirFinnegans(usuario, liquidacion(3, 20261224), 'reemplazo-b.xlsx');
    await waitFor(() => {
      expect(retenidas.liberar).toHaveLength(2);
    });
    await liberar(1);
    await liberar(0);

    // El candidato se identifica por su huella (R2 #3 P3), no por el nombre del archivo.
    const aviso = await screen.findByTestId('confirmacion-reemplazo');
    expect(within(aviso).getByTestId('reemplazo-archivo')).toHaveTextContent(
      `identificador ${identificador(liquidacion(3, 20261224))}`,
    );
    expect(aviso).not.toHaveTextContent(identificador(liquidacion(1, 20261223)));

    // Cancelar conserva el archivo vigente.
    await usuario.click(screen.getByTestId('cancelar-reemplazo'));
    expect(screen.getByTestId('estado-finnegans')).toHaveTextContent('Cargada: 2 filas');

    // Y confirmar aplica exactamente el segundo.
    retenidas.activo = false;
    await subirFinnegans(usuario, liquidacion(3, 20261224), 'reemplazo-b.xlsx');
    await usuario.click(await screen.findByTestId('confirmar-reemplazo'));
    await waitFor(() => {
      expect(screen.getByTestId('estado-finnegans')).toHaveTextContent('Cargada: 3 filas');
    });
  });
});

describe('R2 #2 P3 · estado real del paso Cargar', () => {
  it('sin configuración de la empresa, Cargar no figura completo aunque estén los archivos', async () => {
    const usuario = userEvent.setup();
    render(<App />);
    const [una] = personas(1, 20261225);
    if (una === undefined) throw new Error('persona esperada');
    await subirFinnegans(
      usuario,
      finnegansXlsx([filaFinnegans(una, { Banco: NACION })]),
      'finnegans.xlsx',
    );
    await usuario.upload(
      screen.getByLabelText('Archivo del maestro', { exact: true }),
      archivo(maestroXlsx([registroBna(una, createRandom(7))]), 'maestro.xlsx'),
    );
    for (const selector of await screen.findAllByLabelText('Identificador de haberes')) {
      await usuario.selectOptions(selector, '0003');
    }
    await usuario.click(
      screen.getByRole('button', { name: 'Aplicar identificadores de haberes BNA' }),
    );
    await waitFor(() => {
      expect(screen.getByTestId('estado-tipos-haberes')).toHaveTextContent('Completo');
    });
    const paso = screen.getByTestId('nav-cargar');
    expect(paso).toHaveTextContent('En curso');
    expect(paso).not.toHaveTextContent('Completado');
    expect(screen.getByTestId('nav-cargar-estado')).toHaveTextContent(
      'Falta: configuración de la empresa',
    );
  });
});
