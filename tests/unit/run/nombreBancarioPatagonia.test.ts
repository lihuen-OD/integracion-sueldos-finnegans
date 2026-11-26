// F14-C: nombre bancario alternativo para Patagonia R2 (35–54). Reglas puras y UPDATE-only
// sobre un registro sintético. No usa datos reales ni literales con forma de CUIL/CBU.
import { describe, expect, it } from 'vitest';
import type { MasterRecord } from '../../../src/domain/maestro';
import { validarCamposBancarios } from '../../../src/domain/maestro';
import {
  actualizarNombreBancarioPatagonia,
  analizarNombreOriginalPatagonia,
  evaluarNombreBancarioPatagonia,
} from '../../../src/run/nombreBancarioPatagonia';
import {
  MAX_LONGITUD_NOMBRE_PATAGONIA,
  normalizarNombreBancarioPatagonia,
} from '../../../src/banks/patagonia-b2';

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
  apellidoNombreRef: '',
  patNombreBancario: '',
  cbu: VALORES.cbu,
  patagonia: VALORES.patagonia,
};

describe('normalizarNombreBancarioPatagonia · reglas PAT-9/P-14', () => {
  it('mayúsculas, sin tildes/diéresis, Ñ→N, recorte y colapso de espacios', () => {
    const r = normalizarNombreBancarioPatagonia('  muñoz   maría  ');
    expect(r).toEqual({ ok: true, value: 'MUNOZ MARIA' });
  });

  it('acepta exactamente el máximo de 20 posiciones', () => {
    const texto = 'A'.repeat(MAX_LONGITUD_NOMBRE_PATAGONIA);
    expect(normalizarNombreBancarioPatagonia(texto)).toEqual({ ok: true, value: texto });
  });

  it('rechaza más de 20 sin truncar', () => {
    const r = normalizarNombreBancarioPatagonia('A'.repeat(MAX_LONGITUD_NOMBRE_PATAGONIA + 1));
    expect(r).toEqual({ ok: false, error: 'NOMBRE_LONGITUD_EXCEDIDA' });
  });

  it('rechaza caracteres fuera de A–Z y espacio', () => {
    expect(normalizarNombreBancarioPatagonia('ANA-MARIA')).toEqual({
      ok: false,
      error: 'NOMBRE_CARACTER_NO_RESPALDADO',
    });
  });

  it('rechaza vacío y solo espacios (no se acepta por estar por debajo de 20)', () => {
    expect(normalizarNombreBancarioPatagonia('')).toEqual({ ok: false, error: 'NOMBRE_VACIO' });
    expect(normalizarNombreBancarioPatagonia('   ')).toEqual({
      ok: false,
      error: 'NOMBRE_VACIO',
    });
  });
});

describe('evaluarNombreBancarioPatagonia · estados del campo opcional', () => {
  it('vacío es «no provisto», no un error', () => {
    expect(evaluarNombreBancarioPatagonia('')).toEqual({
      estado: 'VACIO',
      texto: '',
      normalizado: '',
      error: null,
    });
  });

  it('válido devuelve el valor normalizado sin modificar el texto cargado', () => {
    expect(evaluarNombreBancarioPatagonia('  muñoz  ')).toEqual({
      estado: 'VALIDO',
      texto: '  muñoz  ',
      normalizado: 'MUNOZ',
      error: null,
    });
  });

  it('inválido conserva el texto y expone el motivo tipado', () => {
    expect(evaluarNombreBancarioPatagonia('ANA-MARIA')).toMatchObject({
      estado: 'INVALIDO',
      texto: 'ANA-MARIA',
      normalizado: '',
      error: 'NOMBRE_CARACTER_NO_RESPALDADO',
    });
  });
});

describe('analizarNombreOriginalPatagonia · longitud y representabilidad', () => {
  it('nombre corto: representable con la misma normalización', () => {
    expect(analizarNombreOriginalPatagonia('Pérez', 'Ana')).toEqual({
      normalizado: 'PEREZ ANA',
      longitud: 9,
      representable: true,
      error: null,
    });
  });

  it('nombre largo: informa la longitud normalizada y no trunca', () => {
    const analisis = analizarNombreOriginalPatagonia('Fernández Gómez', 'María de los Ángeles');
    expect(analisis.normalizado).toBe('FERNANDEZ GOMEZ MARIA DE LOS ANGELES');
    expect(analisis.longitud).toBe(36);
    expect(analisis.representable).toBe(false);
    expect(analisis.error).toBe('NOMBRE_LONGITUD_EXCEDIDA');
  });

  it('caracteres no admitidos: no representable por el dato de origen', () => {
    expect(analizarNombreOriginalPatagonia("O'Connor", 'Ana')).toMatchObject({
      representable: false,
      error: 'NOMBRE_CARACTER_NO_RESPALDADO',
    });
  });
});

describe('actualizarNombreBancarioPatagonia · UPDATE-only del campo opcional', () => {
  it('guarda el texto tal cual si es válido y conserva el resto del registro', () => {
    const r = actualizarNombreBancarioPatagonia(REGISTRO, '  muñoz  ');
    expect(r).toEqual({
      ok: true,
      registro: { ...REGISTRO, patNombreBancario: '  muñoz  ' },
    });
  });

  it('vaciar el campo borra el dato (VACIO es válido para el opcional)', () => {
    const r = actualizarNombreBancarioPatagonia({ ...REGISTRO, patNombreBancario: 'MUNOZ' }, '');
    expect(r).toEqual({ ok: true, registro: { ...REGISTRO, patNombreBancario: '' } });
  });

  it('rechaza un valor inválido sin reemplazar el registro', () => {
    const r = actualizarNombreBancarioPatagonia(REGISTRO, 'ANA-MARIA');
    expect(r).toEqual({ ok: false, motivo: 'CARACTER_NO_PERMITIDO' });
  });

  it('rechaza solo espacios con motivo NOMBRE_VACIO', () => {
    expect(actualizarNombreBancarioPatagonia(REGISTRO, '   ')).toEqual({
      ok: false,
      motivo: 'NOMBRE_VACIO',
    });
  });

  it('rechaza más de 20 con motivo de longitud', () => {
    expect(
      actualizarNombreBancarioPatagonia(REGISTRO, 'A'.repeat(MAX_LONGITUD_NOMBRE_PATAGONIA + 1)),
    ).toEqual({ ok: false, motivo: 'LONGITUD_INVALIDA' });
  });
});
