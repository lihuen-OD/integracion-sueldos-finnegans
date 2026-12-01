// F15-H3 · evaluación de los parámetros de envío Nación para la generación técnica. Es solo
// presentación sobre los validadores vigentes de BNA: se verifica que coincida con ellos campo
// por campo (sin reglas propias, sin transformar texto) y que no proponga valores.
import { describe, expect, it } from 'vitest';
import {
  validarFechaCompensacionBna,
  validarNumeroEnvioBna,
  validarTextoBna,
} from '../../../src/banks/bna';
import type { ParametrosTecnicosBna } from '../../../src/run/generacionTecnica';
import {
  CLAVES_PARAMETROS_TECNICOS_BNA,
  evaluarParametrosTecnicosBna,
  mensajeParametroTecnicoBna,
  parametrosTecnicosBnaIniciales,
} from '../../../src/run/parametrosTecnicosBna';

const VALIDOS: ParametrosTecnicosBna = Object.freeze({
  fechaCompensacion: '20261203',
  numeroEnvio: '1',
  infoCriterioEmpresa: 'PAGO DE HABERES',
  referenciaUnivoca: 'HABERES DIC2026',
});

describe('parametrosTecnicosBna · evaluación', () => {
  it('sin valores predeterminados: fecha y envío faltan; los textos vacíos son válidos', () => {
    const iniciales = parametrosTecnicosBnaIniciales();
    expect(iniciales).toEqual({
      fechaCompensacion: '',
      numeroEnvio: '',
      infoCriterioEmpresa: '',
      referenciaUnivoca: '',
    });
    const evaluacion = evaluarParametrosTecnicosBna(iniciales);
    expect(evaluacion.faltantes).toEqual(['fechaCompensacion', 'numeroEnvio']);
    expect(evaluacion.invalidos).toEqual([]);
    expect(evaluacion.completos).toBe(false);
    expect(evaluacion.campos.infoCriterioEmpresa.estado).toBe('VALIDO');
    expect(evaluacion.campos.referenciaUnivoca.estado).toBe('VALIDO');
  });

  it('cuatro campos válidos: completos', () => {
    const evaluacion = evaluarParametrosTecnicosBna(VALIDOS);
    expect(evaluacion.completos).toBe(true);
    expect(CLAVES_PARAMETROS_TECNICOS_BNA.map((clave) => evaluacion.campos[clave].estado)).toEqual([
      'VALIDO',
      'VALIDO',
      'VALIDO',
      'VALIDO',
    ]);
  });

  it.each<[keyof ParametrosTecnicosBna, string, string]>([
    ['fechaCompensacion', '20260231', 'FECHA_COMPENSACION_INVALIDA'],
    ['fechaCompensacion', '2026123', 'FECHA_COMPENSACION_INVALIDA'],
    ['fechaCompensacion', '03/12/2026', 'FECHA_COMPENSACION_INVALIDA'],
    ['numeroEnvio', '1A', 'NUMERO_ENVIO_INVALIDO'],
    ['numeroEnvio', '1234567', 'NUMERO_ENVIO_INVALIDO'],
    ['numeroEnvio', ' 1', 'NUMERO_ENVIO_INVALIDO'],
    ['infoCriterioEmpresa', 'Haberes', 'ALFABETO_BNA8_INVALIDO'],
    ['infoCriterioEmpresa', 'PAGO NÓMINA', 'ALFABETO_BNA8_INVALIDO'],
    ['infoCriterioEmpresa', 'A'.repeat(21), 'LONGITUD_EXCEDIDA'],
    ['referenciaUnivoca', 'REF-1', 'ALFABETO_BNA8_INVALIDO'],
    ['referenciaUnivoca', 'R'.repeat(16), 'LONGITUD_EXCEDIDA'],
  ])('%s = %j es inválido (%s) y no se transforma', (clave, valor, error) => {
    const evaluacion = evaluarParametrosTecnicosBna({ ...VALIDOS, [clave]: valor });
    expect(evaluacion.campos[clave]).toEqual({ estado: 'FORMATO_INVALIDO', error });
    expect(evaluacion.invalidos).toEqual([clave]);
    expect(evaluacion.completos).toBe(false);
    expect(mensajeParametroTecnicoBna(evaluacion.campos[clave])).not.toContain(valor);
  });

  it('coincide con los validadores bancarios vigentes en una muestra de valores', () => {
    const muestras = [
      '',
      '1',
      '01',
      '999999',
      '1000000',
      'A',
      'A B',
      'a',
      '20261203',
      '20240229',
      '20230229',
      'Ñ',
      ' ',
    ];
    for (const texto of muestras) {
      const evaluacion = evaluarParametrosTecnicosBna({
        fechaCompensacion: texto,
        numeroEnvio: texto,
        infoCriterioEmpresa: texto,
        referenciaUnivoca: texto,
      });
      expect(evaluacion.campos.fechaCompensacion.estado === 'VALIDO').toBe(
        validarFechaCompensacionBna(texto).ok,
      );
      expect(evaluacion.campos.numeroEnvio.estado === 'VALIDO').toBe(
        validarNumeroEnvioBna(texto).ok,
      );
      expect(evaluacion.campos.infoCriterioEmpresa.estado === 'VALIDO').toBe(
        validarTextoBna(texto, 'r1_infoCriterioEmpresa').ok,
      );
      expect(evaluacion.campos.referenciaUnivoca.estado === 'VALIDO').toBe(
        validarTextoBna(texto, 'r2_referencia').ok,
      );
    }
  });

  it('mensajes por estado', () => {
    expect(mensajeParametroTecnicoBna({ estado: 'FALTANTE', error: null })).toBe(
      'Falta completar.',
    );
    expect(mensajeParametroTecnicoBna({ estado: 'VALIDO', error: null })).toContain(
      'no implica aprobación bancaria',
    );
    expect(
      mensajeParametroTecnicoBna({ estado: 'FORMATO_INVALIDO', error: 'ALFABETO_BNA8_INVALIDO' }),
    ).toContain('BNA-8');
  });
});
