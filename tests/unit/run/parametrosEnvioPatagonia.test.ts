// F14-D.1: captura y evaluación de los parámetros de envío Patagonia B.2 (pura, sin I/O).
// Cubre la propuesta de fecha de presentación en horario de Argentina, la validación de
// calendario separada de las reglas bancarias y la evaluación con los validadores
// existentes (sin reglas paralelas ni defaults).
import { describe, expect, it } from 'vitest';
import {
  esFechaCalendarioValidaPatagonia,
  evaluarParametrosEnvioPatagonia,
  mensajeEvaluacionCampoParametroEnvio,
  parametrosEnvioPatagoniaIniciales,
  proponerFechaPresentacionPatagonia,
  type ParametrosEnvioCapturadosPatagonia,
} from '../../../src/run/parametrosEnvioPatagonia';

function parametros(
  cambios: Partial<ParametrosEnvioCapturadosPatagonia> = {},
): ParametrosEnvioCapturadosPatagonia {
  return {
    fechaPresentacion: '20261127',
    fechaAcreditacion: '20261130',
    numeroEnvio: '01',
    concepto: 'HAB0500',
    ...cambios,
  };
}

describe('proponerFechaPresentacionPatagonia', () => {
  it('usa el día de Argentina, no la fecha UTC del equipo', () => {
    expect(proponerFechaPresentacionPatagonia(new Date('2026-11-27T12:00:00Z'))).toBe('20261127');
    // 28/11 02:00 UTC todavía es 27/11 en Argentina (UTC-3).
    expect(proponerFechaPresentacionPatagonia(new Date('2026-11-28T02:00:00Z'))).toBe('20261127');
    expect(proponerFechaPresentacionPatagonia(new Date('2026-01-01T02:00:00Z'))).toBe('20251231');
  });

  it('siempre devuelve 8 dígitos AAAAMMDD', () => {
    expect(proponerFechaPresentacionPatagonia(new Date('2026-02-01T12:00:00Z'))).toMatch(
      /^[0-9]{8}$/,
    );
  });
});

describe('parametrosEnvioPatagoniaIniciales', () => {
  it('propone solo la fecha de presentación y deja el resto vacío', () => {
    const iniciales = parametrosEnvioPatagoniaIniciales();
    expect(iniciales.fechaPresentacion).toBe(proponerFechaPresentacionPatagonia());
    expect(iniciales.fechaAcreditacion).toBe('');
    expect(iniciales.numeroEnvio).toBe('');
    expect(iniciales.concepto).toBe('');
  });
});

describe('esFechaCalendarioValidaPatagonia', () => {
  it('valida días reales por mes y año bisiesto, sin usar Date', () => {
    expect(esFechaCalendarioValidaPatagonia('20260430')).toBe(true);
    expect(esFechaCalendarioValidaPatagonia('20260431')).toBe(false);
    expect(esFechaCalendarioValidaPatagonia('20260230')).toBe(false);
    expect(esFechaCalendarioValidaPatagonia('20240229')).toBe(true);
    expect(esFechaCalendarioValidaPatagonia('20260229')).toBe(false);
    expect(esFechaCalendarioValidaPatagonia('20000229')).toBe(true);
    expect(esFechaCalendarioValidaPatagonia('19000229')).toBe(false);
    expect(esFechaCalendarioValidaPatagonia('20261301')).toBe(false);
    expect(esFechaCalendarioValidaPatagonia('20260010')).toBe(false);
    expect(esFechaCalendarioValidaPatagonia('20260100')).toBe(false);
    expect(esFechaCalendarioValidaPatagonia('2026110')).toBe(false);
  });
});

