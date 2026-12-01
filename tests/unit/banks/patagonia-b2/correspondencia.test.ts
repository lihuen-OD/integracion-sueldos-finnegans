// F15-H1: ramas de la correspondencia registro ↔ pago Patagonia B.2 (unitario, sintético).
import { describe, expect, it } from 'vitest';
import {
  resuelto,
  serializarPatagonia,
  sinResolucion,
  verificarCorrespondenciaPatagonia,
  type PagoPatagonia,
  type PoliticaPatagonia,
} from '../../../../src/banks/patagonia-b2';
import {
  loteSintetico,
  pagoSintetico,
  parametrosSinteticos,
  perfilPatagonia,
  politicaSintetica,
} from './auxiliares';

const parametros = parametrosSinteticos({ hipotesisDependenciaPat2: 'ALFANUMERICA' });
const perfil = perfilPatagonia();

function bytesDe(pagos: readonly PagoPatagonia[], politica: PoliticaPatagonia): Uint8Array {
  const archivo = serializarPatagonia(perfil, parametros, pagos, politica);
  if (!archivo.ok) throw new Error(JSON.stringify(archivo.error));
  return archivo.value.bytes;
}

function verificar(
  bytes: Uint8Array,
  pagos: readonly PagoPatagonia[],
  politica: PoliticaPatagonia,
) {
  return verificarCorrespondenciaPatagonia(bytes, { perfil, parametros, pagos, politica });
}

describe('F15-H1 · correspondencia Patagonia · ramas', () => {
  const pagos = [pagoSintetico(0), pagoSintetico(1), pagoSintetico(2)];
  const politica = politicaSintetica();

  it('caso válido: legajo presente y ausente, documento 004 con provincia', () => {
    const variados = [
      pagoSintetico(0, { legajo: null }),
      pagoSintetico(1, { tipoDocumento: '004', provinciaDocumento: '02' }),
      pagoSintetico(2),
    ];
    const resultado = verificar(bytesDe(variados, politica), variados, politica);
    expect(resultado.ok).toBe(true);
    if (resultado.ok) {
      expect(resultado.value).toMatchObject({ pagosVerificados: 3, lotesVerificados: 1 });
    }
  });

  it('documento 004 sin provincia en la corrida: política no resuelta', () => {
    const conProvincia = [pagoSintetico(0, { tipoDocumento: '004', provinciaDocumento: '02' })];
    const bytes = bytesDe(conProvincia, politica);
    const sinProvincia = [{ ...conProvincia[0], provinciaDocumento: null } as PagoPatagonia];
    expect(verificar(bytes, sinProvincia, politica)).toEqual({
      ok: false,
      error: [{ codigo: 'POLITICA_NO_RESUELTA', campoId: 'r2_provinciaDocumento' }],
    });
  });

  it.each<[string, Partial<PoliticaPatagonia>, string]>([
    ['loteo sin resolución', { loteo: () => sinResolucion('P-20') }, 'r1_numeroLote'],
    [
      'tipo de liquidación sin resolución',
      { tipoLiquidacion: () => sinResolucion('PAT-7/P-09/P-10') },
      'r2_tipoLiquidacion',
    ],
    ['nombre sin resolución', { nombre: () => sinResolucion('PAT-9/P-14') }, 'r2_apellidoNombre'],
    ['versión inválida', { versionLote: () => resuelto('VERSION-DEMASIADO-LARGA') }, 'r1_version'],
    [
      'comprobante inválido',
      { comprobanteNoInformado: () => resuelto('X') },
      'r2_numeroComprobante',
    ],
    [
      'provincia no aplica inválida',
      { provinciaNoAplica: () => resuelto('ZZ') },
      'r2_provinciaDocumento',
    ],
  ])('%s: rechaza sin comparar campos', (_caso, cambios, campoId) => {
    const sinLegajo = pagos.map((pago) => ({ ...pago, legajo: null }));
    const bytes = bytesDe(sinLegajo, politica);
    expect(verificar(bytes, sinLegajo, politicaSintetica(cambios))).toEqual({
      ok: false,
      error: [{ codigo: 'POLITICA_NO_RESUELTA', campoId }],
    });
  });

  it('un loteo que no recorre los pagos en orden no tiene correspondencia', () => {
    const bytes = bytesDe(pagos, politica);
    const desordenado = politicaSintetica({
      loteo: (lista) => resuelto([loteSintetico('0001', [...lista].reverse())]),
    });
    expect(verificar(bytes, pagos, desordenado)).toEqual({
      ok: false,
      error: [{ codigo: 'POLITICA_NO_RESUELTA', campoId: 'r1_numeroLote' }],
    });
  });

  it('un loteo que omite pagos no tiene correspondencia', () => {
    const bytes = bytesDe(pagos, politica);
    const incompleto = politicaSintetica({
      loteo: (lista) => resuelto([loteSintetico('0001', lista.slice(0, 2))]),
    });
    expect(verificar(bytes, pagos, incompleto)).toEqual({
      ok: false,
      error: [{ codigo: 'POLITICA_NO_RESUELTA', campoId: 'r1_numeroLote' }],
    });
  });

  it('misma cantidad de registros pero distinta secuencia R1/R2: rechaza', () => {
    const dosLotes = politicaSintetica({
      loteo: (lista) =>
        resuelto([loteSintetico('0001', lista.slice(0, 1)), loteSintetico('0002', lista.slice(1))]),
    });
    const bytes = bytesDe(pagos, dosLotes); // R0 R1 R2 R1 R2 R2
    const cuatro = [...pagos, pagoSintetico(3)]; // esperado R0 R1 R2 R2 R2 R2
    const resultado = verificar(bytes, cuatro, politica);
    expect(resultado.ok).toBe(false);
    if (!resultado.ok) {
      expect(resultado.error.some((error) => error.codigo === 'SECUENCIA_DISTINTA')).toBe(true);
    }
  });

  it('un valor esperado que no entra en su campo nunca corresponde', () => {
    const bytes = bytesDe(pagos, politica);
    const largo = pagos.map((pago, indice) =>
      indice === 0 ? { ...pago, numeroCuenta: '1'.repeat(30) } : pago,
    );
    const resultado = verificar(bytes, largo, politica);
    expect(resultado).toEqual({
      ok: false,
      error: [
        {
          codigo: 'CAMPO_NO_CORRESPONDE',
          linea: 3,
          registroId: 'PAT_R2',
          campoId: 'r2_numeroCuenta',
          indicePago: 0,
        },
      ],
    });
  });

  it('bytes ilegibles: rechaza', () => {
    expect(verificar(new Uint8Array([0x41, 0x42]), pagos, politica)).toEqual({
      ok: false,
      error: [{ codigo: 'ARCHIVO_ILEGIBLE' }],
    });
  });

  it('un error inesperado de la política no se oculta', () => {
    const bytes = bytesDe(pagos, politica);
    const rota = politicaSintetica({
      tipoLiquidacion: () => {
        throw new TypeError('falla inesperada');
      },
    });
    expect(() => verificar(bytes, pagos, rota)).toThrow(TypeError);
  });
});
