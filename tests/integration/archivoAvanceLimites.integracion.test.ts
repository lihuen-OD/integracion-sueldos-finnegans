// F16-D · hallazgo R3 MEDIUM (02-12-2026): todo avance que la app entrega debe poder volver a
// importarse. Exportación e importación comparten límites (bytes y cantidades); lo que los
// excede no se descarga y se explica. Los resultados de conciliación con miles de decisiones se
// fabrican (datos sintéticos: ids y refs inventados, sin CUIL/CBU); la corrida base es real.
import { describe, expect, it } from 'vitest';
import { calcularHuella } from '../../src/import/huella';
import { parseFinnegans } from '../../src/import/finnegans/parseFinnegans';
import { parseMaestro } from '../../src/import/master/parseMaestro';
import { readWorkbook } from '../../src/import/xlsx';
import type { DecisionOperador, ResultadoConciliacion } from '../../src/reconciliation';
import {
  crearArchivoAvance,
  leerArchivoAvance,
  prepararArchivoAvance,
  serializarAvance,
  MAXIMO_DECISIONES_AVANCE,
  MAXIMO_SELECCIONES_AVANCE,
  TAMANO_MAXIMO_AVANCE,
} from '../../src/run/archivoSesion';
import { conFinnegans, conMaestro, nuevaCorrida, type EstadoCorrida } from '../../src/run/corrida';
import type { SnapshotSeleccionIdentificadorHaberesBna } from '../../src/run/seleccionIdentificadorHaberesBna';
import type { SnapshotSeleccionLiquidacionPatagonia } from '../../src/run/seleccionLiquidacionPatagonia';
import {
  filaFinnegans,
  finnegansXlsx,
  maestroXlsx,
  personas,
  registroBna,
} from '../fixtures/synthetic/escenarios.ts';
import { createRandom } from '../fixtures/synthetic/identities.ts';

const GUARDADO = '2026-12-02 10:00';

async function corridaBase(): Promise<EstadoCorrida> {
  const [una] = personas(1, 1801);
  if (una === undefined) throw new Error('persona esperada');
  const finnegans = finnegansXlsx([filaFinnegans(una)]);
  const maestro = maestroXlsx([registroBna(una, createRandom(1801))]);
  const [f, m] = await Promise.all([readWorkbook(finnegans), readWorkbook(maestro)]);
  if (!f.ok || !m.ok) throw new Error('fixtures ilegibles');
  return conMaestro(
    conFinnegans(nuevaCorrida(), parseFinnegans(f.value), await calcularHuella(finnegans)),
    parseMaestro(m.value),
    await calcularHuella(maestro),
  );
}

/** Decisiones sintéticas aplicadas: asignaciones de banco (el caso de mayor tamaño). */
function asignaciones(cantidad: number): readonly DecisionOperador[] {
  return Array.from({ length: cantidad }, (_, i) => ({
    id: `d-${String(i + 1)}`,
    incidenciaId: `BANCO_VACIO|FILA|FINNEGANS:Hoja sintética:${String(i + 2)}|`,
    refs: [{ archivo: 'FINNEGANS' as const, hoja: 'Hoja sintética', fila: i + 2 }],
    observado: { cuilTexto: '', valores: {}, huellas: {} },
    momento: '2026-12-02T10:00:00.000Z',
    tipo: 'ASIGNAR_DESTINO' as const,
    destino: 'PATAGONIA_B2' as const,
  }));
}

function resultadoCon(decisiones: readonly DecisionOperador[]): ResultadoConciliacion {
  return {
    decisiones: { aplicadas: decisiones, noAplicadas: [] },
  } as unknown as ResultadoConciliacion;
}

