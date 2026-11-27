// F14-A: vista previa técnica Patagonia B.2. Función pura sobre la conciliación vigente.
// No genera bytes, no calcula nombre de archivo, no consulta la compuerta productiva y
// nunca expone valores de cuentas, documentos ni importes individuales.
import { describe, expect, it } from 'vitest';
import type { LecturaFinnegans } from '../../../src/domain/liquidacion';
import type { ResultadoConciliacion } from '../../../src/reconciliation';
import { conFinnegans, nuevaCorrida, type EstadoCorrida } from '../../../src/run/corrida';
import {
  aplicarSeleccionesLiquidacionPatagoniaCorrida,
  politicaLiquidacionesDesdeSeleccionPatagonia,
} from '../../../src/run/seleccionLiquidacionPatagonia';
import { vistaPreviaPatagonia } from '../../../src/run/vistaPreviaPatagonia';
import { produccionPatagoniaHabilitada } from '../../../src/banks/patagonia-b2';
import { produccionBnaHabilitada } from '../../../src/banks/bna';
import { createRandom } from '../../fixtures/synthetic/identities';
import { BANCO_PATAGONIA } from '../../fixtures/synthetic/finnegansLike';
import { perfilV3Golden } from '../../fixtures/synthetic/goldenPatagonia';
import {
  filaFinnegans,
  personas,
  registroPatagonia,
  type FilaFinnegans,
  type OpcionesMaestro,
  type RegistroMaestro,
} from '../../fixtures/synthetic/escenarios';
import { escenario } from '../reconciliation/helpers';

const HUELLA = 'huella-vista-previa';
const HUELLA_MAESTRO = 'huella-maestro-vista-previa';
const PERFIL = perfilV3Golden();

interface Armado {
  readonly conciliacion: ResultadoConciliacion;
  readonly estado: EstadoCorrida;
}

function corrridaPatagonia(
  cambios: readonly (Partial<RegistroMaestro> | undefined)[] = [],
  conSeleccion = true,
): Armado {
  const random = createRandom(2026);
  const lista = personas(2, 2026);
  const filas = lista.map((persona) => filaFinnegans(persona, { Banco: BANCO_PATAGONIA }));
  const registros = lista.map((persona, indice) =>
    registroPatagonia(persona, random, cambios[indice] ?? {}),
  );
  return armar(filas, registros, conSeleccion);
}

function armar(
  filas: readonly FilaFinnegans[],
  registros: readonly RegistroMaestro[],
  conSeleccion: boolean,
  maestro: OpcionesMaestro = {},
): Armado {
  const huellas = { finnegans: HUELLA, maestro: HUELLA_MAESTRO };
  if (!conSeleccion) {
    return {
      conciliacion: escenario(filas, registros, { huellas, maestro }),
      estado: nuevaCorrida(),
    };
  }

  const base = escenario(filas, registros, { huellas, maestro });
  const lectura: LecturaFinnegans = {
    hoja: 'Liquidacion sintetica',
    visibilidadHoja: 'visible',
    lineas: base.filas.map((fila) => fila.linea),
    hallazgos: [],
  };
  const aplicado = aplicarSeleccionesLiquidacionPatagoniaCorrida(
    conFinnegans(nuevaCorrida(), lectura, HUELLA),
    [
      {
        huellaFinnegans: HUELLA,
        descripcionOriginal: 'JULIO Agrario',
        destino: 'PATAGONIA_B2',
        codigoTipoLiquidacion: '001',
      },
    ],
  );
  if (!aplicado.ok) throw new Error('la selección sintética debe ser válida');
  return {
    conciliacion: escenario(filas, registros, {
      huellas,
      maestro,
      liquidaciones: politicaLiquidacionesDesdeSeleccionPatagonia(aplicado.value.estado),
    }),
    estado: aplicado.value.estado,
  };
}

function vistaDe(armado: Armado) {
  return vistaPreviaPatagonia({
    perfil: PERFIL,
    conciliacion: armado.conciliacion,
    seleccionLiquidacionPatagonia: armado.estado.seleccionLiquidacionPatagonia,
    huellaFinnegans: HUELLA,
  });
}

