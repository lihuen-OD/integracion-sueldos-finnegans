// F15-H1 · correcciones de la revisión adversarial R3 (Codex, `needs-attention`):
// - HIGH: el manifiesto exportaba los parámetros completos, incluidos los campos de texto libre
//   BNA (`infoCriterioEmpresa`, `referenciaUnivoca`) y Patagonia (`concepto`); un identificador
//   personal escrito ahí aparecía en el JSON.
// - MEDIUM: `bytesCoincidenConManifiesto` verificaba una copia mientras el llamador conservaba
//   el `Uint8Array` mutable que luego usaría para descargar.
// Identificadores con forma de CUIL/DNI armados en ejecución (sintéticos, D-042).
import { describe, expect, it } from 'vitest';
import { calcularHuella } from '../../src/import/huella';
import {
  copiaBytesArchivoTecnico,
  generarArchivoTecnico,
  autorizarDescargaTecnica,
  instantaneaVigente,
  serializarManifiestoGeneracionTecnica,
  type ArchivoTecnicoGenerado,
  type EntradaGeneracionTecnica,
  type ControlVigenciaDescarga,
  type ResultadoGeneracionTecnica,
} from '../../src/run/generacionTecnica';
import type { Hallazgo } from '../../src/domain/incidencias';
import { conPerfil, type EstadoCorrida } from '../../src/run/corrida';
import { ESCENARIO_TECNICO_A } from '../fixtures/synthetic/escenarioGeneracionTecnica';
import {
  corridaTecnicaLista,
  PARAMETROS_BNA_TECNICOS,
  PARAMETROS_PATAGONIA_TECNICOS,
  controlFijo,
  descargaCapturada,
} from './helpersGeneracionTecnica';

const CUIL_SINTETICO = ['20', '31415926', '5'].join('');
const DNI_SINTETICO = ['27', '182818'].join('');

function generado(resultado: ResultadoGeneracionTecnica): ArchivoTecnicoGenerado {
  if (resultado.estado !== 'GENERADO_TECNICO') {
    throw new Error(`${resultado.codigo} ${String(resultado.detalle)}`);
  }
  return resultado;
}

function json(valor: unknown): string {
  return JSON.stringify(valor, (_clave, dato: unknown) =>
    typeof dato === 'bigint' ? dato.toString() : dato,
  );
}

async function bnaCon(infoCriterioEmpresa: string, referenciaUnivoca: string) {
  const corrida = await corridaTecnicaLista(ESCENARIO_TECNICO_A);
  return generarArchivoTecnico({
    banco: 'BNA_GT_HABERES',
    corrida,
    parametros: { ...PARAMETROS_BNA_TECNICOS, infoCriterioEmpresa, referenciaUnivoca },
  });
}

