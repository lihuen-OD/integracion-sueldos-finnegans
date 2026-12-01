// F15-H1 (D-106 punto 8): correspondencia registro ↔ pago sobre BYTES, para ambos bancos.
// Se parte de un TXT técnico válido generado desde una corrida importada y se lo altera de
// formas que CONSERVAN los totales (intercambio de importes, cuentas, documentos o registros
// completos entre dos empleados). El inspector existente las acepta —sus controles son de
// totales y estructura—; la correspondencia debe rechazarlas en el campo exacto.
import { describe, expect, it } from 'vitest';
import {
  crearSpecBna,
  inspeccionarBna,
  verificarCorrespondenciaBna,
  type EntradaCorrespondenciaBna,
} from '../../src/banks/bna';
import { campoDeSpec, inspeccionarArchivo, type FileSpec } from '../../src/banks/fixed-width';
import {
  crearSpecPatagoniaB2,
  inspeccionarPatagonia,
  verificarCorrespondenciaPatagonia,
  type EntradaCorrespondenciaPatagonia,
} from '../../src/banks/patagonia-b2';
import { resuelto } from '../../src/banks/patagonia-b2/politica';
import { serializarPatagonia } from '../../src/banks/patagonia-b2';
import type { Centavos } from '../../src/domain/money';
import { conciliarCorrida } from '../../src/run/conciliacionCorrida';
import type { EstadoCorrida } from '../../src/run/corrida';
import { evaluarGeneracionTecnicaBna, generarTecnicoBna } from '../../src/run/generacionBna';
import {
  evaluarGeneracionTecnicaPatagonia,
  generarTecnicoPatagonia,
} from '../../src/run/generacionPatagonia';
import { FORMATO_FISICO_TECNICO_BNA } from '../../src/run/generacionTecnica';
import { CONFIGURACION_TECNICA_VISTA_PREVIA_PATAGONIA } from '../../src/run/vistaPreviaPatagonia';
import { ESCENARIO_TECNICO_A } from '../fixtures/synthetic/escenarioGeneracionTecnica';
import {
  corridaTecnicaLista,
  PARAMETROS_BNA_TECNICOS,
  PARAMETROS_PATAGONIA_TECNICOS,
} from './helpersGeneracionTecnica';

const ID_R2_PATAGONIA = 'PAT_R2';
const ID_R2_BNA = 'BNA_R2';

async function conciliacion(estado: EstadoCorrida) {
  const resultado = await conciliarCorrida(estado);
  if (!resultado.ok) throw new Error(resultado.error);
  return resultado.value;
}

async function casoPatagonia() {
  const estado = await corridaTecnicaLista(ESCENARIO_TECNICO_A);
  const entrada = {
    perfil: estado.perfil,
    conciliacion: await conciliacion(estado),
    parametros: {
      ...CONFIGURACION_TECNICA_VISTA_PREVIA_PATAGONIA,
      ...PARAMETROS_PATAGONIA_TECNICOS,
    },
    seleccionLiquidacionPatagonia: estado.seleccionLiquidacionPatagonia,
    huellaFinnegans: estado.huellaFinnegans,
  };
  const evaluacion = evaluarGeneracionTecnicaPatagonia(entrada);
  const generado = generarTecnicoPatagonia(entrada);
  if (evaluacion.estado !== 'LISTO_TECNICAMENTE' || generado.estado !== 'GENERADO') {
    throw new Error(`${evaluacion.estado} / ${generado.estado}`);
  }
  const datos: EntradaCorrespondenciaPatagonia = {
    perfil: evaluacion.perfil,
    parametros: evaluacion.parametros,
    pagos: evaluacion.pagos,
    politica: evaluacion.politica,
  };
  return { bytes: generado.bytes, datos, spec: crearSpecPatagoniaB2(evaluacion.parametros) };
}

