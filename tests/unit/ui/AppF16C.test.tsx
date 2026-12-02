// @vitest-environment jsdom
// F16-C (D-107) — corrección directa y conciliación automática. La conciliación es la REAL,
// envuelta para poder retenerla (estados intermedios y carreras) o hacerla fallar. Cubre:
// guardar → conciliar solo → misma ficha abierta; resultado anterior sin acciones mientras
// tanto; ediciones consecutivas; identidad por referencia (`007` ≠ `7`); dato que sigue con
// problema; edición rechazada; reemplazo y reinicio durante la actualización; «Conciliar»
// durante la actualización; falla sin perder lo guardado; decisiones (aplicada, cambio de
// banco, decisión que deja de aplicarse y decisión válida que se conserva). Datos sintéticos.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { EstadoCorrida } from '../../../src/run/corrida';

const control = vi.hoisted(() => ({
  compuerta: null as Promise<void> | null,
  fallas: 0,
  llamadas: 0,
}));

vi.mock('../../../src/ui/orquestacion', async (importOriginal) => {
  const original = await importOriginal<typeof import('../../../src/ui/orquestacion')>();
  return {
    ...original,
    conciliarCorrida: async (estado: EstadoCorrida) => {
      control.llamadas += 1;
      const compuerta = control.compuerta;
      if (compuerta !== null) await compuerta;
      if (control.fallas > 0) {
        control.fallas -= 1;
        throw new Error('falla simulada de conciliación');
      }
      return original.conciliarCorrida(estado);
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
  registroPatagonia,
  type PersonaSintetica,
} from '../../fixtures/synthetic/escenarios.ts';
import {
  createRandom,
  syntheticCbu,
  syntheticCuenta,
} from '../../fixtures/synthetic/identities.ts';
import { BANCO_PATAGONIA as PATAGONIA } from '../../fixtures/synthetic/finnegansLike';

const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const NACION = 'BANCO DE LA NACION ARGENTINA';
type Usuario = ReturnType<typeof userEvent.setup>;

function definido<T>(valor: T | undefined): T {
  if (valor === undefined) throw new Error('valor esperado');
  return valor;
}

function archivo(bytes: Uint8Array, nombre: string): File {
  const copia = new Uint8Array(new ArrayBuffer(bytes.byteLength));
  copia.set(bytes);
  return new File([copia], nombre, { type: XLSX_MIME });
}

/** Retiene las conciliaciones siguientes hasta llamar a la función devuelta. */
function retener(): () => void {
  let liberar!: () => void;
  control.compuerta = new Promise<void>((resolve) => {
    liberar = resolve;
  });
  return () => {
    control.compuerta = null;
    liberar();
  };
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  control.compuerta = null;
  control.fallas = 0;
  control.llamadas = 0;
});

function cbuNacion(semilla: number): string {
  return syntheticCbu('011', '0002', syntheticCuenta(createRandom(semilla)));
}

async function cargar(usuario: Usuario, finnegans: Uint8Array, maestro: Uint8Array) {
  await usuario.upload(
    screen.getByLabelText('Archivo de la liquidación', { exact: true }),
    archivo(finnegans, 'finnegans.xlsx'),
  );
  await usuario.upload(
    screen.getByLabelText('Archivo del maestro', { exact: true }),
    archivo(maestro, 'maestro.xlsx'),
  );
  await waitFor(() => {
    expect(screen.getByTestId('resumen-carga')).toHaveTextContent(
      'Finnegans: cargada · Maestro: cargado',
    );
  });
  for (const selector of screen.getAllByLabelText('Identificador de haberes')) {
    await usuario.selectOptions(selector, '0003');
  }
  await usuario.click(
    screen.getByRole('button', { name: 'Aplicar identificadores de haberes BNA' }),
  );
  await usuario.click(screen.getByTestId('boton-conciliar'));
  await screen.findByTestId('conciliacion-vigente');
}

/** Empleados de Banco Nación; los indicados quedan sin CBU en el maestro. */
async function corridaNacion(
  usuario: Usuario,
  gente: readonly PersonaSintetica[],
  sinCbu: readonly number[],
  semilla = 7,
) {
  const random = createRandom(semilla);
  await cargar(
    usuario,
    finnegansXlsx(gente.map((persona) => filaFinnegans(persona, { Banco: NACION }))),
    maestroXlsx(
      gente.map((persona, indice) =>
        registroBna(persona, random, sinCbu.includes(indice) ? { CBU: '' } : {}),
      ),
    ),
  );
}

function grupoCbuFaltante(): HTMLElement {
  const grupo = screen
    .getAllByTestId('grupo-problema')
    .find((g) => g.textContent.includes('Falta el CBU'));
  if (grupo === undefined) throw new Error('grupo de CBU faltante esperado');
  return grupo;
}

/** «Corregir» del caso del legajo indicado dentro del grupo de CBU faltante. */
async function corregirCbuDe(usuario: Usuario, legajo: string) {
  const caso = within(grupoCbuFaltante())
    .getAllByTestId('caso-empleado')
    .find((c) => c.textContent.includes(`Legajo ${legajo}`));
  const contenedor = caso?.closest('li') ?? grupoCbuFaltante();
  await usuario.click(
    definido(within(contenedor).getAllByTestId('accion-problema-EDITAR_CAMPO')[0]),
  );
  await waitFor(() => {
    expect(screen.getByTestId('entrada-CBU')).toHaveFocus();
  });
}

async function guardarCbu(usuario: Usuario, texto: string) {
  const ficha = screen.getByTestId('detalle-fila');
  await usuario.clear(within(ficha).getByTestId('entrada-CBU'));
  await usuario.type(within(ficha).getByTestId('entrada-CBU'), texto);
  await usuario.click(within(ficha).getByTestId('guardar-CBU'));
}

function dos(semilla: number): readonly [PersonaSintetica, PersonaSintetica] {
  const [una, otra] = personas(2, semilla);
  if (una === undefined || otra === undefined) throw new Error('personas esperadas');
  return [una, otra];
}

describe('F16-C · guardar concilia solo y conserva la ficha', () => {
  it('mientras se actualiza muestra el resultado anterior sin acciones y luego confirma la corrección', async () => {
    const usuario = userEvent.setup();
    render(<App />);
    const [una, otra] = dos(20261601);
    await corridaNacion(usuario, [una, otra], [1]);
    await corregirCbuDe(usuario, otra.legajo);

    const liberar = retener();
    await guardarCbu(usuario, cbuNacion(1));

    // Intermedio: sin afirmar la corrección, sin acciones y sin resultado para Descargar.
    expect(await screen.findByTestId('actualizando-resultados')).toBeInTheDocument();
    expect(screen.queryByTestId('conciliacion-vigente')).not.toBeInTheDocument();
    const contenido = screen.getByTestId('revision-contenido');
    expect(contenido).toHaveAttribute('data-actualizando', 'si');
    expect(contenido).toBeDisabled();
    const ficha = screen.getByTestId('detalle-fila');
    expect(ficha).toHaveTextContent(otra.legajo);
    expect(within(ficha).getByTestId('aviso-edicion')).toHaveAttribute(
      'data-situacion',
      'ACTUALIZANDO',
    );
    expect(within(ficha).getByTestId('boton-editar-CBU')).toBeDisabled();
    expect(screen.queryByText(/ya no tiene problemas/)).not.toBeInTheDocument();
    expect(screen.queryByTestId('panel-generacion-tecnica-nacion')).not.toBeInTheDocument();
    expect(screen.getByTestId('nav-revisar')).toHaveTextContent('Actualizando');

    liberar();
    await waitFor(() => {
      expect(screen.getByTestId('aviso-edicion')).toHaveAttribute('data-situacion', 'CORREGIDO');
    });
    expect(screen.getByTestId('conciliacion-vigente')).toBeInTheDocument();
    expect(screen.getByTestId('revision-contenido')).toHaveAttribute('data-actualizando', 'no');
    // Misma ficha, mismo empleado; el problema desapareció y el campo no se reabre.
    expect(screen.getByTestId('detalle-fila')).toHaveTextContent(otra.legajo);
    expect(screen.getByTestId('problemas-conteo')).toHaveTextContent('0 bloquean');
    expect(screen.queryByTestId('entrada-CBU')).not.toBeInTheDocument();
    // El foco, perdido al cerrarse el formulario, vuelve al aviso del dato guardado.
    await waitFor(() => {
      expect(screen.getByTestId('aviso-edicion')).toHaveFocus();
    });
    // Descargar vuelve a tener resultado vigente y el estado de Nación cambió.
    expect(screen.getByTestId('panel-generacion-tecnica-nacion')).toBeInTheDocument();
    expect(screen.getByTestId('estado-descarga-BNA_GT_HABERES')).not.toHaveTextContent(
      'Necesita correcciones',
    );
    expect(control.llamadas).toBe(2);
  });

  it('ediciones consecutivas de varios empleados conservan todas las correcciones', async () => {
    const usuario = userEvent.setup();
    render(<App />);
    const gente = personas(3, 20261602);
    await corridaNacion(usuario, gente, [0, 2]);
    expect(within(grupoCbuFaltante()).getAllByTestId('caso-empleado')).toHaveLength(2);

    await corregirCbuDe(usuario, definido(gente[0]).legajo);
    await guardarCbu(usuario, cbuNacion(2));
    await waitFor(() => {
      expect(screen.getByTestId('aviso-edicion')).toHaveAttribute('data-situacion', 'CORREGIDO');
    });
    expect(screen.getByTestId('detalle-fila')).toHaveTextContent(definido(gente[0]).legajo);
    // Queda solo el otro empleado, sin volver a buscarlo.
    expect(within(grupoCbuFaltante()).getAllByTestId('caso-empleado')).toHaveLength(1);

    await corregirCbuDe(usuario, definido(gente[2]).legajo);
    await guardarCbu(usuario, cbuNacion(3));
    await waitFor(() => {
      expect(screen.getByTestId('aviso-edicion')).toHaveAttribute('data-situacion', 'CORREGIDO');
    });
    expect(screen.getByTestId('detalle-fila')).toHaveTextContent(definido(gente[2]).legajo);
    expect(screen.getByTestId('revision-maestro')).toHaveTextContent('Versión del maestro: 2');
    expect(screen.getByTestId('problemas-conteo')).toHaveTextContent('0 bloquean');
  });

  it('la ficha se identifica por referencia: «007» y «7» son empleados distintos', async () => {
    const usuario = userEvent.setup();
    render(<App />);
    const [base1, base2] = dos(20261603);
    const cero = { ...base1, legajo: '007' };
    const siete = { ...base2, legajo: '7' };
    await corridaNacion(usuario, [cero, siete], [1]);
    await corregirCbuDe(usuario, '7');
    expect(screen.getByTestId('referencia-legajo')).toHaveTextContent(/^Legajo7 \(solo/);

    await guardarCbu(usuario, cbuNacion(4));
    await waitFor(() => {
      expect(screen.getByTestId('aviso-edicion')).toHaveAttribute('data-situacion', 'CORREGIDO');
    });
    expect(screen.getByTestId('referencia-legajo')).toHaveTextContent(/^Legajo7 \(solo/);
    expect(screen.getByTestId('detalle-fila')).toHaveTextContent(siete.apellido);
    expect(screen.getByTestId('detalle-fila')).not.toHaveTextContent(cero.apellido);
  });

  it('un dato guardado que sigue con problema no se presenta como corregido', async () => {
    const usuario = userEvent.setup();
    render(<App />);
    const [una, otra] = dos(20261604);
    await corridaNacion(usuario, [una, otra], [1]);
    await corregirCbuDe(usuario, otra.legajo);
    // CBU válido de otra entidad: Banco Nación no puede pagarle.
    await guardarCbu(usuario, syntheticCbu('028', '0521', syntheticCuenta(createRandom(5))));
    await waitFor(() => {
      expect(screen.getByTestId('aviso-edicion')).toHaveAttribute('data-situacion', 'PERSISTE');
    });
    expect(screen.getByTestId('aviso-edicion')).toHaveTextContent(
      'el dato todavía tiene un problema',
    );
    expect(screen.getByTestId('detalle-fila')).toHaveTextContent(otra.legajo);
  });

  it('una edición rechazada no concilia ni cambia el resultado', async () => {
    const usuario = userEvent.setup();
    render(<App />);
    const [una, otra] = dos(20261605);
    await corridaNacion(usuario, [una, otra], [1]);
    await corregirCbuDe(usuario, otra.legajo);
    const llamadas = control.llamadas;
    await guardarCbu(usuario, '123');
    expect(await screen.findByTestId('error-edicion-CBU')).toBeInTheDocument();
    expect(control.llamadas).toBe(llamadas);
    expect(screen.getByTestId('conciliacion-vigente')).toBeInTheDocument();
    expect(screen.getByTestId('revision-maestro')).toHaveTextContent('Versión del maestro: 0');
  });
});

describe('F16-C · carreras y errores', () => {
  it('reemplazar la liquidación durante la actualización descarta el resultado en curso', async () => {
    const usuario = userEvent.setup();
    render(<App />);
    const [una, otra] = dos(20261606);
    await corridaNacion(usuario, [una, otra], [1]);
    await corregirCbuDe(usuario, otra.legajo);
    const liberar = retener();
    await guardarCbu(usuario, cbuNacion(6));
    await screen.findByTestId('actualizando-resultados');

    await usuario.click(screen.getByTestId('nav-cargar'));
    await usuario.upload(
      screen.getByLabelText('Archivo de la liquidación', { exact: true }),
      archivo(finnegansXlsx([filaFinnegans(una, { Banco: NACION })]), 'otra.xlsx'),
    );
    await usuario.click(await screen.findByTestId('confirmar-reemplazo'));
    await waitFor(() => {
      expect(screen.getByTestId('sin-conciliar')).toHaveTextContent('Cambió la liquidación');
    });
    liberar();
    // El resultado de la conciliación anterior nunca se publica.
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(screen.queryByTestId('conciliacion-vigente')).not.toBeInTheDocument();
    expect(screen.queryByTestId('actualizando-resultados')).not.toBeInTheDocument();
    expect(screen.queryByTestId('detalle-fila')).not.toBeInTheDocument();
    // La corrección del maestro se conserva (reemplazar la liquidación no la toca).
    expect(screen.getByTestId('revision-maestro')).toHaveTextContent('Versión del maestro: 1');
  });

  it('reiniciar durante la actualización no publica nada', async () => {
    const usuario = userEvent.setup();
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    render(<App />);
    const [una, otra] = dos(20261607);
    await corridaNacion(usuario, [una, otra], [1]);
    await corregirCbuDe(usuario, otra.legajo);
    const liberar = retener();
    await guardarCbu(usuario, cbuNacion(7));
    await screen.findByTestId('actualizando-resultados');
    await usuario.click(screen.getByTestId('boton-reiniciar'));
    liberar();
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(screen.getByTestId('resumen-carga')).toHaveTextContent(
      'Finnegans: pendiente · Maestro: pendiente',
    );
    expect(screen.queryByTestId('conciliacion-vigente')).not.toBeInTheDocument();
    expect(screen.queryByTestId('actualizando-resultados')).not.toBeInTheDocument();
  });

  it('«Conciliar» durante la actualización conserva la confirmación del dato guardado', async () => {
    const usuario = userEvent.setup();
    render(<App />);
    const [una, otra] = dos(20261608);
    await corridaNacion(usuario, [una, otra], [1]);
    await corregirCbuDe(usuario, otra.legajo);
    const liberar = retener();
    await guardarCbu(usuario, cbuNacion(8));
    await screen.findByTestId('actualizando-resultados');
    await usuario.click(screen.getByTestId('boton-conciliar'));
    liberar();
    await waitFor(() => {
      expect(screen.getByTestId('aviso-edicion')).toHaveAttribute('data-situacion', 'CORREGIDO');
    });
    expect(screen.getByTestId('detalle-fila')).toHaveTextContent(otra.legajo);
  });

  it('una conciliación explícita no se presenta como actualización de un cambio', async () => {
    const usuario = userEvent.setup();
    render(<App />);
    const [una, otra] = dos(20261614);
    await corridaNacion(usuario, [una, otra], [1]);
    const liberar = retener();
    await usuario.click(screen.getByTestId('boton-conciliar'));
    expect(await screen.findByTestId('actualizando-resultados')).toHaveTextContent('Conciliando…');
    // El resultado vigente sigue visible, sin acciones, hasta que llega el nuevo.
    expect(screen.getByTestId('revision-contenido')).toBeDisabled();
    liberar();
    await screen.findByTestId('conciliacion-vigente');
    expect(screen.queryByTestId('nota-actualizacion')).not.toBeInTheDocument();
  });

  it('si la conciliación falla, la edición queda guardada y se puede reintentar', async () => {
    const usuario = userEvent.setup();
    render(<App />);
    const [una, otra] = dos(20261609);
    await corridaNacion(usuario, [una, otra], [1]);
    await corregirCbuDe(usuario, otra.legajo);
    control.fallas = 1;
    await guardarCbu(usuario, cbuNacion(9));
    expect(await screen.findByTestId('aviso-orquesta')).toHaveTextContent(
      'Tus cambios quedaron guardados',
    );
    expect(screen.queryByTestId('actualizando-resultados')).not.toBeInTheDocument();
    expect(screen.getByTestId('revision-maestro')).toHaveTextContent('Versión del maestro: 1');
    expect(screen.queryByTestId('conciliacion-vigente')).not.toBeInTheDocument();

    await usuario.click(screen.getByTestId('boton-conciliar'));
    await screen.findByTestId('conciliacion-vigente');
    expect(screen.queryByTestId('aviso-orquesta')).not.toBeInTheDocument();
    // La ficha del mismo empleado vuelve con el dato corregido.
    expect(screen.getByTestId('detalle-fila')).toHaveTextContent(otra.legajo);
    expect(screen.getByTestId('problemas-conteo')).toHaveTextContent('0 bloquean');
  });
});

describe('F16-C · decisiones', () => {
  async function corridaConBancoVacio(usuario: Usuario, semilla: number) {
    const [una, otra] = dos(semilla);
    const random = createRandom(semilla);
    await cargar(
      usuario,
      finnegansXlsx([filaFinnegans(una, { Banco: NACION }), filaFinnegans(otra, { Banco: null })]),
      maestroXlsx([registroBna(una, random, { CBU: '' }), registroBna(otra, random)]),
    );
    return [una, otra] as const;
  }

  it('asignar banco concilia solo, confirma que se aplicó y lleva a reaplicar los tipos de haberes', async () => {
    const usuario = userEvent.setup();
    render(<App />);
    await corridaConBancoVacio(usuario, 20261610);
    await usuario.click(screen.getByTestId('asignar-bna'));
    const nota = await screen.findByTestId('nota-actualizacion');
    expect(nota).toHaveTextContent('Decisión aplicada y resultados actualizados.');
    expect(nota).toHaveTextContent('volvé a aplicar los tipos de haberes en Cargar');
    expect(screen.getByTestId('conciliacion-vigente')).toBeInTheDocument();
    await waitFor(() => {
      expect(nota).toHaveFocus();
    });
    await usuario.click(screen.getByTestId('nota-ir-tipos-haberes'));
    expect(screen.getByTestId('pantalla-cargar')).toBeVisible();
    expect(screen.getByTestId('estado-tipos-haberes')).not.toHaveTextContent('Completo');
  });

  it('asignar Banco Nación descarta solo los tipos de Nación; los de Patagonia siguen aplicados', async () => {
    const usuario = userEvent.setup();
    render(<App />);
    const [una, otra, tercera] = personas(3, 20261613);
    if (una === undefined || otra === undefined || tercera === undefined) {
      throw new Error('personas esperadas');
    }
    const random = createRandom(13);
    await usuario.upload(
      screen.getByLabelText('Archivo de la liquidación', { exact: true }),
      archivo(
        finnegansXlsx([
          filaFinnegans(una, { Banco: NACION }),
          filaFinnegans(otra, { Banco: null }),
          filaFinnegans(tercera, { Banco: PATAGONIA }),
        ]),
        'finnegans.xlsx',
      ),
    );
    await usuario.upload(
      screen.getByLabelText('Archivo del maestro', { exact: true }),
      archivo(
        maestroXlsx([
          registroBna(una, random),
          registroBna(otra, random),
          registroPatagonia(tercera, random),
        ]),
        'maestro.xlsx',
      ),
    );
    await waitFor(() => {
      expect(screen.getByTestId('resumen-carga')).toHaveTextContent('Maestro: cargado');
    });
    await usuario.selectOptions(
      definido(screen.getAllByLabelText('Identificador de haberes')[0]),
      '0003',
    );
    await usuario.click(
      screen.getByRole('button', { name: 'Aplicar identificadores de haberes BNA' }),
    );
    await usuario.selectOptions(
      definido(screen.getAllByLabelText('Tipo de liquidación (R2)')[0]),
      '001',
    );
    await usuario.click(
      screen.getByRole('button', { name: 'Aplicar tipos de liquidación Patagonia' }),
    );
    await usuario.click(screen.getByTestId('boton-conciliar'));
    await screen.findByTestId('conciliacion-vigente');

    await usuario.click(screen.getByTestId('asignar-bna'));
    const nota = await screen.findByTestId('nota-actualizacion');
    expect(nota).toHaveTextContent('tipos de haberes en Cargar (Banco Nación)');
    expect(screen.getByTestId('resultado-tipo-liquidacion-patagonia')).toBeInTheDocument();
    expect(screen.queryByTestId('resultado-identificador-haberes-bna')).not.toBeInTheDocument();
    expect(screen.getByTestId('seleccion-desaplicada-bna')).toBeInTheDocument();
    expect(screen.queryByTestId('seleccion-desaplicada-patagonia')).not.toBeInTheDocument();
  });

  it('una decisión que no observa el maestro sigue aplicada tras corregir otro empleado', async () => {
    const usuario = userEvent.setup();
    render(<App />);
    const [una] = await corridaConBancoVacio(usuario, 20261611);
    await usuario.click(screen.getByTestId('asignar-bna'));
    await screen.findByTestId('nota-actualizacion');
    await corregirCbuDe(usuario, una.legajo);
    await guardarCbu(usuario, cbuNacion(11));
    await waitFor(() => {
      expect(screen.getByTestId('aviso-edicion')).toHaveAttribute('data-situacion', 'CORREGIDO');
    });
    expect(screen.queryByTestId('nota-actualizacion')).not.toBeInTheDocument();
    expect(screen.getByTestId('decisiones-aplicadas').querySelectorAll('[data-id]')).toHaveLength(
      1,
    );
    expect(screen.getByTestId('decisiones-no-aplicadas')).toHaveTextContent('(ninguna)');
  });

  it('una confirmación que observa el maestro deja de aplicarse al editarlo y se avisa', async () => {
    const usuario = userEvent.setup();
    render(<App />);
    const [una, otra] = dos(20261612);
    const random = createRandom(12);
    // `una`: legajo distinto entre Finnegans y maestro (requiere confirmar); `otra`: sin CBU.
    await cargar(
      usuario,
      finnegansXlsx([
        filaFinnegans({ ...una, legajo: '007' }, { Banco: NACION }),
        filaFinnegans(otra, { Banco: NACION }),
      ]),
      maestroXlsx([
        registroBna({ ...una, legajo: '7' }, random),
        registroBna(otra, random, { CBU: '' }),
      ]),
    );
    await usuario.click(screen.getByTestId('confirmar-revision'));
    expect(await screen.findByTestId('nota-actualizacion')).toHaveTextContent('Decisión aplicada');
    expect(screen.queryByTestId('confirmar-revision')).not.toBeInTheDocument();

    await corregirCbuDe(usuario, otra.legajo);
    await guardarCbu(usuario, cbuNacion(12));
    const nota = await screen.findByTestId('nota-actualizacion');
    expect(nota).toHaveTextContent('1 decisión(es) que habías tomado dejaron de aplicarse');
    // La confirmación vuelve a estar pendiente: nunca se reutiliza sobre datos nuevos.
    expect(screen.getByTestId('confirmar-revision')).toBeInTheDocument();
    await usuario.click(screen.getByTestId('nota-ir-decisiones'));
    expect(screen.getByTestId('pantalla-revisar')).toBeVisible();
  });
});