describe('R3 HIGH · el manifiesto no exporta texto libre ni identificadores', () => {
  it('BNA: CUIL y DNI sintéticos en criterio y referencia no aparecen en el JSON', async () => {
    const archivo = generado(await bnaCon(`CUIL ${CUIL_SINTETICO}`, CUIL_SINTETICO));
    const texto = serializarManifiestoGeneracionTecnica(archivo.manifiesto);
    expect(texto).not.toContain(CUIL_SINTETICO);
    expect(json(archivo)).not.toContain(CUIL_SINTETICO);
    expect(archivo.manifiesto.parametros).toEqual({
      fechaCompensacion: PARAMETROS_BNA_TECNICOS.fechaCompensacion,
      numeroEnvio: PARAMETROS_BNA_TECNICOS.numeroEnvio,
      camposLibresOmitidos: ['infoCriterioEmpresa', 'referenciaUnivoca'],
    });
    expect(texto).not.toContain('"infoCriterioEmpresa":');
    expect(texto).not.toContain('"referenciaUnivoca":');

    const conDni = generado(await bnaCon(`DNI ${DNI_SINTETICO}`, DNI_SINTETICO));
    expect(serializarManifiestoGeneracionTecnica(conDni.manifiesto)).not.toContain(DNI_SINTETICO);
  });

  it('BNA: la huella conserva la trazabilidad de los parámetros completos sin publicarlos', async () => {
    const a = generado(await bnaCon(`CUIL ${CUIL_SINTETICO}`, CUIL_SINTETICO));
    const b = generado(await bnaCon(`CUIL ${CUIL_SINTETICO}`, CUIL_SINTETICO));
    const c = generado(await bnaCon('PAGO DE HABERES', 'HABERES DIC2026'));
    expect(a.manifiesto.origen.huellaParametros).toBe(b.manifiesto.origen.huellaParametros);
    expect(a.manifiesto.origen.huellaParametros).not.toBe(c.manifiesto.origen.huellaParametros);
    // El texto libre sí forma parte de los bytes del TXT: el SHA lo identifica.
    expect(a.sha256).not.toBe(c.sha256);
  });

  it('Patagonia: un documento sintético en el concepto no aparece en el JSON', async () => {
    const corrida = await corridaTecnicaLista(ESCENARIO_TECNICO_A);
    const archivo = generado(
      await generarArchivoTecnico({
        banco: 'PATAGONIA_B2',
        corrida,
        parametros: { ...PARAMETROS_PATAGONIA_TECNICOS, concepto: DNI_SINTETICO },
      }),
    );
    const texto = serializarManifiestoGeneracionTecnica(archivo.manifiesto);
    expect(texto).not.toContain(DNI_SINTETICO);
    expect(json(archivo)).not.toContain(DNI_SINTETICO);
    expect(archivo.manifiesto.parametros).toMatchObject({ camposLibresOmitidos: ['concepto'] });
  });

  it('los rechazos y diagnósticos tampoco contienen el texto libre', async () => {
    // Referencia demasiado larga (16 > 15): el mapper la rechaza.
    const bna = await bnaCon('PAGO DE HABERES', `${CUIL_SINTETICO}ABCDE`);
    expect(bna.estado).toBe('RECHAZADO');
    expect(json(bna)).not.toContain(CUIL_SINTETICO);

    // Concepto demasiado largo para Patagonia (11 > 10): parámetros inválidos.
    const corrida = await corridaTecnicaLista(ESCENARIO_TECNICO_A);
    const patagonia = await generarArchivoTecnico({
      banco: 'PATAGONIA_B2',
      corrida,
      parametros: { ...PARAMETROS_PATAGONIA_TECNICOS, concepto: CUIL_SINTETICO },
    });
    expect(patagonia).toMatchObject({ estado: 'RECHAZADO', codigo: 'PARAMETROS_INVALIDOS' });
    expect(json(patagonia)).not.toContain(CUIL_SINTETICO);
  });

  it('propiedades extra de los parámetros no se propagan al manifiesto ni a la huella', async () => {
    const corrida = await corridaTecnicaLista(ESCENARIO_TECNICO_A);
    const limpio = generado(
      await generarArchivoTecnico({
        banco: 'BNA_GT_HABERES',
        corrida,
        parametros: PARAMETROS_BNA_TECNICOS,
      }),
    );
    const conExtra = generado(
      await generarArchivoTecnico({
        banco: 'BNA_GT_HABERES',
        corrida,
        parametros: { ...PARAMETROS_BNA_TECNICOS, cuilEmpleado: CUIL_SINTETICO },
      } as EntradaGeneracionTecnica),
    );
    expect(json(conExtra)).not.toContain(CUIL_SINTETICO);
    expect(conExtra.manifiesto.origen.huellaParametros).toBe(
      limpio.manifiesto.origen.huellaParametros,
    );
  });
});

async function casoBna(): Promise<{
  archivo: ArchivoTecnicoGenerado;
  entrada: EntradaGeneracionTecnica;
}> {
  const entrada: EntradaGeneracionTecnica = {
    banco: 'BNA_GT_HABERES',
    corrida: await corridaTecnicaLista(ESCENARIO_TECNICO_A),
    parametros: PARAMETROS_BNA_TECNICOS,
  };
  return { archivo: generado(await generarArchivoTecnico(entrada)), entrada };
}

