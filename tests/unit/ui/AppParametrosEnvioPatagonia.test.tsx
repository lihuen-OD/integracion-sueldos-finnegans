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

    // Los parámetros de envío viven en la tarjeta del banco, en el paso Descargar.
    await usuario.click(screen.getByTestId('nav-descargar'));
    await usuario.type(screen.getByLabelText('Fecha de acreditación'), '20261230');
    await usuario.type(screen.getByLabelText('Número de envío'), '01');
    await usuario.type(screen.getByLabelText('Concepto del R1'), 'HAB0500');
    await concilacionVisible(usuario);
    await usuario.click(screen.getByTestId('nav-descargar'));

    // La conciliación y los resultados siguen disponibles con los parámetros completos.
    expect(screen.getByTestId('panel-resumen')).toBeInTheDocument();
    expect(screen.getByLabelText('Fecha de acreditación')).toHaveValue('20261230');
    expect(screen.getByLabelText('Número de envío')).toHaveValue('01');
    expect(screen.getByLabelText('Concepto del R1')).toHaveValue('HAB0500');
    expect(screen.getByTestId('parametros-envio-resumen')).toHaveTextContent(
      'Los cuatro campos tienen formato válido',
    );

    // Un cambio en un parámetro tampoco borra los resultados visibles.
    await usuario.clear(screen.getByLabelText('Número de envío'));
    await usuario.type(screen.getByLabelText('Número de envío'), '99');
    expect(screen.getByTestId('panel-resumen')).toBeInTheDocument();
    expect(screen.getByTestId('param-envio-numeroEnvio-mensaje')).toHaveTextContent(
      'Ingresá un número de envío entre 01 y 97',
    );
  });

  it('F14-D.2: la vista previa evalúa los parámetros y sigue los cambios sin perder la conciliación', async () => {
    const usuario = userEvent.setup();
    render(<App />);
    await concilacionVisible(usuario);
    await usuario.click(screen.getByTestId('nav-descargar'));

    // Estado inicial: fecha propuesta evaluada sin confirmación aparte; el resto faltante.
    const estado = (codigo: string) => screen.getByTestId(`vista-parametro-${codigo}-estado`);
    expect(estado('FECHA_PRESENTACION')).toHaveTextContent('Válido técnico');
    expect(estado('FECHA_ACREDITACION')).toHaveTextContent('Faltante');
    expect(estado('NUMERO_ENVIO')).toHaveTextContent('Faltante');
    expect(estado('CONCEPTO_R1')).toHaveTextContent('Faltante');
    expect(screen.getByTestId('vista-parametros')).toHaveTextContent('PAT_14');
    expect(screen.getByTestId('vista-parametros')).not.toHaveTextContent('FECHA_PRESENTACION');

    await usuario.type(screen.getByLabelText('Fecha de acreditación'), '20260230');
    await usuario.type(screen.getByLabelText('Número de envío'), '98');
    await usuario.type(screen.getByLabelText('Concepto del R1'), 'HABERES');
    expect(estado('FECHA_ACREDITACION')).toHaveTextContent('Inválido');
    expect(estado('NUMERO_ENVIO')).toHaveTextContent('Inválido');
    expect(estado('CONCEPTO_R1')).toHaveTextContent('Válido técnico');
    expect(screen.getByTestId('panel-resumen')).toBeInTheDocument();

    await usuario.clear(screen.getByLabelText('Fecha de acreditación'));
    await usuario.type(screen.getByLabelText('Fecha de acreditación'), '20261201');
    await usuario.clear(screen.getByLabelText('Número de envío'));
    await usuario.type(screen.getByLabelText('Número de envío'), '97');
    expect(screen.getByTestId('vista-parametros-conteo')).toHaveTextContent(
      '4 válidos técnicos · 0 faltantes · 0 inválidos',
    );
    expect(screen.getByTestId('vista-parametros-alcance')).toHaveTextContent(
      'no significa que el envío esté listo',
    );
    expect(screen.getByTestId('vista-parametros-homologacion')).toHaveTextContent('PAT-5');
    expect(screen.getByTestId('vista-parametros-homologacion')).toHaveTextContent('PAT-12');
    expect(screen.getByTestId('vista-parametros-homologacion')).toHaveTextContent('PAT-14');
    expect(screen.getByTestId('vista-parametros')).toHaveTextContent('PAT_14');
    expect(screen.getByTestId('panel-resumen')).toBeInTheDocument();
  });

  it('F14-D.4: la vista previa muestra el formato físico propuesto y PAT-14 pendiente', async () => {
    const usuario = userEvent.setup();
    render(<App />);
    await concilacionVisible(usuario);

    const estructura = screen.getByTestId('vista-formato-estructura');
    expect(estructura).toHaveTextContent('simulación');
    expect(screen.getByTestId('vista-formato-encoding')).toHaveTextContent('ASCII sin BOM');
    expect(screen.getByTestId('vista-formato-longitud')).toHaveTextContent(
      '200 posiciones por registro',
    );
    expect(screen.getByTestId('vista-formato-separador')).toHaveTextContent('CRLF');
    expect(screen.getByTestId('vista-formato-final')).toHaveTextContent(
      'CRLF después del último registro',
    );
    // Corrida sintética solo de Banco Nación: sin pagos Patagonia no se inventan conteos.
    expect(screen.getByTestId('vista-formato-no-calculable')).toHaveTextContent(
      'No calculable. No hay pagos asignados a Banco Patagonia.',
    );
    expect(screen.queryByTestId('vista-formato-bytes')).not.toBeInTheDocument();
    const homologacion = screen.getByTestId('vista-formato-homologacion');
    expect(homologacion).toHaveTextContent('PAT-14 pendiente');
    expect(homologacion).toHaveTextContent('no confirmó por escrito');
    expect(homologacion).toHaveTextContent('no declara el archivo apto para pagos reales');
    expect(screen.getByTestId('vista-formato-fisico').querySelectorAll('button, a')).toHaveLength(
      0,
    );
    expect(screen.getByTestId('panel-resumen')).toBeInTheDocument();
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
