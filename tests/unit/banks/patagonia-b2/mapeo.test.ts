// Mapper puro: R0 + (R1 + R2*)+, sin serializar ni decidir preguntas abiertas. Cada test
// usa una política sintética explícita; la productiva solo demuestra que no hay defaults.
import { describe, expect, it } from 'vitest';
import type { Centavos } from '../../../../src/domain/money';
import {
  ISSUES_PATAGONIA,
  POLITICA_PATAGONIA_PRODUCTIVA,
  aptitudPatagonia,
  crearRegistrosPatagonia,
  crearSpecPatagoniaB2,
  mapearPatagonia,
  resuelto,
  serializarPatagonia,
  sinResolucion,
  type ErrorMapeoPatagonia,
  type ResultadoMapeoPatagonia,
} from '../../../../src/banks/patagonia-b2';
import {
  loteSintetico,
  pagoSintetico,
  parametrosSinteticos,
  perfilPatagonia,
  politicaSintetica,
} from './auxiliares';

function exito(
  resultado:
    | { ok: true; value: ResultadoMapeoPatagonia }
    | { ok: false; error: readonly ErrorMapeoPatagonia[] },
): ResultadoMapeoPatagonia {
  if (!resultado.ok) {
    throw new Error(
      `mapeo inesperadamente rechazado: ${resultado.error.map((e) => e.codigo).join(',')}`,
    );
  }
  return resultado.value;
}

function errores(resultado: {
  ok: boolean;
  error?: readonly ErrorMapeoPatagonia[];
}): readonly ErrorMapeoPatagonia[] {
  return resultado.ok ? [] : (resultado.error ?? []);
}

function codigos(resultado: { ok: boolean; error?: readonly ErrorMapeoPatagonia[] }): string[] {
  return errores(resultado).map((error) => error.codigo);
}

function requerido<T>(valor: T | undefined): T {
  if (valor === undefined) {
    throw new Error('valor requerido ausente');
  }
  return valor;
}

function entrada(
  resultado: ResultadoMapeoPatagonia,
  recordId: string,
  indice = 0,
): Record<string, string> {
  return requerido(resultado.entradas.filter((e) => e.recordId === recordId)[indice]).valores;
}

