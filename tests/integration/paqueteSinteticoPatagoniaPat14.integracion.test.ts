// F14-D.6 (D-103): el paquete sintético Patagonia `VALIDA` usa la hipótesis técnica PAT-14
// de la fuente única `SEPARADORES_PAT14_PROPUESTOS_PATAGONIA` (CRLF + CRLF final), la misma
// que la vista previa. Solo cambian los separadores: los cuatro registros de 200 son los
// mismos del paquete anterior (LF sin final, 803 bytes). Datos 100 % sintéticos. PAT-14 sigue
// INTERPRETACION_PENDIENTE: esto no es homologación ni habilita producción. Los golden
// técnicos (LF sin final) se verifican intactos en formatoFisicoPatagonia.integracion.test.ts.
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { produccionBnaHabilitada } from '../../src/banks/bna';
import { produccionPatagoniaHabilitada } from '../../src/banks/patagonia-b2';
import {
  componerBnaHomologacionSintetica,
  componerPatagoniaHomologacionSintetica,
} from '../../src/run/composicionHomologacionSintetica';
import {
  HIPOTESIS_FORMATO_FISICO_PROPUESTA_PATAGONIA,
  LONGITUD_REGISTRO_PATAGONIA,
  SEPARADORES_PAT14_PROPUESTOS_PATAGONIA,
  tamanoHipoteticoPatagonia,
} from '../../src/run/formatoFisicoPatagonia';
import { prepararDescargaHomologacionSintetica } from '../../src/run/preparacionDescargaHomologacionSintetica';
import { CONFIGURACION_TECNICA_VISTA_PREVIA_PATAGONIA } from '../../src/run/vistaPreviaPatagonia';

const SHA_PAQUETE_VIGENTE = 'a146d8adae02e82ec6f2f13038fa85c61428d25b7bf751e372fbc0b66fbb04f9';
/** Paquete F14-D.3 (LF sin final, 803 bytes): histórico, conservado para la reconstrucción. */
const SHA_PAQUETE_HISTORICO_LF = '88cad034affe61ddae3f1abcccc6df6b08eceb5422d373c4cc4a5090b80034be';
const SHA_PAQUETE_BNA = '87d55ec2bdcec1f8ecd22103c95ce78c7d36720ee26db9ef9ea15b6e2011d123';

const CR = 0x0d;
const LF = 0x0a;

function sha256(bytes: Uint8Array): string {
  return createHash('sha256').update(bytes).digest('hex');
}

function paquetePatagonia(): Uint8Array {
  const composicion = componerPatagoniaHomologacionSintetica('VALIDA');
  if (composicion.estado !== 'COMPUESTA_EN_MEMORIA') {
    throw new Error('Composición sintética Patagonia esperada');
  }
  return composicion.bytes;
}

/** Divide por CRLF exigiendo que no haya CR ni LF sueltos. */
function registrosCrlf(bytes: Uint8Array): Uint8Array[] {
  const registros: Uint8Array[] = [];
  let inicio = 0;
  for (let i = 0; i < bytes.length; i += 1) {
    const byte = bytes[i];
    if (byte === CR) {
      expect(bytes[i + 1]).toBe(LF);
      registros.push(bytes.slice(inicio, i));
      i += 1;
      inicio = i + 1;
    } else {
      expect(byte).not.toBe(LF);
    }
  }
  expect(inicio).toBe(bytes.length);
  return registros;
}

/** CRLF → LF y sin separador final: la forma del paquete anterior. */
function aLfSinFinal(bytes: Uint8Array): Uint8Array {
  const salida: number[] = [];
  for (let i = 0; i < bytes.length; i += 1) {
    if (bytes[i] === CR && bytes[i + 1] === LF) continue;
    salida.push(bytes[i] ?? -1);
  }
  expect(salida.at(-1)).toBe(LF);
  return Uint8Array.from(salida.slice(0, -1));
}

