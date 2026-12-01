// D-104 (F14-E): circuito completo Excel Finnegans + maestro sintéticos → importación →
// conciliación → selección → parámetros → aptitud → serializador → inspector → manifiesto.
// Los bytes se verifican con un decodificador independiente (posiciones de docs/04 §3) y se
// comparan con la corrida importada. También cubre cada rechazo del escenario autorizado.
import { describe, expect, it } from 'vitest';
import { produccionPatagoniaHabilitada } from '../../src/banks/patagonia-b2';
import { calcularHuella } from '../../src/import/huella';
import type { DecisionOperador } from '../../src/reconciliation';
import { conFinnegans, conMaestro, type EstadoCorrida } from '../../src/run/corrida';
import { editarMaestro } from '../../src/run/edicionMaestro';
import {
  escenarioAutorizadoDeCorrida,
  prepararTxtSinteticoCorridaPatagonia,
  serializarManifiestoTxtSinteticoPatagonia,
  type ResultadoTxtSinteticoCorridaPatagonia,
  type TxtSinteticoCorridaPatagoniaPreparado,
} from '../../src/run/txtSinteticoCorridaPatagonia';
import { leerFinnegansDeArchivo, leerMaestroDeArchivo } from '../../src/ui/orquestacion';
import { finnegansXlsx, maestroXlsx, textoDeCelda } from '../fixtures/synthetic/escenarios';
import {
  escenarioTxtPatagonia,
  ID_ESCENARIO_TXT_PATAGONIA,
} from '../fixtures/synthetic/escenarioTxtPatagonia';
import { perfilV3Golden } from '../fixtures/synthetic/goldenPatagonia';
import { demostracionIntegral } from '../fixtures/synthetic/escenarios';
import {
  centavosDeCampo,
  decodificarPatagoniaIndependiente,
} from './decodificadorPatagoniaIndependiente';
import {
  archivosEscenarioAutorizado,
  conSelecciones,
  corridaAutorizadaLista,
  corridaImportada,
  PARAMETROS_SINTETICOS,
} from './helpersTxtSinteticoPatagonia';

/** SHA-256 del TXT del escenario con `PARAMETROS_SINTETICOS` (registrado en D-104). */
const SHA_TXT_ESCENARIO = '9e91052905c1b8b419dd7992e03c2d615a36419cd1d17aaa2c62500b0c923884';
const BYTES_TXT_ESCENARIO = 9 * 202;

function preparado(
  resultado: ResultadoTxtSinteticoCorridaPatagonia,
): TxtSinteticoCorridaPatagoniaPreparado {
  if (resultado.estado !== 'PREPARADO') {
    throw new Error(`se esperaba PREPARADO y llegó ${resultado.codigo}`);
  }
  return resultado;
}

async function generar(estado?: EstadoCorrida) {
  return prepararTxtSinteticoCorridaPatagonia(
    estado ?? (await corridaAutorizadaLista()),
    PARAMETROS_SINTETICOS,
  );
}

function normalizado(texto: string): string {
  return texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase();
}