describe('R3 MEDIUM · los bytes verificados son exactamente los descargables', () => {
  it('el archivo no expone bytes mutables y está congelado', async () => {
    const { archivo } = await casoBna();
    expect('bytes' in archivo).toBe(false);
    expect(Object.isFrozen(archivo)).toBe(true);
    expect(Object.isFrozen(archivo.manifiesto)).toBe(true);
    expect(Object.isFrozen(archivo.manifiesto.parametros)).toBe(true);
    expect(() => {
      (archivo.manifiesto as { sha256: string }).sha256 = '0'.repeat(64);
    }).toThrow(TypeError);
  });

  it('mutar copias mientras la autorización está pendiente no cambia el contenido entregado', async () => {
    const { archivo, entrada } = await casoBna();
    const antes = copiaBytesArchivoTecnico(archivo);
    if (antes === null) throw new Error('sin contenido');
    const pendiente = descargaCapturada(archivo, entrada);
    // Mutaciones durante los cálculos asíncronos (instantánea y SHA-256).
    antes.fill(0x39);
    copiaBytesArchivoTecnico(archivo)?.fill(0x30);
    const descarga = await pendiente;
    expect(await calcularHuella(descarga.txt)).toBe(archivo.manifiesto.sha256);
    expect(descarga.txt.byteLength).toBe(archivo.manifiesto.cantidadBytes);
    expect(descarga.contenido.nombreTxt).toBe(archivo.manifiesto.nombreArchivo);
    expect(descarga.contenido.txt.type).toBe('text/plain');
    expect(JSON.parse(descarga.manifiesto)).toMatchObject({ sha256: archivo.sha256 });
  });

  it('mutar una copia después no altera descargas posteriores', async () => {
    const { archivo, entrada } = await casoBna();
    const primera = await descargaCapturada(archivo, entrada);
    copiaBytesArchivoTecnico(archivo)?.fill(0x41);
    const segunda = await descargaCapturada(archivo, entrada);
    expect(segunda.txt).toEqual(primera.txt);
  });

  it('un objeto que imita un archivo técnico no es descargable', async () => {
    const { archivo, entrada } = await casoBna();
    const imitacion = { ...archivo } as ArchivoTecnicoGenerado;
    expect(await autorizarDescargaTecnica(imitacion, controlFijo(entrada))).toEqual({
      estado: 'NO_AUTORIZADA',
      motivo: 'ARCHIVO_DESCONOCIDO',
    });
    expect(copiaBytesArchivoTecnico(imitacion)).toBeNull();
  });
});

/**
 * Control de vigencia mutable: simula la interfaz (estado actual leído en cada llamada,
 * contador de revisión y señal de desmontaje).
 */
function controlMutable(entrada: EntradaGeneracionTecnica) {
  const estado = { entrada, revision: 7 };
  const abort = new AbortController();
  const control: ControlVigenciaDescarga = {
    entradaActual: () => estado.entrada,
    revisionActual: () => estado.revision,
    revisionEsperada: 7,
    senal: abort.signal,
  };
  return { estado, abort, control };
}

function conPerfilModificado(corrida: EstadoCorrida): EstadoCorrida {
  const perfil = corrida.perfil;
  if (perfil?.schemaVersion !== '3') throw new Error('perfil v3 esperado');
  return conPerfil(corrida, { ...perfil, nombreEmpresa: 'OTRA EMPRESA SINTETICA' });
}

