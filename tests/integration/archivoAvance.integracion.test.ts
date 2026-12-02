// F16-D (D-107): archivo de avance. Integración sobre lecturas reales de XLSX sintéticos:
// guardar → validar → recuperar sobre los mismos Excel; ausencia de datos personales en el
// archivo; rechazo de archivos dañados, de otra versión o de otra liquidación; corrida con
// trabajo; maestro con cambios (original vs. «maestro con mis cambios»); decisiones que ya no
// corresponden. Datos 100 % sintéticos (D-042).
import { describe, expect, it } from 'vitest';
import { scanText } from '../../scripts/lib/sensitive.ts';
import { calcularHuella } from '../../src/import/huella';
import { parseFinnegans } from '../../src/import/finnegans/parseFinnegans';
import { generarMaestroEditado } from '../../src/import/master/maestroRevisionXlsx';
import { parseMaestro } from '../../src/import/master/parseMaestro';
import { readWorkbook } from '../../src/import/xlsx';
import {
  decisionAsignarDestino,
  decisionConfirmarRevision,
  type ResultadoConciliacion,
} from '../../src/reconciliation';
import {
  crearArchivoAvance,
  leerArchivoAvance,
  planificarRecuperacion,
  serializarAvance,
  type ArchivoAvance,
} from '../../src/run/archivoSesion';
import { conciliarCorrida } from '../../src/run/conciliacionCorrida';
import {
  conDecision,
  conFinnegans,
  conMaestro,
  nuevaCorrida,
  type EstadoCorrida,
} from '../../src/run/corrida';
import { editarMaestro } from '../../src/run/edicionMaestro';
import { aplicarSeleccionesIdentificadorHaberesBnaCorrida } from '../../src/run/seleccionIdentificadorHaberesBna';
import {
  filaFinnegans,
  finnegansXlsx,
  maestroXlsx,
  personas,
  registroBna,
  type PersonaSintetica,
} from '../fixtures/synthetic/escenarios.ts';
import { createRandom, syntheticCbu, syntheticCuenta } from '../fixtures/synthetic/identities.ts';

const NACION = 'BANCO DE LA NACION ARGENTINA';
const DESCRIPCION = 'JULIO Agrario';
const AHORA = '2026-12-01T10:00:00.000Z';

function definido<T>(valor: T | undefined): T {
  if (valor === undefined) throw new Error('valor esperado');
  return valor;
}

interface Escenario {
  readonly gente: readonly PersonaSintetica[];
  readonly finnegans: Uint8Array;
  readonly maestro: Uint8Array;
  readonly maestroSinDiferencia: Uint8Array;
}

/**
 * Tres empleados: `a` con legajo distinto entre Finnegans (`007`) y maestro (`7`) → requiere
 * confirmar; `b` sin banco en Finnegans → requiere asignar destino; `c` normal.
 */
function escenario(semilla = 1601): Escenario {
  const [a, b, c] = personas(3, semilla);
  if (a === undefined || b === undefined || c === undefined) throw new Error('personas');
  const random = () => createRandom(semilla);
  const registros = (legajoA: string) => {
    const r = random();
    return [registroBna({ ...a, legajo: legajoA }, r), registroBna(b, r), registroBna(c, r)];
  };
  return {
    gente: [a, b, c],
    finnegans: finnegansXlsx([
      filaFinnegans({ ...a, legajo: '007' }, { Banco: NACION, Descripcion: DESCRIPCION }),
      filaFinnegans(b, { Banco: null, Descripcion: DESCRIPCION }),
      filaFinnegans(c, { Banco: NACION, Descripcion: DESCRIPCION }),
    ]),
    maestro: maestroXlsx(registros('7')),
    maestroSinDiferencia: maestroXlsx(registros('007')),
  };
}