describe('D-104 · TXT sintético Patagonia desde la corrida importada', () => {
  it('Excel → TXT: prepara bytes, nombre sintético y manifiesto sin marcas productivas', async () => {
    const resultado = preparado(await generar());

    expect(resultado.nombreArchivo).toBe(
      `PRUEBA_SINTETICA_PATAGONIA_${ID_ESCENARIO_TXT_PATAGONIA}.TXT`,
    );
    expect(resultado.bytes.byteLength).toBe(BYTES_TXT_ESCENARIO);
    expect(await calcularHuella(resultado.bytes)).toBe(SHA_TXT_ESCENARIO);
    expect(resultado.manifiesto).toMatchObject({
      escenario: ID_ESCENARIO_TXT_PATAGONIA,
      nombreArchivo: resultado.nombreArchivo,
      registros: { total: 9, r0: 1, r1: 1, r2: 7 },
      cantidadLotes: 1,
      cantidadPagos: 7,
      cantidadBytes: BYTES_TXT_ESCENARIO,
      sha256: SHA_TXT_ESCENARIO,
      formato: {
        longitudRegistro: 200,
        codificacion: 'ASCII',
        bom: false,
        separador: 'CRLF',
        separadorFinal: true,
        estadoPat14: 'INTERPRETACION_PENDIENTE',
      },
      parametros: { ...PARAMETROS_SINTETICOS },
      productivo: false,
      homologado: false,
    });
    expect(resultado.productivo).toBe(false);
    expect(resultado.homologado).toBe(false);
    expect(produccionPatagoniaHabilitada()).toBe(false);
    expect(JSON.parse(serializarManifiestoTxtSinteticoPatagonia(resultado.manifiesto))).toEqual(
      resultado.manifiesto,
    );
  });

  it('es determinista: misma corrida y parámetros → mismos bytes y SHA', async () => {
    const a = preparado(await generar());
    const b = preparado(await generar());
    expect(b.bytes).toEqual(a.bytes);
    expect(b.manifiesto.sha256).toBe(a.manifiesto.sha256);
  });

  it('el decodificador independiente reconstruye R0, R1 y R2 con los parámetros y el perfil', async () => {
    const { bytes, manifiesto } = preparado(await generar());
    const archivo = decodificarPatagoniaIndependiente(bytes);

    expect(archivo.separadorFinal).toBe(true);
    expect(archivo.lineas).toHaveLength(9);
    expect(archivo.r0).toMatchObject({
      tipo: '0',
      codigoBanco: '034',
      numeroEmpresa: '1234',
      fechaPresentacion: '20261201',
      numeroEnvio: '01',
      cantidadLotes: '0001',
      tipoAcreditacion: '0',
      version: ' '.repeat(8),
      numeroEmpresaFinal: '1234',
    });
    expect(archivo.lotes).toHaveLength(1);
    const [lote] = archivo.lotes;
    expect(lote?.r1).toMatchObject({
      tipo: '1',
      numeroLote: '0001',
      tipoMovimiento: '2',
      concepto: 'HAB1126'.padEnd(10, ' '),
      cantidadLote: '007',
      fechaAcreditacion: '20261204',
      numeroEnvio: '01',
      version: ' '.repeat(8),
      numeroEmpresa: '1234',
    });
    for (const r2 of lote?.r2 ?? []) {
      expect(r2).toMatchObject({
        tipo: '2',
        numeroLote: '0001',
        codigoBanco: '034',
        tipoDocumento: '001',
        provinciaDocumento: '00',
        tipoLiquidacion: '001',
        espacio: ' ',
        espacios: ' '.repeat(93),
        numeroEmpresa: '1234',
      });
    }
    // Importes: R0 = R1 = Σ R2 = total del manifiesto.
    const sumaR2 = (lote?.r2 ?? []).reduce((total, r2) => total + centavosDeCampo(r2.importe), 0n);
    expect(centavosDeCampo(archivo.r0.importeLotes)).toBe(sumaR2);
    expect(centavosDeCampo(lote?.r1.importeLote ?? '')).toBe(sumaR2);
    expect(sumaR2.toString()).toBe(manifiesto.importeTotalCentavos);
  });

  it('cada R2 corresponde a una fila Patagonia de la corrida importada (importe, cuenta, nombre)', async () => {
    const { bytes } = preparado(await generar());
    const r2s = decodificarPatagoniaIndependiente(bytes).lotes.flatMap((lote) => lote.r2);
    const { filas, registros, netosPatagoniaCentavos } = escenarioTxtPatagonia();
    const patagonia = filas
      .map((fila, indice) => ({ fila, registro: registros[indice] }))
      .filter(({ fila }) => fila.Banco === 'BANCO PATAGONIA S.A.');

    expect(r2s).toHaveLength(patagonia.length);
    expect(patagonia).toHaveLength(netosPatagoniaCentavos.length);
    patagonia.forEach(({ fila, registro }, indice) => {
      const r2 = r2s.find(
        (candidato) => candidato.comprobante === textoDeCelda(fila.Legajo).padStart(7, '0'),
      );
      expect(r2).toBeDefined();
      expect(centavosDeCampo(r2?.importe ?? '')).toBe(netosPatagoniaCentavos[indice]);
      if (registro === undefined) throw new Error('registro sintético ausente');
      expect(r2?.numeroCuenta).toBe(textoDeCelda(registro.PAT_NUMERO_CUENTA));
      expect(r2?.codigoSucursal).toBe(textoDeCelda(registro.PAT_CODIGO_SUCURSAL));
      expect(r2?.tipoCuenta).toBe(textoDeCelda(registro.PAT_TIPO_CUENTA));
      expect(r2?.numeroDocumento).toBe(
        textoDeCelda(registro.PAT_NUMERO_DOCUMENTO).padStart(17, '0'),
      );
      expect(r2?.codigoDependencia).toBe(
        textoDeCelda(registro.PAT_CODIGO_DEPENDENCIA).padEnd(15, ' '),
      );
      expect(r2?.apellidoNombre).toBe(
        normalizado(`${textoDeCelda(fila.Apellido)} ${textoDeCelda(fila.Nombre)}`).padEnd(20, ' '),
      );
    });
  });

  it('identifica el escenario solo con la corrida autorizada', async () => {
    expect((await escenarioAutorizadoDeCorrida(await corridaAutorizadaLista()))?.id).toBe(
      ID_ESCENARIO_TXT_PATAGONIA,
    );
    const demo = demostracionIntegral().valida;
    const otra = await corridaImportada({
      ...archivosEscenarioAutorizado(),
      finnegans: finnegansXlsx(demo.filas),
      maestro: maestroXlsx(demo.registros),
    });
    expect(await escenarioAutorizadoDeCorrida(otra)).toBeNull();
  });
});