function corrridaConNombres(
  nombres: readonly { readonly apellido: string; readonly nombre: string }[],
): Armado {
  const random = createRandom(2026);
  const lista = personas(nombres.length, 2026);
  const filas = lista.map((persona, indice) => {
    const elegido = nombres[indice];
    if (elegido === undefined) throw new Error('falta el nombre sintético');
    return filaFinnegans(persona, {
      Banco: BANCO_PATAGONIA,
      Apellido: elegido.apellido,
      Nombre: elegido.nombre,
    });
  });
  const registros = lista.map((persona) => registroPatagonia(persona, random));
  return armar(filas, registros, true);
}

/** Nombres originales con una columna opcional PAT_NOMBRE_BANCARIO por fila. */
function corrridaConAlternativas(
  casos: readonly {
    readonly apellido: string;
    readonly nombre: string;
    readonly alternativa: string | null;
  }[],
): Armado {
  const random = createRandom(2026);
  const lista = personas(casos.length, 2026);
  const filas = lista.map((persona, indice) => {
    const elegido = casos[indice];
    if (elegido === undefined) throw new Error('falta el nombre sintético');
    return filaFinnegans(persona, {
      Banco: BANCO_PATAGONIA,
      Apellido: elegido.apellido,
      Nombre: elegido.nombre,
    });
  });
  const registros = lista.map((persona) => registroPatagonia(persona, random));
  return armar(filas, registros, true, {
    columnasExtraPorFila: [
      {
        encabezado: 'PAT_NOMBRE_BANCARIO',
        valores: casos.map((caso) => caso.alternativa),
      },
    ],
  });
}

function serializar(vista: ReturnType<typeof vistaDe>): string {
  return JSON.stringify(vista, (_clave, valor: unknown) =>
    typeof valor === 'bigint' ? valor.toString() : valor,
  );
}

describe('vistaPreviaPatagonia · sin conciliación', () => {
  it('no inventa métricas y declara los parámetros de envío no evaluados', () => {
    const vista = vistaPreviaPatagonia({
      perfil: PERFIL,
      conciliacion: null,
      seleccionLiquidacionPatagonia: null,
      huellaFinnegans: HUELLA,
    });

    expect(vista.estado).toBe('SIN_CONCILIACION');
    expect(vista.metricas).toEqual({
      asignados: 0,
      completos: 0,
      provisionales: 0,
      pendientes: 0,
      importeTotal: null,
      importeAsignado: null,
      importeRepresentado: null,
      importeProvisional: null,
      importePendiente: null,
    });
    expect(vista.permiteDescarga).toBe(false);
    expect(vista.parametrosEnvioEvaluados).toBe(false);
    expect(vista.problemas.parametrosEnvioNoEvaluados.map((item) => item.codigo)).toEqual([
      'FECHA_PRESENTACION',
      'FECHA_ACREDITACION',
      'NUMERO_ENVIO',
      'CONCEPTO_R1',
      'PAT_14',
    ]);
    expect(vista.pendientesBancarios.map((item) => item.codigo)).toContain('PAT-14');
  });
});