describe('R2 P2 · vigencia de la corrida durante la preparación de la descarga', () => {
  it('sin cambios: autoriza y entrega una sola vez', async () => {
    const { archivo, entrada } = await casoBna();
    const { control } = controlMutable(entrada);
    const autorizacion = await autorizarDescargaTecnica(archivo, control);
    if (autorizacion.estado !== 'AUTORIZADA') throw new Error(autorizacion.motivo);
    expect('contenido' in autorizacion).toBe(false);
    let entregas = 0;
    expect(autorizacion.entregar(() => (entregas += 1))).toEqual({ estado: 'ENTREGADA' });
    expect(autorizacion.entregar(() => (entregas += 1))).toEqual({
      estado: 'NO_ENTREGADA',
      motivo: 'YA_ENTREGADA',
    });
    expect(entregas).toBe(1);
  });

  it.each<[string, (entrada: EntradaGeneracionTecnica) => EntradaGeneracionTecnica]>([
    [
      'parámetros',
      (entrada) =>
        ({
          ...entrada,
          parametros: { ...PARAMETROS_BNA_TECNICOS, numeroEnvio: '2' },
        }) as EntradaGeneracionTecnica,
    ],
    [
      'texto libre de los parámetros',
      (entrada) =>
        ({
          ...entrada,
          parametros: { ...PARAMETROS_BNA_TECNICOS, referenciaUnivoca: 'OTRA REFERENCIA' },
        }) as EntradaGeneracionTecnica,
    ],
    [
      'corrida (selección retirada)',
      (entrada) => ({
        ...entrada,
        corrida: { ...entrada.corrida, seleccionIdentificadorHaberesBna: null },
      }),
    ],
    ['perfil', (entrada) => ({ ...entrada, corrida: conPerfilModificado(entrada.corrida) })],
  ])('cambio de %s mientras la preparación está pendiente: no autoriza', async (_caso, cambiar) => {
    const { archivo, entrada } = await casoBna();
    const { estado, control } = controlMutable(entrada);
    const pendiente = autorizarDescargaTecnica(archivo, control);
    estado.entrada = cambiar(entrada);
    const resultado = await pendiente;
    expect(resultado.estado).toBe('NO_AUTORIZADA');
    expect('entregar' in resultado).toBe(false);
  });

  it('reemplazo de la corrida por otro objeto (aunque igual) durante la espera: falla cerrado', async () => {
    const { archivo, entrada } = await casoBna();
    const { estado, control } = controlMutable(entrada);
    const pendiente = autorizarDescargaTecnica(archivo, control);
    // La interfaz reemplaza la corrida en cada cambio: otro objeto exige volver a autorizar.
    estado.entrada = { ...entrada, corrida: { ...entrada.corrida } };
    expect(await pendiente).toEqual({ estado: 'NO_AUTORIZADA', motivo: 'ENTRADA_CAMBIADA' });
  });

  it('cambio de revisión de la interfaz durante la espera: no autoriza', async () => {
    const { archivo, entrada } = await casoBna();
    const { estado, control } = controlMutable(entrada);
    const pendiente = autorizarDescargaTecnica(archivo, control);
    estado.revision += 1;
    expect(await pendiente).toEqual({ estado: 'NO_AUTORIZADA', motivo: 'REVISION_CAMBIADA' });
  });

  it('cancelación o desmontaje durante la espera: no autoriza', async () => {
    const { archivo, entrada } = await casoBna();
    const { abort, control } = controlMutable(entrada);
    const pendiente = autorizarDescargaTecnica(archivo, control);
    abort.abort();
    expect(await pendiente).toEqual({ estado: 'NO_AUTORIZADA', motivo: 'CANCELADA' });
  });

  it('ya cancelada o con revisión distinta al iniciar: no autoriza', async () => {
    const { archivo, entrada } = await casoBna();
    const cancelada = controlMutable(entrada);
    cancelada.abort.abort();
    expect(await autorizarDescargaTecnica(archivo, cancelada.control)).toEqual({
      estado: 'NO_AUTORIZADA',
      motivo: 'CANCELADA',
    });
    const otraRevision = controlMutable(entrada);
    otraRevision.estado.revision = 99;
    expect(await autorizarDescargaTecnica(archivo, otraRevision.control)).toEqual({
      estado: 'NO_AUTORIZADA',
      motivo: 'REVISION_CAMBIADA',
    });
  });

  it('corrida obsoleta desde el inicio: no autoriza por instantánea', async () => {
    const { archivo, entrada } = await casoBna();
    const otra: EntradaGeneracionTecnica = {
      ...entrada,
      corrida: conPerfilModificado(entrada.corrida),
    };
    expect(await autorizarDescargaTecnica(archivo, controlFijo(otra))).toEqual({
      estado: 'NO_AUTORIZADA',
      motivo: 'INSTANTANEA_OBSOLETA',
    });
  });

  it.each<[string, (ctx: ReturnType<typeof controlMutable>) => void, string]>([
    [
      'parámetros',
      (ctx) => {
        ctx.estado.entrada = {
          ...ctx.estado.entrada,
          parametros: { ...PARAMETROS_BNA_TECNICOS, numeroEnvio: '3' },
        } as EntradaGeneracionTecnica;
      },
      'ENTRADA_CAMBIADA',
    ],
    [
      'perfil',
      (ctx) => {
        ctx.estado.entrada = {
          ...ctx.estado.entrada,
          corrida: conPerfilModificado(ctx.estado.entrada.corrida),
        };
      },
      'ENTRADA_CAMBIADA',
    ],
    [
      'revisión de la interfaz',
      (ctx) => {
        ctx.estado.revision += 1;
      },
      'REVISION_CAMBIADA',
    ],
    [
      'desmontaje',
      (ctx) => {
        ctx.abort.abort();
      },
      'CANCELADA',
    ],
  ])(
    'cambio de %s entre la autorización y la entrega: no invoca la descarga',
    async (_caso, cambiar, motivo) => {
      const { archivo, entrada } = await casoBna();
      const ctx = controlMutable(entrada);
      const autorizacion = await autorizarDescargaTecnica(archivo, ctx.control);
      if (autorizacion.estado !== 'AUTORIZADA') throw new Error(autorizacion.motivo);
      cambiar(ctx);
      let invocada = false;
      expect(
        autorizacion.entregar(() => {
          invocada = true;
        }),
      ).toEqual({ estado: 'NO_ENTREGADA', motivo });
      expect(invocada).toBe(false);
    },
  );
});