describe('mapper Patagonia · estructura y contenido', () => {
  it('emite R0, R1 y R2 en orden, sin bytes ni serialización', () => {
    const pagos = [pagoSintetico(0)];
    const resultado = exito(
      mapearPatagonia(perfilPatagonia('1234'), parametrosSinteticos(), pagos, politicaSintetica()),
    );
    expect(resultado.entradas.map((e) => e.recordId)).toEqual(['PAT_R0', 'PAT_R1', 'PAT_R2']);
    expect('bytes' in resultado).toBe(false);
    expect('texto' in resultado).toBe(false);

    expect(entrada(resultado, 'PAT_R0')).toEqual({
      r0_numeroEmpresa: '1234',
      r0_fechaPresentacion: '20261027',
      r0_numeroEnvio: '01',
      r0_cantidadLotes: '1',
      r0_importeLotes: '123456',
      r0_numeroEmpresaFinal: '1234',
    });
    expect(entrada(resultado, 'PAT_R1')).toEqual({
      r1_numeroLote: '0001',
      r1_concepto: 'HAB0500',
      r1_cantidadLote: '1',
      r1_importeLote: '123456',
      r1_fechaAcreditacion: '20261030',
      r1_numeroEnvio: '01',
      r1_version: '',
      r1_numeroEmpresa: '1234',
    });
    expect(entrada(resultado, 'PAT_R2')).toEqual({
      r2_numeroLote: '0001',
      r2_tipoCuenta: '2',
      r2_numeroCuenta: '0000001234',
      r2_importeNeto: '123456',
      r2_numeroComprobante: '1000',
      r2_apellidoNombre: 'PEREZ ANA',
      r2_codigoBanco: '034',
      r2_codigoSucursal: '0001',
      r2_tipoDocumento: '001',
      r2_numeroDocumento: '20000000',
      r2_provinciaDocumento: '00',
      r2_codigoDependencia: '1234',
      r2_tipoLiquidacion: '001',
      r2_numeroEmpresa: '1234',
    });
    expect(resultado.totales).toEqual({
      totalImporte: 123_456n,
      cantidadPagos: 1,
      cantidadLotes: 1,
      importesPorLote: [123_456n],
    });
  });

  it('no incluye campos fijos en las entradas del llamador', () => {
    const resultado = exito(
      mapearPatagonia(
        perfilPatagonia(),
        parametrosSinteticos(),
        [pagoSintetico(0)],
        politicaSintetica(),
      ),
    );
    const r0 = entrada(resultado, 'PAT_R0');
    const r1 = entrada(resultado, 'PAT_R1');
    const r2 = entrada(resultado, 'PAT_R2');
    expect(r0['r0_tipoRegistro']).toBeUndefined();
    expect(r0['r0_codigoBanco']).toBeUndefined();
    expect(r1['r1_tipoRegistro']).toBeUndefined();
    expect(r1['r1_tipoMovimiento']).toBeUndefined();
    expect(r2['r2_tipoRegistro']).toBeUndefined();
    expect(r2['r2_espacios']).toBeUndefined();
    expect(Object.values(r0).every((valor) => typeof valor === 'string')).toBe(true);
  });

  it('emite varios lotes con cantidades e importes consistentes', () => {
    const pagos = [pagoSintetico(0), pagoSintetico(1), pagoSintetico(2)];
    const lotes = [
      loteSintetico('0001', [requerido(pagos[0]), requerido(pagos[1])]),
      loteSintetico('0002', [requerido(pagos[2])]),
    ];
    const resultado = exito(
      mapearPatagonia(
        perfilPatagonia('99'),
        parametrosSinteticos(),
        pagos,
        politicaSintetica({ loteo: () => resuelto(lotes) }),
      ),
    );
    expect(resultado.entradas.map((e) => e.recordId)).toEqual([
      'PAT_R0',
      'PAT_R1',
      'PAT_R2',
      'PAT_R2',
      'PAT_R1',
      'PAT_R2',
    ]);
    const r1s = resultado.entradas.filter((e) => e.recordId === 'PAT_R1');
    expect(r1s.map((e) => e.valores['r1_cantidadLote'])).toEqual(['2', '1']);
    expect(r1s.map((e) => e.valores['r1_importeLote'])).toEqual(['246913', '123458']);
    expect(r1s.map((e) => e.valores['r1_numeroEmpresa'])).toEqual(['99', '99']);
    expect(entrada(resultado, 'PAT_R0')['r0_cantidadLotes']).toBe('2');
    expect(entrada(resultado, 'PAT_R0')['r0_importeLotes']).toBe('370371');
    expect(resultado.totales.importesPorLote).toEqual([246_913n, 123_458n]);
  });

  it('conserva ocurrencias repetidas del mismo pago y no deduplica por identidad', () => {
    const pago = pagoSintetico(0);
    const pagos = [pago, pago];
    const resultado = exito(
      mapearPatagonia(perfilPatagonia(), parametrosSinteticos(), pagos, politicaSintetica()),
    );
    const r2s = resultado.entradas.filter((e) => e.recordId === 'PAT_R2');
    expect(resultado.entradas.map((e) => e.recordId)).toEqual([
      'PAT_R0',
      'PAT_R1',
      'PAT_R2',
      'PAT_R2',
    ]);
    expect(r2s).toHaveLength(2);
    expect(r2s.map((e) => e.valores['r2_numeroDocumento'])).toEqual(['20000000', '20000000']);
    expect(resultado.totales.cantidadPagos).toBe(2);
    expect(resultado.totales.totalImporte).toBe(246_912n);
    expect(resultado.totales.importesPorLote).toEqual([246_912n]);
    expect(entrada(resultado, 'PAT_R1')['r1_importeLote']).toBe('246912');
    expect(entrada(resultado, 'PAT_R0')['r0_importeLotes']).toBe('246912');
  });

  it('conserva ocurrencias repetidas distribuidas en dos lotes en orden', () => {
    const pago = pagoSintetico(0);
    const pagos = [pago, pago];
    const lotes = [loteSintetico('0001', [pago]), loteSintetico('0002', [pago])];
    const resultado = exito(
      mapearPatagonia(
        perfilPatagonia(),
        parametrosSinteticos(),
        pagos,
        politicaSintetica({ loteo: () => resuelto(lotes) }),
      ),
    );
    expect(resultado.entradas.map((e) => e.recordId)).toEqual([
      'PAT_R0',
      'PAT_R1',
      'PAT_R2',
      'PAT_R1',
      'PAT_R2',
    ]);
    expect(
      resultado.entradas
        .filter((e) => e.recordId === 'PAT_R2')
        .map((e) => e.valores['r2_numeroLote']),
    ).toEqual(['0001', '0002']);
    expect(resultado.totales.cantidadPagos).toBe(2);
    expect(resultado.totales.totalImporte).toBe(246_912n);
    expect(resultado.totales.importesPorLote).toEqual([123_456n, 123_456n]);
  });
});