describe('evaluarParametrosEnvioPatagonia', () => {
  it('marca lo que falta sin inventar valores', () => {
    const evaluacion = evaluarParametrosEnvioPatagonia({
      fechaPresentacion: '20261127',
      fechaAcreditacion: '',
      numeroEnvio: '',
      concepto: '',
    });
    expect(evaluacion.faltantes).toEqual(['fechaAcreditacion', 'numeroEnvio', 'concepto']);
    expect(evaluacion.invalidos).toEqual([]);
    expect(evaluacion.completos).toBe(false);
  });

  it('distingue forma AAAAMMDD de fecha existente en el calendario', () => {
    const formato = evaluarParametrosEnvioPatagonia(parametros({ fechaPresentacion: '2026112' }));
    expect(formato.campos.fechaPresentacion).toEqual({
      estado: 'FORMATO_INVALIDO',
      errorFormato: 'FECHA_INVALIDA',
    });

    const calendario = evaluarParametrosEnvioPatagonia(
      parametros({ fechaAcreditacion: '20260230' }),
    );
    expect(calendario.campos.fechaAcreditacion).toEqual({
      estado: 'CALENDARIO_INVALIDO',
      errorFormato: null,
    });
    expect(calendario.invalidos).toEqual(['fechaAcreditacion']);
  });

  it('aplica el rango técnico del número de envío 01–97 (provisional, PAT-5)', () => {
    for (const numero of ['01', '50', '97']) {
      expect(evaluarParametrosEnvioPatagonia(parametros({ numeroEnvio: numero })).completos).toBe(
        true,
      );
    }
    for (const [numero, error] of [
      ['00', 'NUMERO_ENVIO_PROHIBIDO'],
      ['99', 'NUMERO_ENVIO_PROHIBIDO'],
      ['1', 'NUMERO_ENVIO_INVALIDO'],
      ['007', 'NUMERO_ENVIO_INVALIDO'],
      ['AB', 'NUMERO_ENVIO_INVALIDO'],
    ] as const) {
      const evaluacion = evaluarParametrosEnvioPatagonia(parametros({ numeroEnvio: numero }));
      expect(evaluacion.campos.numeroEnvio).toEqual({
        estado: 'FORMATO_INVALIDO',
        errorFormato: error,
      });
    }
  });

  it('evalúa el concepto con la validación vigente (PAT-12 sin resolver)', () => {
    expect(
      evaluarParametrosEnvioPatagonia(parametros({ concepto: '' })).campos.concepto.estado,
    ).toBe('FALTANTE');
    expect(
      evaluarParametrosEnvioPatagonia(parametros({ concepto: 'HAB0500XXXX' })).campos.concepto,
    ).toEqual({ estado: 'FORMATO_INVALIDO', errorFormato: 'LONGITUD_EXCEDIDA' });
    expect(
      evaluarParametrosEnvioPatagonia(parametros({ concepto: 'SUELDOÑ' })).campos.concepto,
    ).toEqual({ estado: 'FORMATO_INVALIDO', errorFormato: 'CONCEPTO_CARACTER_NO_ADMITIDO' });
    // F14-D.3 (PC-12 parcial): el ejemplo del DRPS con signos ya no se admite.
    expect(
      evaluarParametrosEnvioPatagonia(parametros({ concepto: 'HAB.05/00' })).campos.concepto,
    ).toEqual({ estado: 'FORMATO_INVALIDO', errorFormato: 'CONCEPTO_CARACTER_NO_ADMITIDO' });
    expect(
      evaluarParametrosEnvioPatagonia(parametros({ concepto: 'haberes' })).campos.concepto,
    ).toEqual({ estado: 'FORMATO_INVALIDO', errorFormato: 'CONCEPTO_CARACTER_NO_ADMITIDO' });
    expect(
      evaluarParametrosEnvioPatagonia(parametros({ concepto: 'HAB  05' })).campos.concepto,
    ).toEqual({ estado: 'FORMATO_INVALIDO', errorFormato: 'CONCEPTO_ESPACIOS_INVALIDOS' });
    // Solo espacios no es «faltante» (hay texto), pero tampoco es un concepto: TEXTO_VACIO.
    expect(
      evaluarParametrosEnvioPatagonia(parametros({ concepto: '   ' })).campos.concepto,
    ).toEqual({ estado: 'FORMATO_INVALIDO', errorFormato: 'TEXTO_VACIO' });
    expect(evaluarParametrosEnvioPatagonia(parametros()).completos).toBe(true);
  });

  it.each([
    ['TEXTO_VACIO', 'No puede quedar vacío ni contener solo espacios.'],
    [
      'CONCEPTO_CARACTER_NO_ADMITIDO',
      'Solo se admiten letras mayúsculas A–Z, números 0–9 y espacios',
    ],
    ['CONCEPTO_ESPACIOS_INVALIDOS', 'sin espacios al inicio, al final ni consecutivos'],
    ['LONGITUD_EXCEDIDA', 'Supera las 10 posiciones del concepto (R1).'],
  ] as const)('mensaje del concepto para %s', (error, texto) => {
    expect(mensajeEvaluacionCampoParametroEnvio('FORMATO_INVALIDO', error)).toContain(texto);
  });

  it('no declara aptitud: completos solo describe la forma de los cuatro campos', () => {
    expect(evaluarParametrosEnvioPatagonia(parametros())).toEqual({
      campos: {
        fechaPresentacion: { estado: 'VALIDO', errorFormato: null },
        fechaAcreditacion: { estado: 'VALIDO', errorFormato: null },
        numeroEnvio: { estado: 'VALIDO', errorFormato: null },
        concepto: { estado: 'VALIDO', errorFormato: null },
      },
      faltantes: [],
      invalidos: [],
      completos: true,
    });
  });
});
