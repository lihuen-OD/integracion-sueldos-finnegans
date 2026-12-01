// @vitest-environment jsdom
// F15-H3 · captura de los parámetros de envío Nación: sin valores predeterminados, evaluación
// por campo con los validadores vigentes y sin transformar lo que ingresa el operador.
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import type { ParametrosTecnicosBna } from '../../../src/run/generacionTecnica';
import { parametrosTecnicosBnaIniciales } from '../../../src/run/parametrosTecnicosBna';
import { PanelParametrosTecnicosBna } from '../../../src/ui/PanelParametrosTecnicosBna';

afterEach(cleanup);

function Contenedor({ alCambiar }: { alCambiar?: (valor: ParametrosTecnicosBna) => void }) {
  const [valor, setValor] = useState(parametrosTecnicosBnaIniciales);
  return (
    <PanelParametrosTecnicosBna
      valor={valor}
      cambiar={(siguientes) => {
        alCambiar?.(siguientes);
        setValor(siguientes);
      }}
    />
  );
}

describe('PanelParametrosTecnicosBna', () => {
  it('arranca vacío e informa los faltantes', () => {
    render(<Contenedor />);
    for (const id of [
      'param-bna-fechaCompensacion',
      'param-bna-numeroEnvio',
      'param-bna-infoCriterioEmpresa',
      'param-bna-referenciaUnivoca',
    ]) {
      expect(screen.getByTestId(id)).toHaveValue('');
    }
    expect(screen.getByTestId('param-bna-fechaCompensacion-mensaje')).toHaveTextContent(
      'Falta completar',
    );
    expect(screen.getByTestId('parametros-bna-resumen')).toHaveTextContent(
      'fecha de compensación, número de envío',
    );
    expect(screen.getByTestId('parametros-bna-sesion')).toHaveTextContent('solo en esta sesión');
  });

  it('valida cada campo sin transformar el texto y declara los pendientes al completarse', async () => {
    const usuario = userEvent.setup();
    const cambios: ParametrosTecnicosBna[] = [];
    render(<Contenedor alCambiar={(valor) => cambios.push(valor)} />);
    await usuario.type(screen.getByLabelText('Información criterio empresa (Nación)'), 'haberes');
    expect(screen.getByTestId('param-bna-infoCriterioEmpresa')).toHaveValue('haberes');
    expect(screen.getByTestId('param-bna-infoCriterioEmpresa-mensaje')).toHaveTextContent('BNA-8');
    await usuario.clear(screen.getByLabelText('Información criterio empresa (Nación)'));
    await usuario.type(screen.getByLabelText('Información criterio empresa (Nación)'), 'HABERES');
    await usuario.type(screen.getByLabelText('Fecha de compensación (Nación)'), '20261203');
    await usuario.type(screen.getByLabelText('Nº de envío del día (Nación)'), '1');
    await usuario.type(screen.getByLabelText('Referencia unívoca (Nación)'), 'DIC2026');
    expect(cambios.at(-1)).toEqual({
      fechaCompensacion: '20261203',
      numeroEnvio: '1',
      infoCriterioEmpresa: 'HABERES',
      referenciaUnivoca: 'DIC2026',
    });
    const resumen = screen.getByTestId('parametros-bna-resumen');
    expect(resumen).toHaveTextContent('BNA-7, BNA-9 y BNA-11 siguen pendientes');
    expect(resumen).toHaveTextContent('permanece bloqueada');
  });

  it('R2 #5 P3: la interfaz no muestra posiciones ni offsets del layout GT200', () => {
    render(<Contenedor />);
    const texto = screen.getByTestId('panel-parametros-tecnicos-bna').textContent;
    expect(texto).not.toMatch(/posici[oó]n/i);
    expect(texto).not.toMatch(/\b\d{2,3}\s*[–-]\s*\d{2,3}\b/);
    expect(texto).not.toMatch(/\bR[123],/);
  });

  it('una fecha inexistente es inválida', async () => {
    const usuario = userEvent.setup();
    render(<Contenedor />);
    await usuario.type(screen.getByLabelText('Fecha de compensación (Nación)'), '20260231');
    expect(screen.getByTestId('param-bna-fechaCompensacion-mensaje')).toHaveTextContent(
      'calendario real',
    );
  });
});