describe('F14-D.6 · fuente única PAT-14', () => {
  it('la constante compartida es CRLF + CRLF final e inmutable', () => {
    expect(SEPARADORES_PAT14_PROPUESTOS_PATAGONIA).toEqual({
      lineSeparator: '\r\n',
      trailingSeparator: true,
    });
    expect(Object.isFrozen(SEPARADORES_PAT14_PROPUESTOS_PATAGONIA)).toBe(true);
  });

  it('vista previa, hipótesis de simulación y paquete sintético usan la misma hipótesis', () => {
    expect(CONFIGURACION_TECNICA_VISTA_PREVIA_PATAGONIA.lineSeparator).toBe(
      SEPARADORES_PAT14_PROPUESTOS_PATAGONIA.lineSeparator,
    );
    expect(CONFIGURACION_TECNICA_VISTA_PREVIA_PATAGONIA.trailingSeparator).toBe(
      SEPARADORES_PAT14_PROPUESTOS_PATAGONIA.trailingSeparator,
    );
    expect(HIPOTESIS_FORMATO_FISICO_PROPUESTA_PATAGONIA).toEqual({
      encoding: 'ASCII',
      bom: false,
      separador: 'CRLF',
      separadorFinal: true,
    });

    const bytes = paquetePatagonia();
    const registros = registrosCrlf(bytes);
    // El tamaño que la vista previa simularía para 4 registros es exactamente el del paquete.
    expect(
      tamanoHipoteticoPatagonia(registros.length, HIPOTESIS_FORMATO_FISICO_PROPUESTA_PATAGONIA),
    ).toBe(bytes.length);
  });
});

describe('F14-D.6 · bytes del paquete sintético Patagonia VALIDA', () => {
  it('cuatro registros de 200, ASCII imprimible, sin BOM, CRLF sin mezcla y CRLF final', () => {
    const bytes = paquetePatagonia();
    expect(bytes.length).toBe(4 * 200 + 4 * 2);
    expect(bytes.length).toBe(808);
    expect([...bytes.slice(0, 3)]).not.toEqual([0xef, 0xbb, 0xbf]);
    expect(bytes[0]).toBe('0'.charCodeAt(0));
    expect([...bytes.slice(-2)]).toEqual([CR, LF]);

    const registros = registrosCrlf(bytes);
    expect(registros).toHaveLength(4);
    expect(registros.map((registro) => registro.length)).toEqual(
      Array(4).fill(LONGITUD_REGISTRO_PATAGONIA),
    );
    expect(LONGITUD_REGISTRO_PATAGONIA).toBe(200);
    expect(registros.map((registro) => String.fromCharCode(registro[0] ?? 0))).toEqual([
      '0',
      '1',
      '2',
      '2',
    ]);
    for (const registro of registros) {
      for (const byte of registro) {
        expect(byte >= 0x20 && byte <= 0x7e).toBe(true);
      }
    }
  });

  it('fija el SHA-256 vigente', () => {
    expect(sha256(paquetePatagonia())).toBe(SHA_PAQUETE_VIGENTE);
  });

  it('CRLF → LF y sin separador final reconstruye byte a byte el paquete anterior (803 bytes)', () => {
    const bytes = paquetePatagonia();
    const reconstruido = aLfSinFinal(bytes);
    expect(reconstruido.length).toBe(4 * 200 + 3);
    expect(sha256(reconstruido)).toBe(SHA_PAQUETE_HISTORICO_LF);
    // Los registros de datos (importes, cuentas, identificadores) no cambian: solo los separadores.
    const lineasAnteriores = new TextDecoder('ascii').decode(reconstruido).split('\n');
    const registrosNuevos = registrosCrlf(bytes).map((registro) =>
      new TextDecoder('ascii').decode(registro),
    );
    expect(registrosNuevos).toEqual(lineasAnteriores);
  });

  it('la descarga sintética entrega los mismos bytes, sin marcarlos productivos ni homologados', async () => {
    const preparada = await prepararDescargaHomologacionSintetica('PATAGONIA', 'VALIDA');
    expect(preparada.estado).toBe('PREPARADA');
    if (preparada.estado !== 'PREPARADA') return;
    expect(preparada.bytes).toEqual(paquetePatagonia());
    expect(preparada.cantidadBytes).toBe(808);
    expect(preparada.sha256).toBe(SHA_PAQUETE_VIGENTE);
    expect(preparada.nombreArchivo).toBe('ACREXXXX.TXT');
    expect(preparada.inspeccion).toEqual({
      estado: 'OK',
      cantidadRegistros: 4,
      cantidadPagos: 2,
      cantidadLotes: 1,
    });
    expect(preparada.productivo).toBe(false);
    expect(preparada.homologado).toBe(false);
  });
});

describe('F14-D.6 · alcance acotado', () => {
  it('Banco Nación conserva bytes y SHA', () => {
    const bna = componerBnaHomologacionSintetica('VALIDA');
    expect(bna.estado).toBe('COMPUESTA_EN_MEMORIA');
    if (bna.estado !== 'COMPUESTA_EN_MEMORIA') return;
    expect(bna.bytes.length).toBe(808);
    expect(sha256(bna.bytes)).toBe(SHA_PAQUETE_BNA);
  });

  it('las compuertas productivas siguen cerradas', () => {
    expect(produccionPatagoniaHabilitada()).toBe(false);
    expect(produccionBnaHabilitada()).toBe(false);
  });
});
