// F14-D.4: simulación pura del formato físico Patagonia B.2 (PAT-14). Aritmética sobre el
// loteo ya resuelto: sin mapeo, sin serialización y sin bytes. Datos 100 % sintéticos.
import { describe, expect, it } from 'vitest';
import {
  ISSUES_PATAGONIA,
  estrategiaLotesPatagonia,
  resuelto,
  sinResolucion,
  type LotePropuestoPatagonia,
} from '../../../src/banks/patagonia-b2';
import {
  HIPOTESIS_FORMATO_FISICO_PROPUESTA_PATAGONIA,
  LONGITUD_REGISTRO_PATAGONIA,
  bytesSeparadorPatagonia,
  conteoRegistrosPatagonia,
  simularFormatoFisicoPatagonia,
  tamanoHipoteticoPatagonia,
  type HipotesisFormatoFisicoPatagonia,
} from '../../../src/run/formatoFisicoPatagonia';
import { pagoSintetico } from '../banks/patagonia-b2/auxiliares';

function hipotesis(
  separador: 'CRLF' | 'LF',
  separadorFinal: boolean,
): HipotesisFormatoFisicoPatagonia {
  return { encoding: 'ASCII', bom: false, separador, separadorFinal };
}

function lotesDe(cantidadPagos: number): readonly LotePropuestoPatagonia[] {
  const pagos = Array.from({ length: cantidadPagos }, (_, indice) => pagoSintetico(indice));
  const resultado = estrategiaLotesPatagonia(pagos);
  if (!resultado.ok) throw new Error('el loteo sintético debe resolverse');
  return resultado.value;
}

describe('formato físico Patagonia · hipótesis y geometría', () => {
  it('la hipótesis propuesta es ASCII sin BOM, CRLF y CRLF final, congelada', () => {
    expect(HIPOTESIS_FORMATO_FISICO_PROPUESTA_PATAGONIA).toEqual({
      encoding: 'ASCII',
      bom: false,
      separador: 'CRLF',
      separadorFinal: true,
    });
    expect(Object.isFrozen(HIPOTESIS_FORMATO_FISICO_PROPUESTA_PATAGONIA)).toBe(true);
  });

  it('la longitud por registro sale de la spec canónica: 200', () => {
    expect(LONGITUD_REGISTRO_PATAGONIA).toBe(200);
  });

  it('CRLF ocupa 2 bytes y LF 1', () => {
    expect(bytesSeparadorPatagonia('CRLF')).toBe(2);
    expect(bytesSeparadorPatagonia('LF')).toBe(1);
  });

  it('PAT-14 sigue INTERPRETACION_PENDIENTE: la simulación no lo confirma', () => {
    expect(ISSUES_PATAGONIA['PAT-14'].estado).toBe('INTERPRETACION_PENDIENTE');
  });
});

describe('formato físico Patagonia · tamaño hipotético', () => {
  it.each([
    ['CRLF', true, 4, 4 * 200 + 4 * 2],
    ['CRLF', false, 4, 4 * 200 + 3 * 2],
    ['LF', true, 4, 4 * 200 + 4],
    ['LF', false, 4, 4 * 200 + 3],
  ] as const)('%s con final=%s y %i registros → %i bytes', (separador, final, registros, bytes) => {
    expect(tamanoHipoteticoPatagonia(registros, hipotesis(separador, final))).toBe(bytes);
  });

  it('tres registros con CRLF y CRLF final: 606 bytes, como el modelo del banco', () => {
    const registros = conteoRegistrosPatagonia(lotesDe(1));
    expect(registros).toEqual({ r0: 1, r1: 1, r2: 1, total: 3 });
    expect(tamanoHipoteticoPatagonia(3, HIPOTESIS_FORMATO_FISICO_PROPUESTA_PATAGONIA)).toBe(606);
  });

  it('fórmula de la hipótesis propuesta: registros × 200 + registros × 2', () => {
    for (const registros of [1, 2, 3, 10, 1503]) {
      expect(
        tamanoHipoteticoPatagonia(registros, HIPOTESIS_FORMATO_FISICO_PROPUESTA_PATAGONIA),
      ).toBe(registros * 200 + registros * 2);
    }
  });

  it('rechaza cantidades de registros no positivas o no enteras', () => {
    for (const invalido of [0, -1, 1.5, Number.NaN]) {
      expect(() =>
        tamanoHipoteticoPatagonia(invalido, HIPOTESIS_FORMATO_FISICO_PROPUESTA_PATAGONIA),
      ).toThrow(RangeError);
    }
  });
});