// R2 #3 P2 (Codex, F15-H1): la instantánea omitía `maestro.hallazgos`. Una corrida con la
// misma huella del archivo del maestro y los mismos registros, pero con un hallazgo global
// bloqueante agregado, producía la misma instantánea y la descarga se autorizaba.
const HALLAZGO_GLOBAL_BLOQUEANTE: Hallazgo = Object.freeze({
  codigo: 'VERSION_MAESTRO_NO_SOPORTADA',
  nivel: 'BLOQUEANTE',
  objetivo: 'GLOBAL',
  refs: [],
  detalle: 'Hallazgo global sintético agregado por la prueba.',
});

/** Otra lectura del maestro con la MISMA huella de archivo y los mismos registros. */
function conHallazgoMaestro(corrida: EstadoCorrida, hallazgo: Hallazgo): EstadoCorrida {
  const maestro = corrida.maestro;
  if (maestro === null) throw new Error('maestro esperado');
  return {
    ...corrida,
    maestro: { ...maestro, hallazgos: [...maestro.hallazgos, hallazgo] },
    huellaMaestro: corrida.huellaMaestro,
    maestroRevision: corrida.maestroRevision,
  };
}

async function casoBanco(banco: EntradaGeneracionTecnica['banco']): Promise<{
  archivo: ArchivoTecnicoGenerado;
  entrada: EntradaGeneracionTecnica;
}> {
  const corrida = await corridaTecnicaLista(ESCENARIO_TECNICO_A);
  const entrada: EntradaGeneracionTecnica =
    banco === 'BNA_GT_HABERES'
      ? { banco, corrida, parametros: PARAMETROS_BNA_TECNICOS }
      : { banco, corrida, parametros: PARAMETROS_PATAGONIA_TECNICOS };
  return { archivo: generado(await generarArchivoTecnico(entrada)), entrada };
}

