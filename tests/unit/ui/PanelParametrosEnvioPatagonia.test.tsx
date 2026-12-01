// @vitest-environment jsdom
// F14-D.1: captura de parámetros de envío Patagonia en el paso 5. Cubre la propuesta de
// fecha de presentación, la edición de fechas (forma y calendario), el rango del número de
// envío, el concepto del R1, el resumen honesto y la ausencia de acciones de descarga.
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { PanelParametrosEnvioPatagonia } from '../../../src/ui/PanelParametrosEnvioPatagonia';
import {
  parametrosEnvioPatagoniaIniciales,
  type ParametrosEnvioCapturadosPatagonia,
} from '../../../src/run/parametrosEnvioPatagonia';

function PanelConEstado({
  inicial = parametrosEnvioPatagoniaIniciales(),
}: {
  readonly inicial?: ParametrosEnvioCapturadosPatagonia;
}) {
  const [valor, setValor] = useState(inicial);
  return <PanelParametrosEnvioPatagonia valor={valor} cambiar={setValor} />;
}

const COMPLETO: ParametrosEnvioCapturadosPatagonia = {
  fechaPresentacion: '20261127',
  fechaAcreditacion: '20261130',
  numeroEnvio: '01',
  concepto: 'HAB0500',
};

async function reemplazar(
  usuario: ReturnType<typeof userEvent.setup>,
  etiqueta: string,
  texto: string,
) {
  const campo = screen.getByLabelText(etiqueta);
  await usuario.clear(campo);
  if (texto !== '') {
    await usuario.type(campo, texto);
  }
}

afterEach(cleanup);

