// F16-B — estado de cada banco en «Descargar»: lectura de la readiness REAL (su precedencia),
// la vista previa y los parámetros; nunca afirma aptitud ni homologación. Datos sintéticos.
import { describe, expect, it } from 'vitest';
import type { Centavos } from '../../../src/domain/money';
import {
  evaluarReadiness,
  type IncidenciaConciliada,
  type ResultadoConciliacion,
} from '../../../src/reconciliation';
import type { VistaPreviaPatagonia } from '../../../src/run/vistaPreviaPatagonia';
import { resumenDescargaBna, resumenDescargaPatagonia } from '../../../src/ui/estadoDescarga';

const totales = (cantidad: number) => ({
  cantidad,
  importe: (BigInt(cantidad) * 100_00n) as Centavos,
  filasSinImporte: 0,
});

/** Resultado mínimo para `evaluarReadiness` (el motor real decide la precedencia). */
function resultado(opciones: {
  readonly global?: 'CERRADA' | 'PENDIENTE' | 'BLOQUEADA';
  readonly bna?: number;
  readonly patagonia?: number;
  readonly incidencias?: readonly Partial<IncidenciaConciliada>[];
}): ResultadoConciliacion {
  return {
    global: {
      estado: opciones.global ?? 'CERRADA',
      bna: totales(opciones.bna ?? 3),
      patagonia: totales(opciones.patagonia ?? 2),
    },
    incidencias: (opciones.incidencias ?? []).map((i, n) => ({
      id: `i${String(n)}`,
      codigo: 'CBU_FALTANTE',
      nivel: 'BLOQUEANTE',
      alcance: 'BNA_GT_HABERES',
      refs: [],
      detalle: '',
      ...i,
    })),
  } as unknown as ResultadoConciliacion;
}

const CONFIGURADA = {
  configuracionCompleta: { BNA_GT_HABERES: true, PATAGONIA_B2: true },
  generadorHabilitado: { BNA_GT_HABERES: false, PATAGONIA_B2: false },
};

function readiness(r: ResultadoConciliacion, contexto = CONFIGURADA) {
  return evaluarReadiness(r, contexto);
}

function vista(
  estado: VistaPreviaPatagonia['estado'],
  problemas = 0,
  parametros = true,
): VistaPreviaPatagonia {
  return {
    estado,
    problemas: {
      datosFaltantes: Array.from({ length: problemas }, () => ({})),
      datosInvalidos: [],
      decisionesDeEmpresa: [],
    },
    evaluacionParametrosEnvio: { todosValidosTecnicos: parametros },
  } as unknown as VistaPreviaPatagonia;
}