/** Corrida con `n` tipos de haberes aplicados por banco (descripciones sintéticas). */
function conSelecciones(estado: EstadoCorrida, n: number): EstadoCorrida {
  const huellaFinnegans = estado.huellaFinnegans ?? '';
  const bna = {
    huellaFinnegans,
    seleccionesValidadas: Array.from({ length: n }, (_, i) => ({
      descripcionOriginal: `DESCRIPCION SINTETICA ${String(i)}`,
      codigoIdentificadorHaberes: '0003',
    })),
    cantidadesAfectadas: [],
    pendientes: [],
  } as unknown as SnapshotSeleccionIdentificadorHaberesBna;
  const patagonia = {
    huellaFinnegans,
    seleccionesValidadas: Array.from({ length: n }, (_, i) => ({
      descripcionOriginal: `DESCRIPCION SINTETICA ${String(i)}`,
      codigoTipoLiquidacion: '001',
    })),
    cantidadesAfectadas: [],
    pendientes: [],
  } as unknown as SnapshotSeleccionLiquidacionPatagonia;
  return {
    ...estado,
    seleccionIdentificadorHaberesBna: bna,
    seleccionLiquidacionPatagonia: patagonia,
  };
}

describe('R3 MEDIUM · todo avance exportado puede importarse', () => {
  it('10.000 asignaciones: el archivo entregado vuelve a importarse (ida y vuelta)', async () => {
    const estado = await corridaBase();
    const creado = await crearArchivoAvance(estado, resultadoCon(asignaciones(10_000)), GUARDADO);
    expect(creado.ok).toBe(true);
    if (!creado.ok) return;
    const texto = serializarAvance(creado.value);
    const leido = await leerArchivoAvance(texto);
    expect(leido.ok).toBe(true);
    if (leido.ok) expect(leido.value.decisiones).toHaveLength(10_000);
  });

  it('en los máximos de decisiones y tipos de haberes, el archivo cabe en el límite de bytes', async () => {
    const estado = conSelecciones(await corridaBase(), MAXIMO_SELECCIONES_AVANCE);
    const preparado = await prepararArchivoAvance(
      estado,
      resultadoCon(asignaciones(MAXIMO_DECISIONES_AVANCE)),
      GUARDADO,
    );
    expect(preparado.ok).toBe(true);
    if (!preparado.ok) return;
    expect(preparado.value.bytes.byteLength).toBeLessThanOrEqual(TAMANO_MAXIMO_AVANCE);
    const leido = await leerArchivoAvance(new TextDecoder().decode(preparado.value.bytes));
    expect(leido.ok).toBe(true);
    if (!leido.ok) return;
    expect(leido.value.decisiones).toHaveLength(MAXIMO_DECISIONES_AVANCE);
    expect(leido.value.selecciones.BNA_GT_HABERES).toHaveLength(MAXIMO_SELECCIONES_AVANCE);
    expect(leido.value.selecciones.PATAGONIA_B2).toHaveLength(MAXIMO_SELECCIONES_AVANCE);
  });

  it('por encima de los máximos no se entrega archivo y se informa', async () => {
    const estado = await corridaBase();
    expect(
      await prepararArchivoAvance(
        estado,
        resultadoCon(asignaciones(MAXIMO_DECISIONES_AVANCE + 1)),
        GUARDADO,
      ),
    ).toEqual({ ok: false, error: 'EXCEDE_LIMITES' });
    expect(
      await prepararArchivoAvance(
        conSelecciones(estado, MAXIMO_SELECCIONES_AVANCE + 1),
        resultadoCon([]),
        GUARDADO,
      ),
    ).toEqual({ ok: false, error: 'EXCEDE_LIMITES' });
  });

  it('el importador aplica los mismos límites (bytes y cantidades)', async () => {
    const estado = await corridaBase();
    const creado = await crearArchivoAvance(
      estado,
      resultadoCon(asignaciones(MAXIMO_DECISIONES_AVANCE + 1)),
      GUARDADO,
    );
    if (!creado.ok) throw new Error('avance esperado');
    expect(await leerArchivoAvance(serializarAvance(creado.value))).toEqual({
      ok: false,
      error: 'DANADO',
    });
    // Bytes, no caracteres: un texto con caracteres de varios bytes que excede el límite.
    const multibyte = 'ñ'.repeat(Math.floor(TAMANO_MAXIMO_AVANCE / 2) + 1);
    expect(multibyte.length).toBeLessThanOrEqual(TAMANO_MAXIMO_AVANCE);
    expect(await leerArchivoAvance(multibyte)).toEqual({ ok: false, error: 'NO_ES_AVANCE' });
  });
});
