// F14-C: columna opcional PAT_NOMBRE_BANCARIO del maestro. Compatibilidad con maestros v1
// anteriores (sin columna) y lectura del texto tal cual. Datos sintéticos, sin valores reales.
import { describe, expect, it } from 'vitest';
import { parseMaestro } from '../../../src/import/master/parseMaestro';
import { COLUMNAS_MAESTRO } from '../../../src/import/master/contrato';
import {
  maestroLibro,
  personas,
  registroBna,
  registroPatagonia,
  type OpcionesMaestro,
  type RegistroMaestro,
} from '../../fixtures/synthetic/escenarios.ts';
import { createRandom } from '../../fixtures/synthetic/identities.ts';

const RANDOM = createRandom(21);

function parsear(registros: readonly RegistroMaestro[], opciones: OpcionesMaestro = {}) {
  return parseMaestro(maestroLibro(registros, opciones));
}

describe('PAT_NOMBRE_BANCARIO · compatibilidad y lectura del maestro', () => {
  it('maestro v1 sin la columna: se lee vacío, sin hallazgos ni cambios de contrato', () => {
    const persona = personas(1, 31)[0];
    if (persona === undefined) throw new Error('persona sintética inexistente');

    const lectura = parsear([registroPatagonia(persona, RANDOM)]);

    expect(lectura.versionContrato).toBe('1');
    expect(lectura.hallazgos).toEqual([]);
    expect(lectura.registros[0]?.patNombreBancario).toBe('');
  });

  it('maestro con la columna opcional: conserva el texto tal cual, sin normalizarlo', () => {
    const persona = personas(1, 32)[0];
    if (persona === undefined) throw new Error('persona sintética inexistente');

    const lectura = parsear([registroPatagonia(persona, RANDOM)], {
      columnasExtraPorFila: [{ encabezado: 'PAT_NOMBRE_BANCARIO', valores: ['  muñoz   maría  '] }],
    });

    expect(lectura.hallazgos).toEqual([]);
    expect(lectura.registros[0]?.patNombreBancario).toBe('  muñoz   maría  ');
  });

  it('BNA: el campo opcional no se confunde con APELLIDO_NOMBRE_REF ni BANCO_REFERENCIA', () => {
    const persona = personas(1, 33)[0];
    if (persona === undefined) throw new Error('persona sintética inexistente');

    const lectura = parsear([registroBna(persona, RANDOM)], {
      bancosReferencia: ['Banco Nación'],
      columnasExtraPorFila: [{ encabezado: 'PAT_NOMBRE_BANCARIO', valores: ['PEREZ ANA'] }],
    });

    const registro = lectura.registros[0];
    expect(registro?.apellidoNombreRef).toBe(`${persona.apellido}, ${persona.nombre}`);
    expect(registro?.bancoReferencia).toBe('Banco Nación');
    expect(registro?.patNombreBancario).toBe('PEREZ ANA');
    expect(registro?.cbu.estado).toBe('VALIDO');
    expect(registro?.patagonia).toEqual({
      tipoCuenta: { estado: 'VACIO' },
      numeroCuenta: { estado: 'VACIO' },
      codigoBanco: { estado: 'VACIO' },
      codigoSucursal: { estado: 'VACIO' },
      tipoDocumento: { estado: 'VACIO' },
      numeroDocumento: { estado: 'VACIO' },
      provinciaDocumento: { estado: 'VACIO' },
      codigoDependencia: { estado: 'VACIO' },
    });
  });

  it('la columna es la última del contrato y no forma parte de los campos de cuenta', () => {
    expect(COLUMNAS_MAESTRO[COLUMNAS_MAESTRO.length - 1]).toBe('PAT_NOMBRE_BANCARIO');
  });
});