describe('vistaPreviaPatagonia · datos completos y decisiones', () => {
  it('sin selección de tipo de liquidación: datos completos pero requiere decisión de empresa', () => {
    const vista = vistaDe(corrridaPatagonia([], false));

    expect(vista.estado).toBe('REQUIERE_DECISIONES');
    expect(vista.metricas).toMatchObject({
      asignados: 2,
      completos: 2,
      pendientes: 0,
      importeTotal: 84000050n,
      importeAsignado: 84000050n,
      importeRepresentado: 84000050n,
      importePendiente: 0n,
    });
    expect(vista.problemas.datosFaltantes).toEqual([]);
    expect(vista.problemas.datosInvalidos).toEqual([]);
    expect(vista.problemas.decisionesDeEmpresa).toHaveLength(1);
    expect(vista.problemas.decisionesDeEmpresa[0]?.codigo).toBe('TIPO_LIQUIDACION_SIN_SELECCION');
    expect(vista.problemas.decisionesDeEmpresa[0]?.refs).toHaveLength(2);
    expect(vista.readiness?.estado).toBe('LISTO_PARA_GENERAR');
  });

  it('con selección válida: todos los datos representados, sin descarga ni aptitud técnica', () => {
    const vista = vistaDe(corrridaPatagonia());

    expect(vista.estado).toBe('DATOS_COMPLETOS');
    expect(vista.metricas).toMatchObject({
      asignados: 2,
      completos: 2,
      pendientes: 0,
      importePendiente: 0n,
    });
    expect(vista.problemas.datosFaltantes).toEqual([]);
    expect(vista.problemas.datosInvalidos).toEqual([]);
    expect(vista.problemas.decisionesDeEmpresa).toEqual([]);
    expect(vista.permiteDescarga).toBe(false);
    expect(vista.parametrosEnvioEvaluados).toBe(false);
    expect(vista.aptitud.generadorHabilitado).toBe(true);
    expect(vista.readiness?.estado).toBe('LISTO_PARA_GENERAR');
    expect(vista.pendientesBancarios.map((item) => item.codigo)).toContain('HOMOLOGACION_BANCARIA');
    expect(vista.problemas.requisitosHomologacion).toEqual(vista.pendientesBancarios);
  });
});

describe('vistaPreviaPatagonia · datos faltantes e inválidos', () => {
  it('dependencia vacía: se informa como faltante y no se convierte en pago', () => {
    const vista = vistaDe(corrridaPatagonia([{ PAT_CODIGO_DEPENDENCIA: null }, undefined]));

    expect(vista.estado).toBe('REQUIERE_CORRECCIONES');
    expect(vista.metricas.asignados).toBe(2);
    expect(vista.metricas.completos).toBe(1);
    expect(vista.metricas.pendientes).toBe(1);
    expect(vista.metricas.importePendiente).toBe(42000025n);
    expect(vista.problemas.datosFaltantes[0]?.codigo).toBe('DATO_PATAGONIA_FALTANTE');
    expect(vista.problemas.datosFaltantes[0]?.campo).toBe('PAT_CODIGO_DEPENDENCIA');
    expect(vista.camposACorregir).toEqual([
      {
        campo: 'PAT_CODIGO_DEPENDENCIA',
        motivo: 'FALTANTE',
        refs: [vista.incidencias[0]?.ref],
      },
    ]);
    expect(vista.incidencias[0]?.motivo).toBe('CAMPO_PATAGONIA_FALTANTE');
    expect(vista.incidencias[0]?.codigo).toBe('DATO_PATAGONIA_FALTANTE');
  });

  it('campo numérico inválido en el maestro: se informa como inválido, sin valores', () => {
    const vista = vistaDe(corrridaPatagonia([{ PAT_NUMERO_CUENTA: 'ABC' }, undefined]));

    expect(vista.estado).toBe('REQUIERE_CORRECCIONES');
    expect(vista.problemas.datosFaltantes).toHaveLength(0);
    expect(vista.problemas.datosInvalidos[0]?.codigo).toBe('DATO_PATAGONIA_INVALIDO');
    expect(vista.problemas.datosInvalidos[0]?.campo).toBe('PAT_NUMERO_CUENTA');
    expect(vista.camposACorregir[0]?.motivo).toBe('INVALIDO');
    expect(vista.incidencias[0]?.motivo).toBe('CAMPO_PATAGONIA_INVALIDO');
  });
});

