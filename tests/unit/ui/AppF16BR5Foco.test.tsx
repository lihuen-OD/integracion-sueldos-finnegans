// @vitest-environment jsdom
// F16-B · R2 #5 P3: al navegar con el teclado desde una sección que se oculta, el foco pasa
// al encabezado (o al destino) de la pantalla nueva, con tabIndex -1, y Tab sigue desde ahí.
// «Corregir» conserva su contrato: el foco y la vista terminan en el campo editable.
// Datos 100 % sintéticos.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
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
type Usuario = ReturnType<typeof userEvent.setup>;
let desplazados: Element[] = [];

beforeEach(() => {
  desplazados = [];
  Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', {
    configurable: true,
    value: function (this: Element) {
      desplazados.push(this);
    },
  });
});

afterEach(() => {
  cleanup();
  Reflect.deleteProperty(HTMLElement.prototype, 'scrollIntoView');
});

function archivo(bytes: Uint8Array): File {
  const copia = new Uint8Array(new ArrayBuffer(bytes.byteLength));
  copia.set(bytes);
  return new File([copia], 'x.xlsx');
}

async function corridaConCbuFaltante(usuario: Usuario) {
  const [una, dos] = personas(2, 20261530);
  if (una === undefined || dos === undefined) throw new Error('personas esperadas');
  const random = createRandom(9);
  await usuario.upload(
    screen.getByLabelText('Archivo de la liquidación', { exact: true }),
    archivo(
      finnegansXlsx([filaFinnegans(una, { Banco: NACION }), filaFinnegans(dos, { Banco: NACION })]),
    ),
  );
  await usuario.upload(
    screen.getByLabelText('Archivo del maestro', { exact: true }),
    archivo(maestroXlsx([registroBna(una, random), registroBna(dos, random, { CBU: '' })])),
  );
  for (const selector of await screen.findAllByLabelText('Identificador de haberes')) {
    await usuario.selectOptions(selector, '0003');
  }
  await usuario.click(
    screen.getByRole('button', { name: 'Aplicar identificadores de haberes BNA' }),
  );
  await usuario.click(screen.getByTestId('boton-conciliar'));
  await screen.findByTestId('panel-problemas');
  return dos;
}

/** Activa un botón con el teclado (foco + Enter), como lo haría el operador. */
async function activarConTeclado(usuario: Usuario, boton: HTMLElement) {
  boton.focus();
  expect(boton).toHaveFocus();
  await usuario.keyboard('{Enter}');
}

describe('R2 #5 P3 · foco al cambiar de pantalla', () => {
  it('«Continuar a Descargar» lleva el foco al encabezado de Descargar y Tab sigue ahí', async () => {
    const usuario = userEvent.setup();
    render(<App />);
    await corridaConCbuFaltante(usuario);
    await activarConTeclado(usuario, screen.getByTestId('continuar-descargar'));

    const encabezado = document.getElementById('resultados-titulo');
    if (encabezado === null) throw new Error('encabezado esperado');
    await waitFor(() => {
      expect(encabezado).toHaveFocus();
    });
    expect(encabezado).toHaveAttribute('tabindex', '-1');
    expect(screen.getByTestId('pantalla-revisar')).not.toBeVisible();
    // Tab continúa dentro de la pantalla visible, no en la que se ocultó ni en <body>.
    await usuario.tab();
    expect(screen.getByTestId('pantalla-descargar')).toContainElement(
      document.activeElement as HTMLElement,
    );
  });

  it('la barra de pasos lleva el foco al encabezado de cada pantalla', async () => {
    const usuario = userEvent.setup();
    render(<App />);
    await corridaConCbuFaltante(usuario);
    await activarConTeclado(usuario, screen.getByTestId('nav-cargar'));
    await waitFor(() => {
      expect(document.getElementById('carga-titulo')).toHaveFocus();
    });
    await activarConTeclado(usuario, screen.getByTestId('nav-revisar'));
    await waitFor(() => {
      expect(document.getElementById('revisar-titulo')).toHaveFocus();
    });
  });

  it('un acceso de Descargar a otra pantalla enfoca su destino dentro de la pantalla visible', async () => {
    const usuario = userEvent.setup();
    render(<App />);
    await corridaConCbuFaltante(usuario);
    await usuario.click(screen.getByTestId('nav-descargar'));
    await activarConTeclado(usuario, screen.getByTestId('ir-a-revisar-BNA_GT_HABERES'));
    const destino = screen.getByTestId('panel-problemas');
    await waitFor(() => {
      expect(destino).toHaveFocus();
    });
    expect(destino).toHaveAttribute('tabindex', '-1');
    expect(screen.getByTestId('pantalla-revisar')).toBeVisible();
    expect(screen.getByTestId('pantalla-descargar')).not.toBeVisible();
    expect(desplazados.at(-1)).toBe(destino);
  });

  it('«Corregir» con el teclado sigue terminando con el foco y la vista en el campo', async () => {
    const usuario = userEvent.setup();
    render(<App />);
    const dos = await corridaConCbuFaltante(usuario);
    await usuario.click(screen.getByTestId('nav-descargar'));
    await usuario.click(screen.getByTestId('nav-revisar'));
    desplazados = [];
    const grupo = screen
      .getAllByTestId('grupo-problema')
      .find((g) => g.textContent.includes('Falta el CBU'));
    if (grupo === undefined) throw new Error('grupo esperado');
    await activarConTeclado(usuario, within(grupo).getByTestId('accion-problema-EDITAR_CAMPO'));
    const ficha = await screen.findByTestId('detalle-fila');
    expect(ficha).toHaveTextContent(dos.legajo);
    const entrada = within(ficha).getByTestId('entrada-CBU');
    await waitFor(() => {
      expect(entrada).toHaveFocus();
    });
    await new Promise((resolver) => setTimeout(resolver, 30));
    expect(entrada).toHaveFocus();
    expect(desplazados.at(-1)).toBe(entrada);
  });
});
