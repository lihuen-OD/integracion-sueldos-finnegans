// @vitest-environment jsdom
// F16-B · revisión Codex R2 #4: (P2-1) la ubicación no publica nombres de hoja (pueden contener
// identificadores) y (P2-2) cada empleado ve su propio diagnóstico y solución. Datos sintéticos.
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SourceRef } from '../../../src/domain/incidencias';
import type { FilaConciliada, IncidenciaConciliada } from '../../../src/reconciliation';
import { PanelProblemas } from '../../../src/ui/PanelProblemas';
import {
  createRandom,
  syntheticCbu,
  syntheticCuenta,
  syntheticCuil,
} from '../../fixtures/synthetic/identities.ts';

afterEach(cleanup);

const CUIL = syntheticCuil('27', 27_182_818);
if (CUIL === null) throw new Error('CUIL sintético esperado');
const CBU = syntheticCbu('011', '0007', syntheticCuenta(createRandom(31)));
// Nombres de hoja con identificadores sensibles, generados en ejecución.
const HOJA_F = `Nomina ${CUIL}`;
const HOJA_M = `Cuentas ${CBU}`;

const refF = (fila: number, columna?: string): SourceRef => ({
  archivo: 'FINNEGANS',
  hoja: HOJA_F,
  fila,
  ...(columna === undefined ? {} : { columna }),
});
const refM = (fila: number): SourceRef => ({ archivo: 'MAESTRO', hoja: HOJA_M, fila });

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

const FILAS = [fila(2), fila(3), fila(4)];

function cbuInvalido(n: number, motivo: string): IncidenciaConciliada {
  return {
    id: `cbu-${String(n)}`,
    codigo: 'CBU_INVALIDO',
    nivel: 'BLOQUEANTE',
    alcance: 'BNA_GT_HABERES',
    refs: [refF(n), refM(n + 100)],
    campo: 'CBU',
    motivo,
    detalle: '',
  };
}

describe('R2 #4 P2-1 · ubicación sin nombres de hoja', () => {
  it('ni la ubicación ni las instrucciones muestran el nombre de la hoja', () => {
    render(
      <PanelProblemas
        incidencias={[
          cbuInvalido(2, 'DV_BLOQUE_1_INVALIDO'),
          {
            id: 'formula',
            codigo: 'FORMULA_EN_CELDA',
            nivel: 'BLOQUEANTE',
            alcance: 'GLOBAL',
            refs: [refM(7)],
            detalle: '',
          },
        ]}
        filas={FILAS}
        problemasPatagonia={[{ codigo: 'NOMBRE_PATAGONIA_INVALIDO', refs: [refF(3, 'B')] }]}
        problemasPatagoniaEnDetalle={0}
        accionar={vi.fn()}
      />,
    );
    const texto = document.body.textContent;
    expect(texto).not.toContain(CUIL);
    expect(texto).not.toContain(CBU);
    expect(texto).not.toContain(HOJA_F);
    expect(texto).not.toContain(HOJA_M);
    // La ubicación breve conserva archivo, fila y columna.
    expect(texto).toContain('Liquidación de Finnegans · fila 3 · columna B');
    expect(texto).toContain('Maestro de empleados · fila 7');
  });
});

describe('R2 #4 P2-2 · diagnóstico propio de cada empleado', () => {
  it('mismo código con motivos distintos: cada empleado ve su solución y «Corregir» va a su campo', async () => {
    const usuario = userEvent.setup();
    const accionar = vi.fn();
    render(
      <PanelProblemas
        incidencias={[
          cbuInvalido(2, 'DV_BLOQUE_1_INVALIDO'),
          cbuInvalido(3, 'DV_BLOQUE_2_INVALIDO'),
          cbuInvalido(4, 'DV_BLOQUE_1_INVALIDO'),
        ]}
        filas={FILAS}
        problemasPatagonia={[]}
        problemasPatagoniaEnDetalle={0}
        accionar={accionar}
      />,
    );
    const grupos = screen.getAllByTestId('grupo-problema');
    const deEmpleado = (legajo: string) => {
      const grupo = grupos.find((g) =>
        within(g)
          .getAllByTestId('caso-empleado')
          .some((c) => c.textContent.includes(`Legajo ${legajo}`)),
      );
      if (grupo === undefined) throw new Error(`grupo de ${legajo} esperado`);
      return grupo;
    };
    const primerBloque = 'el dígito verificador del primer bloque no cuadra';
    const segundoBloque = 'el dígito verificador del segundo bloque no cuadra';
    expect(within(deEmpleado('L2')).getByTestId('grupo-problema-solucion')).toHaveTextContent(
      primerBloque,
    );
    expect(within(deEmpleado('L3')).getByTestId('grupo-problema-solucion')).toHaveTextContent(
      segundoBloque,
    );
    expect(within(deEmpleado('L3')).getByTestId('grupo-problema-solucion')).not.toHaveTextContent(
      primerBloque,
    );
    // Los que comparten diagnóstico y solución se siguen agrupando.
    expect(deEmpleado('L2')).toBe(deEmpleado('L4'));
    expect(deEmpleado('L2')).toHaveTextContent('2 casos');

    const caso3 = within(deEmpleado('L3')).getByTestId('caso-problema');
    await usuario.click(within(caso3).getByTestId('accion-problema-EDITAR_CAMPO'));
    expect(accionar).toHaveBeenLastCalledWith({
      tipo: 'EDITAR_CAMPO',
      refFila: refF(3),
      campo: 'CBU',
    });
  });
});