describe('vistaPreviaPatagonia · nombres PAT-9/P-14', () => {
  it('acepta un nombre menor a 20, con acentos, Ñ y espacios adicionales', () => {
    const vista = vistaDe(corrridaConNombres([{ apellido: '  Muñoz  ', nombre: '  Íñigo  ' }]));

    expect(vista.estado).toBe('DATOS_COMPLETOS');
    expect(vista.metricas).toMatchObject({ asignados: 1, completos: 1, pendientes: 0 });
    expect(vista.problemas.datosInvalidos).toEqual([]);
    expect(vista.problemas.decisionesDeEmpresa).toEqual([]);
    expect(vista.incidencias).toEqual([]);
  });

  it('acepta exactamente 20 caracteres sin truncar', () => {
    const vista = vistaDe(
      corrridaConNombres([{ apellido: 'A'.repeat(10), nombre: 'B'.repeat(9) }]),
    );

    expect(vista.estado).toBe('DATOS_COMPLETOS');
    expect(vista.metricas).toMatchObject({ asignados: 1, completos: 1, pendientes: 0 });
    expect(vista.incidencias).toEqual([]);
  });

  it('acepta un apellido compuesto que cabe en 20', () => {
    const vista = vistaDe(corrridaConNombres([{ apellido: 'Fernández Gómez', nombre: 'Ana' }]));

    expect(vista.estado).toBe('DATOS_COMPLETOS');
    expect(vista.metricas).toMatchObject({ asignados: 1, completos: 1, pendientes: 0 });
  });

  it('más de 20: simula campo vacío, sin nombre alternativo válido', () => {
    const vista = vistaDe(
      corrridaConNombres([{ apellido: 'Constantinopla', nombre: 'Maximiliano' }]),
    );

    expect(vista.estado).toBe('REQUIERE_DECISIONES');
    expect(vista.problemas.datosInvalidos).toEqual([]);
    expect(vista.problemas.decisionesDeEmpresa).toHaveLength(1);
    expect(vista.problemas.decisionesDeEmpresa[0]).toMatchObject({
      codigo: 'NOMBRE_PATAGONIA_SIN_REPRESENTACION',
    });
    expect(vista.problemas.decisionesDeEmpresa[0]?.detalle).toContain('No se trunca');
    expect(vista.incidencias).toEqual([
      expect.objectContaining({
        motivo: 'NOMBRE_PATAGONIA_NO_REPRESENTABLE',
        codigo: 'NOMBRE_LONGITUD_EXCEDIDA',
      }),
    ]);
    expect(vista.metricas).toMatchObject({
      asignados: 1,
      completos: 0,
      provisionales: 0,
      pendientes: 1,
    });
    expect(vista.incidencias).toEqual([
      expect.objectContaining({
        motivo: 'NOMBRE_PATAGONIA_NO_REPRESENTABLE',
        codigo: 'NOMBRE_LONGITUD_EXCEDIDA',
      }),
    ]);
    expect(vista.simulacionNombreVacio.filas).toBe(1);
  });

  it('nombre largo sin representación: sigue pendiente sin inventar nada', () => {
    const vista = vistaDe(
      corrridaConNombres([{ apellido: 'Constantinopla', nombre: 'Maximiliano' }]),
    );

    expect(vista.estado).toBe('REQUIERE_DECISIONES');
    expect(vista.problemas.decisionesDeEmpresa[0]?.codigo).toBe(
      'NOMBRE_PATAGONIA_SIN_REPRESENTACION',
    );
    expect(vista.problemas.decisionesDeEmpresa[0]?.detalle).toContain('No se trunca');
    expect(vista.metricas).toMatchObject({
      asignados: 1,
      completos: 0,
      provisionales: 0,
      pendientes: 1,
    });
    expect(vista.incidencias).toEqual([
      expect.objectContaining({
        motivo: 'NOMBRE_PATAGONIA_NO_REPRESENTABLE',
        codigo: 'NOMBRE_LONGITUD_EXCEDIDA',
      }),
    ]);
    expect(vista.simulacionNombreVacio.filas).toBe(1);
  });

  it('caracteres no admitidos: corrección del dato de origen, no decisión', () => {
    const vista = vistaDe(corrridaConNombres([{ apellido: "O'Connor", nombre: 'Ana' }]));

    expect(vista.estado).toBe('REQUIERE_CORRECCIONES');
    expect(vista.problemas.decisionesDeEmpresa).toEqual([]);
    expect(vista.problemas.datosInvalidos).toHaveLength(1);
    expect(vista.problemas.datosInvalidos[0]).toMatchObject({
      codigo: 'NOMBRE_PATAGONIA_INVALIDO',
    });
    expect(vista.problemas.datosInvalidos[0]?.detalle).toContain('caracteres fuera del alfabeto');
    expect(vista.incidencias).toEqual([
      expect.objectContaining({
        motivo: 'NOMBRE_PATAGONIA_NO_REPRESENTABLE',
        codigo: 'NOMBRE_CARACTER_NO_RESPALDADO',
      }),
    ]);
  });

  it('nombre vacío: corrección del dato de origen, no decisión', () => {
    const vista = vistaDe(corrridaConNombres([{ apellido: '   ', nombre: '   ' }]));

    expect(vista.estado).toBe('REQUIERE_CORRECCIONES');
    expect(vista.problemas.decisionesDeEmpresa).toEqual([]);
    expect(vista.problemas.datosInvalidos[0]).toMatchObject({
      codigo: 'NOMBRE_PATAGONIA_INVALIDO',
    });
    expect(vista.problemas.datosInvalidos[0]?.detalle).toContain('quedó vacío');
    expect(vista.incidencias).toEqual([
      expect.objectContaining({
        motivo: 'NOMBRE_PATAGONIA_NO_REPRESENTABLE',
        codigo: 'NOMBRE_VACIO',
      }),
    ]);
  });

  it('no deduplica dos empleados distintos que normalizan al mismo nombre', () => {
    const vista = vistaDe(
      corrridaConNombres([
        { apellido: 'Pérez', nombre: 'Ana' },
        { apellido: 'Perez', nombre: 'Ana' },
      ]),
    );

    expect(vista.estado).toBe('DATOS_COMPLETOS');
    expect(vista.metricas).toMatchObject({ asignados: 2, completos: 2, pendientes: 0 });
    expect(vista.incidencias).toEqual([]);
  });
});