describe('mapper Patagonia · validaciones de entrada', () => {
  it('rechaza lista vacía', () => {
    const resultado = mapearPatagonia(
      perfilPatagonia(),
      parametrosSinteticos(),
      [],
      politicaSintetica(),
    );
    expect(codigos(resultado)).toContain('SIN_PAGOS');
  });

  it('rechaza perfil, fechas, envío y concepto inválidos', () => {
    expect(
      codigos(
        mapearPatagonia(
          perfilPatagonia('12345'),
          parametrosSinteticos(),
          [pagoSintetico(0)],
          politicaSintetica(),
        ),
      ),
    ).toContain('NUMERO_EMPRESA_INVALIDO');
    expect(
      codigos(
        mapearPatagonia(
          perfilPatagonia(),
          parametrosSinteticos({ fechaPresentacion: '2026-10-27' }),
          [pagoSintetico(0)],
          politicaSintetica(),
        ),
      ),
    ).toContain('FECHA_INVALIDA');
    expect(
      codigos(
        mapearPatagonia(
          perfilPatagonia(),
          parametrosSinteticos({ numeroEnvio: '99' }),
          [pagoSintetico(0)],
          politicaSintetica(),
        ),
      ),
    ).toContain('NUMERO_ENVIO_PROHIBIDO');
    expect(
      codigos(
        mapearPatagonia(
          perfilPatagonia(),
          parametrosSinteticos({ concepto: '' }),
          [pagoSintetico(0)],
          politicaSintetica(),
        ),
      ),
    ).toContain('TEXTO_VACIO');
  });

  // F14-D.3 · PC-12 parcial: un concepto fuera de la política bloquea el mapeo en
  // r1_concepto y no se genera ningún byte (el serializador tampoco produce archivo).
  it.each([
    ['HAB.05/00', 'CONCEPTO_CARACTER_NO_ADMITIDO'],
    ['haberes', 'CONCEPTO_CARACTER_NO_ADMITIDO'],
    ['AÑO', 'CONCEPTO_CARACTER_NO_ADMITIDO'],
    ['HAB  05', 'CONCEPTO_ESPACIOS_INVALIDOS'],
    [' HAB', 'CONCEPTO_ESPACIOS_INVALIDOS'],
    ['          ', 'TEXTO_VACIO'],
    ['HABERES 2026', 'LONGITUD_EXCEDIDA'],
  ] as const)('concepto R1 %j bloquea el mapeo con %s y sin bytes', (concepto, codigo) => {
    const pagos = [pagoSintetico(0)];
    const mapeo = mapearPatagonia(
      perfilPatagonia(),
      parametrosSinteticos({ concepto }),
      pagos,
      politicaSintetica(),
    );
    expect(mapeo.ok).toBe(false);
    expect(errores(mapeo)).toContainEqual({ codigo, campoId: 'r1_concepto' });
    const archivo = serializarPatagonia(
      perfilPatagonia(),
      parametrosSinteticos({ concepto }),
      pagos,
      politicaSintetica(),
    );
    expect(archivo.ok).toBe(false);
    expect(archivo).not.toHaveProperty('value');
  });

  it('concepto R1 válido se escribe tal cual en 7–16 de cada R1, relleno a la derecha', () => {
    const mapeo = exito(
      mapearPatagonia(
        perfilPatagonia(),
        parametrosSinteticos({ concepto: 'SUELDO 11' }),
        [pagoSintetico(0)],
        politicaSintetica(),
      ),
    );
    expect(entrada(mapeo, 'PAT_R1')['r1_concepto']).toBe('SUELDO 11');
  });

  it('rechaza campos de cuenta/documento inválidos', () => {
    const pagos = [
      pagoSintetico(0, {
        numeroCuenta: '12345678901',
        codigoBanco: '34',
        codigoSucursal: '000001',
        numeroDocumento: 'x',
      }),
    ];
    const resultado = mapearPatagonia(
      perfilPatagonia(),
      parametrosSinteticos(),
      pagos,
      politicaSintetica(),
    );
    expect(codigos(resultado)).toEqual(
      expect.arrayContaining(['LONGITUD_INVALIDA', 'DIGITO_INVALIDO']),
    );
    expect(errores(resultado).some((e) => e.campoId === 'r2_codigoBanco')).toBe(true);
    expect(errores(resultado).some((e) => e.campoId === 'r2_codigoSucursal')).toBe(true);
  });

  it('rechaza neto cero, negativo o fuera de layout', () => {
    const casos = [0n, -1n, 100_000_000_000n];
    for (const neto of casos) {
      const resultado = mapearPatagonia(
        perfilPatagonia(),
        parametrosSinteticos(),
        [pagoSintetico(0, { neto: neto as Centavos })],
        politicaSintetica(),
      );
      expect(codigos(resultado)).toContain(neto > 0n ? 'NETO_EXCEDE_LAYOUT' : 'NETO_NO_POSITIVO');
    }
  });
});

