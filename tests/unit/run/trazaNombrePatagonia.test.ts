// D-108: traza del nombre bancario Patagonia por pago (vista previa y resumen de descarga).
// Datos ficticios.
import { describe, expect, it } from 'vitest';
import type { PagoPatagonia } from '../../../src/banks/patagonia-b2';
import type { Centavos } from '../../../src/domain/money';
import { trazaNombresPatagonia } from '../../../src/run/trazaNombrePatagonia';

function pago(fila: number, apellido: string, nombre: string, neto = 1000n): PagoPatagonia {
  return {
    ref: { archivo: 'FINNEGANS', hoja: 'Liquidacion', fila },
    neto: neto as Centavos,
    legajo: fila % 2 === 0 ? `00${String(fila)}` : null,
    apellido,
    nombre,
  } as unknown as PagoPatagonia;
}

const PAGOS = [
  pago(2, 'Fernández Gómez', 'María de los Ángeles', 1500n),
  pago(3, 'Fernández Gómez', 'Marta Alicia', 2500n),
  pago(4, 'Pérez', 'Ana'),
  pago(5, 'Perez', 'Ana'),
  pago(6, "O'Connor", 'Ana'),
  pago(7, '  ', ' '),
];

describe('trazaNombresPatagonia', () => {
  it('una fila por pago representable, en orden, con legajo, original y nombre del TXT', () => {
    const traza = trazaNombresPatagonia(PAGOS);
    expect(
      traza.filas.map((f) => [f.ref.fila, f.legajo, f.original, f.bancario, f.abreviado]),
    ).toEqual([
      [2, '002', 'Fernández Gómez María de los Ángeles', 'FERNANDEZ GOMEZ M A', true],
      [3, null, 'Fernández Gómez Marta Alicia', 'FERNANDEZ GOMEZ M A', true],
      [4, '004', 'Pérez Ana', 'PEREZ ANA', false],
      [5, null, 'Perez Ana', 'PEREZ ANA', false],
    ]);
    expect(traza.abreviados).toBe(2);
    expect(traza.importeAbreviado).toBe(4000n);
  });

  it('vacío y caracteres no admitidos quedan como no representables, con código y sin valor', () => {
    const traza = trazaNombresPatagonia(PAGOS);
    expect(traza.noRepresentables).toEqual([
      {
        ref: { archivo: 'FINNEGANS', hoja: 'Liquidacion', fila: 6 },
        codigo: 'NOMBRE_CARACTER_NO_RESPALDADO',
      },
      { ref: { archivo: 'FINNEGANS', hoja: 'Liquidacion', fila: 7 }, codigo: 'NOMBRE_VACIO' },
    ]);
  });

  it('colisión solo si al menos uno se abrevió; no depende del orden de los pagos', () => {
    const ida = trazaNombresPatagonia(PAGOS);
    const vuelta = trazaNombresPatagonia([...PAGOS].reverse());
    expect(ida.colisiones).toEqual([
      {
        bancario: 'FERNANDEZ GOMEZ M A',
        refs: [PAGOS[0]?.ref, PAGOS[1]?.ref],
      },
    ]);
    expect(vuelta.colisiones.map((c) => c.bancario)).toEqual(['FERNANDEZ GOMEZ M A']);
    const marcadas = (t: typeof ida) =>
      t.filas
        .filter((f) => f.posibleColision)
        .map((f) => f.ref.fila)
        .sort();
    expect(marcadas(vuelta)).toEqual(marcadas(ida));
    expect(marcadas(ida)).toEqual([2, 3]);
  });
});
