// @vitest-environment jsdom
// F14-D.1: la captura de parámetros de envío Patagonia vive en el paso 5, es visible
// aunque no haya resultados, se conserva durante la sesión (D-065), no invalida la
// conciliación y se descarta al reiniciar la corrida.
import { cleanup, render, screen, waitFor } from '@testing-library/react';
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
import { createRandom } from '../../fixtures/synthetic/identities.ts';
import { parametrosEnvioPatagoniaIniciales } from '../../../src/run/parametrosEnvioPatagonia';

const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const NACION = 'BANCO DE LA NACION ARGENTINA';

function archivo(bytes: Uint8Array, nombre: string): File {
  const copia = new Uint8Array(new ArrayBuffer(bytes.byteLength));
  copia.set(bytes);
  return new File([copia], nombre, { type: XLSX_MIME });
}

async function concilacionVisible(usuario: ReturnType<typeof userEvent.setup>) {
  const [una, dos] = personas(2, 20261127);
  if (una === undefined || dos === undefined) {
    throw new Error('personas esperadas');
  }
  await usuario.upload(
    screen.getByLabelText('Archivo de la liquidación', { exact: true }),
    archivo(
      finnegansXlsx([filaFinnegans(una, { Banco: NACION }), filaFinnegans(dos, { Banco: NACION })]),
      'finnegans_parametros.xlsx',
    ),
  );
  await usuario.upload(
    screen.getByLabelText('Archivo del maestro', { exact: true }),
    archivo(
      maestroXlsx([registroBna(una, createRandom(31)), registroBna(dos, createRandom(32))]),
      'maestro_parametros.xlsx',
    ),
  );
  await waitFor(() => {
    expect(screen.getByTestId('resumen-carga')).toHaveTextContent(
      'Finnegans: cargada · Maestro: cargado',
    );
  });
  await usuario.click(screen.getByTestId('boton-conciliar'));
  await waitFor(() => {
    expect(screen.getByTestId('panel-resumen')).toBeInTheDocument();
  });
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('App · parámetros de envío Patagonia (F14-D.1)', () => {
  it('ofrece la captura en el paso 5 aunque no haya conciliación ni resultados', () => {
    render(<App />);
    expect(screen.getByTestId('panel-parametros-envio-patagonia')).toBeInTheDocument();
    expect(screen.getByTestId('paso-resultados')).toHaveTextContent(
      'Todavía no hay un resultado vigente',
    );
    expect(screen.getByTestId('parametros-envio-resumen')).toHaveTextContent(
      'La validación y los resultados se pueden consultar igual',
    );
    // Sin conciliación, los campos vacíos no bloquean la consulta de la sección.
    expect(screen.getByLabelText('Fecha de acreditación')).toHaveValue('');
    expect(screen.getByLabelText('Número de envío')).toHaveValue('');
    expect(screen.getByLabelText('Concepto del R1')).toHaveValue('');
  });

  it('conserva lo capturado durante la sesión y no invalida la conciliación', async () => {
    const usuario = userEvent.setup();
    render(<App />);

    await usuario.type(screen.getByLabelText('Fecha de acreditación'), '20261230');
    await usuario.type(screen.getByLabelText('Número de envío'), '01');
    await usuario.type(screen.getByLabelText('Concepto del R1'), 'HAB.05/00');
    await concilacionVisible(usuario);

    // La conciliación y los resultados siguen disponibles con los parámetros completos.
    expect(screen.getByTestId('panel-resumen')).toBeInTheDocument();
    expect(screen.getByLabelText('Fecha de acreditación')).toHaveValue('20261230');
    expect(screen.getByLabelText('Número de envío')).toHaveValue('01');
    expect(screen.getByLabelText('Concepto del R1')).toHaveValue('HAB.05/00');
    expect(screen.getByTestId('parametros-envio-resumen')).toHaveTextContent(
      'Los cuatro campos tienen formato válido',
    );

    // Un cambio en un parámetro tampoco borra los resultados visibles.
    await usuario.clear(screen.getByLabelText('Número de envío'));
    await usuario.type(screen.getByLabelText('Número de envío'), '99');
    expect(screen.getByTestId('panel-resumen')).toBeInTheDocument();
    expect(screen.getByTestId('param-envio-numeroEnvio-mensaje')).toHaveTextContent(
      '00 y 99 no se aceptan',
    );
  });

  it('Reiniciar la corrida descarta lo capturado y vuelve a proponer la fecha', async () => {
    const usuario = userEvent.setup();
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    render(<App />);

    await usuario.type(screen.getByLabelText('Número de envío'), '07');
    await usuario.click(screen.getByTestId('boton-reiniciar'));

    expect(screen.getByLabelText('Número de envío')).toHaveValue('');
    expect(screen.getByLabelText('Concepto del R1')).toHaveValue('');
    expect(screen.getByLabelText('Fecha de acreditación')).toHaveValue('');
    expect(screen.getByLabelText('Fecha de presentación')).toHaveValue(
      parametrosEnvioPatagoniaIniciales().fechaPresentacion,
    );
  });
});