describe('formato físico Patagonia · simulación sobre el loteo vigente', () => {
  it('1.500 pagos con el loteo efectivo (999 + 501): 2 lotes y 1.503 registros', () => {
    const lotes = lotesDe(1500);
    expect(lotes.map((lote) => lote.pagos.length)).toEqual([999, 501]);
    const simulacion = simularFormatoFisicoPatagonia({
      pagosConvertibles: 1500,
      asignados: 1500,
      loteo: resuelto(lotes),
    });
    expect(simulacion).toMatchObject({
      estado: 'CALCULADO',
      registros: { r0: 1, r1: 2, r2: 1500, total: 1503 },
      bytesHipoteticos: 1503 * 202,
      longitudRegistro: 200,
      pendienteHomologacion: true,
    });
  });

  it('sin conciliación: no calculable', () => {
    expect(
      simularFormatoFisicoPatagonia({ pagosConvertibles: null, asignados: 0, loteo: null }),
    ).toMatchObject({ estado: 'NO_CALCULABLE', motivo: 'SIN_CONCILIACION' });
  });

  it('sin pagos asignados a Patagonia: no calculable', () => {
    expect(
      simularFormatoFisicoPatagonia({ pagosConvertibles: 0, asignados: 0, loteo: null }),
    ).toMatchObject({ estado: 'NO_CALCULABLE', motivo: 'SIN_PAGOS' });
  });

  it('sin pagos válidos o con filas todavía no convertibles: no calculable, sin estimar', () => {
    expect(
      simularFormatoFisicoPatagonia({ pagosConvertibles: 0, asignados: 2, loteo: null }),
    ).toMatchObject({ estado: 'NO_CALCULABLE', motivo: 'PAGOS_PENDIENTES' });
    const parcial = simularFormatoFisicoPatagonia({
      pagosConvertibles: 1,
      asignados: 2,
      loteo: resuelto(lotesDe(1)),
    });
    expect(parcial).toMatchObject({ estado: 'NO_CALCULABLE', motivo: 'PAGOS_PENDIENTES' });
    expect(parcial).not.toHaveProperty('bytesHipoteticos');
    expect(parcial).not.toHaveProperty('registros');
  });

  it('loteo no resuelto, ausente o que no cubre los pagos: no calculable', () => {
    for (const loteo of [
      sinResolucion<readonly LotePropuestoPatagonia[]>('P-20'),
      null,
      resuelto(lotesDe(2)),
      resuelto([] as readonly LotePropuestoPatagonia[]),
    ]) {
      expect(
        simularFormatoFisicoPatagonia({ pagosConvertibles: 3, asignados: 3, loteo }),
      ).toMatchObject({ estado: 'NO_CALCULABLE', motivo: 'LOTEO_NO_RESUELTO' });
    }
  });

  it('un lote vacío no produce conteos', () => {
    expect(conteoRegistrosPatagonia([{ numeroLote: '0001', pagos: [] }])).toBeNull();
    expect(conteoRegistrosPatagonia([])).toBeNull();
  });

  it('es determinista: misma entrada, mismo resultado', () => {
    const entrada = { pagosConvertibles: 3, asignados: 3, loteo: resuelto(lotesDe(3)) };
    const primera = simularFormatoFisicoPatagonia(entrada);
    const segunda = simularFormatoFisicoPatagonia(entrada);
    expect(segunda).toEqual(primera);
    expect(primera).toMatchObject({ estado: 'CALCULADO', bytesHipoteticos: 5 * 202 });
  });

  it('acepta otra hipótesis solo para pruebas; la propuesta es la de omisión', () => {
    const entrada = { pagosConvertibles: 3, asignados: 3, loteo: resuelto(lotesDe(3)) };
    expect(simularFormatoFisicoPatagonia(entrada).hipotesis).toBe(
      HIPOTESIS_FORMATO_FISICO_PROPUESTA_PATAGONIA,
    );
    expect(simularFormatoFisicoPatagonia(entrada, hipotesis('LF', false))).toMatchObject({
      estado: 'CALCULADO',
      bytesHipoteticos: 5 * 200 + 4,
    });
  });
});