describe('R2 #3 P2 · los hallazgos del maestro forman parte de la vigencia', () => {
  it.each(['BNA_GT_HABERES', 'PATAGONIA_B2'] as const)(
    '%s: la corrida con el hallazgo bloqueante no genera (es una corrida no apta)',
    async (banco) => {
      const { entrada } = await casoBanco(banco);
      const bloqueada = {
        ...entrada,
        corrida: conHallazgoMaestro(entrada.corrida, HALLAZGO_GLOBAL_BLOQUEANTE),
      };
      expect((await generarArchivoTecnico(bloqueada)).estado).toBe('RECHAZADO');
    },
  );

  it.each(['BNA_GT_HABERES', 'PATAGONIA_B2'] as const)(
    '%s: hallazgo bloqueante agregado antes de autorizar (misma huella del Excel): no autoriza',
    async (banco) => {
      const { archivo, entrada } = await casoBanco(banco);
      const corrida = conHallazgoMaestro(entrada.corrida, HALLAZGO_GLOBAL_BLOQUEANTE);
      expect(corrida.huellaMaestro).toBe(entrada.corrida.huellaMaestro);
      expect(corrida.maestroRevision).toBe(entrada.corrida.maestroRevision);
      expect(await instantaneaVigente(archivo, { ...entrada, corrida })).toBe(false);
      expect(await autorizarDescargaTecnica(archivo, controlFijo({ ...entrada, corrida }))).toEqual(
        { estado: 'NO_AUTORIZADA', motivo: 'INSTANTANEA_OBSOLETA' },
      );
    },
  );

  it.each(['BNA_GT_HABERES', 'PATAGONIA_B2'] as const)(
    '%s: hallazgo no bloqueante agregado también invalida la preparación',
    async (banco) => {
      const { archivo, entrada } = await casoBanco(banco);
      const corrida = conHallazgoMaestro(entrada.corrida, {
        ...HALLAZGO_GLOBAL_BLOQUEANTE,
        codigo: 'FILAS_VACIAS_IGNORADAS',
        nivel: 'INFORMACION',
      });
      expect(await instantaneaVigente(archivo, { ...entrada, corrida })).toBe(false);
    },
  );

  it('cambio de hallazgos del maestro durante la espera: no autoriza', async () => {
    const { archivo, entrada } = await casoBanco('PATAGONIA_B2');
    const { estado, control } = controlMutable(entrada);
    const pendiente = autorizarDescargaTecnica(archivo, control);
    estado.entrada = {
      ...entrada,
      corrida: conHallazgoMaestro(entrada.corrida, HALLAZGO_GLOBAL_BLOQUEANTE),
    };
    expect((await pendiente).estado).toBe('NO_AUTORIZADA');
  });

  it('la huella de hallazgos no depende de la identidad del objeto ni publica su contenido', async () => {
    const { archivo, entrada } = await casoBanco('BNA_GT_HABERES');
    const maestro = entrada.corrida.maestro;
    if (maestro === null) throw new Error('maestro esperado');
    // Copia estructural idéntica: misma instantánea (la huella es por contenido).
    const copia: EstadoCorrida = {
      ...entrada.corrida,
      maestro: { ...maestro, hallazgos: maestro.hallazgos.map((h) => ({ ...h })) },
    };
    expect(await instantaneaVigente(archivo, { ...entrada, corrida: copia })).toBe(true);
    const texto = serializarManifiestoGeneracionTecnica(archivo.manifiesto);
    expect(archivo.manifiesto.origen.huellaHallazgosMaestro).toMatch(/^[0-9a-f]{64}$/);
    expect(texto).not.toContain('detalle');
    expect(texto).not.toContain('refs');
  });

  it.each(['BNA_GT_HABERES', 'PATAGONIA_B2'] as const)(
    '%s: corrida vigente sin cambios: autoriza y entrega el mismo TXT',
    async (banco) => {
      const { archivo, entrada } = await casoBanco(banco);
      const descarga = await descargaCapturada(archivo, entrada);
      expect(await calcularHuella(descarga.txt)).toBe(archivo.manifiesto.sha256);
    },
  );
});
