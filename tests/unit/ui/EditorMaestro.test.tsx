// @vitest-environment jsdom
// F14-C: el detalle del empleado muestra el nombre original de Finnegans, la longitud
// normalizada, el límite de 20 posiciones, el alternativo y su estado, y advierte que
// PAT-9 sigue pendiente. Datos sintéticos; no se guarda nada fuera del callback.
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { MasterRecord } from '../../../src/domain/maestro';
import { validarCamposBancarios } from '../../../src/domain/maestro';
import { EditorMaestro } from '../../../src/ui/EditorMaestro';

const VALORES = validarCamposBancarios({
  CBU: { tipo: 'TEXTO', texto: 'x'.repeat(22) },
  PAT_TIPO_CUENTA: { tipo: 'TEXTO', texto: '2' },
  PAT_NUMERO_CUENTA: { tipo: 'TEXTO', texto: '937142' },
  PAT_CODIGO_BANCO: { tipo: 'TEXTO', texto: '034' },
  PAT_CODIGO_SUCURSAL: { tipo: 'TEXTO', texto: '100' },
  PAT_TIPO_DOCUMENTO: { tipo: 'TEXTO', texto: '001' },
  PAT_NUMERO_DOCUMENTO: { tipo: 'TEXTO', texto: '20000000' },
  PAT_CODIGO_DEPENDENCIA: { tipo: 'TEXTO', texto: '100' },
});

const REGISTRO: MasterRecord = {
  ref: { archivo: 'MAESTRO', hoja: 'Empleados', fila: 2 },
  cuilTexto: 'x',
  cuil: null,
  legajo: null,
  apellidoNombreRef: 'Referencia sintética',
  patNombreBancario: '',
  cbu: VALORES.cbu,
  patagonia: VALORES.patagonia,
};

afterEach(cleanup);

function renderizar(patNombreBancario = ''): ReturnType<typeof vi.fn> {
  const guardar = vi.fn();
  render(
    <EditorMaestro
      registro={{ ...REGISTRO, patNombreBancario }}
      apellido="Fernández Gómez"
      nombre="María de los Ángeles"
      guardar={guardar}
      estado={null}
    />,
  );
  return guardar;
}

describe('EditorMaestro · nombre bancario alternativo (F14-C)', () => {
  it('muestra el nombre original, la longitud normalizada, el límite y el estado vacío', () => {
    renderizar();

    expect(screen.getByText('Nombre en Finnegans:')).toBeInTheDocument();
    expect(screen.getByText('Fernández Gómez María de los Ángeles')).toBeInTheDocument();
    expect(screen.getByTestId('nombre-original-longitud')).toHaveTextContent(
      'FERNANDEZ GOMEZ MARIA DE LOS ANGELES',
    );
    expect(screen.getByTestId('nombre-original-longitud')).toHaveTextContent('36 / 20 posiciones');
    expect(screen.getByTestId('nombre-alternativo-estado')).toHaveTextContent(
      'Sin nombre alternativo cargado.',
    );
    expect(screen.getByText(/PAT-9\/P-14 sigue pendiente de homologación/)).toBeInTheDocument();
    // D-108: la ficha muestra el nombre que efectivamente iría al TXT técnico.
    expect(screen.getByText(/abreviación automática «FERNANDEZ GOMEZ M A»/)).toBeInTheDocument();
  });

  it('muestra el alternativo válido y su normalizado, aclarando que no se usa en el TXT (D-108)', () => {
    renderizar('  muñoz   maría  ');

    expect(screen.getByTestId('nombre-alternativo-estado')).toHaveTextContent('muñoz maría');
    expect(screen.getByTestId('nombre-alternativo-normalizado')).toHaveTextContent('«MUNOZ MARIA»');
    expect(screen.getByTestId('nombre-alternativo-estado')).toHaveTextContent(
      'no se usa en el TXT',
    );
  });

  it('muestra un alternativo inválido con su motivo, sin presentarlo como válido', () => {
    renderizar('ANA-MARIA');

    expect(screen.getByTestId('nombre-alternativo-estado')).toHaveTextContent(
      'No válido: contiene caracteres fuera de A–Z y espacio',
    );
  });

  it('editar guarda con la clave del campo opcional y el texto tal cual', async () => {
    const usuario = userEvent.setup();
    const guardar = renderizar();

    await usuario.click(screen.getByTestId('boton-editar-PAT_NOMBRE_BANCARIO'));
    await usuario.clear(screen.getByTestId('entrada-PAT_NOMBRE_BANCARIO'));
    await usuario.type(screen.getByTestId('entrada-PAT_NOMBRE_BANCARIO'), 'PEREZ ANA');
    await usuario.click(screen.getByTestId('guardar-PAT_NOMBRE_BANCARIO'));

    expect(guardar).toHaveBeenCalledWith('PAT_NOMBRE_BANCARIO', 'PEREZ ANA');
  });

  it('cancelar no guarda nada', async () => {
    const usuario = userEvent.setup();
    const guardar = renderizar();

    await usuario.click(screen.getByTestId('boton-editar-PAT_NOMBRE_BANCARIO'));
    await usuario.click(screen.getByTestId('cancelar-PAT_NOMBRE_BANCARIO'));

    expect(guardar).not.toHaveBeenCalled();
  });
});
