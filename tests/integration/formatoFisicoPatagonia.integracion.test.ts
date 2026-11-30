// F14-D.4: correspondencia entre la simulación aritmética del formato físico y los bytes
// que produce el motor existente (serializador Patagonia + inspector). Datos 100 %
// sintéticos; las cuatro combinaciones de separador son HIPÓTESIS técnicas de prueba, no
// opciones bancarias equivalentes. PAT-14 sigue pendiente de homologación. El motor y el
// serializador no se modifican: solo se observan sus bytes.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  estrategiaLotesPatagonia,
  inspeccionarPatagonia,
  produccionPatagoniaHabilitada,
  resuelto,
  serializarPatagonia,
  type LotePropuestoPatagonia,
} from '../../src/banks/patagonia-b2';
import { produccionBnaHabilitada } from '../../src/banks/bna';
import {
  conteoRegistrosPatagonia,
  simularFormatoFisicoPatagonia,
  tamanoHipoteticoPatagonia,
  type HipotesisFormatoFisicoPatagonia,
} from '../../src/run/formatoFisicoPatagonia';
import {
  pagoSintetico,
  parametrosSinteticos,
  perfilPatagonia,
  politicaSintetica,
} from '../unit/banks/patagonia-b2/auxiliares';

const CR = 0x0d;
const LF = 0x0a;

interface Caso {
  readonly nombre: string;
  readonly lineSeparator: '\n' | '\r\n';
  readonly trailingSeparator: boolean;
}

const CASOS: readonly Caso[] = [
  { nombre: 'CRLF con final', lineSeparator: '\r\n', trailingSeparator: true },
  { nombre: 'CRLF sin final', lineSeparator: '\r\n', trailingSeparator: false },
  { nombre: 'LF con final', lineSeparator: '\n', trailingSeparator: true },
  { nombre: 'LF sin final', lineSeparator: '\n', trailingSeparator: false },
];

function hipotesisDe(caso: Caso): HipotesisFormatoFisicoPatagonia {
  return {
    encoding: 'ASCII',
    bom: false,
    separador: caso.lineSeparator === '\r\n' ? 'CRLF' : 'LF',
    separadorFinal: caso.trailingSeparator,
  };
}

function generar(caso: Caso, cantidadPagos: number) {
  // PAT-2 ALFANUMERICA (confirmada) con dependencia alfanumérica sintética. Los mismos
  // objetos de pago van al loteo y al serializador (el loteo valida identidad y orden).
  const pagos = Array.from({ length: cantidadPagos }, (_, indice) =>
    pagoSintetico(indice, { codigoDependencia: 'DEP001' }),
  );
  const loteo = estrategiaLotesPatagonia(pagos);
  if (!loteo.ok) throw new Error('el loteo sintético debe resolverse');
  const lotes: readonly LotePropuestoPatagonia[] = loteo.value;
  const parametros = parametrosSinteticos({
    hipotesisDependenciaPat2: 'ALFANUMERICA',
    lineSeparator: caso.lineSeparator,
    trailingSeparator: caso.trailingSeparator,
  });
  const archivo = serializarPatagonia(
    perfilPatagonia(),
    parametros,
    pagos,
    politicaSintetica({ loteo: () => resuelto(lotes) }),
  );
  if (!archivo.ok) throw new Error('la serialización sintética debe resolverse');
  return { bytes: archivo.value.bytes, lotes, parametros };
}

/** Divide por el separador declarado y verifica que no haya separadores mezclados. */
function registrosDe(bytes: Uint8Array, caso: Caso): Uint8Array[] {
  const largoSeparador = caso.lineSeparator.length;
  const registros: Uint8Array[] = [];
  let inicio = 0;
  while (inicio < bytes.length) {
    registros.push(bytes.subarray(inicio, inicio + 200));
    inicio += 200 + largoSeparador;
  }
  return registros;
}

