// @vitest-environment jsdom
// F16-B — recorrido operativo de tres pasos: navegación desde un problema hasta el empleado y
// el campo, confirmación antes de reemplazar archivos con trabajo, aviso de salida y estado
// por banco. La conciliación sigue siendo explícita (F16-C no está implementada): ninguna
// corrección se presenta como aplicada antes de conciliar. Datos 100 % sintéticos.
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
  type PersonaSintetica,
} from '../../fixtures/synthetic/escenarios.ts';
import {
  createRandom,
  syntheticCbu,
  syntheticCuenta,
} from '../../fixtures/synthetic/identities.ts';

const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const NACION = 'BANCO DE LA NACION ARGENTINA';
type Usuario = ReturnType<typeof userEvent.setup>;

function archivo(bytes: Uint8Array, nombre: string): File {
  const copia = new Uint8Array(new ArrayBuffer(bytes.byteLength));
  copia.set(bytes);
  return new File([copia], nombre, { type: XLSX_MIME });
}

afterEach(cleanup);

function dosPersonas(semilla: number): readonly [PersonaSintetica, PersonaSintetica] {
  const [una, dos] = personas(2, semilla);
  if (una === undefined || dos === undefined) throw new Error('personas esperadas');
  return [una, dos];
}

/** Dos empleados de Banco Nación; el segundo sin CBU en el maestro (bloquea Nación). */
async function cargarCorridaConCbuFaltante(usuario: Usuario, semilla = 20261201) {
  const [una, dos] = dosPersonas(semilla);
  const random = createRandom(7);
  await usuario.upload(
    screen.getByLabelText('Archivo de la liquidación', { exact: true }),
    archivo(
      finnegansXlsx([filaFinnegans(una, { Banco: NACION }), filaFinnegans(dos, { Banco: NACION })]),
      'finnegans.xlsx',
    ),
  );
  const maestro = maestroXlsx([registroBna(una, random), registroBna(dos, random, { CBU: '' })]);
  await usuario.upload(
    screen.getByLabelText('Archivo del maestro', { exact: true }),
    archivo(maestro, 'maestro.xlsx'),
  );
  await waitFor(() => {
    expect(screen.getByTestId('resumen-carga')).toHaveTextContent(
      'Finnegans: cargada · Maestro: cargado',
    );
  });
  // Tipo de haberes de Banco Nación elegido explícitamente (parte del paso Cargar).
  for (const selector of screen.getAllByLabelText('Identificador de haberes')) {
    await usuario.selectOptions(selector, '0003');
  }
  await usuario.click(
    screen.getByRole('button', { name: 'Aplicar identificadores de haberes BNA' }),
  );
  expect(screen.getByTestId('estado-tipos-haberes')).toHaveTextContent('Completo');
  return { una, dos, maestro };
}

async function conciliar(usuario: Usuario) {
  await usuario.click(screen.getByTestId('boton-conciliar'));
  await waitFor(() => {
    expect(screen.getByTestId('conciliacion-vigente')).toBeInTheDocument();
  });
}