describe('F16-B · resumen de descarga por banco', () => {
  it('sin resultado: falta validar, sin cifras', () => {
    expect(resumenDescargaBna({ readiness: null, parametrosCompletos: true })).toMatchObject({
      estado: 'SIN_VALIDAR',
      pagos: null,
      importe: null,
    });
  });

  it('sin registros y sin bloqueo global → sin pagos', () => {
    const r = readiness(resultado({ bna: 0 }));
    expect(resumenDescargaBna({ readiness: r.bna, parametrosCompletos: true }).estado).toBe(
      'SIN_PAGOS',
    );
  });

  it('R2 #1 P2-5: bloqueo global Y sin registros → «Requiere revisión», no «Sin pagos»', () => {
    const r = readiness(resultado({ global: 'PENDIENTE', bna: 0, patagonia: 0 }));
    // Ambos motivos presentes; la readiness pone primero el global.
    expect(r.bna.motivos).toEqual(
      expect.arrayContaining(['CONCILIACION_GLOBAL_NO_CERRADA', 'SIN_REGISTROS']),
    );
    const bna = resumenDescargaBna({ readiness: r.bna, parametrosCompletos: true });
    expect(bna.estado).toBe('BLOQUEO_GENERAL');
    const patagonia = resumenDescargaPatagonia({
      readiness: r.patagonia,
      vista: null,
      parametrosCompletos: true,
    });
    expect(patagonia.estado).toBe('BLOQUEO_GENERAL');
  });

  it('conciliación global bloqueada con filas → «Requiere revisión» en ambos bancos', () => {
    const r = readiness(resultado({ global: 'BLOQUEADA' }));
    expect(resumenDescargaBna({ readiness: r.bna, parametrosCompletos: true }).estado).toBe(
      'BLOQUEO_GENERAL',
    );
    expect(
      resumenDescargaPatagonia({
        readiness: r.patagonia,
        vista: vista('DATOS_COMPLETOS'),
        parametrosCompletos: true,
      }).estado,
    ).toBe('BLOQUEO_GENERAL');
  });

  it('bloqueos o revisiones del banco → necesita correcciones con la cantidad', () => {
    const r = readiness(
      resultado({
        incidencias: [{}, {}, { codigo: 'LEGAJO_NO_COINCIDE', nivel: 'REQUIERE_REVISION' }],
      }),
    );
    const bna = resumenDescargaBna({ readiness: r.bna, parametrosCompletos: true });
    expect(bna).toMatchObject({ estado: 'NECESITA_CORRECCIONES', problemas: 3, pagos: 3 });
    expect(bna.importe).toBe(300_00n);
  });

  it('configuración incompleta → falta configuración', () => {
    const r = readiness(resultado({}), {
      ...CONFIGURADA,
      configuracionCompleta: { BNA_GT_HABERES: false, PATAGONIA_B2: true },
    });
    expect(resumenDescargaBna({ readiness: r.bna, parametrosCompletos: true }).estado).toBe(
      'FALTA_CONFIGURACION',
    );
  });

  it('el generador productivo deshabilitado no impide «listo para preparar» técnico', () => {
    const r = readiness(resultado({}));
    const listo = resumenDescargaBna({ readiness: r.bna, parametrosCompletos: true });
    expect(listo.estado).toBe('LISTO_PARA_PREPARAR');
    expect(listo.detalle).toContain('se verifica todo de nuevo');
    expect(resumenDescargaBna({ readiness: r.bna, parametrosCompletos: false }).estado).toBe(
      'FALTAN_PARAMETROS',
    );
  });

  it('Patagonia: la vista previa con datos o decisiones pendientes → necesita correcciones', () => {
    const r = readiness(resultado({}));
    expect(
      resumenDescargaPatagonia({
        readiness: r.patagonia,
        vista: vista('REQUIERE_CORRECCIONES', 2),
        parametrosCompletos: true,
      }),
    ).toMatchObject({ estado: 'NECESITA_CORRECCIONES', problemas: 2 });
    expect(
      resumenDescargaPatagonia({
        readiness: r.patagonia,
        vista: vista('CONFIGURACION_EMPRESA_PENDIENTE'),
        parametrosCompletos: true,
      }).estado,
    ).toBe('FALTA_CONFIGURACION');
    expect(
      resumenDescargaPatagonia({
        readiness: r.patagonia,
        vista: vista('DATOS_COMPLETOS'),
        parametrosCompletos: false,
      }).estado,
    ).toBe('FALTAN_PARAMETROS');
  });

  it('los dos bancos se evalúan por separado', () => {
    const r = readiness(
      resultado({ incidencias: [{ alcance: 'PATAGONIA_B2', codigo: 'DATO_PATAGONIA_FALTANTE' }] }),
    );
    const bna = resumenDescargaBna({ readiness: r.bna, parametrosCompletos: true });
    const patagonia = resumenDescargaPatagonia({
      readiness: r.patagonia,
      vista: vista('REQUIERE_CORRECCIONES', 1),
      parametrosCompletos: true,
    });
    expect([bna.estado, patagonia.estado]).toEqual([
      'LISTO_PARA_PREPARAR',
      'NECESITA_CORRECCIONES',
    ]);
  });
});