async function corrida(finnegans: Uint8Array, maestro: Uint8Array): Promise<EstadoCorrida> {
  const [libroF, libroM] = await Promise.all([readWorkbook(finnegans), readWorkbook(maestro)]);
  if (!libroF.ok || !libroM.ok) throw new Error('fixtures ilegibles');
  return conMaestro(
    conFinnegans(nuevaCorrida(), parseFinnegans(libroF.value), await calcularHuella(finnegans)),
    parseMaestro(libroM.value),
    await calcularHuella(maestro),
  );
}

async function conciliado(estado: EstadoCorrida): Promise<ResultadoConciliacion> {
  const r = await conciliarCorrida(estado);
  if (!r.ok) throw new Error('conciliación esperada');
  return r.value;
}

/** Decide como el operador: asigna Nación a `b`, confirma el legajo de `a`, aplica tipos. */
async function trabajar(estado: EstadoCorrida): Promise<EstadoCorrida> {
  let actual = estado;
  const r1 = await conciliado(actual);
  const vacio = r1.incidencias.find((i) => i.resoluble?.por === 'ASIGNAR_DESTINO');
  const legajo = r1.incidencias.find((i) => i.resoluble?.por === 'CONFIRMAR_REVISION');
  if (vacio === undefined || legajo === undefined) throw new Error('incidencias esperadas');
  actual = conDecision(
    actual,
    decisionAsignarDestino(vacio, 'BNA_GT_HABERES', { id: 'd-1', momento: AHORA }),
  );
  actual = conDecision(actual, decisionConfirmarRevision(legajo, { id: 'd-2', momento: AHORA }));
  const aplicada = aplicarSeleccionesIdentificadorHaberesBnaCorrida(actual, [
    {
      huellaFinnegans: actual.huellaFinnegans,
      descripcionOriginal: DESCRIPCION,
      destino: 'BNA_GT_HABERES',
      codigoIdentificadorHaberes: '0003',
    },
  ]);
  if (!aplicada.ok) throw new Error('selección esperada');
  return aplicada.value.estado;
}

async function guardar(estado: EstadoCorrida): Promise<{ archivo: ArchivoAvance; texto: string }> {
  const r = await crearArchivoAvance(estado, await conciliado(estado), '2026-12-01 10:00');
  if (!r.ok) throw new Error(`avance esperado: ${r.error}`);
  return { archivo: r.value, texto: serializarAvance(r.value) };
}