describe('D-104 · rechazos del TXT sintético desde la corrida', () => {
  async function codigo(estado: EstadoCorrida, parametros = PARAMETROS_SINTETICOS) {
    const resultado = await prepararTxtSinteticoCorridaPatagonia(estado, parametros);
    expect('bytes' in resultado).toBe(false);
    return resultado.estado === 'RECHAZADO' ? resultado.codigo : null;
  }

  it('Finnegans no autorizado (otro archivo, aunque el maestro sea el autorizado)', async () => {
    const { filas } = escenarioTxtPatagonia();
    const modificado = filas.map((fila, indice) =>
      indice === 0 ? { ...fila, Neto: '1.00' } : fila,
    );
    const estado = await corridaImportada({
      ...archivosEscenarioAutorizado(),
      finnegans: finnegansXlsx(modificado),
    });
    expect(await codigo(conSelecciones(estado))).toBe('ESCENARIO_NO_AUTORIZADO');
  });

  it('la demo integral (otra nómina sintética) no habilita la descarga', async () => {
    const demo = demostracionIntegral().valida;
    const estado = await corridaImportada({
      ...archivosEscenarioAutorizado(),
      finnegans: finnegansXlsx(demo.filas),
      maestro: maestroXlsx(demo.registros),
    });
    expect(await codigo(estado)).toBe('ESCENARIO_NO_AUTORIZADO');
  });

  it('maestro de otro origen con el Finnegans autorizado', async () => {
    const { registros } = escenarioTxtPatagonia();
    const otro = registros.map((registro, indice) =>
      indice === 0 ? { ...registro, PAT_CODIGO_DEPENDENCIA: '200' } : registro,
    );
    const estado = await corridaImportada({
      ...archivosEscenarioAutorizado(),
      maestro: maestroXlsx(otro),
    });
    expect(await codigo(conSelecciones(estado))).toBe('MAESTRO_NO_AUTORIZADO');
  });

  it('maestro editado después de importar', async () => {
    const estado = await corridaAutorizadaLista();
    const registro = estado.maestroRevision?.registros[0];
    if (registro === undefined) throw new Error('sin registros');
    const edicion = editarMaestro(estado, registro, 'PAT_CODIGO_DEPENDENCIA', 'DEP900');
    if (!edicion.ok) throw new Error('la edición sintética debía aplicarse');
    expect(await codigo(edicion.value.estado)).toBe('MAESTRO_EDITADO');
  });

  it('perfil distinto del perfil sintético del escenario, o ausente', async () => {
    const otroPerfil = await corridaImportada({
      ...archivosEscenarioAutorizado(),
      perfil: JSON.stringify(perfilV3Golden()),
    });
    expect(await codigo(conSelecciones(otroPerfil))).toBe('PERFIL_NO_AUTORIZADO');
    const sinPerfil = { ...(await corridaAutorizadaLista()), perfil: null };
    expect(await codigo(sinPerfil)).toBe('PERFIL_NO_AUTORIZADO');
  });

  it('maestro con otro contenido bajo la huella de archivo autorizada', async () => {
    const autorizada = await corridaAutorizadaLista();
    const { registros } = escenarioTxtPatagonia();
    const otro = await leerMaestroDeArchivo(
      maestroXlsx(registros.map((r, i) => (i === 0 ? { ...r, PAT_CODIGO_DEPENDENCIA: '200' } : r))),
    );
    if (!otro.ok) throw new Error('XLSX sintético ilegible');
    const adulterada = conMaestro(autorizada, otro.value.lectura, autorizada.huellaMaestro ?? '');
    expect(await codigo(conSelecciones(adulterada))).toBe('CONTENIDO_NO_AUTORIZADO');
  });

  it('decisiones del operador sobre las filas no se admiten en el escenario autorizado', async () => {
    const autorizada = await corridaAutorizadaLista();
    const decision = { id: 'd-1' } as unknown as DecisionOperador;
    expect(await codigo({ ...autorizada, decisiones: [decision] })).toBe('DECISIONES_NO_ADMITIDAS');
  });
  it('parámetros de envío inválidos o incompletos', async () => {
    const estado = await corridaAutorizadaLista();
    expect(await codigo(estado, { ...PARAMETROS_SINTETICOS, numeroEnvio: '99' })).toBe(
      'PARAMETROS_INVALIDOS',
    );
    expect(await codigo(estado, { ...PARAMETROS_SINTETICOS, concepto: 'HAB.11/26' })).toBe(
      'PARAMETROS_INVALIDOS',
    );
    expect(await codigo(estado, { ...PARAMETROS_SINTETICOS, fechaAcreditacion: '' })).toBe(
      'PARAMETROS_INVALIDOS',
    );
  });

  it('sin selección explícita del tipo de liquidación no hay bytes', async () => {
    const sinSeleccion = await corridaImportada(archivosEscenarioAutorizado());
    expect(await codigo(sinSeleccion)).toBe('APTITUD_RECHAZADA');
  });
});

