// F16-B (R2 #2 P3): el paso Cargar tiene una sola fuente para su estado, sus faltantes y el
// texto de la barra; con la configuración de la empresa faltante nunca está completo.
import { describe, expect, it } from 'vitest';
import { estadoPasoCargar } from '../../../src/ui/estadoCarga';

const COMPLETO = {
  finnegans: true,
  maestro: true,
  configuracionEmpresa: true,
  tiposHaberesPendientes: 0,
};

describe('F16-B · estado del paso Cargar', () => {
  it('falta la configuración de la empresa → no completo y lo informa', () => {
    const r = estadoPasoCargar({ ...COMPLETO, configuracionEmpresa: false });
    expect(r.completo).toBe(false);
    expect(r.faltantes).toEqual(['configuración de la empresa']);
    expect(r.detalle).toBe('Falta: configuración de la empresa');
  });

  it('faltan archivos y tipos de haberes → lista todo lo que falta', () => {
    const r = estadoPasoCargar({
      finnegans: true,
      maestro: false,
      configuracionEmpresa: false,
      tiposHaberesPendientes: 2,
    });
    expect(r.completo).toBe(false);
    expect(r.detalle).toBe(
      'Falta: maestro de empleados, configuración de la empresa, 2 tipo(s) de haberes sin elegir',
    );
  });

  it('todo cargado y elegido → completo', () => {
    expect(estadoPasoCargar(COMPLETO)).toEqual({
      completo: true,
      faltantes: [],
      detalle: 'Todo cargado',
    });
  });

  it('completo y detalle nunca se contradicen', () => {
    for (const finnegans of [true, false]) {
      for (const maestro of [true, false]) {
        for (const configuracionEmpresa of [true, false]) {
          for (const tiposHaberesPendientes of [0, 1]) {
            const r = estadoPasoCargar({
              finnegans,
              maestro,
              configuracionEmpresa,
              tiposHaberesPendientes,
            });
            expect(r.completo).toBe(r.detalle === 'Todo cargado');
            expect(r.completo).toBe(r.faltantes.length === 0);
          }
        }
      }
    }
  });
});
