// Golden técnico 100 % sintético Patagonia B.2 (CP-F6-C). Compone directo perfil,
// parámetros, política de test, mapper, serializer e inspector. NO pasa por la fachada
// productiva, NO homologa el banco y NO habilita pagos reales.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  ID_REGISTRO_PAT_2,
  crearSpecPatagoniaB2,
  inspeccionarPatagonia,
  resuelto,
  serializarPatagonia,
  validarConceptoPatagonia,
} from '../../src/banks/patagonia-b2';
import { politicaSintetica } from '../unit/banks/patagonia-b2/auxiliares';
import {
  lotesGoldenPatagonia,
  pagosGoldenPatagonia,
  parametrosGoldenPatagonia,
  perfilPatagoniaGolden,
} from '../fixtures/synthetic/goldenPatagonia';

interface GoldenPatagonia {
  readonly etiqueta: string;
  readonly descripcion: string;
  readonly pat1: 'ESPACIOS' | 'CEROS';
  readonly pat2: 'NUMERICA' | 'ALFANUMERICA';
  readonly lineSeparator: 'LF' | 'CRLF';
  readonly trailingSeparator: boolean;
  readonly cantidadLotes: number;
  readonly cantidadPagos: number;
  readonly totalImporteCentavos: string;
  readonly sha256: string;
  readonly bytesHex: string;
}

const golden = JSON.parse(
  readFileSync(
    new URL('../fixtures/synthetic/golden/patagonia-b2-tecnico-sintetico.json', import.meta.url),
    'utf8',
  ),
) as GoldenPatagonia;

function bytesGolden(): Uint8Array {
  return Uint8Array.from(Buffer.from(golden.bytesHex, 'hex'));
}

function sha256(bytes: Uint8Array): string {
  return createHash('sha256').update(bytes).digest('hex');
}

function archivoGolden() {
  const parametros = parametrosGoldenPatagonia();
  const pagos = pagosGoldenPatagonia();
  const lotes = lotesGoldenPatagonia(pagos);
  return serializarPatagonia(
    perfilPatagoniaGolden(),
    parametros,
    pagos,
    politicaSintetica({ loteo: () => resuelto(lotes) }),
  );
}