describe('PanelParametrosEnvioPatagonia · captura', () => {
  it('propone la fecha de hoy en Argentina y deja los demás campos sin valor', () => {
    render(<PanelConEstado />);
    expect(screen.getByTestId('param-envio-propuesta-fecha')).toHaveTextContent(
      `Hoy en Argentina: ${parametrosEnvioPatagoniaIniciales().fechaPresentacion} · propuesta`,
    );
    expect(screen.getByLabelText('Fecha de presentación')).toHaveValue(
      parametrosEnvioPatagoniaIniciales().fechaPresentacion,
    );
    expect(screen.getByLabelText('Fecha de acreditación')).toHaveValue('');
    expect(screen.getByLabelText('Número de envío')).toHaveValue('');
    expect(screen.getByLabelText('Concepto del R1')).toHaveValue('');
    expect(screen.getByTestId('param-envio-fechaAcreditacion-mensaje')).toHaveTextContent(
      'Falta completar.',
    );
    expect(screen.getByTestId('param-envio-numeroEnvio-mensaje')).toHaveTextContent(
      'Falta completar.',
    );
    expect(screen.getByTestId('param-envio-concepto-mensaje')).toHaveTextContent(
      'Falta completar.',
    );
  });

  it('marca la propuesta como editable y no como decisión confirmada', async () => {
    const usuario = userEvent.setup();
    render(<PanelConEstado />);
    expect(screen.getByTestId('parametros-envio-sesion')).toHaveTextContent(
      'no habilita ningún pago',
    );
    expect(screen.getByTestId('parametros-envio-sesion')).toHaveTextContent(
      'sigue bloqueada hasta la homologación bancaria',
    );
    await reemplazar(usuario, 'Fecha de presentación', '20261201');
    expect(screen.getByTestId('param-envio-propuesta-fecha')).toHaveTextContent(
      `Hoy en Argentina: ${parametrosEnvioPatagoniaIniciales().fechaPresentacion} · propuesta`,
    );
    expect(screen.getByTestId('param-envio-fechaPresentacion-mensaje')).toHaveTextContent(
      'Formato válido (no implica aprobación bancaria).',
    );
  });

  it('distingue formato inválido de fecha inexistente en el calendario', async () => {
    const usuario = userEvent.setup();
    render(<PanelConEstado />);
    await reemplazar(usuario, 'Fecha de presentación', '2026112');
    expect(screen.getByTestId('param-envio-fechaPresentacion-mensaje')).toHaveTextContent(
      'se esperan 8 dígitos AAAAMMDD',
    );
    await reemplazar(usuario, 'Fecha de presentación', '20260230');
    expect(screen.getByTestId('param-envio-fechaPresentacion-mensaje')).toHaveTextContent(
      'no existe en el calendario (control interno de la interfaz, no una regla bancaria)',
    );
    await reemplazar(usuario, 'Fecha de presentación', '20260228');
    expect(screen.getByTestId('param-envio-fechaPresentacion-mensaje')).toHaveTextContent(
      'Formato válido',
    );
  });

  it('aplica el rango técnico 01–97 del número de envío y avisa que es provisional', async () => {
    const usuario = userEvent.setup();
    render(<PanelConEstado />);
    await reemplazar(usuario, 'Número de envío', '00');
    expect(screen.getByTestId('param-envio-numeroEnvio-mensaje')).toHaveTextContent(
      'Ingresá un número de envío entre 01 y 97. Debe coincidir con el informado en la plataforma de Banco Patagonia.',
    );
    await reemplazar(usuario, 'Número de envío', '98');
    expect(screen.getByTestId('param-envio-numeroEnvio-mensaje')).toHaveTextContent(
      'entre 01 y 97',
    );
    await reemplazar(usuario, 'Número de envío', '99');
    expect(screen.getByTestId('param-envio-numeroEnvio-mensaje')).toHaveTextContent(
      'entre 01 y 97',
    );
    await reemplazar(usuario, 'Número de envío', '1');
    expect(screen.getByTestId('param-envio-numeroEnvio-mensaje')).toHaveTextContent(
      'exactamente 2 dígitos',
    );
    await reemplazar(usuario, 'Número de envío', '97');
    expect(screen.getByTestId('param-envio-numeroEnvio-mensaje')).toHaveTextContent(
      'Formato válido',
    );
  });

  it('valida el concepto del R1 y lo diferencia del tipo de liquidación del paso 2', async () => {
    const usuario = userEvent.setup();
    render(<PanelConEstado />);
    expect(screen.getByText(/NO es el tipo de liquidación \(R2\)/)).toBeInTheDocument();
    await reemplazar(usuario, 'Concepto del R1', 'HAB0500XXXX');
    expect(screen.getByTestId('param-envio-concepto-mensaje')).toHaveTextContent(
      'Supera las 10 posiciones',
    );
    await reemplazar(usuario, 'Concepto del R1', 'SUELDOÑ');
    expect(screen.getByTestId('param-envio-concepto-mensaje')).toHaveTextContent(
      'Solo se admiten letras mayúsculas A–Z, números 0–9 y espacios',
    );
    // F14-D.3: el ejemplo del DRPS con signos no se admite y no se corrige solo.
    await reemplazar(usuario, 'Concepto del R1', 'HAB.05/00');
    expect(screen.getByTestId('param-envio-concepto-mensaje')).toHaveTextContent(
      'sin Ñ, tildes, diéresis, minúsculas ni signos',
    );
    expect(screen.getByLabelText('Concepto del R1')).toHaveValue('HAB.05/00');
    await reemplazar(usuario, 'Concepto del R1', 'HAB  05');
    expect(screen.getByTestId('param-envio-concepto-mensaje')).toHaveTextContent(
      'sin espacios al inicio, al final ni consecutivos',
    );
    // La ayuda declara la política técnica y que PAT-12 sigue pendiente.
    expect(screen.getByText(/PAT-12 sigue pendiente de homologación/)).toBeInTheDocument();
    await reemplazar(usuario, 'Concepto del R1', 'HAB0500');
    expect(screen.getByTestId('param-envio-concepto-mensaje')).toHaveTextContent('Formato válido');
  });

  it('al completar los cuatro campos sigue sin declarar el envío listo', async () => {
    const usuario = userEvent.setup();
    render(<PanelConEstado inicial={COMPLETO} />);
    expect(screen.getByTestId('parametros-envio-resumen')).toHaveTextContent(
      'Los cuatro campos tienen formato válido',
    );
    expect(screen.getByTestId('parametros-envio-resumen')).toHaveTextContent(
      'no significa que el envío esté listo',
    );
    expect(screen.getByTestId('parametros-envio-resumen')).toHaveTextContent(
      'PAT-5, PAT-12 y PAT-14',
    );
    await reemplazar(usuario, 'Concepto del R1', '');
    expect(screen.getByTestId('parametros-envio-resumen')).toHaveTextContent('concepto del R1');
  });

  it('no ofrece descarga, generación ni presentación bancaria', () => {
    render(<PanelConEstado />);
    const panel = screen.getByTestId('panel-parametros-envio-patagonia');
    // Ni botones ni enlaces: la captura es solo un formulario de la sesión.
    expect(panel.querySelectorAll('button, a')).toHaveLength(0);
  });
});

describe('PanelParametrosEnvioPatagonia · sin offsets del layout (F15-H4)', () => {
  it('las ayudas no citan posiciones ni registros de cabecera B.2; la UI no conoce el layout', () => {
    render(<PanelConEstado />);
    const ayudas = ['fechaPresentacion', 'fechaAcreditacion', 'numeroEnvio', 'concepto'].map(
      (clave) => document.getElementById(`param-envio-${clave}-ayuda`)?.textContent ?? '',
    );
    expect(ayudas.every((texto) => texto.length > 0)).toBe(true);
    for (const texto of ayudas) {
      expect(texto).not.toMatch(/posici[oó]n/i);
      // «tipo de liquidación (R2)» es el nombre del concepto en toda la interfaz, no un offset.
      expect(texto).not.toMatch(/\bR[01]\b/);
    }
  });
});
