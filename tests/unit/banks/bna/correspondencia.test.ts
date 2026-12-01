// F15-H1: ramas de la correspondencia registro ↔ pago BNA GT200 (unitario, sintético).
import { describe, expect, it } from 'vitest';
import {
  crearSpecBna,
  resuelto,
  serializarBna,
  sinResolucion,
  verificarCorrespondenciaBna,
  type PagoBna,
  type PerfilBna,
  type PoliticaBna,
} from '../../../../src/banks/bna';
import { campoDeSpec } from '../../../../src/banks/fixed-width';
import {
  pagoSintetico,
  parametrosSinteticos,
  perfilSintetico,
  politicaSintetica,
} from './auxiliares';

// C-3 vigente: entidad y sucursal desde el CBU del beneficiario.
function politicaVigente(cambios: Partial<PoliticaBna> = {}): PoliticaBna {
  return politicaSintetica({
    entidadSucursal: (_perfil, pago) => {
      const cbu = String(pago.cbu);
      return resuelto({ entidad: `0${cbu.slice(0, 3)}`, sucursal: cbu.slice(3, 7) });
    },
    ...cambios,
  });
}

const parametros = parametrosSinteticos();
const perfil = perfilSintetico();
const pagos = [pagoSintetico(0), pagoSintetico(1), pagoSintetico(2)];

function bytesDe(politica: PoliticaBna = politicaVigente()): Uint8Array {
  const archivo = serializarBna(perfil, parametros, pagos, politica);
  if (!archivo.ok) throw new Error(JSON.stringify(archivo.error));
  return archivo.value.bytes;
}

function verificar(
  bytes: Uint8Array,
  politica: PoliticaBna,
  otros: { perfil?: PerfilBna; pagos?: readonly PagoBna[] } = {},
) {
  return verificarCorrespondenciaBna(bytes, {
    perfil: otros.perfil ?? perfil,
    parametros,
    pagos: otros.pagos ?? pagos,
    politica,
  });
}

describe('F15-H1 · correspondencia BNA · ramas', () => {
  it('caso válido', () => {
    const resultado = verificar(bytesDe(), politicaVigente());
    expect(resultado.ok).toBe(true);
  });

  it.each<[string, Partial<PoliticaBna>, string]>([
    ['documento', { documento: () => sinResolucion('BNA-1') }, 'r2_tipoDocumento'],
    ['CBU', { cbuCuenta: () => sinResolucion('BNA-2') }, 'r2_bloque2Cuenta'],
    ['sucursal empresa', { sucursalEmpresa: () => sinResolucion('BNA-6') }, 'r1_sucursalEmpresa'],
    ['entidad/sucursal', { entidadSucursal: () => sinResolucion('BNA-6') }, 'r2_entidad'],
    [
      'identificador',
      { identificadorPrestamo: () => sinResolucion('P-09/P-10') },
      'r2_identificadorPrestamo',
    ],
    ['criterio', { infoCriterio: () => sinResolucion('BNA-11/P-17') }, 'r1_infoCriterioEmpresa'],
    [
      'beneficiario',
      { camposBeneficiario: () => sinResolucion('BNA-11/P-17') },
      'r2_identificacionBeneficiario',
    ],
  ])('política sin resolución (%s): rechaza sin comparar', (_caso, cambios, campoId) => {
    expect(verificar(bytesDe(), politicaVigente(cambios))).toEqual({
      ok: false,
      error: [{ codigo: 'POLITICA_NO_RESUELTA', campoId }],
    });
  });

  it('perfil inválido para el layout (moneda): rechaza sin comparar', () => {
    expect(
      verificar(bytesDe(), politicaVigente(), {
        perfil: { ...perfil, moneda: '9' as PerfilBna['moneda'] },
      }),
    ).toEqual({ ok: false, error: [{ codigo: 'POLITICA_NO_RESUELTA', campoId: 'r1_moneda' }] });
  });

  it('entidad sin el 0 inicial: la cuenta no corresponde aunque los demás campos coincidan', () => {
    const bytes = bytesDe().slice();
    const spec = crearSpecBna(parametros);
    const entidad = campoDeSpec(spec, 'BNA_R2', 'r2_entidad');
    if (entidad === undefined) throw new Error('campo inexistente');
    // Primer R2: comienza en el byte 200 + separador LF.
    bytes[201 + entidad.start - 1] = 0x31;
    const resultado = verificar(bytes, politicaVigente());
    expect(resultado.ok).toBe(false);
    if (!resultado.ok) {
      expect(resultado.error).toContainEqual({
        codigo: 'CUENTA_NO_CORRESPONDE',
        linea: 2,
        registroId: 'BNA_R2',
        indicePago: 0,
      });
    }
  });

  it('un valor esperado que no entra en su campo nunca corresponde', () => {
    const larga = politicaVigente({ infoCriterio: () => resuelto('X'.repeat(80)) });
    const resultado = verificar(bytesDe(), larga);
    expect(resultado).toEqual({
      ok: false,
      error: [
        {
          codigo: 'CAMPO_NO_CORRESPONDE',
          linea: 1,
          registroId: 'BNA_R1',
          campoId: 'r1_infoCriterioEmpresa',
        },
      ],
    });
  });

  it('un error inesperado de la política no se oculta', () => {
    const rota = politicaVigente({
      documento: () => {
        throw new TypeError('falla inesperada');
      },
    });
    expect(() => verificar(bytesDe(), rota)).toThrow(TypeError);
  });
});
