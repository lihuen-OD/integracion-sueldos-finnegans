// F16-A — catálogo de mensajes de incidencia. Cubre TODOS los códigos de conciliación y de la
// vista previa Patagonia, sus destinos de corrección y las garantías de alcance: no asignar
// incidencias globales a empleados, no ofrecer ediciones ni decisiones inexistentes y no
// incluir valores observados en los textos. Datos sintéticos, sin CUIL ni CBU.
import { describe, expect, it } from 'vitest';
import {
  CODIGOS_INCIDENCIA,
  type AlcanceIncidencia,
  type CodigoIncidencia,
  type NivelIncidencia,
  type SourceRef,
} from '../../../src/domain/incidencias';
import type { FilaConciliada, IncidenciaConciliada } from '../../../src/reconciliation';
import {
  CATALOGO_INCIDENCIAS,
  CATALOGO_PATAGONIA,
  empleadoDeRefs,
  mensajeIncidencia,
  mensajeProblemaPatagonia,
  type CodigoPropioPatagonia,
  type MensajeIncidencia,
} from '../../../src/ui/mensajesIncidencia';

const VALOR_SENSIBLE = 'VALOR-OBSERVADO-SINTETICO';

const refFinnegans = (fila: number, columna?: string): SourceRef => ({
  archivo: 'FINNEGANS',
  hoja: 'Liquidacion',
  fila,
  ...(columna === undefined ? {} : { columna }),
});
const refMaestro = (fila: number, columna?: string): SourceRef => ({
  archivo: 'MAESTRO',
  hoja: 'Maestro',
  fila,
  ...(columna === undefined ? {} : { columna }),
});

function fila(n: number, conRegistro = true): FilaConciliada {
  return {
    linea: {
      ref: refFinnegans(n),
      legajoApellidoNombre: `L${String(n)} EMPLEADO SINTETICO`,
      legajo: `L${String(n)}`,
    },
    registro: conRegistro ? { ref: refMaestro(n + 100) } : null,
    estado: 'PENDIENTE',
    incidencias: [],
    nivel: 'BLOQUEANTE',
  } as unknown as FilaConciliada;
}

const FILAS = [fila(2), fila(3), fila(4, false)];

function incidencia(
  codigo: CodigoIncidencia,
  opciones: Partial<IncidenciaConciliada> & {
    readonly nivel?: NivelIncidencia;
    readonly alcance?: AlcanceIncidencia;
  } = {},
): IncidenciaConciliada {
  return {
    id: `${codigo}|test`,
    codigo,
    nivel: 'BLOQUEANTE',
    alcance: 'GLOBAL',
    refs: [],
    detalle: '',
    ...opciones,
  };
}

function textos(m: MensajeIncidencia): string {
  return [
    m.titulo,
    m.consecuencia,
    m.solucion,
    m.ubicacion ?? '',
    m.correccion.tipo === 'REEMPLAZAR_ARCHIVO' ? m.correccion.instruccion : '',
  ].join(' ');
}