async function casoBna() {
  const estado = await corridaTecnicaLista(ESCENARIO_TECNICO_A);
  const entrada = {
    perfil: estado.perfil,
    conciliacion: await conciliacion(estado),
    parametros: { ...FORMATO_FISICO_TECNICO_BNA, ...PARAMETROS_BNA_TECNICOS },
    seleccionIdentificadorHaberesBna: estado.seleccionIdentificadorHaberesBna,
    huellaFinnegans: estado.huellaFinnegans,
  };
  const evaluacion = evaluarGeneracionTecnicaBna(entrada);
  const generado = generarTecnicoBna(entrada);
  if (evaluacion.estado !== 'LISTO_TECNICAMENTE' || generado.estado !== 'GENERADO') {
    throw new Error(`${evaluacion.estado} / ${generado.estado}`);
  }
  const datos: EntradaCorrespondenciaBna = {
    perfil: evaluacion.perfil,
    parametros: evaluacion.parametros,
    pagos: evaluacion.pagos,
    politica: evaluacion.politica,
  };
  return { bytes: generado.bytes, datos, spec: crearSpecBna(evaluacion.parametros) };
}

/** Offsets de los registros de un tipo, leídos de los bytes. */
function offsets(spec: FileSpec, bytes: Uint8Array, registroId: string): number[] {
  const parseado = inspeccionarArchivo(spec, bytes);
  if (!parseado.ok) throw new Error('bytes ilegibles');
  return parseado.value.registros
    .filter((registro) => registro.registroId === registroId)
    .map((registro) => registro.offset);
}

/** Intercambia los bytes de `campos` entre los registros `a` y `b` del tipo dado. */
function intercambiarCampos(
  spec: FileSpec,
  bytes: Uint8Array,
  registroId: string,
  campos: readonly string[],
  a: number,
  b: number,
): Uint8Array {
  const copia = bytes.slice();
  const lista = offsets(spec, bytes, registroId);
  const [offsetA, offsetB] = [lista[a], lista[b]];
  if (offsetA === undefined || offsetB === undefined) throw new Error('registro inexistente');
  for (const campoId of campos) {
    const campo = campoDeSpec(spec, registroId, campoId);
    if (campo === undefined) throw new Error(`campo inexistente ${campoId}`);
    for (let p = campo.start - 1; p < campo.end; p += 1) {
      const temporal = copia[offsetA + p] ?? 0;
      copia[offsetA + p] = copia[offsetB + p] ?? 0;
      copia[offsetB + p] = temporal;
    }
  }
  return copia;
}

/** Intercambia registros completos (200 bytes) `a` y `b` del tipo dado. */
function intercambiarRegistros(
  spec: FileSpec,
  bytes: Uint8Array,
  registroId: string,
  a: number,
  b: number,
): Uint8Array {
  const copia = bytes.slice();
  const lista = offsets(spec, bytes, registroId);
  const [offsetA, offsetB] = [lista[a], lista[b]];
  if (offsetA === undefined || offsetB === undefined) throw new Error('registro inexistente');
  copia.set(bytes.subarray(offsetB, offsetB + 200), offsetA);
  copia.set(bytes.subarray(offsetA, offsetA + 200), offsetB);
  return copia;
}

function campos(errores: readonly { campoId?: string; indicePago?: number }[]) {
  return errores.map((error) => `${String(error.indicePago)}:${error.campoId ?? ''}`).sort();
}