describe('F16-D · guardar y recuperar el avance', () => {
  it('recupera tipos de haberes y decisiones sobre los mismos Excel, verificados por el motor', async () => {
    const esc = escenario();
    const trabajado = await trabajar(await corrida(esc.finnegans, esc.maestro));
    const resultadoOriginal = await conciliado(trabajado);
    expect(resultadoOriginal.decisiones.aplicadas).toHaveLength(2);
    const { texto } = await guardar(trabajado);

    const leido = await leerArchivoAvance(texto);
    expect(leido.ok).toBe(true);
    if (!leido.ok) return;
    const plan = await planificarRecuperacion(
      await corrida(esc.finnegans, esc.maestro),
      leido.value,
      AHORA,
    );
    expect(plan.ok).toBe(true);
    if (!plan.ok) return;
    expect(plan.value.recuperado).toEqual({
      decisiones: 2,
      asignaciones: { BNA_GT_HABERES: 1, PATAGONIA_B2: 0 },
      confirmaciones: 1,
      seleccionesBna: 1,
      seleccionesPatagonia: 0,
    });
    expect(plan.value.maestroCoincide).toBe(true);
    expect(plan.value.noRecuperado.decisionesSinIncidencia).toBe(0);
    expect(plan.value.noRecuperado.decisionesMaestroDistinto).toBe(0);

    // El resultado recuperado es equivalente al original: mismas incidencias y readiness.
    const recuperado = await conciliado(plan.value.estado);
    expect(recuperado.decisiones.aplicadas).toHaveLength(2);
    expect(recuperado.decisiones.noAplicadas).toHaveLength(0);
    expect(recuperado.incidencias.map((i) => [i.id, i.resolucion !== undefined])).toEqual(
      resultadoOriginal.incidencias.map((i) => [i.id, i.resolucion !== undefined]),
    );
    expect(recuperado.global).toEqual(resultadoOriginal.global);
    expect(plan.value.estado.seleccionIdentificadorHaberesBna?.seleccionesValidadas).toEqual(
      trabajado.seleccionIdentificadorHaberesBna?.seleccionesValidadas,
    );
  });

  it('el archivo no contiene datos personales, bancarios, importes, textos ni ubicaciones', async () => {
    const esc = escenario(1602);
    const trabajado = await trabajar(await corrida(esc.finnegans, esc.maestro));
    const { texto } = await guardar(trabajado);
    expect(scanText('avance.json', texto)).toEqual([]);
    const prohibidos = [
      ...esc.gente.flatMap((p) => [p.cuil, p.apellido, p.nombre]),
      ...(trabajado.maestroRevision?.registros ?? []).flatMap((r) =>
        r.cbu.estado === 'VACIO' ? [] : [r.cbu.texto],
      ),
      DESCRIPCION,
      'Agrario',
      '420000',
      '.xlsx',
      'Empleados',
      'Hoja',
    ];
    for (const valor of prohibidos) {
      expect(texto.includes(valor), `no debe contener «${valor.slice(0, 3)}…»`).toBe(false);
    }
    // Solo claves y valores previstos: huellas base64url, códigos, enums, números y la fecha.
    expect(Object.keys(JSON.parse(texto) as object).sort()).toEqual(
      [
        'control',
        'decisiones',
        'finnegans',
        'formato',
        'guardado',
        'maestro',
        'selecciones',
        'version',
      ].sort(),
    );
  });

  it('rechaza archivos que no son avance, de otra versión, dañados o editados', async () => {
    const esc = escenario(1603);
    const { archivo, texto } = await guardar(
      await trabajar(await corrida(esc.finnegans, esc.maestro)),
    );
    const editar = (cambio: (datos: Record<string, unknown>) => void) => {
      const datos = JSON.parse(texto) as Record<string, unknown>;
      cambio(datos);
      return JSON.stringify(datos);
    };
    expect(await leerArchivoAvance('no es json')).toEqual({ ok: false, error: 'NO_ES_AVANCE' });
    expect(await leerArchivoAvance('{"formato":"OTRO"}')).toEqual({
      ok: false,
      error: 'NO_ES_AVANCE',
    });
    expect(await leerArchivoAvance(' '.repeat(1024 * 1024 + 1))).toEqual({
      ok: false,
      error: 'NO_ES_AVANCE',
    });
    expect(
      await leerArchivoAvance(
        editar((d) => {
          d['version'] = 2;
        }),
      ),
    ).toEqual({ ok: false, error: 'VERSION_INCOMPATIBLE' });
    const danados = [
      editar((d) => {
        const lista = (d['selecciones'] as Record<string, { codigo: string }[] | undefined>)[
          'BNA_GT_HABERES'
        ];
        definido(definido(lista)[0]).codigo = '0000';
      }),
      editar((d) => {
        d['extra'] = 1;
      }),
      editar((d) => {
        (d['maestro'] as Record<string, unknown>)['cambios'] = 3;
      }),
      editar((d) => {
        definido((d['decisiones'] as Record<string, unknown>[])[0])['cuil'] = 'x';
      }),
      editar((d) => {
        (d['decisiones'] as Record<string, unknown>[]).push(
          definido((d['decisiones'] as Record<string, unknown>[])[0]),
        );
      }),
      editar((d) => {
        d['control'] = archivo.finnegans.huella;
      }),
    ];
    for (const danado of danados) {
      expect(await leerArchivoAvance(danado)).toEqual({ ok: false, error: 'DANADO' });
    }
  });

  it('rechaza el avance sobre otra liquidación y sobre una corrida con trabajo', async () => {
    const esc = escenario(1604);
    const otro = escenario(1605);
    const trabajado = await trabajar(await corrida(esc.finnegans, esc.maestro));
    const { archivo } = await guardar(trabajado);
    expect(
      await planificarRecuperacion(await corrida(otro.finnegans, esc.maestro), archivo, AHORA),
    ).toEqual({ ok: false, error: 'OTRA_LIQUIDACION' });
    expect(await planificarRecuperacion(trabajado, archivo, AHORA)).toEqual({
      ok: false,
      error: 'CORRIDA_CON_TRABAJO',
    });
    expect(await planificarRecuperacion(nuevaCorrida(), archivo, AHORA)).toEqual({
      ok: false,
      error: 'ARCHIVOS_FALTANTES',
    });
  });

  it('sin resultado vigente no guarda decisiones (no se guardan decisiones no verificadas)', async () => {
    const esc = escenario(1606);
    const trabajado = await trabajar(await corrida(esc.finnegans, esc.maestro));
    expect(await crearArchivoAvance(trabajado, null, '2026-12-01 10:00')).toEqual({
      ok: false,
      error: 'RESULTADO_NO_VIGENTE',
    });
  });

  it('maestro con cambios: el original no los trae y no restaura lo que depende de él; el exportado sí', async () => {
    const esc = escenario(1607);
    const base = await corrida(esc.finnegans, esc.maestro);
    const registroC = base.maestroRevision?.registros[2];
    if (registroC === undefined) throw new Error('registro esperado');
    const editado = editarMaestro(
      base,
      registroC,
      'CBU',
      syntheticCbu('011', '0009', syntheticCuenta(createRandom(1607))),
    );
    if (!editado.ok) throw new Error('edición esperada');
    // Decisiones tomadas DESPUÉS de editar (observan la revisión 1).
    const trabajado = await trabajar(editado.value.estado);
    const { archivo } = await guardar(trabajado);
    expect(archivo.maestro.cambios).toBe(1);

    // Con el maestro ORIGINAL: no coincide; la confirmación de legajo no se recupera.
    const conOriginal = await planificarRecuperacion(
      await corrida(esc.finnegans, esc.maestro),
      archivo,
      AHORA,
    );
    expect(conOriginal.ok).toBe(true);
    if (!conOriginal.ok) return;
    expect(conOriginal.value.maestroCoincide).toBe(false);
    expect(conOriginal.value.recuperado.decisiones).toBe(1);
    expect(conOriginal.value.noRecuperado.decisionesMaestroDistinto).toBe(1);

    // Con el «maestro con mis cambios» exportado: coincide y se recupera todo.
    if (trabajado.maestroRevision === null) throw new Error('revisión esperada');
    const exportado = await generarMaestroEditado(trabajado.maestroRevision, '2026-12-01');
    const conExportado = await planificarRecuperacion(
      await corrida(esc.finnegans, exportado),
      archivo,
      AHORA,
    );
    expect(conExportado.ok).toBe(true);
    if (!conExportado.ok) return;
    expect(conExportado.value.maestroCoincide).toBe(true);
    expect(conExportado.value.recuperado.decisiones).toBe(2);
    const recuperado = await conciliado(conExportado.value.estado);
    expect(recuperado.decisiones.aplicadas).toHaveLength(2);
  });

  it('una decisión cuya incidencia ya no existe no se recupera y se informa', async () => {
    const esc = escenario(1608);
    const { archivo } = await guardar(await trabajar(await corrida(esc.finnegans, esc.maestro)));
    // Mismo Finnegans; un maestro en el que el legajo ya coincide: no hay nada que confirmar.
    const plan = await planificarRecuperacion(
      await corrida(esc.finnegans, esc.maestroSinDiferencia),
      archivo,
      AHORA,
    );
    expect(plan.ok).toBe(true);
    if (!plan.ok) return;
    expect(plan.value.maestroCoincide).toBe(false);
    expect(plan.value.recuperado.decisiones).toBe(1);
    expect(plan.value.noRecuperado.decisionesSinIncidencia).toBe(1);
    const recuperado = await conciliado(plan.value.estado);
    expect(recuperado.decisiones.noAplicadas).toHaveLength(0);
  });
});