describe('golden técnico sintético Patagonia B.2', () => {
  it('lleva la etiqueta exacta y metadatos técnicos explícitos', () => {
    expect(golden.etiqueta).toBe('GOLDEN TÉCNICO SINTÉTICO — NO HOMOLOGADO POR BANCO PATAGONIA.');
    expect(golden.descripcion).toContain('sin homologar');
    expect(golden.pat1).toBe('ESPACIOS');
    expect(golden.pat2).toBe('NUMERICA');
    expect(golden.lineSeparator).toBe('LF');
    expect(golden.trailingSeparator).toBe(false);
    expect(golden.cantidadLotes).toBe(2);
    expect(golden.cantidadPagos).toBe(2);
    expect(golden.totalImporteCentavos).toBe('84000050');
  });

  // F14-D.3 (PC-12 parcial): regenerado solo por el concepto R1 `HAB.05/00` → `HAB0500`
  // (posiciones 7–16 de cada R1). SHA histórico: 36f55f2a…848a7ade (docs/07, D-097).
  it('fija el SHA-256 del golden técnico regenerado en F14-D.3', () => {
    expect(golden.sha256).toBe('16b7c9148fc87865ac4276b93312be5b150b372abeb9cd649ee3fff6ed389a88');
    expect(sha256(bytesGolden())).toBe(golden.sha256);
  });

  it('reproduce exactamente los bytes y el SHA-256 del fixture', () => {
    const archivo = archivoGolden();
    expect(archivo.ok).toBe(true);
    if (!archivo.ok) {
      return;
    }
    expect(archivo.value.bytes).toHaveLength(1004);
    expect(Buffer.from(archivo.value.bytes).toString('hex')).toBe(golden.bytesHex);
    expect(sha256(archivo.value.bytes)).toBe(golden.sha256);
    expect(archivo.value.totales).toEqual({
      totalImporte: 84_000_050n,
      cantidadPagos: golden.cantidadPagos,
      cantidadLotes: golden.cantidadLotes,
      importesPorLote: [42_000_025n, 42_000_025n],
    });
  });

  it('PC-01: cada R2 mide 200 y tiene 93 espacios en 104–196 y EMPRESA en 197–200', () => {
    const bytes = Buffer.from(golden.bytesHex, 'hex');
    const separador = golden.lineSeparator === 'LF' ? 1 : 2;
    const largo = 200 + separador;
    expect(bytes).toHaveLength(5 * largo - separador);

    const lineas: Buffer[] = [];
    for (let inicio = 0; inicio + 200 <= bytes.length; inicio += largo) {
      lineas.push(bytes.subarray(inicio, inicio + 200));
    }
    const r2 = lineas.filter((linea) => linea[0] === 0x32);
    expect(r2).toHaveLength(golden.cantidadPagos);

    for (const linea of r2) {
      expect(linea).toHaveLength(200);
      const relleno = linea.subarray(103, 196);
      expect(relleno).toHaveLength(93);
      expect(relleno.every((byte) => byte === 0x20)).toBe(true);
      expect(linea.subarray(196, 200).toString('ascii')).toBe('1234');
    }
  });

  it('F14-D.3: cada R1 lleva el concepto HAB0500 en 7–16 y cumple la política PC-12 parcial', () => {
    const bytes = Buffer.from(golden.bytesHex, 'hex');
    const lineas = bytes.toString('ascii').split('\n');
    const r1 = lineas.filter((linea) => linea.startsWith('1'));
    expect(r1).toHaveLength(golden.cantidadLotes);
    for (const linea of r1) {
      const concepto = linea.slice(6, 16);
      expect(concepto).toBe('HAB0500   ');
      expect(validarConceptoPatagonia(concepto.trimEnd())).toEqual({
        ok: true,
        value: 'HAB0500',
      });
    }
    expect(golden.bytesHex).not.toContain(Buffer.from('HAB.05/00', 'ascii').toString('hex'));
  });

  it('el inspector independiente revalida estructura, cantidades y totales desde bytes', () => {
    const parametros = parametrosGoldenPatagonia();
    const inspeccion = inspeccionarPatagonia(bytesGolden(), parametros);
    expect(inspeccion.ok).toBe(true);
    if (!inspeccion.ok) {
      return;
    }
    expect(inspeccion.value.cantidadLotesDeclarada).toBe(golden.cantidadLotes);
    expect(inspeccion.value.cantidadLotesCalculada).toBe(golden.cantidadLotes);
    expect(inspeccion.value.cantidadPagosDeclarada).toBe(golden.cantidadPagos);
    expect(inspeccion.value.cantidadPagosCalculada).toBe(golden.cantidadPagos);
    expect(inspeccion.value.totalDeclarado).toBe(84_000_050n);
    expect(inspeccion.value.totalCalculado).toBe(84_000_050n);
    expect(inspeccion.value.lotes.map((lote) => lote.numeroLote)).toEqual(['0001', '0002']);
  });

  it('una mutación de bytes invalida el golden aunque el archivo siga teniendo el mismo largo', () => {
    const bytes = bytesGolden();
    const especificacion = crearSpecPatagoniaB2(parametrosGoldenPatagonia());
    const r2 = especificacion.records.find((registro) => registro.id === ID_REGISTRO_PAT_2);
    const importe = r2?.fields.find((campo) => campo.id === 'r2_importeNeto');
    if (importe === undefined) {
      throw new Error('campo de importe ausente');
    }
    const lineaR2 = bytesGolden().findIndex((byte, indice) => indice % 201 === 0 && byte === 0x32);
    bytes[lineaR2 + importe.start - 1] = 0x39;
    const inspeccion = inspeccionarPatagonia(bytes, parametrosGoldenPatagonia());
    expect(inspeccion.ok).toBe(false);
    if (!inspeccion.ok) {
      expect(inspeccion.error.map((error) => error.codigo)).toContain('IMPORTE_LOTE_DISTINTO');
    }
  });
});