describe('F15-H1 · correspondencia registro ↔ pago · Patagonia B.2', () => {
  it('el TXT técnico válido corresponde campo por campo a sus pagos', async () => {
    const { bytes, datos } = await casoPatagonia();
    const resultado = verificarCorrespondenciaPatagonia(bytes, datos);
    expect(resultado.ok).toBe(true);
    if (!resultado.ok) return;
    expect(resultado.value.pagosVerificados).toBe(ESCENARIO_TECNICO_A.patagonia);
    expect(resultado.value.registrosVerificados).toBe(1 + 1 + ESCENARIO_TECNICO_A.patagonia);
    // 6 campos R0 + 8 por R1 + 14 por R2.
    expect(resultado.value.camposComparados).toBe(6 + 8 + 14 * ESCENARIO_TECNICO_A.patagonia);
  });

  it('importes intercambiados con el mismo total: el inspector acepta, la correspondencia rechaza', async () => {
    const { bytes, datos, spec } = await casoPatagonia();
    const alterado = intercambiarCampos(spec, bytes, ID_R2_PATAGONIA, ['r2_importeNeto'], 0, 1);
    expect(alterado).not.toEqual(bytes);
    expect(inspeccionarPatagonia(alterado, datos.parametros).ok).toBe(true);
    const resultado = verificarCorrespondenciaPatagonia(alterado, datos);
    expect(resultado.ok).toBe(false);
    if (resultado.ok) return;
    expect(resultado.error.every((error) => error.codigo === 'CAMPO_NO_CORRESPONDE')).toBe(true);
    expect(campos(resultado.error)).toEqual(['0:r2_importeNeto', '1:r2_importeNeto']);
  });

  it('cuentas intercambiadas: rechaza en tipo, número, banco y sucursal de ambos pagos', async () => {
    const { bytes, datos, spec } = await casoPatagonia();
    const alterado = intercambiarCampos(
      spec,
      bytes,
      ID_R2_PATAGONIA,
      ['r2_numeroCuenta', 'r2_codigoSucursal'],
      1,
      3,
    );
    expect(inspeccionarPatagonia(alterado, datos.parametros).ok).toBe(true);
    const resultado = verificarCorrespondenciaPatagonia(alterado, datos);
    expect(resultado.ok).toBe(false);
    if (resultado.ok) return;
    expect(campos(resultado.error)).toEqual([
      '1:r2_codigoSucursal',
      '1:r2_numeroCuenta',
      '3:r2_codigoSucursal',
      '3:r2_numeroCuenta',
    ]);
  });

  it('identidades intercambiadas (documento y nombre): rechaza', async () => {
    const { bytes, datos, spec } = await casoPatagonia();
    const alterado = intercambiarCampos(
      spec,
      bytes,
      ID_R2_PATAGONIA,
      ['r2_numeroDocumento', 'r2_apellidoNombre', 'r2_numeroComprobante'],
      0,
      4,
    );
    expect(inspeccionarPatagonia(alterado, datos.parametros).ok).toBe(true);
    const resultado = verificarCorrespondenciaPatagonia(alterado, datos);
    expect(resultado.ok).toBe(false);
    if (resultado.ok) return;
    expect(new Set(resultado.error.map((error) => error.indicePago))).toEqual(new Set([0, 4]));
    expect(new Set(resultado.error.map((error) => error.campoId))).toEqual(
      new Set(['r2_numeroDocumento', 'r2_apellidoNombre', 'r2_numeroComprobante']),
    );
  });

  it('registros completos intercambiados: el inspector acepta, la correspondencia rechaza', async () => {
    const { bytes, datos, spec } = await casoPatagonia();
    const alterado = intercambiarRegistros(spec, bytes, ID_R2_PATAGONIA, 0, 2);
    expect(inspeccionarPatagonia(alterado, datos.parametros).ok).toBe(true);
    const resultado = verificarCorrespondenciaPatagonia(alterado, datos);
    expect(resultado.ok).toBe(false);
    if (resultado.ok) return;
    expect(new Set(resultado.error.map((error) => error.indicePago))).toEqual(new Set([0, 2]));
  });

  it('pagos de la corrida con importes intercambiados frente a bytes correctos: rechaza', async () => {
    const { bytes, datos } = await casoPatagonia();
    const [primero, segundo, ...resto] = datos.pagos;
    if (primero === undefined || segundo === undefined) throw new Error('faltan pagos');
    const pagos = [
      { ...primero, neto: segundo.neto },
      { ...segundo, neto: primero.neto },
      ...resto,
    ];
    const resultado = verificarCorrespondenciaPatagonia(bytes, { ...datos, pagos });
    expect(resultado.ok).toBe(false);
  });

  it('un registro de menos o de más: rechaza sin comparar campos sueltos', async () => {
    const { bytes, datos } = await casoPatagonia();
    const resultado = verificarCorrespondenciaPatagonia(bytes, {
      ...datos,
      pagos: datos.pagos.slice(0, -1),
    });
    expect(resultado.ok).toBe(false);
  });

  it('lotes: varios R1 verifican cantidad e importe por lote; un pago movido de lote se rechaza', async () => {
    const { datos } = await casoPatagonia();
    // Política de prueba con lotes de 2 pagos (la productiva usa un lote): ejercita R1 múltiples.
    const politica = {
      ...datos.politica,
      loteo: (pagos: typeof datos.pagos) =>
        resuelto(
          Array.from({ length: Math.ceil(pagos.length / 2) }, (_valor, indice) => ({
            numeroLote: String(indice + 1).padStart(4, '0'),
            pagos: pagos.slice(indice * 2, indice * 2 + 2),
          })),
        ),
    };
    const archivo = serializarPatagonia(datos.perfil, datos.parametros, datos.pagos, politica);
    if (!archivo.ok) throw new Error('serialización de prueba');
    const conLotes = { ...datos, politica };
    const valido = verificarCorrespondenciaPatagonia(archivo.value.bytes, conLotes);
    expect(valido.ok).toBe(true);
    if (valido.ok) expect(valido.value.lotesVerificados).toBe(3);

    // Mismo total general, pero el importe de un pago pasa a otro lote: lotes y pagos difieren.
    const spec = crearSpecPatagoniaB2(datos.parametros);
    const alterado = intercambiarCampos(
      spec,
      archivo.value.bytes,
      ID_R2_PATAGONIA,
      ['r2_importeNeto'],
      0,
      2,
    );
    const resultado = verificarCorrespondenciaPatagonia(alterado, conLotes);
    expect(resultado.ok).toBe(false);
    if (resultado.ok) return;
    expect(campos(resultado.error)).toEqual(['0:r2_importeNeto', '2:r2_importeNeto']);
  });

  it('los diagnósticos no contienen valores de fila', async () => {
    const { bytes, datos, spec } = await casoPatagonia();
    const alterado = intercambiarCampos(spec, bytes, ID_R2_PATAGONIA, ['r2_numeroCuenta'], 0, 1);
    const resultado = verificarCorrespondenciaPatagonia(alterado, datos);
    expect(resultado.ok).toBe(false);
    const texto = JSON.stringify(resultado);
    for (const pago of datos.pagos) {
      expect(texto).not.toContain(pago.numeroCuenta);
      expect(texto).not.toContain(pago.numeroDocumento);
    }
  });
});

