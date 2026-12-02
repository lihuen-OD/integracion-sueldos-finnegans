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
import {
  CONFIGURACION_TECNICA_VISTA_PREVIA_PATAGONIA,
  vistaPreviaPatagonia,
  type ParametrosEnvioCapturadosPatagonia,
} from '../../../src/run/vistaPreviaPatagonia';
import { HIPOTESIS_FORMATO_FISICO_PROPUESTA_PATAGONIA } from '../../../src/run/formatoFisicoPatagonia';
import {
  parametrosEnvioPatagoniaIniciales,
  proponerFechaPresentacionPatagonia,
} from '../../../src/run/parametrosEnvioPatagonia';
import {
  POLITICA_PATAGONIA_PRODUCTIVA,
  produccionPatagoniaHabilitada,
} from '../../../src/banks/patagonia-b2';
import { pagosPatagoniaDesdeConciliacion } from '../../../src/run/generacionPatagonia';
import { produccionBnaHabilitada } from '../../../src/banks/bna';
import { createRandom } from '../../fixtures/synthetic/identities';
import { BANCO_NACION, BANCO_PATAGONIA } from '../../fixtures/synthetic/finnegansLike';
import { perfilV3Golden } from '../../fixtures/synthetic/goldenPatagonia';
import {
  filaFinnegans,
  personas,
  registroBna,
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

/** Una fila Patagonia con nombre largo y una fila Banco Nación que no debe tocarse. */
function corrridaMixtaConNombreLargo(): Armado {
  const random = createRandom(2026);
  const lista = personas(2, 2026);
  const primera = lista[0];
  const segunda = lista[1];
  if (primera === undefined || segunda === undefined) throw new Error('faltan personas');
  const filas = [
    filaFinnegans(primera, {
      Banco: BANCO_PATAGONIA,
      Apellido: 'Fernández Gómez',
      Nombre: 'María de los Ángeles',
    }),
    filaFinnegans(segunda, { Banco: BANCO_NACION }),
  ];
  const registros = [registroPatagonia(primera, random), registroBna(segunda, random)];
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
      abreviados: 0,
      pendientes: 0,
      importeTotal: null,
      importeAsignado: null,
      importeRepresentado: null,
      importeAbreviado: null,
      importePendiente: null,
    });
    expect(vista.nombres.filas).toEqual([]);
    expect(vista.nombresAlternativosNoUsados).toBe(0);
    expect(vista.permiteDescarga).toBe(false);
    expect(vista.evaluacionParametrosEnvio).toBeNull();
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
    expect(vista.evaluacionParametrosEnvio).toBeNull();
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

  it('D-108: más de 20 se abrevia automáticamente, sin bloquear ni pedir decisión', () => {
    const vista = vistaDe(
      corrridaConNombres([{ apellido: 'Fernández Gómez', nombre: 'María de los Ángeles' }]),
    );

    expect(vista.estado).toBe('DATOS_COMPLETOS');
    expect(vista.problemas.datosInvalidos).toEqual([]);
    expect(vista.problemas.decisionesDeEmpresa).toEqual([]);
    expect(vista.incidencias).toEqual([]);
    expect(vista.metricas).toMatchObject({
      asignados: 1,
      completos: 1,
      abreviados: 1,
      pendientes: 0,
    });
    expect(vista.metricas.importeAbreviado).toBe(vista.metricas.importeAsignado);
    expect(vista.metricas.importeRepresentado).toBe(vista.metricas.importeAsignado);
    expect(vista.metricas.importePendiente).toBe(0n);
    expect(vista.nombres.filas).toEqual([
      expect.objectContaining({
        original: 'Fernández Gómez María de los Ángeles',
        bancario: 'FERNANDEZ GOMEZ M A',
        abreviado: true,
        regla: 'NOMBRES_CON_INICIALES',
        posibleColision: false,
      }),
    ]);
    // Se muestra original y nombre del TXT, nunca CUIL, cuentas ni documentos.
    const salida = serializar(vista);
    expect(salida).toContain('FERNANDEZ GOMEZ M A');
    expect(salida).toContain('Fernández Gómez María de los Ángeles');
  });

  it('D-108: el caso que antes no tenía combinación segura ahora se representa con inicial', () => {
    const vista = vistaDe(
      corrridaConNombres([{ apellido: 'Constantinopla', nombre: 'Maximiliano' }]),
    );

    expect(vista.estado).toBe('DATOS_COMPLETOS');
    expect(vista.metricas).toMatchObject({ completos: 1, abreviados: 1, pendientes: 0 });
    expect(vista.nombres.filas[0]?.bancario).toBe('CONSTANTINOPLA M');
    expect(vista.incidencias).toEqual([]);
  });

  it('D-108: el nombre de la vista previa es exactamente el de la política que escribe el TXT', () => {
    const casos = [
      { apellido: 'Fernández Gómez', nombre: 'María de los Ángeles' },
      { apellido: 'Rodríguez Villanueva', nombre: 'Ana' },
      { apellido: 'Wolfeschlegelsteinhausen', nombre: 'Juan Carlos' },
      { apellido: 'Pérez', nombre: 'Ana' },
    ];
    const armado = corrridaConNombres(casos);
    const vista = vistaDe(armado);
    const pagos = pagosPatagoniaDesdeConciliacion(armado.conciliacion);
    const desdePolitica = pagos.map((pago) => {
      const nombre = POLITICA_PATAGONIA_PRODUCTIVA.nombre(pago);
      return nombre.estado === 'RESUELTO' ? nombre.valor.generado : null;
    });
    expect(vista.nombres.filas.map((fila) => fila.bancario)).toEqual(desdePolitica);
    expect(desdePolitica).toEqual([
      'FERNANDEZ GOMEZ M A',
      'RODRIGUEZ V ANA',
      'WOLFESCHLEGELSTEIN J',
      'PEREZ ANA',
    ]);
    expect(vista.metricas.abreviados).toBe(3);
    expect(vista.estado).toBe('DATOS_COMPLETOS');
  });

  it('D-108: posibles colisiones se señalan sin bloquear ni deduplicar', () => {
    const vista = vistaDe(
      corrridaConNombres([
        { apellido: 'Fernández Gómez', nombre: 'María de los Ángeles' },
        { apellido: 'Fernández Gómez', nombre: 'Marta Alicia' },
        { apellido: 'Pérez', nombre: 'Ana' },
        { apellido: 'Perez', nombre: 'Ana' },
      ]),
    );

    expect(vista.estado).toBe('DATOS_COMPLETOS');
    expect(vista.metricas).toMatchObject({ asignados: 4, completos: 4, abreviados: 2 });
    expect(vista.nombres.colisiones).toEqual([
      expect.objectContaining({ bancario: 'FERNANDEZ GOMEZ M A' }),
    ]);
    expect(vista.nombres.colisiones[0]?.refs).toHaveLength(2);
    // Dos nombres completos iguales en el origen no son una colisión creada por la abreviación.
    expect(vista.nombres.filas.map((fila) => fila.posibleColision)).toEqual([
      true,
      true,
      false,
      false,
    ]);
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

describe('vistaPreviaPatagonia · D-108 nombre alternativo del maestro (no participa del TXT)', () => {
  const LARGO = { apellido: 'Fernández Gómez', nombre: 'María de los Ángeles' } as const;

  it('alternativa válida cargada: el TXT usa la abreviación automática y se avisa que no se usa', () => {
    const vista = vistaDe(
      corrridaConAlternativas([{ ...LARGO, alternativa: 'FERNANDEZ GOMEZ M' }]),
    );

    expect(vista.estado).toBe('DATOS_COMPLETOS');
    expect(vista.nombres.filas[0]?.bancario).toBe('FERNANDEZ GOMEZ M A');
    expect(vista.nombresAlternativosNoUsados).toBe(1);
  });

  it('alternativa inválida: ya no bloquea porque no se usa', () => {
    const vista = vistaDe(corrridaConAlternativas([{ ...LARGO, alternativa: 'Pérez-Gómez' }]));

    expect(vista.estado).toBe('DATOS_COMPLETOS');
    expect(vista.problemas.datosInvalidos).toEqual([]);
    expect(vista.nombresAlternativosNoUsados).toBe(1);
  });

  it('la alternativa no rescata caracteres no admitidos en el nombre original', () => {
    const vista = vistaDe(
      corrridaConAlternativas([
        { apellido: "O'Connor", nombre: 'Ana', alternativa: 'OCONNOR ANA' },
      ]),
    );

    expect(vista.estado).toBe('REQUIERE_CORRECCIONES');
    expect(vista.problemas.datosInvalidos[0]?.codigo).toBe('NOMBRE_PATAGONIA_INVALIDO');
    expect(vista.nombres.filas).toEqual([]);
  });

  it('conserva CUIL, legajo, cuenta, importe y el alternativo: la abreviación no escribe datos', () => {
    const armado = corrridaConNombres([LARGO]);
    const antes = JSON.stringify(armado.conciliacion, (_clave, valor: unknown) =>
      typeof valor === 'bigint' ? valor.toString() : valor,
    );

    const vista = vistaDe(armado);

    expect(vista.nombres.filas[0]?.bancario).toBe('FERNANDEZ GOMEZ M A');
    expect(vista.nombres.filas[0]?.legajo).toBe(armado.conciliacion.filas[0]?.linea.legajo);
    expect(
      JSON.stringify(armado.conciliacion, (_clave, valor: unknown) =>
        typeof valor === 'bigint' ? valor.toString() : valor,
      ),
    ).toBe(antes);
    expect(armado.conciliacion.filas[0]?.registro?.patNombreBancario).toBe('');
  });

  it('Banco Nación no se modifica ni recibe nombres abreviados', () => {
    const armado = corrridaMixtaConNombreLargo();
    const bna = armado.conciliacion.filas[1];
    if (bna === undefined) throw new Error('falta la fila de Banco Nación');
    const antes = JSON.stringify(bna, (_clave, valor: unknown) =>
      typeof valor === 'bigint' ? valor.toString() : valor,
    );

    const vista = vistaDe(armado);

    expect(bna.linea.bancoFinnegans).toBe(BANCO_NACION);
    expect(vista.metricas.asignados).toBe(1);
    expect(vista.nombres.filas).toHaveLength(1);
    expect(vista.nombres.filas[0]?.ref.fila).toBe(armado.conciliacion.filas[0]?.linea.ref.fila);
    expect(
      JSON.stringify(bna, (_clave, valor: unknown) =>
        typeof valor === 'bigint' ? valor.toString() : valor,
      ),
    ).toBe(antes);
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

describe('vistaPreviaPatagonia · F14-D.2 parámetros de envío', () => {
  const VALIDOS: ParametrosEnvioCapturadosPatagonia = {
    fechaPresentacion: '20261130',
    fechaAcreditacion: '20261201',
    numeroEnvio: '01',
    concepto: 'HABERES',
  };
  const VACIOS: ParametrosEnvioCapturadosPatagonia = {
    fechaPresentacion: '',
    fechaAcreditacion: '',
    numeroEnvio: '',
    concepto: '',
  };

  function vistaCon(
    parametrosEnvio: ParametrosEnvioCapturadosPatagonia | null | undefined,
    armado: Armado = corrridaPatagonia(),
  ) {
    return vistaPreviaPatagonia({
      perfil: PERFIL,
      conciliacion: armado.conciliacion,
      seleccionLiquidacionPatagonia: armado.estado.seleccionLiquidacionPatagonia,
      huellaFinnegans: HUELLA,
      ...(parametrosEnvio === undefined ? {} : { parametrosEnvio }),
    });
  }

  function estados(vista: ReturnType<typeof vistaCon>) {
    return Object.fromEntries(
      (vista.evaluacionParametrosEnvio?.parametros ?? []).map((item) => [item.codigo, item.estado]),
    );
  }

  function parametro(vista: ReturnType<typeof vistaCon>, codigo: string) {
    const item = vista.evaluacionParametrosEnvio?.parametros.find((p) => p.codigo === codigo);
    if (item === undefined) throw new Error(`falta el parámetro ${codigo}`);
    return item;
  }

  it('sin parámetros (ausente o null): los cinco ítems siguen no evaluados, como en F14-A', () => {
    for (const vista of [vistaCon(undefined), vistaCon(null)]) {
      expect(vista.evaluacionParametrosEnvio).toBeNull();
      expect(vista.problemas.parametrosEnvioNoEvaluados.map((item) => item.codigo)).toEqual([
        'FECHA_PRESENTACION',
        'FECHA_ACREDITACION',
        'NUMERO_ENVIO',
        'CONCEPTO_R1',
        'PAT_14',
      ]);
      expect(vista.motivos).toContain('PARAMETROS_DE_ENVIO_NO_EVALUADOS');
      expect(vista.motivos).not.toContain('PARAMETROS_DE_ENVIO_EVALUADOS');
    }
  });

  it('parámetros ausentes: los cuatro FALTANTE, PAT-14 sigue no evaluado y el estado no cambia', () => {
    const vista = vistaCon(VACIOS);
    expect(estados(vista)).toEqual({
      FECHA_PRESENTACION: 'FALTANTE',
      FECHA_ACREDITACION: 'FALTANTE',
      NUMERO_ENVIO: 'FALTANTE',
      CONCEPTO_R1: 'FALTANTE',
    });
    expect(vista.evaluacionParametrosEnvio?.faltantes).toHaveLength(4);
    expect(vista.evaluacionParametrosEnvio?.todosValidosTecnicos).toBe(false);
    expect(vista.problemas.parametrosEnvioNoEvaluados.map((item) => item.codigo)).toEqual([
      'PAT_14',
    ]);
    expect(vista.motivos).toEqual(
      expect.arrayContaining(['PARAMETROS_DE_ENVIO_EVALUADOS', 'PARAMETROS_DE_ENVIO_INCOMPLETOS']),
    );
    expect(vista.motivos).not.toContain('PARAMETROS_DE_ENVIO_NO_EVALUADOS');
    expect(vista.estado).toBe('DATOS_COMPLETOS');
  });

  it('parámetros parciales: distingue faltantes, inválidos y válidos técnicos', () => {
    const vista = vistaCon({
      fechaPresentacion: '20261130',
      fechaAcreditacion: '',
      numeroEnvio: '99',
      concepto: 'HABERES',
    });
    expect(estados(vista)).toEqual({
      FECHA_PRESENTACION: 'VALIDO_TECNICO',
      FECHA_ACREDITACION: 'FALTANTE',
      NUMERO_ENVIO: 'INVALIDO',
      CONCEPTO_R1: 'VALIDO_TECNICO',
    });
    expect(vista.evaluacionParametrosEnvio?.faltantes).toEqual(['FECHA_ACREDITACION']);
    expect(vista.evaluacionParametrosEnvio?.invalidos).toEqual(['NUMERO_ENVIO']);
    expect(vista.evaluacionParametrosEnvio?.validosTecnicos).toEqual([
      'FECHA_PRESENTACION',
      'CONCEPTO_R1',
    ]);
    expect(vista.motivos).toContain('PARAMETROS_DE_ENVIO_INCOMPLETOS');
  });

  it('parámetros válidos: VALIDO_TECNICO sin aptitud, sin descarga y con homologación aparte', () => {
    const vista = vistaCon(VALIDOS);
    const evaluacion = vista.evaluacionParametrosEnvio;
    expect(evaluacion?.todosValidosTecnicos).toBe(true);
    expect(evaluacion?.faltantes).toEqual([]);
    expect(evaluacion?.invalidos).toEqual([]);
    expect(vista.motivos).toContain('PARAMETROS_DE_ENVIO_EVALUADOS');
    expect(vista.motivos).not.toContain('PARAMETROS_DE_ENVIO_INCOMPLETOS');
    expect(vista.motivos).toContain('HOMOLOGACION_PENDIENTE');
    // El estado máximo sigue siendo DATOS_COMPLETOS: nunca «apto» ni descargable.
    expect(vista.estado).toBe('DATOS_COMPLETOS');
    expect(vista.permiteDescarga).toBe(false);
    expect(evaluacion?.homologacionPendiente.map((item) => item.codigo)).toEqual([
      'PAT-5',
      'PAT-12',
      'PAT-14',
    ]);
    expect(vista.problemas.parametrosEnvioNoEvaluados.map((item) => item.codigo)).toEqual([
      'PAT_14',
    ]);
    expect(produccionPatagoniaHabilitada()).toBe(false);
    expect(produccionBnaHabilitada()).toBe(false);
  });

  it('PAT-5 y PAT-12 salen de la spec por parámetro; las fechas no tienen issue propio', () => {
    const vista = vistaCon(VALIDOS);
    expect(parametro(vista, 'NUMERO_ENVIO').homologacionPendiente).toEqual(['PAT-5']);
    expect(parametro(vista, 'CONCEPTO_R1').homologacionPendiente).toEqual(['PAT-12']);
    expect(parametro(vista, 'FECHA_PRESENTACION').homologacionPendiente).toEqual([]);
    expect(parametro(vista, 'FECHA_ACREDITACION').homologacionPendiente).toEqual([]);
  });

  it('PAT-14 sigue visible aunque los parámetros falten, sean inválidos o válidos', () => {
    for (const parametrosEnvio of [
      VACIOS,
      VALIDOS,
      { ...VALIDOS, numeroEnvio: '00', concepto: 'AÑO' },
    ]) {
      const vista = vistaCon(parametrosEnvio);
      expect(vista.problemas.parametrosEnvioNoEvaluados.map((item) => item.codigo)).toContain(
        'PAT_14',
      );
      expect(vista.evaluacionParametrosEnvio?.homologacionPendiente.map((i) => i.codigo)).toContain(
        'PAT-14',
      );
    }
  });

  it.each([
    ['20260230', 'INVALIDO'],
    ['20250229', 'INVALIDO'],
    ['20261131', 'INVALIDO'],
    ['20261301', 'INVALIDO'],
    ['2026-11-30', 'INVALIDO'],
    ['2026113', 'INVALIDO'],
    ['20240229', 'VALIDO_TECNICO'],
    ['20261231', 'VALIDO_TECNICO'],
  ] as const)('fecha %s → %s (presentación y acreditación)', (fecha, esperado) => {
    const vista = vistaCon({ ...VALIDOS, fechaPresentacion: fecha, fechaAcreditacion: fecha });
    expect(parametro(vista, 'FECHA_PRESENTACION').estado).toBe(esperado);
    expect(parametro(vista, 'FECHA_ACREDITACION').estado).toBe(esperado);
  });

  it('fecha inexistente: el detalle aclara que es un control de calendario, no una regla bancaria', () => {
    const vista = vistaCon({ ...VALIDOS, fechaAcreditacion: '20260230' });
    expect(parametro(vista, 'FECHA_ACREDITACION').detalle).toContain('no existe en el calendario');
    expect(parametro(vista, 'FECHA_ACREDITACION').advertencia).toContain('días hábiles');
  });

  it('fecha de presentación propuesta: se evalúa como cualquier otra, sin confirmación aparte', () => {
    const propuesta = proponerFechaPresentacionPatagonia(new Date('2026-11-30T12:00:00Z'));
    expect(propuesta).toBe('20261130');
    const vista = vistaCon({ ...VACIOS, fechaPresentacion: propuesta });
    expect(parametro(vista, 'FECHA_PRESENTACION').estado).toBe('VALIDO_TECNICO');

    // Estado inicial de la corrida: solo la fecha propuesta; el resto sin defaults.
    const inicial = vistaCon(parametrosEnvioPatagoniaIniciales());
    expect(estados(inicial)).toEqual({
      FECHA_PRESENTACION: 'VALIDO_TECNICO',
      FECHA_ACREDITACION: 'FALTANTE',
      NUMERO_ENVIO: 'FALTANTE',
      CONCEPTO_R1: 'FALTANTE',
    });
  });

  it('edición de fechas: el valor editado reemplaza a la propuesta y se reevalúa', () => {
    const armado = corrridaPatagonia();
    const base = { ...VALIDOS, fechaPresentacion: '20261130' };
    expect(parametro(vistaCon(base, armado), 'FECHA_PRESENTACION').estado).toBe('VALIDO_TECNICO');
    const editada = { ...base, fechaPresentacion: '20261131' };
    expect(parametro(vistaCon(editada, armado), 'FECHA_PRESENTACION').estado).toBe('INVALIDO');
    const corregida = { ...base, fechaPresentacion: '20261201' };
    expect(parametro(vistaCon(corregida, armado), 'FECHA_PRESENTACION').estado).toBe(
      'VALIDO_TECNICO',
    );
  });

  it.each([
    ['00', 'INVALIDO'],
    ['01', 'VALIDO_TECNICO'],
    ['97', 'VALIDO_TECNICO'],
    ['98', 'INVALIDO'],
    ['99', 'INVALIDO'],
    ['1', 'INVALIDO'],
    ['A1', 'INVALIDO'],
  ] as const)('número de envío %s → %s (rango técnico 01–97, PAT-5)', (numero, esperado) => {
    const item = parametro(vistaCon({ ...VALIDOS, numeroEnvio: numero }), 'NUMERO_ENVIO');
    expect(item.estado).toBe(esperado);
    expect(item.homologacionPendiente).toEqual(['PAT-5']);
    expect(item.advertencia).toContain('plataforma del banco');
  });

  it.each([
    ['', 'FALTANTE'],
    ['HABERES', 'VALIDO_TECNICO'],
    ['HAB0500', 'VALIDO_TECNICO'],
    ['HABERES 11', 'VALIDO_TECNICO'],
    // F14-D.3 (PC-12 parcial): signos, minúsculas y espacios mal ubicados son inválidos.
    ['SUELDO/11.', 'INVALIDO'],
    ['HAB.05/00', 'INVALIDO'],
    ['haberes', 'INVALIDO'],
    ['HAB  05', 'INVALIDO'],
    ['   ', 'INVALIDO'],
    ['AÑO 2026', 'INVALIDO'],
    ['HABERES°', 'INVALIDO'],
    ['HABERES 2026', 'INVALIDO'],
  ] as const)('concepto R1 «%s» → %s (PAT-12 pendiente)', (concepto, esperado) => {
    const item = parametro(vistaCon({ ...VALIDOS, concepto }), 'CONCEPTO_R1');
    expect(item.estado).toBe(esperado);
    expect(item.homologacionPendiente).toEqual(['PAT-12']);
    expect(item.advertencia).toContain('R2');
  });

  it.each([
    ['HAB.05/00', 'letras mayúsculas A–Z'],
    ['haberes', 'letras mayúsculas A–Z'],
    [' HAB', 'sin espacios al inicio'],
    ['HAB  05', 'ni consecutivos'],
    ['   ', 'ni contener solo espacios'],
  ] as const)('concepto R1 %j: la vista previa informa el error correcto', (concepto, texto) => {
    const vista = vistaCon({ ...VALIDOS, concepto });
    const item = parametro(vista, 'CONCEPTO_R1');
    expect(item.detalle).toContain(texto);
    expect(vista.evaluacionParametrosEnvio?.invalidos).toEqual(['CONCEPTO_R1']);
    expect(vista.evaluacionParametrosEnvio?.homologacionPendiente.map((i) => i.codigo)).toContain(
      'PAT-12',
    );
  });

  it('concepto demasiado largo: detalle de longitud del R1', () => {
    const item = parametro(vistaCon({ ...VALIDOS, concepto: 'HABERES 2026' }), 'CONCEPTO_R1');
    expect(item.detalle).toContain('10 posiciones');
  });

  it('cambios durante la sesión: misma conciliación, evaluación nueva y conciliación intacta', () => {
    const armado = corrridaPatagonia();
    const antes = serializar(vistaCon(null, armado));
    const conciliacionAntes = JSON.stringify(armado.conciliacion, (_clave, valor: unknown) =>
      typeof valor === 'bigint' ? valor.toString() : valor,
    );

    const primera = vistaCon(VACIOS, armado);
    const segunda = vistaCon(VALIDOS, armado);
    const tercera = vistaCon({ ...VALIDOS, numeroEnvio: '98' }, armado);

    expect(primera.evaluacionParametrosEnvio?.faltantes).toHaveLength(4);
    expect(segunda.evaluacionParametrosEnvio?.todosValidosTecnicos).toBe(true);
    expect(tercera.evaluacionParametrosEnvio?.invalidos).toEqual(['NUMERO_ENVIO']);
    expect(
      JSON.stringify(armado.conciliacion, (_clave, valor: unknown) =>
        typeof valor === 'bigint' ? valor.toString() : valor,
      ),
    ).toBe(conciliacionAntes);
    // Lo que no son parámetros queda idéntico a la vista sin parámetros.
    const sinParametros = JSON.parse(antes) as Record<string, unknown>;
    for (const vista of [primera, segunda, tercera]) {
      const actual = JSON.parse(serializar(vista)) as Record<string, unknown>;
      for (const clave of [
        'estado',
        'metricas',
        'propuestasNombre',
        'simulacionNombreVacio',
        'incidencias',
        'camposACorregir',
        'pendientesBancarios',
        'cobertura',
        'readiness',
        'aptitud',
      ]) {
        expect(actual[clave]).toEqual(sinParametros[clave]);
      }
    }
  });

  it('nombres abreviados (D-108): no cambian con los parámetros', () => {
    const armado = corrridaConNombres([
      { apellido: 'Fernández Gómez', nombre: 'María de los Ángeles' },
    ]);
    const sin = vistaCon(null, armado);
    const con = vistaCon(VALIDOS, armado);
    expect(con.nombres).toEqual(sin.nombres);
    expect(con.nombres.filas[0]?.bancario).toBe('FERNANDEZ GOMEZ M A');
    expect(con.metricas).toEqual(sin.metricas);
    expect(con.metricas.abreviados).toBe(1);
    expect(con.pendientesBancarios).toEqual(sin.pendientesBancarios);
  });

  it('sin conciliación vigente: los parámetros se evalúan igual y no habilitan nada', () => {
    const vista = vistaPreviaPatagonia({
      perfil: PERFIL,
      conciliacion: null,
      seleccionLiquidacionPatagonia: null,
      huellaFinnegans: HUELLA,
      parametrosEnvio: VALIDOS,
    });
    expect(vista.estado).toBe('SIN_CONCILIACION');
    expect(vista.evaluacionParametrosEnvio?.todosValidosTecnicos).toBe(true);
    expect(vista.problemas.parametrosEnvioNoEvaluados.map((item) => item.codigo)).toEqual([
      'PAT_14',
    ]);
    expect(vista.permiteDescarga).toBe(false);
  });
});

describe('vistaPreviaPatagonia · F14-D.4 formato físico (simulación PAT-14)', () => {
  it('la configuración interna usa CRLF con CRLF final, coherente con la hipótesis propuesta', () => {
    expect(CONFIGURACION_TECNICA_VISTA_PREVIA_PATAGONIA.lineSeparator).toBe('\r\n');
    expect(CONFIGURACION_TECNICA_VISTA_PREVIA_PATAGONIA.trailingSeparator).toBe(true);
    const vista = vistaDe(corrridaPatagonia());
    expect(vista.formatoFisico.hipotesis).toEqual(HIPOTESIS_FORMATO_FISICO_PROPUESTA_PATAGONIA);
  });

  it('sin conciliación: no calculable y PAT-14 sigue no evaluado', () => {
    const vista = vistaPreviaPatagonia({
      perfil: PERFIL,
      conciliacion: null,
      seleccionLiquidacionPatagonia: null,
      huellaFinnegans: HUELLA,
    });
    expect(vista.formatoFisico).toMatchObject({
      estado: 'NO_CALCULABLE',
      motivo: 'SIN_CONCILIACION',
      pendienteHomologacion: true,
    });
    expect(vista.problemas.parametrosEnvioNoEvaluados.map((item) => item.codigo)).toContain(
      'PAT_14',
    );
  });

  it('dos pagos en un lote: R0 1, R1 1, R2 2, 4 registros y 808 bytes hipotéticos', () => {
    const vista = vistaDe(corrridaPatagonia());
    expect(vista.formatoFisico).toMatchObject({
      estado: 'CALCULADO',
      longitudRegistro: 200,
      registros: { r0: 1, r1: 1, r2: 2, total: 4 },
      bytesHipoteticos: 4 * 200 + 4 * 2,
      pendienteHomologacion: true,
    });
    // La simulación no cambia el estado ni habilita descargas, y no expone bytes.
    expect(vista.estado).toBe('DATOS_COMPLETOS');
    expect(vista.permiteDescarga).toBe(false);
    expect(vista.formatoFisico).not.toHaveProperty('bytes');
    expect(vista.problemas.parametrosEnvioNoEvaluados.map((item) => item.codigo)).toContain(
      'PAT_14',
    );
    expect(vista.pendientesBancarios.map((item) => item.codigo)).toContain('PAT-14');
  });

  it('una fila asignada no convertible: no calculable, sin estimar un archivo parcial', () => {
    const vista = vistaDe(corrridaPatagonia([{ PAT_CODIGO_DEPENDENCIA: null }, undefined]));
    expect(vista.formatoFisico).toMatchObject({
      estado: 'NO_CALCULABLE',
      motivo: 'PAGOS_PENDIENTES',
    });
    expect(vista.formatoFisico).not.toHaveProperty('bytesHipoteticos');
  });

  it('corrida mixta: solo cuenta las filas Patagonia y no toca Banco Nación', () => {
    const armado = corrridaMixtaConNombreLargo();
    const bna = armado.conciliacion.filas[1];
    const antes = JSON.stringify(bna, (_clave, valor: unknown) =>
      typeof valor === 'bigint' ? valor.toString() : valor,
    );
    const vista = vistaDe(armado);
    expect(vista.formatoFisico).toMatchObject({
      estado: 'CALCULADO',
      registros: { r0: 1, r1: 1, r2: 1, total: 3 },
      bytesHipoteticos: 606,
    });
    expect(
      JSON.stringify(bna, (_clave, valor: unknown) =>
        typeof valor === 'bigint' ? valor.toString() : valor,
      ),
    ).toBe(antes);
  });

  it('conserva conciliación, nombres abreviados e importes', () => {
    const armado = corrridaConNombres([
      { apellido: 'Fernández Gómez', nombre: 'María de los Ángeles' },
    ]);
    const conciliacionAntes = JSON.stringify(armado.conciliacion, (_clave, valor: unknown) =>
      typeof valor === 'bigint' ? valor.toString() : valor,
    );
    const vista = vistaDe(armado);
    expect(vista.formatoFisico).toMatchObject({ estado: 'CALCULADO', bytesHipoteticos: 606 });
    expect(vista.nombres.filas[0]?.bancario).toBe('FERNANDEZ GOMEZ M A');
    expect(vista.metricas.importeAsignado).toBe(armado.conciliacion.filas[0]?.linea.neto);
    expect(
      JSON.stringify(armado.conciliacion, (_clave, valor: unknown) =>
        typeof valor === 'bigint' ? valor.toString() : valor,
      ),
    ).toBe(conciliacionAntes);
    expect(produccionPatagoniaHabilitada()).toBe(false);
    expect(produccionBnaHabilitada()).toBe(false);
  });
});