// Hallazgo Codex P2 (F14-E): la huella del XLSX Finnegans es un texto guardado junto a la
// lectura. Estas regresiones reemplazan las filas importadas CONSERVANDO artificialmente la
// huella autorizada y mantienen cantidades (y, cuando corresponde, la suma total): todas deben
// impedir la generación.
describe('D-104 · filas Finnegans adulteradas bajo la huella autorizada', () => {
  type Fila = ReturnType<typeof escenarioTxtPatagonia>['filas'][number];

  const IMPORTES = [
    'Remunerativo',
    'No remunerativo',
    'Descuento',
    'Contribucion',
    'Neto',
  ] as const;
  const IDENTIDAD = ['Cuil', 'Apellido', 'Nombre', 'Legajo', 'Legajoapellidonombre'] as const;

  function intercambiar(
    filas: readonly Fila[],
    a: number,
    b: number,
    campos: readonly (keyof Fila)[],
  ) {
    const copia = [...filas];
    const filaA = copia[a];
    const filaB = copia[b];
    if (filaA === undefined || filaB === undefined) throw new Error('índices fuera de rango');
    const deA = Object.fromEntries(campos.map((campo) => [campo, filaA[campo]]));
    const deB = Object.fromEntries(campos.map((campo) => [campo, filaB[campo]]));
    copia[a] = { ...filaA, ...deB };
    copia[b] = { ...filaB, ...deA };
    return copia;
  }

  function centavos(texto: string): bigint {
    const [enteros = '0', decimales = '00'] = texto.split('.');
    return BigInt(enteros) * 100n + BigInt(decimales.padEnd(2, '0'));
  }

  function texto(valor: bigint): string {
    return `${(valor / 100n).toString()}.${(valor % 100n).toString().padStart(2, '0')}`;
  }

  /** Suma `delta` al remunerativo y al neto: la fila sigue siendo coherente. */
  function ajustar(fila: Fila, delta: bigint): Fila {
    return {
      ...fila,
      Remunerativo: texto(centavos(textoDeCelda(fila.Remunerativo)) + delta),
      Neto: texto(centavos(textoDeCelda(fila.Neto)) + delta),
    };
  }

  async function adulterar(cambiar: (filas: readonly Fila[]) => readonly Fila[]) {
    const autorizada = await corridaAutorizadaLista();
    const otra = await leerFinnegansDeArchivo(
      finnegansXlsx(cambiar(escenarioTxtPatagonia().filas)),
    );
    if (!otra.ok) throw new Error('XLSX sintético ilegible');
    expect(otra.value.lectura.lineas).toHaveLength(autorizada.finnegans?.lineas.length ?? -1);
    return conSelecciones(
      conFinnegans(autorizada, otra.value.lectura, autorizada.huellaFinnegans ?? ''),
    );
  }

  async function rechazo(estado: EstadoCorrida) {
    const resultado = await prepararTxtSinteticoCorridaPatagonia(estado, PARAMETROS_SINTETICOS);
    expect('bytes' in resultado).toBe(false);
    return resultado.estado === 'RECHAZADO' ? resultado.codigo : null;
  }

  it('intercambio de importes entre dos empleados Patagonia (misma suma y cantidad)', async () => {
    expect(await rechazo(await adulterar((f) => intercambiar(f, 0, 1, IMPORTES)))).toBe(
      'CONTENIDO_NO_AUTORIZADO',
    );
  });

  it('un importe cambia y otro compensa: la suma total se conserva', async () => {
    const estado = await adulterar((f) =>
      f.map((fila, i) =>
        i === 0 ? ajustar(fila, 10_000n) : i === 1 ? ajustar(fila, -10_000n) : fila,
      ),
    );
    expect(await rechazo(estado)).toBe('CONTENIDO_NO_AUTORIZADO');
  });

  it('intercambio de identidades completas (CUIL, nombre y legajo) entre dos filas', async () => {
    expect(await rechazo(await adulterar((f) => intercambiar(f, 2, 3, IDENTIDAD)))).toBe(
      'CONTENIDO_NO_AUTORIZADO',
    );
  });

  it('legajo distinto en una fila', async () => {
    const estado = await adulterar((f) =>
      f.map((fila, i) => (i === 0 ? { ...fila, Legajo: `0${textoDeCelda(fila.Legajo)}` } : fila)),
    );
    expect(await rechazo(estado)).toBe('CONTENIDO_NO_AUTORIZADO');
  });

  it('banco intercambiado entre una fila Patagonia y una Nación', async () => {
    expect(await rechazo(await adulterar((f) => intercambiar(f, 0, 9, ['Banco'])))).toBe(
      'CONTENIDO_NO_AUTORIZADO',
    );
  });

  it('descripción intercambiada entre filas (mismas cantidades por concepto)', async () => {
    expect(await rechazo(await adulterar((f) => intercambiar(f, 0, 6, ['Descripcion'])))).toBe(
      'CONTENIDO_NO_AUTORIZADO',
    );
  });

  it('un campo importado que no llega al TXT (legajo-apellido-nombre) también invalida', async () => {
    // `Centrodecosto` no se importa (no forma parte de `PayrollLine`) y por eso no puede influir;
    // un campo importado, aunque no se serialice, sí queda ligado al contenido autorizado.
    const estado = await adulterar((f) =>
      f.map((fila, i) => (i === 5 ? { ...fila, Legajoapellidonombre: 'OTRO TEXTO' } : fila)),
    );
    expect(await rechazo(estado)).toBe('CONTENIDO_NO_AUTORIZADO');
  });
});