describe('F15-H1 · correspondencia registro ↔ pago · BNA GT200', () => {
  it('el TXT técnico válido corresponde campo por campo a sus pagos', async () => {
    const { bytes, datos } = await casoBna();
    const resultado = verificarCorrespondenciaBna(bytes, datos);
    expect(resultado.ok).toBe(true);
    if (!resultado.ok) return;
    expect(resultado.value.pagosVerificados).toBe(ESCENARIO_TECNICO_A.nacion);
    expect(resultado.value.registrosVerificados).toBe(ESCENARIO_TECNICO_A.nacion + 2);
    // 8 campos R1 + (12 + reconstrucción de CBU) por R2 + 2 R3.
    expect(resultado.value.camposComparados).toBe(8 + 13 * ESCENARIO_TECNICO_A.nacion + 2);
    expect(resultado.value.importeVerificado).toBe(
      datos.pagos.reduce((total, pago) => total + pago.neto, 0n) as Centavos,
    );
  });

  it('importes intercambiados con el mismo total: el inspector acepta, la correspondencia rechaza', async () => {
    const { bytes, datos, spec } = await casoBna();
    const alterado = intercambiarCampos(spec, bytes, ID_R2_BNA, ['r2_importe'], 0, 1);
    expect(alterado).not.toEqual(bytes);
    expect(inspeccionarBna(alterado, datos.parametros).ok).toBe(true);
    const resultado = verificarCorrespondenciaBna(alterado, datos);
    expect(resultado.ok).toBe(false);
    if (resultado.ok) return;
    expect(campos(resultado.error)).toEqual(['0:r2_importe', '1:r2_importe']);
  });

  it('CBU intercambiados: rechaza el campo y la reconstrucción de la cuenta', async () => {
    const { bytes, datos, spec } = await casoBna();
    const alterado = intercambiarCampos(
      spec,
      bytes,
      ID_R2_BNA,
      ['r2_entidad', 'r2_sucursal', 'r2_dvBloque1', 'r2_bloque2Cuenta'],
      1,
      2,
    );
    expect(inspeccionarBna(alterado, datos.parametros).ok).toBe(true);
    const resultado = verificarCorrespondenciaBna(alterado, datos);
    expect(resultado.ok).toBe(false);
    if (resultado.ok) return;
    const cuentas = resultado.error.filter((error) => error.codigo === 'CUENTA_NO_CORRESPONDE');
    expect(cuentas.map((error) => error.indicePago).sort()).toEqual([1, 2]);
    expect(
      resultado.error.some(
        (error) => error.codigo === 'CAMPO_NO_CORRESPONDE' && error.campoId === 'r2_bloque2Cuenta',
      ),
    ).toBe(true);
  });

  it('identidades intercambiadas (CUIL e identificación): rechaza', async () => {
    const { bytes, datos, spec } = await casoBna();
    const alterado = intercambiarCampos(
      spec,
      bytes,
      ID_R2_BNA,
      ['r2_numeroDocumento', 'r2_identificacionBeneficiario'],
      0,
      3,
    );
    expect(inspeccionarBna(alterado, datos.parametros).ok).toBe(true);
    const resultado = verificarCorrespondenciaBna(alterado, datos);
    expect(resultado.ok).toBe(false);
    if (resultado.ok) return;
    expect(campos(resultado.error)).toEqual([
      '0:r2_identificacionBeneficiario',
      '0:r2_numeroDocumento',
      '3:r2_identificacionBeneficiario',
      '3:r2_numeroDocumento',
    ]);
  });

  it('registros completos intercambiados: el inspector acepta, la correspondencia rechaza', async () => {
    const { bytes, datos, spec } = await casoBna();
    const alterado = intercambiarRegistros(spec, bytes, ID_R2_BNA, 0, 3);
    expect(inspeccionarBna(alterado, datos.parametros).ok).toBe(true);
    const resultado = verificarCorrespondenciaBna(alterado, datos);
    expect(resultado.ok).toBe(false);
    if (resultado.ok) return;
    expect(new Set(resultado.error.map((error) => error.indicePago))).toEqual(new Set([0, 3]));
  });

  it('pagos de la corrida con CBU intercambiados frente a bytes correctos: rechaza', async () => {
    const { bytes, datos } = await casoBna();
    const [primero, segundo, ...resto] = datos.pagos;
    if (primero === undefined || segundo === undefined) throw new Error('faltan pagos');
    const pagos = [{ ...primero, cbu: segundo.cbu }, { ...segundo, cbu: primero.cbu }, ...resto];
    const resultado = verificarCorrespondenciaBna(bytes, { ...datos, pagos });
    expect(resultado.ok).toBe(false);
  });

  it('un pago de menos: rechaza por cantidad de registros', async () => {
    const { bytes, datos } = await casoBna();
    const resultado = verificarCorrespondenciaBna(bytes, { ...datos, pagos: datos.pagos.slice(1) });
    expect(resultado).toEqual({ ok: false, error: [{ codigo: 'CANTIDAD_REGISTROS_DISTINTA' }] });
  });

  it('bytes ilegibles: rechaza sin comparar', async () => {
    const { bytes, datos } = await casoBna();
    const resultado = verificarCorrespondenciaBna(bytes.subarray(0, 150), datos);
    expect(resultado).toEqual({ ok: false, error: [{ codigo: 'ARCHIVO_ILEGIBLE' }] });
  });

  it('los diagnósticos no contienen valores de fila', async () => {
    const { bytes, datos, spec } = await casoBna();
    const alterado = intercambiarCampos(spec, bytes, ID_R2_BNA, ['r2_numeroDocumento'], 0, 1);
    const texto = JSON.stringify(verificarCorrespondenciaBna(alterado, datos));
    for (const pago of datos.pagos) {
      expect(texto).not.toContain(String(pago.cuil));
      expect(texto).not.toContain(String(pago.cbu));
    }
  });
});