describe('F16-A · catálogo de incidencias de conciliación', () => {
  it('tiene una entrada para cada CodigoIncidencia y ninguna de más', () => {
    expect(Object.keys(CATALOGO_INCIDENCIAS).sort()).toEqual([...CODIGOS_INCIDENCIA].sort());
  });

  it.each(CODIGOS_INCIDENCIA)(
    '%s · mensaje humano sin código, con solución y sin valores observados',
    (codigo) => {
      const m = mensajeIncidencia(
        incidencia(codigo, {
          alcance: 'PATAGONIA_B2',
          refs: [refFinnegans(2), refMaestro(102)],
          campo: 'PAT_NUMERO_CUENTA',
          valores: { finnegans: VALOR_SENSIBLE, maestro: VALOR_SENSIBLE },
        }),
        FILAS,
      );
      expect(m.titulo.length).toBeGreaterThan(10);
      expect(m.solucion.length).toBeGreaterThan(10);
      expect(m.titulo).not.toContain(codigo);
      expect(m.solucion).not.toContain(codigo);
      expect(textos(m)).not.toContain(VALOR_SENSIBLE);
      expect(m.tecnico.codigo).toBe(codigo);
      // Toda acción ofrecida tiene etiqueta, y la ausencia de acción no tiene botón.
      expect(m.etiquetaAccion === null).toBe(m.correccion.tipo === 'SIN_ACCION');
      if (m.correccion.tipo !== 'EDITAR_CAMPO') {
        expect(m.solucion).not.toContain('ficha del empleado');
      }
    },
  );

  it('ejemplo pedido: CBU inválido con fila única y registro → Corregir al campo CBU', () => {
    const m = mensajeIncidencia(
      incidencia('CBU_INVALIDO', {
        alcance: 'BNA_GT_HABERES',
        refs: [refFinnegans(3), refMaestro(103)],
        campo: 'CBU',
        motivo: 'DV_BLOQUE_2_INVALIDO',
      }),
      FILAS,
    );
    expect(m.correccion).toEqual({ tipo: 'EDITAR_CAMPO', refFila: refFinnegans(3), campo: 'CBU' });
    expect(m.etiquetaAccion).toBe('Corregir');
    expect(m.banco).toBe('BNA_GT_HABERES');
    expect(m.consecuencia).toBe('Impide preparar el archivo de Banco Nación.');
    expect(m.campo).toEqual({ clave: 'CBU', etiqueta: 'CBU' });
    expect(m.solucion).toContain('dígito verificador del segundo bloque');
    expect(m.empleado).toEqual({
      tipo: 'UNICO',
      refFila: refFinnegans(3),
      nombre: 'L3 EMPLEADO SINTETICO',
      legajo: 'L3',
    });
  });

  it.each([
    'PAT_TIPO_CUENTA',
    'PAT_NUMERO_CUENTA',
    'PAT_CODIGO_BANCO',
    'PAT_CODIGO_SUCURSAL',
    'PAT_TIPO_DOCUMENTO',
    'PAT_NUMERO_DOCUMENTO',
    'PAT_PROVINCIA_DOCUMENTO',
    'PAT_CODIGO_DEPENDENCIA',
  ])('dato Patagonia %s faltante → editar ese campo y título con su etiqueta', (campo) => {
    const m = mensajeIncidencia(
      incidencia('DATO_PATAGONIA_FALTANTE', {
        alcance: 'PATAGONIA_B2',
        refs: [refFinnegans(2), refMaestro(102)],
        campo,
      }),
      FILAS,
    );
    expect(m.correccion).toEqual({ tipo: 'EDITAR_CAMPO', refFila: refFinnegans(2), campo });
    expect(m.titulo).toContain(`«${m.campo?.etiqueta ?? ''}»`);
  });

  it('campo bancario sin registro del maestro → no ofrece edición: indica el maestro', () => {
    const m = mensajeIncidencia(
      incidencia('CBU_FALTANTE', {
        alcance: 'BNA_GT_HABERES',
        refs: [refFinnegans(4)],
        campo: 'CBU',
      }),
      FILAS,
    );
    expect(m.correccion.tipo).toBe('REEMPLAZAR_ARCHIVO');
    expect(m.correccion).toMatchObject({ archivo: 'MAESTRO' });
    expect(m.solucion).toContain('volvé a cargar el maestro');
  });

  it('campo no editable (identidad) → nunca EDITAR_CAMPO', () => {
    const m = mensajeIncidencia(
      incidencia('DATO_PATAGONIA_INVALIDO', {
        alcance: 'PATAGONIA_B2',
        refs: [refFinnegans(2), refMaestro(102)],
        campo: 'CUIL',
      }),
      FILAS,
    );
    expect(m.correccion.tipo).toBe('REEMPLAZAR_ARCHIVO');
  });

  it('incidencia global sin fila → sin empleado y sin edición', () => {
    for (const codigo of CODIGOS_INCIDENCIA) {
      const m = mensajeIncidencia(
        incidencia(codigo, { refs: [{ archivo: 'FINNEGANS', hoja: 'Liquidacion' }], campo: 'CBU' }),
        FILAS,
      );
      expect(m.empleado).toEqual({ tipo: 'NINGUNO' });
      expect(m.correccion.tipo).not.toBe('EDITAR_CAMPO');
      expect(m.banco).toBeNull();
      expect(m.etiquetaBanco).toBe('Todos los bancos');
    }
  });

  it('refs a una fila inexistente → sin empleado (no se elige uno arbitrario)', () => {
    const m = mensajeIncidencia(
      incidencia('CBU_INVALIDO', { refs: [refFinnegans(99)], campo: 'CBU' }),
      FILAS,
    );
    expect(m.empleado).toEqual({ tipo: 'NINGUNO' });
    expect(m.correccion.tipo).toBe('REEMPLAZAR_ARCHIVO');
  });

  it('refs a varias filas (CUIL repetido) → VARIOS, sin empleado único ni edición', () => {
    const m = mensajeIncidencia(
      incidencia('CUIL_REPETIDO_FINNEGANS', { refs: [refFinnegans(2), refFinnegans(3)] }),
      FILAS,
    );
    expect(m.empleado).toEqual({ tipo: 'VARIOS', refsFilas: [refFinnegans(2), refFinnegans(3)] });
    expect(m.correccion).toMatchObject({ tipo: 'REEMPLAZAR_ARCHIVO', archivo: 'FINNEGANS' });
    expect(m.ubicacion).toContain('y 1 ubicación(es) más');
  });

  it('ref de Finnegans con columna se asocia a su fila por hoja y fila exactas', () => {
    const { empleado } = empleadoDeRefs([refFinnegans(2, 'J')], FILAS);
    expect(empleado).toMatchObject({ tipo: 'UNICO', refFila: refFinnegans(2) });
  });

  it('ref del maestro se asocia solo a la fila cuyo registro cruzado es esa fila', () => {
    expect(empleadoDeRefs([refMaestro(103, 'C')], FILAS).empleado).toMatchObject({
      tipo: 'UNICO',
      refFila: refFinnegans(3),
    });
    // Fila 4 del maestro no corresponde a ningún registro cruzado.
    expect(empleadoDeRefs([refMaestro(4)], FILAS).empleado).toEqual({ tipo: 'NINGUNO' });
  });

  it('decisión solo si el motor la marcó resoluble; con resoluble → DECIDIR', () => {
    const observado = { cuilTexto: '', valores: {}, huellas: {} };
    const asignar = mensajeIncidencia(
      incidencia('BANCO_VACIO', {
        nivel: 'REQUIERE_REVISION',
        refs: [refFinnegans(2)],
        resoluble: { por: 'ASIGNAR_DESTINO', observado },
      }),
      FILAS,
    );
    expect(asignar.correccion).toEqual({
      tipo: 'DECIDIR',
      incidenciaId: 'BANCO_VACIO|test',
      decision: 'ASIGNAR_DESTINO',
      refFila: refFinnegans(2),
    });
    expect(asignar.etiquetaAccion).toBe('Elegir banco');
    expect(asignar.consecuencia).toBe(
      'Hasta que se resuelva, no se puede preparar ningún archivo.',
    );

    const confirmar = mensajeIncidencia(
      incidencia('LEGAJO_NO_COINCIDE', {
        nivel: 'REQUIERE_REVISION',
        alcance: 'PATAGONIA_B2',
        refs: [refFinnegans(3), refMaestro(103)],
        resoluble: { por: 'CONFIRMAR_REVISION', observado },
      }),
      FILAS,
    );
    expect(confirmar.correccion).toMatchObject({ tipo: 'DECIDIR', decision: 'CONFIRMAR_REVISION' });
    expect(confirmar.etiquetaAccion).toBe('Revisar y confirmar');
  });

  it.each(['BANCO_VACIO', 'LEGAJO_NO_COINCIDE', 'NETO_NO_CUADRA_COMPONENTES'] as const)(
    '%s sin resoluble del motor → no ofrece decisión; indica el Excel',
    (codigo) => {
      const m = mensajeIncidencia(
        incidencia(codigo, { nivel: 'REQUIERE_REVISION', refs: [refFinnegans(2)] }),
        FILAS,
      );
      expect(m.correccion.tipo).toBe('REEMPLAZAR_ARCHIVO');
      expect(m.solucion).not.toMatch(/confirmá|Elegí el banco/u);
    },
  );

  it('resuelta por decisión → RESUELTA, sin acción', () => {
    const m = mensajeIncidencia(
      incidencia('LEGAJO_NO_COINCIDE', {
        nivel: 'REQUIERE_REVISION',
        refs: [refFinnegans(2)],
        resolucion: { decisionId: 'd1', tipo: 'CONFIRMAR_REVISION', momento: 'm' },
      }),
      FILAS,
    );
    expect(m.gravedad).toBe('RESUELTA');
    expect(m.correccion).toEqual({ tipo: 'SIN_ACCION' });
    expect(m.etiquetaAccion).toBeNull();
  });

  it('LIQUIDACION_SIN_MAPEO con banco → configurar tipo de haberes de ese banco', () => {
    const bna = mensajeIncidencia(
      incidencia('LIQUIDACION_SIN_MAPEO', { alcance: 'BNA_GT_HABERES', refs: [refFinnegans(2)] }),
      FILAS,
    );
    expect(bna.correccion).toEqual({ tipo: 'CONFIGURAR_TIPO_HABERES', banco: 'BNA_GT_HABERES' });
    const global = mensajeIncidencia(incidencia('LIQUIDACION_SIN_MAPEO'), FILAS);
    expect(global.correccion).toEqual({ tipo: 'SIN_ACCION' });
  });

  it('gravedad y consecuencia derivan del nivel y alcance del motor', () => {
    const info = mensajeIncidencia(
      incidencia('CBU_INVALIDO', {
        nivel: 'INFORMACION',
        alcance: 'PATAGONIA_B2',
        refs: [refMaestro(102)],
        campo: 'CBU',
      }),
      FILAS,
    );
    expect(info.gravedad).toBe('INFORMACION');
    expect(info.consecuencia).toBe('No impide preparar los archivos.');
    const global = mensajeIncidencia(incidencia('ESTRUCTURA_INVALIDA'), FILAS);
    expect(global.gravedad).toBe('BLOQUEA');
    expect(global.consecuencia).toBe('Impide preparar los archivos de todos los bancos.');
  });

  it('archivo según ref: estructura del maestro → reemplazar el maestro con ubicación', () => {
    const m = mensajeIncidencia(
      incidencia('FORMULA_EN_CELDA', { refs: [refMaestro(7, 'C')] }),
      FILAS,
    );
    expect(m.correccion).toEqual({
      tipo: 'REEMPLAZAR_ARCHIVO',
      archivo: 'MAESTRO',
      instruccion:
        'Corregí el dato en Maestro de empleados · fila 7 · columna C y volvé a cargar el maestro de empleados con «Reemplazar».',
    });
  });

  it.each([
    'FILAS_VACIAS_IGNORADAS',
    'HOJA_FINNEGANS_OCULTA',
    'NETO_CERO',
    'MAESTRO_SIN_LIQUIDACION',
    'DECISION_NO_APLICADA',
  ] as const)('%s → sin acción', (codigo) => {
    expect(
      mensajeIncidencia(incidencia(codigo, { nivel: 'INFORMACION' }), FILAS).correccion,
    ).toEqual({
      tipo: 'SIN_ACCION',
    });
  });
});

