// @vitest-environment jsdom
// F16-B · auditoría propia (posterior a la R2 #4). Reproduce dos defectos del recorrido real:
// (A) tras «Corregir» → guardar → conciliar, el campo NO debe reabrirse solo ni robar el foco;
// (B) una decisión de banco que invalida las selecciones aplicadas debe verse como tal (no
// seguir mostrándolas como aplicadas) y advertirse antes de un reemplazo. Datos sintéticos.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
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

const NACION = 'BANCO DE LA NACION ARGENTINA';
type Usuario = ReturnType<typeof userEvent.setup>;

afterEach(cleanup);

function archivo(bytes: Uint8Array): File {
  const copia = new Uint8Array(new ArrayBuffer(bytes.byteLength));
  copia.set(bytes);
  return new File([copia], 'x.xlsx');
}

async function cargar(usuario: Usuario, finnegans: Uint8Array, maestro: Uint8Array) {
  await usuario.upload(
    screen.getByLabelText('Archivo de la liquidación', { exact: true }),
    archivo(finnegans),
  );
  await usuario.upload(
    screen.getByLabelText('Archivo del maestro', { exact: true }),
    archivo(maestro),
  );
  for (const selector of await screen.findAllByLabelText('Identificador de haberes')) {
    await usuario.selectOptions(selector, '0003');
  }
  await usuario.click(
    screen.getByRole('button', { name: 'Aplicar identificadores de haberes BNA' }),
  );
}

async function conciliar(usuario: Usuario) {
  await usuario.click(screen.getByTestId('boton-conciliar'));
  await waitFor(() => {
    expect(screen.getByTestId('conciliacion-vigente')).toBeInTheDocument();
  });
}

describe('Auditoría A · el pedido de «Corregir» se consume una sola vez', () => {
  it('después de guardar y conciliar, la ficha no reabre el campo ni le pasa el foco', async () => {
    const usuario = userEvent.setup();
    render(<App />);
    const [una, dos] = personas(2, 20261250);
    if (una === undefined || dos === undefined) throw new Error('personas esperadas');
    const random = createRandom(9);
    await cargar(
      usuario,
      finnegansXlsx([filaFinnegans(una, { Banco: NACION }), filaFinnegans(dos, { Banco: NACION })]),
      maestroXlsx([registroBna(una, random), registroBna(dos, random, { CBU: '' })]),
    );
    await conciliar(usuario);
    const grupo = screen
      .getAllByTestId('grupo-problema')
      .find((g) => g.textContent.includes('Falta el CBU'));
    if (grupo === undefined) throw new Error('grupo esperado');
    await usuario.click(within(grupo).getByTestId('accion-problema-EDITAR_CAMPO'));
    await usuario.type(
      screen.getByTestId('entrada-CBU'),
      syntheticCbu('011', '0008', syntheticCuenta(createRandom(43))),
    );
    await usuario.click(screen.getByTestId('guardar-CBU'));
    await conciliar(usuario);

    const ficha = screen.getByTestId('detalle-fila');
    expect(ficha).toHaveTextContent(dos.legajo);
    // El campo vuelve a su estado normal: sin formulario abierto ni foco robado.
    expect(within(ficha).queryByTestId('entrada-CBU')).not.toBeInTheDocument();
    expect(within(ficha).getByTestId('campo-maestro-CBU')).not.toHaveAttribute('data-enfocado');
  });
});

describe('Auditoría B · una decisión de banco que invalida selecciones aplicadas', () => {
  async function corridaConBancoVacio(usuario: Usuario) {
    const [una, dos] = personas(2, 20261251);
    if (una === undefined || dos === undefined) throw new Error('personas esperadas');
    const random = createRandom(10);
    const finnegans = finnegansXlsx([
      filaFinnegans(una, { Banco: NACION }),
      filaFinnegans(dos, { Banco: null }),
    ]);
    await cargar(
      usuario,
      finnegans,
      maestroXlsx([registroBna(una, random), registroBna(dos, random)]),
    );
    expect(screen.getByTestId('resultado-identificador-haberes-bna')).toBeInTheDocument();
    await conciliar(usuario);
    await usuario.click(screen.getByTestId('asignar-bna'));
    return finnegans;
  }

  it('el panel deja de mostrar la selección como aplicada y avisa que hay que volver a aplicarla', async () => {
    const usuario = userEvent.setup();
    render(<App />);
    await corridaConBancoVacio(usuario);
    // F16-C: la decisión se concilia sola; la nota del resultado nuevo pide reaplicar.
    await waitFor(() => {
      expect(screen.getByTestId('nota-actualizacion')).toHaveTextContent(
        'volvé a aplicar los tipos de haberes en Cargar',
      );
    });
    const panel = screen.getByTestId('panel-identificador-haberes-bna');
    expect(
      within(panel).queryByTestId('resultado-identificador-haberes-bna'),
    ).not.toBeInTheDocument();
    expect(within(panel).getByTestId('seleccion-desaplicada-bna')).toHaveTextContent(
      'volvé a aplicarla',
    );
    // Las elecciones del operador se conservan para reaplicarlas.
    expect(screen.getAllByLabelText('Identificador de haberes')[0]).toHaveValue('0003');
  });

  it('esas elecciones sin aplicar se advierten antes de reemplazar la liquidación', async () => {
    const usuario = userEvent.setup();
    render(<App />);
    const finnegans = await corridaConBancoVacio(usuario);
    await usuario.click(screen.getByTestId('nav-cargar'));
    await usuario.upload(
      screen.getByLabelText('Archivo de la liquidación', { exact: true }),
      archivo(finnegans),
    );
    expect(await screen.findByTestId('perdidas-reemplazo')).toHaveTextContent(
      'Los identificadores de haberes de Banco Nación elegidos y todavía no aplicados.',
    );
  });
});