describe('vistaPreviaPatagonia · F14-C nombre bancario alternativo', () => {
  const LARGO = { apellido: 'Fernández Gómez', nombre: 'María de los Ángeles' } as const;

  it('sin alternativa manual: la fila se simula con campo vacío (F14-C.1)', () => {
    const vista = vistaDe(corrridaConAlternativas([{ ...LARGO, alternativa: null }]));

    expect(vista.estado).toBe('REQUIERE_DECISIONES');
    expect(vista.metricas).toMatchObject({
      completos: 0,
      provisionales: 0,
      pendientes: 1,
    });
    expect(vista.problemas.decisionesDeEmpresa[0]?.codigo).toBe(
      'NOMBRE_PATAGONIA_SIN_REPRESENTACION',
    );
    expect(vista.simulacionNombreVacio.filas).toBe(1);
  });

  it('alternativa válida: representación provisional, métricas separadas y PAT-9 pendiente', () => {
    const vista = vistaDe(
      corrridaConAlternativas([{ ...LARGO, alternativa: 'FERNANDEZ GOMEZ M' }]),
    );

    expect(vista.estado).toBe('REQUIERE_DECISIONES');
    expect(vista.metricas).toMatchObject({
      asignados: 1,
      completos: 0,
      provisionales: 1,
      pendientes: 0,
    });
    expect(vista.metricas.importeRepresentado).toBe(0n);
    expect(vista.metricas.importeProvisional).toBe(vista.metricas.importeAsignado);
    expect(vista.metricas.importePendiente).toBe(0n);
    expect(vista.problemas.datosInvalidos).toEqual([]);
    expect(vista.problemas.decisionesDeEmpresa).toEqual([
      expect.objectContaining({ codigo: 'NOMBRE_PATAGONIA_ALTERNATIVO_PENDIENTE' }),
    ]);
    expect(vista.incidencias).toEqual([
      expect.objectContaining({ motivo: 'NOMBRE_PATAGONIA_ALTERNATIVO_PROVISIONAL' }),
    ]);
    expect(vista.permiteDescarga).toBe(false);
    expect(produccionPatagoniaHabilitada()).toBe(false);
    expect(produccionBnaHabilitada()).toBe(false);

    const salida = serializar(vista);
    expect(salida).not.toContain('Fernández');
    expect(salida).not.toContain('FERNANDEZ GOMEZ M');
  });

  it('alternativa con tildes, Ñ, minúsculas y espacios: se normaliza para validar', () => {
    const vista = vistaDe(
      corrridaConAlternativas([
        { apellido: 'Muñoz', nombre: 'María de los Ángeles', alternativa: '  muñoz   maría  ' },
      ]),
    );

    expect(vista.estado).toBe('REQUIERE_DECISIONES');
    expect(vista.metricas).toMatchObject({ completos: 0, provisionales: 1, pendientes: 0 });
  });

  it('alternativa inválida por longitud: corrección y representación pendiente, sin provisional', () => {
    const vista = vistaDe(
      corrridaConAlternativas([{ ...LARGO, alternativa: 'FERNANDEZ GOMEZ MARIA DE LOS ANGELES' }]),
    );

    expect(vista.estado).toBe('REQUIERE_CORRECCIONES');
    expect(vista.metricas).toMatchObject({
      completos: 0,
      provisionales: 0,
      pendientes: 1,
    });
    expect(vista.problemas.datosInvalidos).toEqual([
      expect.objectContaining({ codigo: 'NOMBRE_PATAGONIA_ALTERNATIVO_INVALIDO' }),
    ]);
    expect(vista.problemas.decisionesDeEmpresa).toEqual([
      expect.objectContaining({ codigo: 'NOMBRE_PATAGONIA_SIN_REPRESENTACION' }),
    ]);
    expect(vista.incidencias.map((incidencia) => incidencia.motivo)).toEqual([
      'NOMBRE_PATAGONIA_NO_REPRESENTABLE',
    ]);
  });

  it('alternativa con caracteres no admitidos o solo espacios: inválida, nunca provisional', () => {
    for (const alternativa of ['ANA-MARIA', '   ']) {
      const vista = vistaDe(corrridaConAlternativas([{ ...LARGO, alternativa }]));

      expect(vista.estado).toBe('REQUIERE_CORRECCIONES');
      expect(vista.metricas.provisionales).toBe(0);
      expect(vista.problemas.datosInvalidos[0]?.codigo).toBe(
        'NOMBRE_PATAGONIA_ALTERNATIVO_INVALIDO',
      );
    }
  });

  it('empleados distintos con nombres similares: la alternativa no se aplica a otro', () => {
    const vista = vistaDe(
      corrridaConAlternativas([
        { apellido: 'Pérez', nombre: 'María de los Ángeles', alternativa: 'PEREZ M A' },
        { apellido: 'Perez', nombre: 'María de los Ángeles', alternativa: null },
      ]),
    );

    expect(vista.metricas).toMatchObject({
      asignados: 2,
      completos: 0,
      provisionales: 1,
      pendientes: 1,
    });
    const provisional = vista.problemas.decisionesDeEmpresa.find(
      (decision) => decision.codigo === 'NOMBRE_PATAGONIA_ALTERNATIVO_PENDIENTE',
    );
    const sinRep = vista.problemas.decisionesDeEmpresa.find(
      (decision) => decision.codigo === 'NOMBRE_PATAGONIA_SIN_REPRESENTACION',
    );
    expect(provisional?.refs).toHaveLength(1);
    expect(sinRep?.refs).toHaveLength(1);
    expect(provisional?.refs[0]).not.toEqual(sinRep?.refs[0]);
  });

  it('alternativa cargada para un nombre que ya entra en 20: no se usa ni cambia el estado', () => {
    const vista = vistaDe(
      corrridaConAlternativas([{ apellido: 'Pérez', nombre: 'Ana', alternativa: 'PEREZ A' }]),
    );

    expect(vista.estado).toBe('DATOS_COMPLETOS');
    expect(vista.metricas).toMatchObject({ completos: 1, provisionales: 0, pendientes: 0 });
    expect(vista.problemas.decisionesDeEmpresa).toEqual([]);
  });

  it('la alternativa no rescata caracteres no admitidos en el nombre original', () => {
    const vista = vistaDe(
      corrridaConAlternativas([
        { apellido: "O'Connor", nombre: 'Ana', alternativa: 'OCONNOR ANA' },
      ]),
    );

    expect(vista.estado).toBe('REQUIERE_CORRECCIONES');
    expect(vista.metricas.provisionales).toBe(0);
    expect(vista.problemas.datosInvalidos[0]?.codigo).toBe('NOMBRE_PATAGONIA_INVALIDO');
  });
});

