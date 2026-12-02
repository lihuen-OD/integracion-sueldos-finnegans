// @vitest-environment jsdom
// F16-B · revisión Codex R2 #3: (P2-2) los nombres inválidos de varios empleados se
// corrigen por empleado y (P3) el rechazo por nombre distingue los casos reales del
// diagnóstico. D-108: el nombre largo se abrevia y el alternativo del maestro ya no se evalúa.
// Datos sintéticos; el resultado bancario no se altera.
import { cleanup } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { SourceRef } from '../../../src/domain/incidencias';
import type { FilaConciliada } from '../../../src/reconciliation';
import type { ClasificacionProblemasPatagonia } from '../../../src/run/vistaPreviaPatagonia';
import {
  mensajeProblemaPatagonia,
  problemasPropiosPatagonia,
} from '../../../src/ui/mensajesIncidencia';
import { textoRechazoNombrePatagonia } from '../../../src/ui/PanelGeneracionTecnica';

afterEach(cleanup);

const refF = (fila: number): SourceRef => ({ archivo: 'FINNEGANS', hoja: 'Liquidacion', fila });
const refM = (fila: number): SourceRef => ({ archivo: 'MAESTRO', hoja: 'Maestro', fila });

function fila(n: number, conRegistro = true): FilaConciliada {
  return {
    linea: {
      ref: refF(n),
      legajoApellidoNombre: `L${String(n)} SINTETICO`,
      legajo: `L${String(n)}`,
    },
    registro: conRegistro ? { ref: refM(n + 100) } : null,
    estado: 'PENDIENTE',
    incidencias: [],
    nivel: 'BLOQUEANTE',
  } as unknown as FilaConciliada;
}

const FILAS = [fila(2), fila(3), fila(4, false)];

function clasificacion(
  extra: Partial<ClasificacionProblemasPatagonia>,
): ClasificacionProblemasPatagonia {
  return {
    datosFaltantes: [],
    datosInvalidos: [],
    decisionesDeEmpresa: [],
    requisitosHomologacion: [],
    parametrosEnvioNoEvaluados: [],
    ...extra,
  };
}

describe('R2 #3 P2-2 · nombres de Finnegans inválidos de varios empleados (D-108)', () => {
  const vista = clasificacion({
    datosInvalidos: [
      {
        codigo: 'NOMBRE_PATAGONIA_INVALIDO',
        detalle: '',
        refs: [refF(2), refF(3), refF(4)],
      },
    ],
    decisionesDeEmpresa: [
      { codigo: 'TIPO_LIQUIDACION_SIN_SELECCION', detalle: '', refs: [refF(2), refF(3)] },
    ],
  });

  it('se separa un caso por empleado; los problemas de toda la corrida siguen siendo uno', () => {
    const { propios } = problemasPropiosPatagonia(vista);
    expect(
      propios.filter((p) => p.codigo === 'NOMBRE_PATAGONIA_INVALIDO').map((p) => p.refs),
    ).toEqual([[refF(2)], [refF(3)], [refF(4)]]);
    expect(propios.filter((p) => p.codigo === 'TIPO_LIQUIDACION_SIN_SELECCION')).toEqual([
      { codigo: 'TIPO_LIQUIDACION_SIN_SELECCION', refs: [refF(2), refF(3)] },
    ]);
  });

  it('el nombre de Finnegans inválido se corrige en el origen, nunca en el alternativo', () => {
    const origen = mensajeProblemaPatagonia(
      { codigo: 'NOMBRE_PATAGONIA_INVALIDO', refs: [refF(2)] },
      FILAS,
    );
    expect(origen.campo?.clave).toBe('APELLIDO_NOMBRE_FINNEGANS');
    expect(origen.correccion.tipo).not.toBe('EDITAR_CAMPO');
  });
});

describe('R2 #3 P3 · rechazo por nombre según el diagnóstico real', () => {
  it('nombre de origen vacío o inválido → revisar el dato de Finnegans', () => {
    const texto = textoRechazoNombrePatagonia(['NOMBRE_CARACTER_NO_RESPALDADO', 'NOMBRE_VACIO']);
    expect(texto).toContain(
      '2 empleado(s) tienen el apellido y nombre de Finnegans vacío o con caracteres no admitidos',
    );
    expect(texto).toContain('revisá ese dato en la liquidación');
    expect(texto).not.toContain('no se pudo abreviar');
  });

  it('nombre largo no abreviable (defensivo, D-108) → responsable técnico, sin alterar el dato real', () => {
    const texto = textoRechazoNombrePatagonia(['NOMBRE_LONGITUD_EXCEDIDA']);
    expect(texto).toContain(
      '1 empleado(s) tienen un apellido y nombre de más de 20 posiciones que no se pudo abreviar automáticamente',
    );
    expect(texto).toContain('No modifiques el dato real');
    expect(texto).toContain('responsable técnico');
    expect(texto).not.toContain('revisá ese dato en la liquidación');
    // El rechazo del TXT siempre aclara que el alternativo no participa.
    expect(texto).toContain('el nombre bancario alternativo del maestro no lo reemplaza');
  });

  it('casos combinados y regla no disponible', () => {
    const texto = textoRechazoNombrePatagonia([
      'NOMBRE_VACIO',
      'NOMBRE_LONGITUD_EXCEDIDA',
      'DECISION_REQUERIDA',
    ]);
    expect(texto).toContain('1 empleado(s) tienen el apellido y nombre de Finnegans vacío');
    expect(texto).toContain('1 empleado(s) tienen un apellido y nombre de más de 20 posiciones');
    expect(texto).toContain('responsable técnico');
    expect(texto.startsWith('No se generó ningún archivo de Banco Patagonia.')).toBe(true);
  });
});