describe('mapper Patagonia · decisiones abiertas', () => {
  it('la política productiva resuelve loteo, nombre y provincia y solo deja abierto PAT-7/P-09/P-10', () => {
    const resultado = mapearPatagonia(
      perfilPatagonia(),
      parametrosSinteticos(),
      [pagoSintetico(0)],
      POLITICA_PATAGONIA_PRODUCTIVA,
    );
    const pendientes = errores(resultado).filter(
      (error) => error.codigo === 'POLITICA_SIN_RESOLUCION',
    );
    expect(pendientes).not.toEqual(
      expect.arrayContaining([expect.objectContaining({ punto: 'P-20' })]),
    );
    expect(pendientes).not.toEqual(
      expect.arrayContaining([expect.objectContaining({ punto: 'PAT-9/P-14' })]),
    );
    expect(pendientes).toEqual([expect.objectContaining({ punto: 'PAT-7/P-09/P-10' })]);
  });

  it('PAT-7/P-09/P-10 no se resuelve por default', () => {
    const resultado = mapearPatagonia(
      perfilPatagonia(),
      parametrosSinteticos(),
      [pagoSintetico(0)],
      politicaSintetica({ tipoLiquidacion: () => sinResolucion('PAT-7/P-09/P-10') }),
    );
    expect(errores(resultado)).toEqual([
      expect.objectContaining({
        codigo: 'POLITICA_SIN_RESOLUCION',
        punto: 'PAT-7/P-09/P-10',
        campoId: 'r2_tipoLiquidacion',
      }),
    ]);
  });

  it('una política sintética todavía puede informar PAT-9/P-14 sin resolución', () => {
    const resultado = mapearPatagonia(
      perfilPatagonia(),
      parametrosSinteticos(),
      [pagoSintetico(0)],
      politicaSintetica({ nombre: () => sinResolucion('PAT-9/P-14') }),
    );
    expect(errores(resultado)).toEqual([
      expect.objectContaining({
        codigo: 'POLITICA_SIN_RESOLUCION',
        punto: 'PAT-9/P-14',
        campoId: 'r2_apellidoNombre',
      }),
    ]);
  });

  it('PAT-15 no se resuelve por default', () => {
    const resultado = mapearPatagonia(
      perfilPatagonia(),
      parametrosSinteticos(),
      [pagoSintetico(0)],
      politicaSintetica({ versionLote: () => sinResolucion('PAT-15') }),
    );
    expect(errores(resultado)).toEqual([
      expect.objectContaining({
        codigo: 'POLITICA_SIN_RESOLUCION',
        punto: 'PAT-15',
        campoId: 'r1_version',
      }),
    ]);
  });

  it('PAT-16 no se resuelve por default cuando falta el legajo', () => {
    const resultado = mapearPatagonia(
      perfilPatagonia(),
      parametrosSinteticos(),
      [pagoSintetico(0, { legajo: null })],
      politicaSintetica({ comprobanteNoInformado: () => sinResolucion('PAT-16') }),
    );
    expect(errores(resultado)).toEqual([
      expect.objectContaining({
        codigo: 'POLITICA_SIN_RESOLUCION',
        punto: 'PAT-16',
        campoId: 'r2_numeroComprobante',
      }),
    ]);
  });

  it('PAT-4: con tipo 004 usa la provincia del dato y no llama a la política', () => {
    const resultado = exito(
      mapearPatagonia(
        perfilPatagonia(),
        parametrosSinteticos(),
        [pagoSintetico(0, { tipoDocumento: '004', provinciaDocumento: '02' })],
        politicaSintetica({
          provinciaNoAplica: () => {
            throw new Error('no debe resolver PAT-4 con tipo 004');
          },
        }),
      ),
    );
    expect(entrada(resultado, 'PAT_R2')['r2_provinciaDocumento']).toBe('02');
  });

  it('PAT-4: con tipo 004 exige provincia', () => {
    const resultado = mapearPatagonia(
      perfilPatagonia(),
      parametrosSinteticos(),
      [pagoSintetico(0, { tipoDocumento: '004', provinciaDocumento: null })],
      politicaSintetica(),
    );
    expect(errores(resultado)).toEqual([
      expect.objectContaining({
        codigo: 'PROVINCIA_INVALIDA',
        campoId: 'r2_provinciaDocumento',
      }),
    ]);
  });

  it('PAT-4: con tipo distinto no acepta provincia informada', () => {
    const resultado = mapearPatagonia(
      perfilPatagonia(),
      parametrosSinteticos(),
      [pagoSintetico(0, { tipoDocumento: '001', provinciaDocumento: '02' })],
      politicaSintetica(),
    );
    expect(codigos(resultado)).toContain('PROVINCIA_NO_CORRESPONDE');
  });

  it('PAT-4: sin provincia y tipo distinto, la política debe resolver', () => {
    const resultado = mapearPatagonia(
      perfilPatagonia(),
      parametrosSinteticos(),
      [pagoSintetico(0)],
      politicaSintetica({ provinciaNoAplica: () => sinResolucion('PAT-4') }),
    );
    expect(errores(resultado)).toEqual([
      expect.objectContaining({
        codigo: 'POLITICA_SIN_RESOLUCION',
        punto: 'PAT-4',
        campoId: 'r2_provinciaDocumento',
      }),
    ]);
  });
});