describe('vistaPreviaPatagonia · F14-C.1 simulación de nombre vacío (hipótesis)', () => {
  const LARGO = { apellido: 'Fernández Gómez', nombre: 'María de los Ángeles' } as const;
  const OTRO_LARGO = { apellido: 'Rodríguez Paredes', nombre: 'Juan Bautista' } as const;
  const TERCERO_LARGO = { apellido: 'Sosa Villalba', nombre: 'Ana María de los Ángeles' } as const;

  it('sin conciliación: simulación vacía y campo de 20 espacios', () => {
    const vista = vistaPreviaPatagonia({
      perfil: PERFIL,
      conciliacion: null,
      seleccionLiquidacionPatagonia: null,
      huellaFinnegans: HUELLA,
    });

    expect(vista.simulacionNombreVacio.filas).toBe(0);
    expect(vista.simulacionNombreVacio.refs).toEqual([]);
    expect(vista.simulacionNombreVacio.importe).toBe(0n);
    expect(vista.simulacionNombreVacio.campoVacio).toHaveLength(20);
    expect(vista.simulacionNombreVacio.campoVacio).toMatch(/^ +$/);
  });

  it('nombres de 9 y de exactamente 20 posiciones: no se simula nada', () => {
    const vista = vistaDe(
      corrridaConNombres([
        { apellido: 'Pérez', nombre: 'Ana' },
        { apellido: 'Fernández', nombre: 'María Luna' },
      ]),
    );

    expect(vista.estado).toBe('DATOS_COMPLETOS');
    expect(vista.metricas).toMatchObject({ completos: 2, provisionales: 0, pendientes: 0 });
    expect(vista.simulacionNombreVacio.filas).toBe(0);
  });

  it('nombre de más de 20: simula 1 fila con 20 espacios, sin cambiar estado ni métricas', () => {
    const armado = corrridaConNombres([LARGO]);
    const antes = JSON.stringify(armado.conciliacion, (_clave, valor: unknown) =>
      typeof valor === 'bigint' ? valor.toString() : valor,
    );
    const vista = vistaDe(armado);

    expect(vista.estado).toBe('REQUIERE_DECISIONES');
    expect(vista.metricas).toMatchObject({ completos: 0, provisionales: 0, pendientes: 1 });
    expect(vista.simulacionNombreVacio.filas).toBe(1);
    expect(vista.simulacionNombreVacio.refs).toHaveLength(1);
    expect(vista.simulacionNombreVacio.campoVacio).toBe(' '.repeat(20));
    expect(vista.simulacionNombreVacio.importe).toBe(vista.metricas.importeAsignado);
    expect(vista.simulacionNombreVacio.detalle).toContain('campo R2 35–54 vacío');
    expect(vista.simulacionNombreVacio.evidencia).toContain('PAT-9');
    expect(vista.simulacionNombreVacio.evidencia).toContain('PAT-RESP 2');
    expect(vista.permiteDescarga).toBe(false);
    expect(produccionPatagoniaHabilitada()).toBe(false);
    expect(produccionBnaHabilitada()).toBe(false);

    // La simulación no modifica la conciliación ni los datos originales de Finnegans.
    const despues = JSON.stringify(armado.conciliacion, (_clave, valor: unknown) =>
      typeof valor === 'bigint' ? valor.toString() : valor,
    );
    expect(despues).toBe(antes);
    expect(armado.conciliacion.filas[0]?.linea.apellido).toBe(LARGO.apellido);
    expect(armado.conciliacion.filas[0]?.linea.nombre).toBe(LARGO.nombre);
    expect(armado.conciliacion.filas[0]?.registro?.patNombreBancario).toBe('');

    const salida = serializar(vista);
    expect(salida).not.toContain('Fernández');
    expect(salida).not.toContain('FERNANDEZ GOMEZ');
    expect(salida).not.toContain(LARGO.nombre);
  });

  it('varios nombres largos: simula todos con refs distintas y suma el importe', () => {
    const vista = vistaDe(corrridaConNombres([LARGO, OTRO_LARGO, TERCERO_LARGO]));

    expect(vista.estado).toBe('REQUIERE_DECISIONES');
    expect(vista.metricas).toMatchObject({
      asignados: 3,
      completos: 0,
      pendientes: 3,
    });
    expect(vista.simulacionNombreVacio.filas).toBe(3);
    expect(vista.simulacionNombreVacio.refs).toHaveLength(3);
    expect(new Set(vista.simulacionNombreVacio.refs.map((ref) => ref.fila)).size).toBe(3);
    expect(vista.simulacionNombreVacio.importe).toBe(vista.metricas.importeAsignado);
  });

  it('alternativa válida: no se simula (la representación manual tiene prioridad)', () => {
    const vista = vistaDe(
      corrridaConAlternativas([{ ...LARGO, alternativa: 'FERNANDEZ GOMEZ M' }]),
    );

    expect(vista.metricas).toMatchObject({ completos: 0, provisionales: 1, pendientes: 0 });
    expect(vista.simulacionNombreVacio.filas).toBe(0);
    expect(vista.simulacionNombreVacio.importe).toBe(0n);
  });

  it('alternativa inválida: no se simula; primero hay que corregirla o vaciarla', () => {
    const vista = vistaDe(
      corrridaConAlternativas([{ ...LARGO, alternativa: 'FERNANDEZ GOMEZ MARIA DE LOS ANGELES' }]),
    );

    expect(vista.estado).toBe('REQUIERE_CORRECCIONES');
    expect(vista.simulacionNombreVacio.filas).toBe(0);
    expect(vista.problemas.datosInvalidos[0]?.codigo).toBe('NOMBRE_PATAGONIA_ALTERNATIVO_INVALIDO');
  });

  it('caracteres no admitidos o nombre vacío: son correcciones, no simulación', () => {
    const vista = vistaDe(
      corrridaConNombres([
        { apellido: "O'Connor", nombre: 'Ana' },
        { apellido: '', nombre: '' },
      ]),
    );

    expect(vista.estado).toBe('REQUIERE_CORRECCIONES');
    expect(vista.simulacionNombreVacio.filas).toBe(0);
  });

  it('mezcla: completos + largos simulados en la misma corrida', () => {
    const vista = vistaDe(
      corrridaConNombres([
        { apellido: 'Pérez', nombre: 'Ana' },
        { apellido: 'Fernández', nombre: 'María Luna' },
        LARGO,
      ]),
    );

    expect(vista.metricas).toMatchObject({ asignados: 3, completos: 2, pendientes: 1 });
    expect(vista.simulacionNombreVacio.filas).toBe(1);
    expect(vista.simulacionNombreVacio.importe).not.toBe(vista.metricas.importeAsignado);
  });
});

describe('vistaPreviaPatagonia · privacidad y no generación', () => {
  it('no incluye cuentas, documentos ni CUIL en la salida', () => {
    const armado = corrridaPatagonia();
    const vista = vistaDe(armado);
    const serializado = JSON.stringify(vista, (_clave, valor: unknown) =>
      typeof valor === 'bigint' ? valor.toString() : valor,
    );
    for (const fila of armado.conciliacion.filas) {
      expect(serializado).not.toContain(fila.linea.cuilTexto);
      const registro = fila.registro;
      if (registro === null) continue;
      if (registro.patagonia.numeroCuenta.estado === 'VALIDO') {
        expect(serializado).not.toContain(registro.patagonia.numeroCuenta.valor);
      }
      if (registro.patagonia.numeroDocumento.estado === 'VALIDO') {
        expect(serializado).not.toContain(registro.patagonia.numeroDocumento.valor);
      }
    }
    expect(vista).not.toHaveProperty('nombreArchivo');
    expect(vista).not.toHaveProperty('bytes');
    expect(vista).not.toHaveProperty('hash');
    expect(vista).not.toHaveProperty('descarga');
    expect(vista).not.toHaveProperty('contenido');
    expect(serializado).not.toContain('sha256');
  });
});