describe('formato físico Patagonia · simulación frente a bytes del motor', () => {
  for (const caso of CASOS) {
    for (const cantidadPagos of [1, 3]) {
      it(`${caso.nombre}, ${String(cantidadPagos)} pago(s): tamaño, longitudes, ASCII y separadores`, () => {
        const { bytes, lotes, parametros } = generar(caso, cantidadPagos);
        const conteo = conteoRegistrosPatagonia(lotes);
        if (conteo === null) throw new Error('conteo esperado');

        // Tamaño: la simulación coincide exactamente con los bytes producidos.
        expect(bytes.length).toBe(tamanoHipoteticoPatagonia(conteo.total, hipotesisDe(caso)));
        expect(
          simularFormatoFisicoPatagonia(
            {
              pagosConvertibles: cantidadPagos,
              asignados: cantidadPagos,
              loteo: resuelto(lotes),
            },
            hipotesisDe(caso),
          ),
        ).toMatchObject({ estado: 'CALCULADO', bytesHipoteticos: bytes.length });

        // Sin BOM.
        expect([bytes[0], bytes[1], bytes[2]]).not.toEqual([0xef, 0xbb, 0xbf]);
        expect([bytes[0], bytes[1]]).not.toEqual([0xff, 0xfe]);

        // Separadores: solo CR/LF en las posiciones esperadas, sin mezclas.
        for (let i = 0; i < bytes.length; i += 1) {
          const byte = bytes[i] ?? -1;
          if (byte === CR) {
            expect(caso.lineSeparator).toBe('\r\n');
            expect(bytes[i + 1]).toBe(LF);
          } else if (byte === LF) {
            if (caso.lineSeparator === '\r\n') expect(bytes[i - 1]).toBe(CR);
          } else {
            // ASCII imprimible en todo lo demás.
            expect(byte >= 0x20 && byte <= 0x7e).toBe(true);
          }
        }
        expect(bytes.filter((byte) => byte === LF).length).toBe(
          caso.trailingSeparator ? conteo.total : conteo.total - 1,
        );

        // Salto final presente o ausente según la hipótesis.
        const terminaEnSalto = bytes[bytes.length - 1] === LF;
        expect(terminaEnSalto).toBe(caso.trailingSeparator);

        // Cada registro mide exactamente 200 y respeta el orden R0, (R1, R2+)+.
        const registros = registrosDe(bytes, caso);
        expect(registros).toHaveLength(conteo.total);
        for (const registro of registros) {
          expect(registro).toHaveLength(200);
          expect(registro.includes(CR) || registro.includes(LF)).toBe(false);
        }
        expect(registros.map((registro) => String.fromCharCode(registro[0] ?? 0))).toEqual([
          '0',
          '1',
          ...Array.from({ length: cantidadPagos }, () => '2'),
        ]);

        // El inspector independiente acepta los bytes con la misma configuración.
        expect(inspeccionarPatagonia(bytes, parametros).ok).toBe(true);
      });
    }
  }

  it('el inspector rechaza BOM, separador mezclado y salto final distinto del declarado', () => {
    const caso = CASOS[0];
    if (caso === undefined) throw new Error('caso esperado');
    const { bytes, parametros } = generar(caso, 2);
    const codigos = (entrada: Uint8Array) => {
      const resultado = inspeccionarPatagonia(entrada, parametros);
      expect(resultado.ok).toBe(false);
      if (resultado.ok) return [];
      return resultado.error.flatMap((error) =>
        'erroresTecnicos' in error && Array.isArray(error.erroresTecnicos)
          ? error.erroresTecnicos.map((tecnico: { codigo: string }) => tecnico.codigo)
          : [error.codigo],
      );
    };

    const conBom = Uint8Array.of(0xef, 0xbb, 0xbf, ...bytes);
    expect(codigos(conBom)).toContain('BOM_DETECTADO');

    const mezclado = Uint8Array.from(bytes);
    mezclado.set([LF, 0x20], 200); // el primer CRLF pasa a LF suelto
    expect(codigos(mezclado).length).toBeGreaterThan(0);

    const sinFinal = bytes.subarray(0, bytes.length - 2);
    expect(codigos(sinFinal)).toContain('SEPARADOR_FINAL_INVALIDO');

    const conLineaVacia = Uint8Array.of(...bytes, CR, LF);
    expect(codigos(conLineaVacia).length).toBeGreaterThan(0);
  });

  it('los golden existentes no cambian y responden a la fórmula LF sin final', () => {
    for (const [archivo, sha] of [
      [
        'patagonia-b2-tecnico-sintetico.json',
        '16b7c9148fc87865ac4276b93312be5b150b372abeb9cd649ee3fff6ed389a88',
      ],
      [
        'patagonia-b2-tecnico-pat2-sintetico.json',
        'dc305a20fd67f6baf0a81daead94d4e31f0be967d98f0f076b5b6996d360eda5',
      ],
    ] as const) {
      const golden = JSON.parse(
        readFileSync(new URL(`../fixtures/synthetic/golden/${archivo}`, import.meta.url), 'utf8'),
      ) as { sha256: string; bytesHex: string; lineSeparator: string; trailingSeparator: boolean };
      const bytes = Buffer.from(golden.bytesHex, 'hex');
      expect(golden.sha256).toBe(sha);
      expect(createHash('sha256').update(bytes).digest('hex')).toBe(sha);
      expect(golden.lineSeparator).toBe('LF');
      expect(golden.trailingSeparator).toBe(false);
      // 2 lotes de 1 pago: R0 + 2 × (R1 + R2) = 5 registros.
      expect(bytes.length).toBe(
        tamanoHipoteticoPatagonia(5, {
          encoding: 'ASCII',
          bom: false,
          separador: 'LF',
          separadorFinal: false,
        }),
      );
    }
  });

  it('las compuertas productivas siguen cerradas', () => {
    expect(produccionPatagoniaHabilitada()).toBe(false);
    expect(produccionBnaHabilitada()).toBe(false);
  });
});