describe('mapper Patagonia · campos derivados y políticas', () => {
  it('usa el legajo como comprobante cuando es directamente utilizable', () => {
    const resultado = exito(
      mapearPatagonia(
        perfilPatagonia(),
        parametrosSinteticos(),
        [pagoSintetico(0, { legajo: '0007' })],
        politicaSintetica({
          comprobanteNoInformado: () => {
            throw new Error('no debe usarse la política de PAT-16');
          },
        }),
      ),
    );
    expect(entrada(resultado, 'PAT_R2')['r2_numeroComprobante']).toBe('0007');
  });

  it('PAT-16: con legajo ausente usa la resolución explícita', () => {
    const resultado = exito(
      mapearPatagonia(
        perfilPatagonia(),
        parametrosSinteticos(),
        [pagoSintetico(0, { legajo: null })],
        politicaSintetica({ comprobanteNoInformado: () => resuelto('0000007') }),
      ),
    );
    expect(entrada(resultado, 'PAT_R2')['r2_numeroComprobante']).toBe('0000007');
  });

  it('PAT-16: un legajo presente inválido bloquea y no llama a la política', () => {
    for (const legajo of ['', '12345678', 'ABCD']) {
      const resultado = mapearPatagonia(
        perfilPatagonia(),
        parametrosSinteticos(),
        [pagoSintetico(0, { legajo })],
        politicaSintetica({
          comprobanteNoInformado: () => {
            throw new Error('no debe usarse la política con un legajo inválido');
          },
        }),
      );
      expect(errores(resultado)).toEqual([
        expect.objectContaining({
          codigo: 'COMPROBANTE_INVALIDO',
          campoId: 'r2_numeroComprobante',
        }),
      ]);
    }
  });

  it('valida el nombre generado por la política, sin recomponerlo', () => {
    const resultado = mapearPatagonia(
      perfilPatagonia(),
      parametrosSinteticos(),
      [pagoSintetico(0)],
      politicaSintetica({
        nombre: () =>
          resuelto({
            original: 'Pérez Ana',
            generado: 'Pérez ANA',
            transformado: true,
            truncado: false,
          }),
      }),
    );
    expect(codigos(resultado)).toContain('NOMBRE_CARACTER_NO_RESPALDADO');
  });

  it('valida la versión resuelta por PAT-15', () => {
    const resultado = mapearPatagonia(
      perfilPatagonia(),
      parametrosSinteticos(),
      [pagoSintetico(0)],
      politicaSintetica({ versionLote: () => resuelto('123456789') }),
    );
    expect(codigos(resultado)).toContain('VERSION_INVALIDA');
  });

  it('valida el tipo de liquidación sin imponer un catálogo DR/XL (PAT-7 abierta)', () => {
    const resultado = mapearPatagonia(
      perfilPatagonia(),
      parametrosSinteticos(),
      [pagoSintetico(0)],
      politicaSintetica({ tipoLiquidacion: () => resuelto('005') }),
    );
    expect(resultado.ok).toBe(true);
    if (resultado.ok) {
      expect(entrada(resultado.value, 'PAT_R2')['r2_tipoLiquidacion']).toBe('005');
    }
  });

  it('usa el código de banco del pago y no hardcodea 034 en R2 (PAT-17)', () => {
    const resultado = exito(
      mapearPatagonia(
        perfilPatagonia(),
        parametrosSinteticos(),
        [pagoSintetico(0, { codigoBanco: '007' })],
        politicaSintetica(),
      ),
    );
    expect(entrada(resultado, 'PAT_R2')['r2_codigoBanco']).toBe('007');
    expect(ISSUES_PATAGONIA['PAT-17'].estado).toBe('INTERPRETACION_PENDIENTE');

    const [r0] = crearRegistrosPatagonia(parametrosSinteticos());
    expect(r0.fields.find((campo) => campo.id === 'r0_codigoBanco')?.fixedValue).toBe('034');
  });

  it('PC-02: ALFANUMERICA es la hipótesis confirmada y conserva el valor del maestro', () => {
    const pagos = [pagoSintetico(0, { codigoDependencia: 'DEP01' })];
    const alfanumerica = exito(
      mapearPatagonia(
        perfilPatagonia(),
        parametrosSinteticos({ hipotesisDependenciaPat2: 'ALFANUMERICA' }),
        pagos,
        politicaSintetica(),
      ),
    );
    expect(entrada(alfanumerica, 'PAT_R2')['r2_codigoDependencia']).toBe('DEP01');
    expect(ISSUES_PATAGONIA['PAT-2'].estado).toBe('CONFIRMADA');
  });

  it('la dependencia proviene del pago (maestro) y no se reemplaza por un default', () => {
    const resultado = exito(
      mapearPatagonia(
        perfilPatagonia(),
        parametrosSinteticos({ hipotesisDependenciaPat2: 'ALFANUMERICA' }),
        [pagoSintetico(0, { codigoDependencia: 'DEP99' })],
        politicaSintetica(),
      ),
    );
    expect(entrada(resultado, 'PAT_R2')['r2_codigoDependencia']).toBe('DEP99');

    const vacio = mapearPatagonia(
      perfilPatagonia(),
      parametrosSinteticos({ hipotesisDependenciaPat2: 'ALFANUMERICA' }),
      [pagoSintetico(0, { codigoDependencia: '' })],
      politicaSintetica(),
    );
    expect(codigos(vacio)).toContain('DEPENDENCIA_INVALIDA');

    const conGuion = mapearPatagonia(
      perfilPatagonia(),
      parametrosSinteticos({ hipotesisDependenciaPat2: 'ALFANUMERICA' }),
      [pagoSintetico(0, { codigoDependencia: 'DEP-01' })],
      politicaSintetica(),
    );
    expect(codigos(conGuion)).toContain('DEPENDENCIA_INVALIDA');
  });

  it('NUMERICA sigue rechazando valores alfanuméricos (hipótesis histórica)', () => {
    const pagos = [pagoSintetico(0, { codigoDependencia: 'A-1' })];
    const numerica = mapearPatagonia(
      perfilPatagonia(),
      parametrosSinteticos({ hipotesisDependenciaPat2: 'NUMERICA' }),
      pagos,
      politicaSintetica(),
    );
    expect(codigos(numerica)).toContain('DEPENDENCIA_INVALIDA');
  });

  it('la aptitud distingue la hipótesis confirmada de la histórica', () => {
    const confirmada = aptitudPatagonia(
      crearSpecPatagoniaB2(parametrosSinteticos({ hipotesisDependenciaPat2: 'ALFANUMERICA' })),
    );
    expect(confirmada.generadorHabilitado).toBe(true);
    expect(confirmada.bloqueos).toEqual([]);

    const historica = aptitudPatagonia(
      crearSpecPatagoniaB2(parametrosSinteticos({ hipotesisDependenciaPat2: 'NUMERICA' })),
    );
    expect(historica.generadorHabilitado).toBe(false);
    expect(historica.bloqueos).toHaveLength(1);
    expect(ISSUES_PATAGONIA['PAT-1'].estado).toBe('CONFIRMADA');
    expect(ISSUES_PATAGONIA['PAT-2'].estado).toBe('CONFIRMADA');
    const resultado = exito(
      mapearPatagonia(
        perfilPatagonia(),
        parametrosSinteticos(),
        [pagoSintetico(0)],
        politicaSintetica(),
      ),
    );
    expect(resultado.entradas.length).toBeGreaterThan(0);
  });

  it('rechaza un loteo que no cubre exactamente los pagos', () => {
    const pagos = [pagoSintetico(0), pagoSintetico(1)];
    const resultado = mapearPatagonia(
      perfilPatagonia(),
      parametrosSinteticos(),
      pagos,
      politicaSintetica({ loteo: () => resuelto([loteSintetico('0001', [requerido(pagos[0])])]) }),
    );
    expect(codigos(resultado)).toContain('LOTEO_NO_COINCIDE_CON_PAGOS');
  });

  it('conserva la ubicación de los errores de loteo', () => {
    const pago = pagoSintetico(0);
    const resultado = mapearPatagonia(
      perfilPatagonia(),
      parametrosSinteticos(),
      [pago],
      politicaSintetica({
        loteo: () => resuelto([loteSintetico('1', [pago])]),
      }),
    );
    expect(errores(resultado)).toEqual([
      expect.objectContaining({
        codigo: 'NUMERO_LOTE_INVALIDO',
        indiceLote: 0,
        campoId: 'r1_numeroLote',
      }),
    ]);
  });

  it('PAT-5: acepta 01, 09, 71 y 97; rechaza 00, 98, 99 y una cifra', () => {
    for (const numeroEnvio of ['01', '09', '71', '97']) {
      const aceptado = mapearPatagonia(
        perfilPatagonia(),
        parametrosSinteticos({ numeroEnvio }),
        [pagoSintetico(0)],
        politicaSintetica(),
      );
      expect(aceptado.ok).toBe(true);
    }
    for (const numeroEnvio of ['00', '98', '99']) {
      const rechazado = mapearPatagonia(
        perfilPatagonia(),
        parametrosSinteticos({ numeroEnvio }),
        [pagoSintetico(0)],
        politicaSintetica(),
      );
      expect(codigos(rechazado)).toContain('NUMERO_ENVIO_PROHIBIDO');
    }
    for (const numeroEnvio of ['1', '9', 'A', '']) {
      const rechazado = mapearPatagonia(
        perfilPatagonia(),
        parametrosSinteticos({ numeroEnvio }),
        [pagoSintetico(0)],
        politicaSintetica(),
      );
      expect(codigos(rechazado)).toContain('NUMERO_ENVIO_INVALIDO');
    }
  });
});
