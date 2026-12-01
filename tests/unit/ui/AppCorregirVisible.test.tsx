// @vitest-environment jsdom
// F16-B · revisión Codex R2 #4 (P3): «Corregir» abre al empleado correcto, enfoca el campo y
// el ÚLTIMO desplazamiento lleva a ese campo (ninguna navegación posterior lo saca de la
// vista). Sin campo pedido, se conserva la navegación normal a la ficha. Datos sintéticos.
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
let desplazados: Element[] = [];

beforeEach(() => {
  desplazados = [];
  // jsdom no implementa scrollIntoView: se registra a qué elemento se llevó la vista.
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

const navegacionTerminada = () => new Promise((resolver) => setTimeout(resolver, 30));

async function corridaConCbuFaltante(usuario: ReturnType<typeof userEvent.setup>) {
  const [una, dos] = personas(2, 20261240);
  if (una === undefined || dos === undefined) throw new Error('personas esperadas');
  const random = createRandom(8);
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

describe('R2 #4 P3 · el campo queda visible y enfocado al corregir', () => {
  it('«Corregir» termina con la vista y el foco en el campo del empleado correcto', async () => {
    const usuario = userEvent.setup();
    render(<App />);
    const dos = await corridaConCbuFaltante(usuario);
    // Se empieza desde otro paso para que haya navegación de pantalla.
    await usuario.click(screen.getByTestId('nav-descargar'));
    await usuario.click(screen.getByTestId('nav-revisar'));
    desplazados = [];

    const grupo = screen
      .getAllByTestId('grupo-problema')
      .find((g) => g.textContent.includes('Falta el CBU'));
    if (grupo === undefined) throw new Error('grupo esperado');
    await usuario.click(within(grupo).getByTestId('accion-problema-EDITAR_CAMPO'));
    await navegacionTerminada();

    const ficha = screen.getByTestId('detalle-fila');
    expect(ficha).toHaveTextContent(dos.legajo);
    const entrada = within(ficha).getByTestId('entrada-CBU');
    expect(entrada).toHaveFocus();
    expect(desplazados.at(-1)).toBe(entrada);
  });

  it('sin campo pedido, abrir la ficha lleva la vista a la ficha', async () => {
    const usuario = userEvent.setup();
    render(<App />);
    await corridaConCbuFaltante(usuario);
    desplazados = [];
    await usuario.click(screen.getByTestId('ver-fila-0'));
    await navegacionTerminada();
    await waitFor(() => {
      expect(desplazados.at(-1)).toBe(screen.getByTestId('detalle-fila'));
    });
  });
});
