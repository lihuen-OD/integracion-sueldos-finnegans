// F16-C: nota del resultado actualizado (sin datos personales): decisión aplicada o no,
// selecciones a reaplicar, decisiones que dejaron de aplicarse y TXT preparados descartados.
import { describe, expect, it } from 'vitest';
import type { DecisionOperador, ResultadoConciliacion } from '../../../src/reconciliation';
import {
  decisionesQueDejaronDeAplicarse,
  notaActualizacion,
} from '../../../src/ui/actualizacionAutomatica';

const ref = { archivo: 'FINNEGANS' as const, fila: 2 };

function decision(id: string): DecisionOperador {
  return {
    id,
    incidenciaId: `inc-${id}`,
    refs: [ref],
    observado: { cuilTexto: '', valores: {}, huellas: {} },
    momento: '2026-12-01T00:00:00.000Z',
    tipo: 'CONFIRMAR_REVISION',
  };
}

function resultado(
  aplicadas: readonly DecisionOperador[],
  noAplicadas: ResultadoConciliacion['decisiones']['noAplicadas'] = [],
): ResultadoConciliacion {
  return { decisiones: { aplicadas, noAplicadas } } as unknown as ResultadoConciliacion;
}

const SIN_TXT = { BNA_GT_HABERES: false, PATAGONIA_B2: false };
const EDICION = { tipo: 'EDICION' as const, ref, campo: 'CBU' as const };

describe('F16-C · nota de actualización', () => {
  it('cuenta solo decisiones antes aplicadas que dejaron de aplicarse por datos cambiados', () => {
    const a = decision('d-1');
    const b = decision('d-2');
    const anterior = resultado([a, b]);
    const nuevo = resultado(
      [],
      [
        { decision: a, motivo: 'DATOS_CAMBIARON' },
        { decision: b, motivo: 'DECISIONES_EN_CONFLICTO' },
      ],
    );
    expect(decisionesQueDejaronDeAplicarse(anterior, nuevo)).toBe(1);
    expect(decisionesQueDejaronDeAplicarse(null, nuevo)).toBe(0);
    // Una que ya no se aplicaba antes no se informa como «caída».
    expect(
      decisionesQueDejaronDeAplicarse(
        resultado([]),
        resultado([], [{ decision: a, motivo: 'DATOS_CAMBIARON' }]),
      ),
    ).toBe(0);
  });

  it('una edición sin consecuencias no genera nota; con TXT preparados, avisa por banco', () => {
    expect(
      notaActualizacion({
        cambio: EDICION,
        anterior: resultado([]),
        nuevo: resultado([]),
        preparados: SIN_TXT,
      }),
    ).toBeNull();
    const nota = notaActualizacion({
      cambio: EDICION,
      anterior: resultado([]),
      nuevo: resultado([]),
      preparados: { BNA_GT_HABERES: true, PATAGONIA_B2: true },
    });
    expect(nota?.lineas).toEqual([
      'Se descartó el TXT de Banco Nación preparado: preparalo de nuevo.',
      'Se descartó el TXT de Banco Patagonia preparado: preparalo de nuevo.',
    ]);
    expect(nota?.accion).toBeNull();
  });

  it('una decisión informa si el motor la aplicó y qué hay que rehacer', () => {
    const d = decision('d-1');
    const aplicada = notaActualizacion({
      cambio: { tipo: 'DECISION', decisionId: 'd-1', seleccionesInvalidadas: 'BNA_GT_HABERES' },
      anterior: resultado([]),
      nuevo: resultado([d]),
      preparados: SIN_TXT,
    });
    expect(aplicada?.lineas[0]).toBe('Decisión aplicada y resultados actualizados.');
    expect(aplicada?.lineas[1]).toContain('tipos de haberes en Cargar (Banco Nación)');
    expect(aplicada?.accion).toBe('TIPOS_HABERES');

    const noAplicada = notaActualizacion({
      cambio: { tipo: 'DECISION', decisionId: 'd-9', seleccionesInvalidadas: null },
      anterior: resultado([d]),
      nuevo: resultado([], [{ decision: d, motivo: 'DATOS_CAMBIARON' }]),
      preparados: SIN_TXT,
    });
    expect(noAplicada?.lineas[0]).toContain('no se pudo aplicar');
    expect(noAplicada?.lineas[1]).toContain(
      '1 decisión(es) que habías tomado dejaron de aplicarse',
    );
    expect(noAplicada?.accion).toBe('DECISIONES');
  });
});