describe('F16-B · recorrido de tres pasos', () => {
  it('conciliar desde Cargar lleva a Revisar; Descargar muestra cada banco con su estado', async () => {
    const usuario = userEvent.setup();
    render(<App />);
    await cargarCorridaConCbuFaltante(usuario);
    expect(screen.getByTestId('nav-revisar')).toHaveTextContent('Falta conciliar');

    await conciliar(usuario);
    expect(screen.getByTestId('pantalla-revisar')).toBeVisible();
    expect(screen.getByTestId('nav-revisar')).toHaveAttribute('aria-current', 'step');
    expect(screen.getByTestId('nav-revisar')).toHaveTextContent('Con bloqueos');

    await usuario.click(screen.getByTestId('continuar-descargar'));
    expect(screen.getByTestId('pantalla-descargar')).toBeVisible();
    // Estados independientes: Nación necesita correcciones; Patagonia no tiene pagos.
    expect(screen.getByTestId('estado-descarga-BNA_GT_HABERES')).toHaveTextContent(
      'Necesita correcciones',
    );
    expect(screen.getByTestId('pagos-descarga-BNA_GT_HABERES')).toHaveTextContent('2');
    expect(screen.getByTestId('estado-descarga-PATAGONIA_B2')).toHaveTextContent(
      'Sin pagos para este banco',
    );
    expect(screen.getByTestId('pagos-descarga-PATAGONIA_B2')).toHaveTextContent('0');
    // El panel de generación de F15 sigue disponible dentro de cada tarjeta.
    expect(
      within(screen.getByTestId('tarjeta-descarga-BNA_GT_HABERES')).getByTestId(
        'panel-generacion-tecnica-nacion',
      ),
    ).toBeInTheDocument();

    // El acceso a la revisión vuelve al paso 2.
    await usuario.click(screen.getByTestId('ir-a-revisar-BNA_GT_HABERES'));
    expect(screen.getByTestId('pantalla-revisar')).toBeVisible();
  });

  it('el problema se explica en palabras, identifica al empleado y «Corregir» abre su campo', async () => {
    const usuario = userEvent.setup();
    render(<App />);
    const { dos } = await cargarCorridaConCbuFaltante(usuario);
    await conciliar(usuario);

    const panel = screen.getByTestId('panel-problemas');
    expect(screen.getByTestId('problemas-conteo')).toHaveTextContent('1 bloquean');
    const grupo = within(panel)
      .getAllByTestId('grupo-problema')
      .find((g) => g.textContent.includes('Falta el CBU de este empleado.'));
    if (grupo === undefined) throw new Error('grupo de CBU faltante esperado');
    expect(grupo).toHaveAttribute('data-gravedad', 'BLOQUEA');
    expect(grupo).toHaveTextContent('Impide preparar el archivo de Banco Nación.');
    expect(within(grupo).getByTestId('caso-empleado')).toHaveTextContent(`Legajo ${dos.legajo}`);
    // El código técnico no está en el texto principal: solo en «Detalles técnicos».
    expect(within(grupo).getByTestId('grupo-problema-titulo')).not.toHaveTextContent(
      'CBU_FALTANTE',
    );
    expect(within(grupo).getByTestId('grupo-problema-codigo')).toHaveTextContent('CBU_FALTANTE');

    await usuario.click(within(grupo).getByTestId('accion-problema-EDITAR_CAMPO'));
    const ficha = screen.getByTestId('detalle-fila');
    expect(ficha).toHaveTextContent(dos.legajo);
    expect(within(ficha).getByTestId('campo-maestro-CBU')).toHaveAttribute('data-enfocado', 'si');
    expect(within(ficha).getByTestId('entrada-CBU')).toHaveFocus();

    // Guardar no se presenta como corrección aplicada: exige conciliar.
    await usuario.type(
      within(ficha).getByTestId('entrada-CBU'),
      syntheticCbu('011', '0002', syntheticCuenta(createRandom(41))),
    );
    await usuario.click(within(ficha).getByTestId('guardar-CBU'));
    await waitFor(() => {
      expect(screen.getByTestId('sin-conciliar')).toHaveTextContent(
        'Dato del maestro guardado. Volvé a conciliar',
      );
    });
    expect(screen.queryByTestId('panel-problemas')).not.toBeInTheDocument();
    expect(screen.queryByText(/corregido/i)).not.toBeInTheDocument();

    // Al conciliar, la ficha del MISMO empleado se reubica por referencia y el problema ya no está.
    await conciliar(usuario);
    expect(screen.getByTestId('detalle-fila')).toHaveTextContent(dos.legajo);
    expect(screen.getByTestId('problemas-conteo')).toHaveTextContent('0 bloquean');
    expect(screen.getByTestId('sin-problemas')).toBeInTheDocument();
  });

  it('reemplazar el maestro con cambios pide confirmación y no descarta nada antes', async () => {
    const usuario = userEvent.setup();
    render(<App />);
    const { maestro } = await cargarCorridaConCbuFaltante(usuario, 20261202);
    await conciliar(usuario);
    const grupo = screen
      .getAllByTestId('grupo-problema')
      .find((g) => g.textContent.includes('Falta el CBU'));
    if (grupo === undefined) throw new Error('grupo esperado');
    await usuario.click(within(grupo).getByTestId('accion-problema-EDITAR_CAMPO'));
    await usuario.type(
      screen.getByTestId('entrada-CBU'),
      syntheticCbu('011', '0003', syntheticCuenta(createRandom(42))),
    );
    await usuario.click(screen.getByTestId('guardar-CBU'));
    await waitFor(() => {
      expect(screen.getByTestId('revision-maestro')).toHaveTextContent('Versión del maestro: 1');
    });

    await usuario.click(screen.getByTestId('nav-cargar'));
    await usuario.upload(
      screen.getByLabelText('Archivo del maestro', { exact: true }),
      archivo(maestro, 'maestro.xlsx'),
    );
    const confirmacion = await screen.findByTestId('confirmacion-reemplazo');
    expect(confirmacion).toHaveTextContent('¿Reemplazar el maestro de empleados?');
    expect(within(confirmacion).getByTestId('perdidas-reemplazo')).toHaveTextContent(
      'Los 1 cambio(s) hechos en el maestro desde la aplicación',
    );
    // Mientras la confirmación está pendiente, la corrida no cambia.
    expect(screen.getByTestId('revision-maestro')).toHaveTextContent('Versión del maestro: 1');

    await usuario.click(screen.getByTestId('cancelar-reemplazo'));
    expect(screen.queryByTestId('confirmacion-reemplazo')).not.toBeInTheDocument();
    expect(screen.getByTestId('revision-maestro')).toHaveTextContent('Versión del maestro: 1');

    await usuario.upload(
      screen.getByLabelText('Archivo del maestro', { exact: true }),
      archivo(maestro, 'maestro.xlsx'),
    );
    await usuario.click(await screen.findByTestId('confirmar-reemplazo'));
    await waitFor(() => {
      expect(screen.getByTestId('revision-maestro')).toHaveTextContent('Versión del maestro: 0');
    });
  });

  it('la primera carga de un archivo no pide confirmación', async () => {
    const usuario = userEvent.setup();
    render(<App />);
    await cargarCorridaConCbuFaltante(usuario, 20261203);
    expect(screen.queryByTestId('confirmacion-reemplazo')).not.toBeInTheDocument();
  });

  it('avisa al salir solo cuando hay trabajo en memoria', async () => {
    const usuario = userEvent.setup();
    render(<App />);
    const salir = () => {
      const evento = new Event('beforeunload', { cancelable: true });
      window.dispatchEvent(evento);
      return evento.defaultPrevented;
    };
    expect(salir()).toBe(false);
    await usuario.upload(
      screen.getByLabelText('Archivo de la liquidación', { exact: true }),
      archivo(
        finnegansXlsx([filaFinnegans(dosPersonas(20261204)[0], { Banco: NACION })]),
        'f.xlsx',
      ),
    );
    await waitFor(() => {
      expect(screen.getByTestId('resumen-carga')).toHaveTextContent('Finnegans: cargada');
    });
    expect(salir()).toBe(true);
    cleanup();
    // Al desmontar la aplicación el aviso se retira.
    expect(salir()).toBe(false);
  });
});
