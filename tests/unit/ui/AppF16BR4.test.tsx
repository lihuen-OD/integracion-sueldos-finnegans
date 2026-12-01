// @vitest-environment jsdom
// F16-B · correcciones de la revisión Codex R2 #3: (P2-1) reemplazos pendientes independientes
// por origen y (P3) el nombre del archivo elegido no se muestra (puede tener datos sensibles).
// Datos 100 % sintéticos.
import { createHash } from 'node:crypto';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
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
import {
  createRandom,
  syntheticCbu,
  syntheticCuenta,
  syntheticCuil,
} from '../../fixtures/synthetic/identities.ts';

const NACION = 'BANCO DE LA NACION ARGENTINA';
type Usuario = ReturnType<typeof userEvent.setup>;

function archivo(bytes: Uint8Array, nombre: string): File {
  const copia = new Uint8Array(new ArrayBuffer(bytes.byteLength));
  copia.set(bytes);
  return new File([copia], nombre);
}

function identificador(bytes: Uint8Array): string {
  return createHash('sha256').update(bytes).digest('hex').slice(0, 8);
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

/** Corrida con trabajo en ambos orígenes: selección BNA aplicada y un cambio en el maestro. */
async function corridaConTrabajo(usuario: Usuario, semilla: number) {
  const [una, dos] = personas(2, semilla);
  if (una === undefined || dos === undefined) throw new Error('personas esperadas');
  const random = createRandom(semilla);
  const finnegans = finnegansXlsx([
    filaFinnegans(una, { Banco: NACION }),
    filaFinnegans(dos, { Banco: NACION }),
  ]);
  const maestro = maestroXlsx([registroBna(una, random), registroBna(dos, random)]);
  await usuario.upload(
    screen.getByLabelText('Archivo de la liquidación', { exact: true }),
    archivo(finnegans, 'f.xlsx'),
  );
  await usuario.upload(
    screen.getByLabelText('Archivo del maestro', { exact: true }),
    archivo(maestro, 'm.xlsx'),
  );
  for (const selector of await screen.findAllByLabelText('Identificador de haberes')) {
    await usuario.selectOptions(selector, '0003');
  }
  await usuario.click(
    screen.getByRole('button', { name: 'Aplicar identificadores de haberes BNA' }),
  );
  await usuario.click(screen.getByTestId('boton-conciliar'));
  await usuario.click(await screen.findByTestId('ver-fila-0'));
  await usuario.click(screen.getByTestId('boton-editar-CBU'));
  await usuario.clear(screen.getByTestId('entrada-CBU'));
  await usuario.type(
    screen.getByTestId('entrada-CBU'),
    syntheticCbu('011', '0005', syntheticCuenta(createRandom(semilla + 1))),
  );
  await usuario.click(screen.getByTestId('guardar-CBU'));
  await waitFor(() => {
    expect(screen.getByTestId('revision-maestro')).toHaveTextContent('Versión del maestro: 1');
  });
  await usuario.click(screen.getByTestId('nav-cargar'));
  return { finnegans, maestro };
}

async function elegir(usuario: Usuario, origen: 'finnegans' | 'maestro', bytes: Uint8Array) {
  await usuario.upload(
    screen.getByLabelText(
      origen === 'finnegans' ? 'Archivo de la liquidación' : 'Archivo del maestro',
      { exact: true },
    ),
    archivo(bytes, `${origen}.xlsx`),
  );
  return screen.findByTestId(`confirmacion-reemplazo-${origen}`);
}

describe('R2 #3 P2-1 · reemplazos pendientes por origen', () => {
  it('Finnegans y maestro quedan pendientes a la vez; cancelar uno conserva el otro', async () => {
    const usuario = userEvent.setup();
    render(<App />);
    const { finnegans, maestro } = await corridaConTrabajo(usuario, 20261230);

    const deFinnegans = await elegir(usuario, 'finnegans', finnegans);
    const delMaestro = await elegir(usuario, 'maestro', maestro);
    // La selección del maestro no eliminó el candidato de Finnegans.
    expect(screen.getAllByTestId('confirmacion-reemplazo')).toHaveLength(2);
    expect(within(deFinnegans).getByTestId('reemplazo-archivo')).toHaveTextContent(
      `Archivo nuevo para la liquidación de Finnegans: identificador ${identificador(finnegans)}`,
    );
    expect(within(deFinnegans).getByTestId('perdidas-reemplazo')).toHaveTextContent(
      'Las selecciones aplicadas de identificador de haberes de Banco Nación.',
    );
    expect(within(delMaestro).getByTestId('reemplazo-archivo')).toHaveTextContent(
      `Archivo nuevo para el maestro de empleados: identificador ${identificador(maestro)}`,
    );
    expect(within(delMaestro).getByTestId('perdidas-reemplazo')).toHaveTextContent(
      'Los 1 cambio(s) hechos en el maestro',
    );
    // Cada confirmación está en la tarjeta de su archivo.
    expect(screen.getByTestId('tarjeta-finnegans')).toContainElement(deFinnegans);
    expect(screen.getByTestId('tarjeta-maestro')).toContainElement(delMaestro);

    await usuario.click(within(delMaestro).getByTestId('cancelar-reemplazo'));
    expect(screen.queryByTestId('confirmacion-reemplazo-maestro')).not.toBeInTheDocument();
    expect(screen.getByTestId('confirmacion-reemplazo-finnegans')).toBeInTheDocument();
    expect(screen.getByTestId('revision-maestro')).toHaveTextContent('Versión del maestro: 1');

    // Una nueva selección de Finnegans tampoco toca un candidato del maestro.
    await elegir(usuario, 'maestro', maestro);
    await elegir(usuario, 'finnegans', finnegans);
    expect(screen.getByTestId('confirmacion-reemplazo-maestro')).toBeInTheDocument();
  });

  it('confirmar uno revalida el otro contra la corrida vigente; cada uno se aplica una vez', async () => {
    const usuario = userEvent.setup();
    render(<App />);
    const { finnegans, maestro } = await corridaConTrabajo(usuario, 20261231);
    await elegir(usuario, 'finnegans', finnegans);
    await elegir(usuario, 'maestro', maestro);

    await usuario.click(
      within(screen.getByTestId('confirmacion-reemplazo-finnegans')).getByTestId(
        'confirmar-reemplazo',
      ),
    );
    await waitFor(() => {
      expect(screen.queryByTestId('confirmacion-reemplazo-finnegans')).not.toBeInTheDocument();
    });
    // El maestro sigue pendiente, pero la corrida cambió: no se aplica con la advertencia vieja.
    const delMaestro = screen.getByTestId('confirmacion-reemplazo-maestro');
    await usuario.click(within(delMaestro).getByTestId('confirmar-reemplazo'));
    expect(within(delMaestro).getByTestId('reemplazo-actualizado')).toBeInTheDocument();
    expect(screen.getByTestId('revision-maestro')).toHaveTextContent('Versión del maestro: 1');
    await usuario.click(within(delMaestro).getByTestId('confirmar-reemplazo'));
    await waitFor(() => {
      expect(screen.getByTestId('revision-maestro')).toHaveTextContent('Versión del maestro: 0');
    });
    expect(screen.queryByTestId('confirmacion-reemplazo')).not.toBeInTheDocument();
  });

  it('reiniciar elimina todos los pendientes', async () => {
    const usuario = userEvent.setup();
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    render(<App />);
    const { finnegans, maestro } = await corridaConTrabajo(usuario, 20261232);
    await elegir(usuario, 'finnegans', finnegans);
    await elegir(usuario, 'maestro', maestro);
    await usuario.click(screen.getByTestId('boton-reiniciar'));
    expect(screen.queryByTestId('confirmacion-reemplazo')).not.toBeInTheDocument();
    expect(screen.getByTestId('resumen-carga')).toHaveTextContent(
      'Finnegans: pendiente · Maestro: pendiente',
    );
  });
});

describe('R2 #3 P3 · el nombre del archivo no se muestra', () => {
  it('un nombre con CUIL o CBU sintéticos no aparece; el candidato se identifica por su huella', async () => {
    const usuario = userEvent.setup();
    render(<App />);
    const { maestro } = await corridaConTrabajo(usuario, 20261233);
    const cuil = syntheticCuil('20', 31_415_926);
    if (cuil === null) throw new Error('CUIL sintético esperado');
    const cbu = syntheticCbu('011', '0006', syntheticCuenta(createRandom(77)));
    const nombre = `nomina_${cuil}_${cbu}.xlsx`;
    await usuario.upload(
      screen.getByLabelText('Archivo del maestro', { exact: true }),
      archivo(maestro, nombre),
    );
    const aviso = await screen.findByTestId('confirmacion-reemplazo-maestro');
    expect(aviso).toHaveTextContent(`identificador ${identificador(maestro)}`);
    const texto = document.body.textContent;
    expect(texto).not.toContain(cuil);
    expect(texto).not.toContain(cbu);
    expect(texto).not.toContain(nombre);
  });
});
