// @vitest-environment jsdom
// F16-B — panel de problemas: agrupa casos repetidos, ordena por gravedad, muestra empleado
// solo si está identificado y ofrece acción solo cuando existe. Datos sintéticos.
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SourceRef } from '../../../src/domain/incidencias';
import type { FilaConciliada, IncidenciaConciliada } from '../../../src/reconciliation';
import { PanelProblemas } from '../../../src/ui/PanelProblemas';

afterEach(cleanup);

const refF = (fila: number): SourceRef => ({ archivo: 'FINNEGANS', hoja: 'Liquidacion', fila });
const refM = (fila: number): SourceRef => ({ archivo: 'MAESTRO', hoja: 'Maestro', fila });

function fila(n: number): FilaConciliada {
  return {
    linea: {
      ref: refF(n),
      legajoApellidoNombre: `L${String(n)} SINTETICO`,
      legajo: `L${String(n)}`,
    },
    registro: { ref: refM(n + 100) },
    estado: 'PENDIENTE',
    incidencias: [],
    nivel: 'BLOQUEANTE',
  } as unknown as FilaConciliada;
}

const FILAS = Array.from({ length: 8 }, (_, i) => fila(i + 2));

function inc(id: string, extra: Partial<IncidenciaConciliada>): IncidenciaConciliada {
  return {
    id,
    codigo: 'CBU_FALTANTE',
    nivel: 'BLOQUEANTE',
    alcance: 'BNA_GT_HABERES',
    refs: [],
    detalle: '',
    ...extra,
  };
}

describe('F16-B · PanelProblemas', () => {
  it('agrupa, ordena por gravedad y deja la información plegada', () => {
    const incidencias = [
      inc('info', {
        codigo: 'NETO_CERO',
        nivel: 'INFORMACION',
        alcance: 'GLOBAL',
        refs: [refF(9)],
      }),
      ...FILAS.slice(0, 7).map((f, i) =>
        inc(`cbu-${String(i)}`, { refs: [f.linea.ref, refM(i + 102)], campo: 'CBU' }),
      ),
      inc('rev', {
        codigo: 'LEGAJO_NO_COINCIDE',
        nivel: 'REQUIERE_REVISION',
        alcance: 'BNA_GT_HABERES',
        refs: [refF(2)],
      }),
    ];
    render(
      <PanelProblemas
        incidencias={incidencias}
        filas={FILAS}
        problemasPatagonia={[]}
        problemasPatagoniaEnDetalle={0}
        accionar={vi.fn()}
      />,
    );
    expect(screen.getByTestId('problemas-conteo')).toHaveTextContent(
      '7 bloquean · 1 para revisar · 1 informativos',
    );
    const grupos = within(screen.getByTestId('lista-problemas')).getAllByTestId('grupo-problema');
    expect(grupos.map((g) => g.getAttribute('data-gravedad'))).toEqual(['BLOQUEA', 'REVISAR']);
    // 7 casos repetidos en un grupo, con 5 visibles hasta «Ver todos».
    const primero = grupos[0];
    if (primero === undefined) throw new Error('grupo esperado');
    expect(primero).toHaveTextContent('7 casos');
    expect(within(primero).getAllByTestId('caso-problema')).toHaveLength(5);
    expect(screen.getByTestId('problemas-secundarios')).not.toHaveAttribute('open');
  });

  it('«Ver todos» muestra cada caso; «Corregir» envía el destino exacto', async () => {
    const usuario = userEvent.setup();
    const accionar = vi.fn();
    const incidencias = FILAS.slice(0, 6).map((f, i) =>
      inc(`cbu-${String(i)}`, { refs: [f.linea.ref, refM(i + 102)], campo: 'CBU' }),
    );
    render(
      <PanelProblemas
        incidencias={incidencias}
        filas={FILAS}
        problemasPatagonia={[]}
        problemasPatagoniaEnDetalle={0}
        accionar={accionar}
      />,
    );
    await usuario.click(screen.getByTestId('ver-todos-casos'));
    const casos = screen.getAllByTestId('caso-problema');
    expect(casos).toHaveLength(6);
    const ultimo = casos[5];
    if (ultimo === undefined) throw new Error('caso esperado');
    expect(within(ultimo).getByTestId('caso-empleado')).toHaveTextContent(
      'L7 SINTETICO · Legajo L7',
    );
    await usuario.click(within(ultimo).getByTestId('accion-problema-EDITAR_CAMPO'));
    expect(accionar).toHaveBeenCalledWith({ tipo: 'EDITAR_CAMPO', refFila: refF(7), campo: 'CBU' });
  });

  it('un problema global no se asocia a empleados ni ofrece «Corregir»: indica el Excel', () => {
    render(
      <PanelProblemas
        incidencias={[
          inc('g', {
            codigo: 'ESTRUCTURA_INVALIDA',
            alcance: 'GLOBAL',
            refs: [{ archivo: 'MAESTRO', hoja: 'Maestro' }],
          }),
        ]}
        filas={FILAS}
        problemasPatagonia={[]}
        problemasPatagoniaEnDetalle={0}
        accionar={vi.fn()}
      />,
    );
    expect(screen.getByTestId('caso-empleado')).toHaveTextContent('Sin empleado asociado');
    expect(screen.queryByTestId('accion-problema-EDITAR_CAMPO')).not.toBeInTheDocument();
    expect(screen.getByTestId('caso-instruccion')).toHaveTextContent(
      'volvé a cargar el maestro de empleados con «Reemplazar»',
    );
    expect(screen.getByTestId('accion-problema-REEMPLAZAR_ARCHIVO')).toHaveTextContent(
      'Ir a Cargar para reemplazar',
    );
  });

  it('incluye los problemas propios de Patagonia y avisa los que quedan en el detalle', () => {
    render(
      <PanelProblemas
        incidencias={[]}
        filas={FILAS}
        problemasPatagonia={[{ codigo: 'NOMBRE_PATAGONIA_INVALIDO', refs: [refF(3)] }]}
        problemasPatagoniaEnDetalle={2}
        accionar={vi.fn()}
      />,
    );
    expect(screen.getByTestId('grupo-problema-titulo')).toHaveTextContent(
      'El apellido y nombre de Finnegans de este empleado no cumple el formato de Banco Patagonia.',
    );
    // R2 #2 P2-1: el bloqueo depende del Excel de Finnegans, no del nombre alternativo.
    expect(screen.queryByTestId('accion-problema-EDITAR_CAMPO')).not.toBeInTheDocument();
    expect(screen.getByTestId('caso-instruccion')).toHaveTextContent(
      'volvé a cargar la liquidación de Finnegans con «Reemplazar»',
    );
    expect(screen.getByTestId('accion-problema-REEMPLAZAR_ARCHIVO')).toHaveTextContent(
      'Ir a Cargar para reemplazar',
    );
    expect(screen.getByTestId('problemas-patagonia-en-detalle')).toHaveTextContent('2 problema(s)');
  });

  it('sin problemas abiertos lo dice explícitamente', () => {
    render(
      <PanelProblemas
        incidencias={[]}
        filas={FILAS}
        problemasPatagonia={[]}
        problemasPatagoniaEnDetalle={0}
        accionar={vi.fn()}
      />,
    );
    expect(screen.getByTestId('sin-problemas')).toBeInTheDocument();
  });
});
