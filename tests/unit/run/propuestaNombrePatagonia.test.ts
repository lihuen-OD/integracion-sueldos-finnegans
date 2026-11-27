import { describe, expect, it } from 'vitest';
import {
  proponerNombrePatagonia,
  type ResultadoPropuestaNombrePatagonia,
} from '../../../src/run/propuestaNombrePatagonia';

function propuesta(resultado: ResultadoPropuestaNombrePatagonia) {
  expect(resultado.estado).toBe('PROPUESTA');
  if (resultado.estado !== 'PROPUESTA') throw new Error('se esperaba una propuesta');
  return resultado.propuesta;
}

describe('proponerNombrePatagonia · F14-C.2 abreviación determinista', () => {
  it('nombre de menos de 20: se usa completo, sin propuesta', () => {
    expect(proponerNombrePatagonia('Pérez', 'Ana')).toEqual({
      estado: 'COMPLETO',
      normalizado: 'PEREZ ANA',
    });
  });

  it('exactamente 20: se usa completo, sin propuesta', () => {
    const resultado = proponerNombrePatagonia('Díaz', 'María José Luna');
    expect(resultado).toEqual({ estado: 'COMPLETO', normalizado: 'DIAZ MARIA JOSE LUNA' });
    expect(resultado.estado === 'COMPLETO' && resultado.normalizado).toHaveLength(20);
  });

  it('apellido compuesto y varios nombres: conserva apellido completo y primer nombre', () => {
    const resultado = proponerNombrePatagonia('Sosa Villalba', 'Ana María de los Ángeles');
    const elegida = propuesta(resultado);
    expect(elegida.propuesta).toBe('SOSA VILLALBA ANA');
    expect(elegida.motivo).toBe('APELLIDO_COMPLETO_NOMBRES_PARCIALES');
    expect(elegida.apellidoCompleto).toBe(true);
    expect(elegida.nombresCompletos).toBe(false);
  });

  it('acentos, diéresis y Ñ: normaliza y conserva palabras completas', () => {
    const resultado = propuesta(proponerNombrePatagonia('Muñoz', 'María de los Ángeles'));
    expect(resultado.propuesta).toBe('MUNOZ MARIA');
    expect(resultado.propuesta).toMatch(/^[A-Z ]+$/);
  });

  it('diéresis y Ñ en apellido: se normalizan antes de medir', () => {
    const resultado = propuesta(proponerNombrePatagonia('Güemes Muñoz', 'Ana María Elena'));
    expect(resultado.propuesta).toBe('GUEMES MUNOZ ANA');
    expect(resultado.motivo).toBe('APELLIDO_COMPLETO_NOMBRES_PARCIALES');
  });

  it('apellido compuesto que no entra completo: conserva todos los nombres', () => {
    const resultado = propuesta(proponerNombrePatagonia('Fernández Gómez Pérez', 'Ana'));
    expect(resultado.propuesta).toBe('FERNANDEZ GOMEZ ANA');
    expect(resultado.motivo).toBe('APELLIDO_PARCIAL_NOMBRES_COMPLETOS');
    expect(resultado.apellidoCompleto).toBe(false);
    expect(resultado.nombresCompletos).toBe(true);
  });

  it('ni el apellido completo ni todos los nombres entran: primer apellido y primer nombre', () => {
    const resultado = propuesta(proponerNombrePatagonia('Rodríguez Paredes', 'Juan Bautista'));
    expect(resultado.propuesta).toBe('RODRIGUEZ JUAN');
    expect(resultado.motivo).toBe('APELLIDO_PARCIAL_NOMBRES_PARCIALES');
  });

  it('conserva apellidos con partículas sin dejar conectores colgando', () => {
    const resultado = propuesta(proponerNombrePatagonia('De la Cruz', 'María de los Ángeles'));
    expect(resultado.propuesta).toBe('DE LA CRUZ MARIA');
    expect(resultado.propuesta.endsWith(' DE')).toBe(false);
    expect(resultado.propuesta.endsWith(' LOS')).toBe(false);
  });

  it('nunca trunca una palabra: si una palabra no entra, no se corta', () => {
    const resultado = propuesta(proponerNombrePatagonia('Pérez', 'Maximiliano Alejandro'));
    expect(resultado.propuesta).toBe('PEREZ MAXIMILIANO');
    // Ninguna palabra de la propuesta es un prefijo parcial de otra palabra del original.
    expect(resultado.propuesta).not.toContain('MAXIMILIANO A');
    expect(resultado.propuesta.split(' ')).toContain('MAXIMILIANO');
  });

  it('sin combinación segura de palabras completas: no propone', () => {
    const resultado = proponerNombrePatagonia('Constantinopla', 'Maximiliano');
    expect(resultado.estado).toBe('SIN_PROPUESTA');
    if (resultado.estado === 'SIN_PROPUESTA') {
      expect(resultado.motivo).toBe('SIN_COMBINACION_SEGURA');
    }
  });

  it('no propone un nombre con solo apellido cuando no entra el nombre', () => {
    const resultado = proponerNombrePatagonia('Constantinopla', 'Maximiliano');
    expect(resultado.estado).toBe('SIN_PROPUESTA');
  });

  it('caracteres no admitidos: no se rescatan ni se eliminan', () => {
    for (const apellido of ["O'Connor", 'Pérez-Gómez', 'Pérez 1']) {
      const resultado = proponerNombrePatagonia(apellido, 'Ana');
      expect(resultado.estado).toBe('SIN_PROPUESTA');
      if (resultado.estado === 'SIN_PROPUESTA') {
        expect(resultado.motivo).toBe('NOMBRE_CARACTER_NO_RESPALDADO');
      }
    }
  });

  it('nombre vacío: no propone', () => {
    const resultado = proponerNombrePatagonia('   ', '   ');
    expect(resultado.estado).toBe('SIN_PROPUESTA');
    if (resultado.estado === 'SIN_PROPUESTA') {
      expect(resultado.motivo).toBe('NOMBRE_VACIO');
    }
  });

  it('es determinista: dos llamadas devuelven exactamente lo mismo', () => {
    const caso = () => proponerNombrePatagonia('Fernández Gómez', 'María de los Ángeles');
    expect(caso()).toEqual(caso());
  });

  it('toda propuesta respeta 20 posiciones, A–Z/espacio y no agrega puntuación', () => {
    const casos = [
      ['Fernández Gómez', 'María de los Ángeles'],
      ['Sosa Villalba', 'Ana María de los Ángeles'],
      ['Rodríguez Paredes', 'Juan Bautista'],
      ['Pérez', 'Maximiliano Alejandro'],
      ['De la Cruz', 'María de los Ángeles'],
    ] as const;
    for (const [apellido, nombre] of casos) {
      const resultado = propuesta(proponerNombrePatagonia(apellido, nombre));
      expect(resultado.propuesta.length).toBeLessThanOrEqual(20);
      expect(resultado.propuesta).toMatch(/^[A-Z]+(?: [A-Z]+)*$/);
      expect(resultado.propuesta).not.toContain('.');
      expect(resultado.propuesta).not.toContain('-');
    }
  });
});