describe('F16-A · catálogo de la vista previa Banco Patagonia', () => {
  const CODIGOS = Object.keys(CATALOGO_PATAGONIA) as CodigoPropioPatagonia[];

  it.each(CODIGOS)('%s · mensaje humano, banco Patagonia y acción coherente', (codigo) => {
    const m = mensajeProblemaPatagonia(
      { codigo, refs: [refFinnegans(2)], campo: 'PAT_NUMERO_CUENTA', incidenciaId: 'inc-1' },
      FILAS,
    );
    expect(m.titulo).not.toContain(codigo);
    expect(m.solucion.length).toBeGreaterThan(10);
    expect(m.banco).toBe('PATAGONIA_B2');
    expect(m.tecnico.codigo).toBe(codigo);
    expect(m.etiquetaAccion === null).toBe(m.correccion.tipo === 'SIN_ACCION');
    if (m.correccion.tipo !== 'EDITAR_CAMPO') {
      expect(m.solucion).not.toContain('ficha del empleado');
    }
  });

  // R2 #2 P2-1: el TXT técnico usa SOLO Apellido + Nombre de Finnegans; el nombre bancario
  // alternativo del maestro solo existe en la vista previa. Ningún bloqueo de nombre se presenta
  // como resoluble editando el alternativo.
  const NOMBRE_ORIGEN_INVALIDO = [
    'NOMBRE_PATAGONIA_INVALIDO',
    'NOMBRE_PATAGONIA_NO_REPRESENTABLE',
    'NOMBRE_VACIO',
    'NOMBRE_CARACTER_NO_RESPALDADO',
  ] as const;
  // R2 #3 P3: nombre de origen válido pero de más de 20 posiciones.
  const NOMBRE_ORIGEN_LARGO = [
    'NOMBRE_PATAGONIA_SIN_REPRESENTACION',
    'NOMBRE_PATAGONIA_ALTERNATIVO_PROVISIONAL',
    'NOMBRE_PATAGONIA_ALTERNATIVO_PENDIENTE',
    'NOMBRE_PATAGONIA_PROPUESTA_PROVISIONAL',
    'NOMBRE_PATAGONIA_PROPUESTA_PENDIENTE',
    'NOMBRE_LONGITUD_EXCEDIDA',
  ] as const;

  function comunesNombreOrigen(m: ReturnType<typeof mensajeProblemaPatagonia>) {
    expect(m.campo).toEqual({
      clave: 'APELLIDO_NOMBRE_FINNEGANS',
      etiqueta: 'Apellido y Nombre (Finnegans)',
    });
    expect(m.gravedad).toBe('BLOQUEA');
    expect(`${m.titulo} ${m.solucion}`).toMatch(/Finnegans/);
    expect(m.solucion).not.toContain('ficha del empleado');
    expect(m.correccion.tipo).not.toBe('EDITAR_CAMPO');
    // Empleado solo por identidad exacta de la fila de origen.
    expect(m.empleado).toMatchObject({ tipo: 'UNICO', refFila: refFinnegans(3) });
  }

  it.each(NOMBRE_ORIGEN_INVALIDO)(
    '%s: dato de Finnegans vacío o inválido → indica el Excel y nunca edita el alternativo',
    (codigo) => {
      const m = mensajeProblemaPatagonia({ codigo, refs: [refFinnegans(3)] }, FILAS);
      comunesNombreOrigen(m);
      expect(m.correccion).toMatchObject({ tipo: 'REEMPLAZAR_ARCHIVO', archivo: 'FINNEGANS' });
      if (m.correccion.tipo === 'REEMPLAZAR_ARCHIVO') {
        expect(m.correccion.instruccion).toContain('Liquidación de Finnegans · fila 3');
      }
    },
  );

  it.each(NOMBRE_ORIGEN_LARGO)(
    '%s: nombre válido pero largo → sin acción, pide representación aprobada y no alterar el dato',
    (codigo) => {
      const m = mensajeProblemaPatagonia({ codigo, refs: [refFinnegans(3)] }, FILAS);
      comunesNombreOrigen(m);
      expect(m.correccion).toEqual({ tipo: 'SIN_ACCION' });
      expect(m.solucion).toContain('No modifiques el nombre real para que entre');
      expect(m.solucion).toContain('representación del nombre aprobada por el banco');
    },
  );

  it('ejemplo pedido: NOMBRE_PATAGONIA_INVALIDO explica que el TXT usa el dato de Finnegans', () => {
    const m = mensajeProblemaPatagonia(
      { codigo: 'NOMBRE_PATAGONIA_INVALIDO', refs: [refFinnegans(3)] },
      FILAS,
    );
    expect(m.titulo).toBe(
      'El apellido y nombre de Finnegans de este empleado no cumple el formato de Banco Patagonia.',
    );
    expect(m.solucion).toContain('el nombre bancario alternativo del maestro no lo reemplaza');
    expect(m.etiquetaAccion).toBe('Cómo corregirlo');
  });

  it('solo un alternativo inválido se corrige en la ficha, aclarando que no habilita el TXT', () => {
    const m = mensajeProblemaPatagonia(
      { codigo: 'NOMBRE_PATAGONIA_ALTERNATIVO_INVALIDO', refs: [refFinnegans(3)] },
      FILAS,
    );
    expect(m.correccion).toEqual({
      tipo: 'EDITAR_CAMPO',
      refFila: refFinnegans(3),
      campo: 'PAT_NOMBRE_BANCARIO',
    });
    expect(m.solucion).toContain('El TXT usa el apellido y nombre de Finnegans');
    // Sin registro del maestro no hay ficha que editar.
    expect(
      mensajeProblemaPatagonia(
        { codigo: 'NOMBRE_PATAGONIA_ALTERNATIVO_INVALIDO', refs: [refFinnegans(4)] },
        FILAS,
      ).correccion,
    ).toMatchObject({ tipo: 'REEMPLAZAR_ARCHIVO', archivo: 'MAESTRO' });
  });

  it.each(['DECISION_REQUERIDA', 'DECISION_INVALIDA'] as const)(
    '%s requiere intervención externa: sin acción en la app',
    (codigo) => {
      const m = mensajeProblemaPatagonia({ codigo, refs: [refFinnegans(3)] }, FILAS);
      expect(m.correccion).toEqual({ tipo: 'SIN_ACCION' });
      expect(m.solucion).toContain('responsable técnico');
    },
  );

  it('problema de varias filas (loteo, tipo de liquidación) → sin empleado único', () => {
    const loteo = mensajeProblemaPatagonia(
      { codigo: 'LOTEO_PATAGONIA_SIN_RESOLUCION', refs: [refFinnegans(2), refFinnegans(3)] },
      FILAS,
    );
    expect(loteo.empleado.tipo).toBe('VARIOS');
    expect(loteo.correccion).toEqual({ tipo: 'SIN_ACCION' });
    const tipo = mensajeProblemaPatagonia(
      { codigo: 'TIPO_LIQUIDACION_SIN_SELECCION', refs: [refFinnegans(2), refFinnegans(3)] },
      FILAS,
    );
    expect(tipo.correccion).toEqual({ tipo: 'CONFIGURAR_TIPO_HABERES', banco: 'PATAGONIA_B2' });
  });

  it('campo Patagonia no editable o ausente → no ofrece edición', () => {
    const m = mensajeProblemaPatagonia(
      { codigo: 'CAMPO_PATAGONIA_FALTANTE', refs: [refFinnegans(2)] },
      FILAS,
    );
    expect(m.correccion.tipo).not.toBe('EDITAR_CAMPO');
  });

  it('incidencia de conciliación que frena el pago → VER_INCIDENCIA con su id', () => {
    const m = mensajeProblemaPatagonia(
      { codigo: 'INCIDENCIA_PATAGONIA_BLOQUEANTE', refs: [refFinnegans(2)], incidenciaId: 'inc-9' },
      FILAS,
    );
    expect(m.correccion).toEqual({
      tipo: 'VER_INCIDENCIA',
      incidenciaId: 'inc-9',
      refFila: refFinnegans(2),
    });
  });
});
