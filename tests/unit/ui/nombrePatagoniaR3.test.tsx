// @vitest-environment jsdom
// F16-B · revisión Codex R2 #3: (P2-2) los alternativos inválidos de varios empleados se
// corrigen por empleado y (P3) el rechazo por nombre distingue los casos reales del
// diagnóstico. Datos sintéticos; el resultado bancario no se altera.
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SourceRef } from '../../../src/domain/incidencias';
import type { FilaConciliada } from '../../../src/reconciliation';
import type { ClasificacionProblemasPatagonia } from '../../../src/run/vistaPreviaPatagonia';
import {
  mensajeProblemaPatagonia,
  problemasPropiosPatagonia,
} from '../../../src/ui/mensajesIncidencia';
import { PanelProblemas } from '../../../src/ui/PanelProblemas';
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

describe('R2 #3 P2-2 · alternativos inválidos de varios empleados', () => {
  const vista = clasificacion({
    datosInvalidos: [
      {
        codigo: 'NOMBRE_PATAGONIA_ALTERNATIVO_INVALIDO',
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
      propios
        .filter((p) => p.codigo === 'NOMBRE_PATAGONIA_ALTERNATIVO_INVALIDO')
        .map((p) => p.refs),
    ).toEqual([[refF(2)], [refF(3)], [refF(4)]]);
    expect(propios.filter((p) => p.codigo === 'TIPO_LIQUIDACION_SIN_SELECCION')).toEqual([
      { codigo: 'TIPO_LIQUIDACION_SIN_SELECCION', refs: [refF(2), refF(3)] },
    ]);
  });

  it('«Corregir» abre el alternativo de cada empleado; sin registro no se ofrece edición', async () => {
    const usuario = userEvent.setup();
    const accionar = vi.fn();
    render(
      <PanelProblemas
        incidencias={[]}
        filas={FILAS}
        problemasPatagonia={problemasPropiosPatagonia(vista).propios}
        problemasPatagoniaEnDetalle={0}
        accionar={accionar}
      />,
    );
    const grupos = screen
      .getAllByTestId('grupo-problema')
      .filter((g) =>
        g.textContent.includes('nombre bancario alternativo del maestro no es válido'),
      );
    // Los 3 empleados siguen visibles. R2 #4 P2-2: solo comparten grupo los que tienen la MISMA
    // solución: los dos con registro (corregir en la ficha) por un lado; el que no tiene
    // registro (corregir el maestro y reemplazarlo) por otro.
    expect(grupos).toHaveLength(2);
    const [conFicha, sinFicha] = grupos;
    if (conFicha === undefined || sinFicha === undefined) throw new Error('grupos esperados');
    expect(conFicha).toHaveTextContent('2 casos');
    // No promete desbloquear el TXT.
    expect(conFicha).toHaveTextContent('El TXT usa el apellido y nombre de Finnegans');
    const casos = within(conFicha).getAllByTestId('caso-problema');
    expect(casos.map((c) => within(c).getByTestId('caso-empleado').textContent)).toEqual([
      'L2 SINTETICO · Legajo L2',
      'L3 SINTETICO · Legajo L3',
    ]);
    const [primero, segundo] = casos;
    const tercero = within(sinFicha).getByTestId('caso-problema');
    expect(within(tercero).getByTestId('caso-empleado')).toHaveTextContent('Legajo L4');
    expect(within(sinFicha).getByTestId('grupo-problema-solucion')).toHaveTextContent(
      'volvé a cargar el maestro de empleados',
    );
    if (primero === undefined || segundo === undefined) throw new Error('casos esperados');
    await usuario.click(within(segundo).getByTestId('accion-problema-EDITAR_CAMPO'));
    expect(accionar).toHaveBeenLastCalledWith({
      tipo: 'EDITAR_CAMPO',
      refFila: refF(3),
      campo: 'PAT_NOMBRE_BANCARIO',
    });
    await usuario.click(within(primero).getByTestId('accion-problema-EDITAR_CAMPO'));
    expect(accionar).toHaveBeenLastCalledWith({
      tipo: 'EDITAR_CAMPO',
      refFila: refF(2),
      campo: 'PAT_NOMBRE_BANCARIO',
    });
    // El empleado sin registro del maestro no tiene campo editable.
    expect(within(tercero).queryByTestId('accion-problema-EDITAR_CAMPO')).not.toBeInTheDocument();
  });

  it('un alternativo inválido no se confunde con un bloqueo del nombre de Finnegans', () => {
    const alternativo = mensajeProblemaPatagonia(
      { codigo: 'NOMBRE_PATAGONIA_ALTERNATIVO_INVALIDO', refs: [refF(2)] },
      FILAS,
    );
    const origen = mensajeProblemaPatagonia(
      { codigo: 'NOMBRE_PATAGONIA_INVALIDO', refs: [refF(2)] },
      FILAS,
    );
    expect(alternativo.campo?.clave).toBe('PAT_NOMBRE_BANCARIO');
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
    expect(texto).not.toContain('representación del nombre aprobada');
  });

  it('nombre válido pero largo → representación aprobada, sin alterar el dato real', () => {
    const texto = textoRechazoNombrePatagonia(['NOMBRE_LONGITUD_EXCEDIDA']);
    expect(texto).toContain(
      '1 empleado(s) tienen un apellido y nombre de Finnegans válido pero de más de 20 posiciones',
    );
    expect(texto).toContain('representación del nombre aprobada por el banco');
    expect(texto).toContain('no modifiques el dato real');
    expect(texto).not.toContain('revisá ese dato en la liquidación');
  });

  it('alternativo inválido → se corrige en el maestro, aclarando que no reemplaza el nombre del TXT', () => {
    const m = mensajeProblemaPatagonia(
      { codigo: 'NOMBRE_PATAGONIA_ALTERNATIVO_INVALIDO', refs: [refF(2)] },
      FILAS,
    );
    expect(m.correccion).toEqual({
      tipo: 'EDITAR_CAMPO',
      refFila: refF(2),
      campo: 'PAT_NOMBRE_BANCARIO',
    });
    expect(m.solucion).toContain('Corregí o vaciá el nombre bancario alternativo');
    expect(m.solucion).toContain('el nombre bancario alternativo del maestro no lo reemplaza');
    // El rechazo del TXT siempre aclara que el alternativo no participa.
    expect(textoRechazoNombrePatagonia(['NOMBRE_LONGITUD_EXCEDIDA'])).toContain(
      'el nombre bancario alternativo del maestro no lo reemplaza',
    );
  });

  it('casos combinados y regla no disponible', () => {
    const texto = textoRechazoNombrePatagonia([
      'NOMBRE_VACIO',
      'NOMBRE_LONGITUD_EXCEDIDA',
      'DECISION_REQUERIDA',
    ]);
    expect(texto).toContain('1 empleado(s) tienen el apellido y nombre de Finnegans vacío');
    expect(texto).toContain('1 empleado(s) tienen un apellido y nombre de Finnegans válido');
    expect(texto).toContain('responsable técnico');
    expect(texto.startsWith('No se generó ningún archivo de Banco Patagonia.')).toBe(true);
  });
});
