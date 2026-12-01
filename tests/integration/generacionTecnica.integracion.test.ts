// F15-H1 (D-106): generación técnica general desde Excel importados, ambos bancos. Cubre
// corridas registradas (F14-E) y NO registradas, corridas inválidas, independencia entre
// bancos, manifiesto y SHA, instantánea y compuertas productivas intactas.
import { describe, expect, it } from 'vitest';
import { produccionBnaHabilitada } from '../../src/banks/bna';
import { produccionPatagoniaHabilitada } from '../../src/banks/patagonia-b2';
import { calcularHuella } from '../../src/import/huella';
import { conciliarCorrida } from '../../src/run/conciliacionCorrida';
import { conPerfil, nuevaCorrida, type EstadoCorrida } from '../../src/run/corrida';
import { generarBna } from '../../src/run/generacionBna';
import { generarPatagonia } from '../../src/run/generacionPatagonia';
import {
  copiaBytesArchivoTecnico,
  ETIQUETA_GENERACION_TECNICA,
  FORMATO_FISICO_TECNICO_BNA,
  generarArchivoTecnico,
  instantaneaVigente,
  serializarManifiestoGeneracionTecnica,
  type ArchivoTecnicoGenerado,
  type EntradaGeneracionTecnica,
  type ResultadoGeneracionTecnica,
} from '../../src/run/generacionTecnica';
import {
  escenarioAutorizadoDeCorrida,
  prepararTxtSinteticoCorridaPatagonia,
} from '../../src/run/txtSinteticoCorridaPatagonia';
import { evaluarParametrosTecnicosBna } from '../../src/run/parametrosTecnicosBna';
import { CONFIGURACION_TECNICA_VISTA_PREVIA_PATAGONIA } from '../../src/run/vistaPreviaPatagonia';
import { finnegansXlsx, maestroXlsx } from '../fixtures/synthetic/escenarios';
import {
  archivosEscenarioTecnico,
  ESCENARIO_TECNICO_A,
  ESCENARIO_TECNICO_B,
  escenarioTecnico,
  type OpcionesEscenarioTecnico,
} from '../fixtures/synthetic/escenarioGeneracionTecnica';
import {
  conSeleccionBna,
  conSeleccionPatagonia,
  corridaTecnicaImportada,
  corridaTecnicaLista,
  PARAMETROS_BNA_TECNICOS,
  PARAMETROS_PATAGONIA_TECNICOS,
  descargaCapturada,
} from './helpersGeneracionTecnica';
import {
  corridaAutorizadaLista,
  corridaImportada,
  PARAMETROS_SINTETICOS,
} from './helpersTxtSinteticoPatagonia';

function patagonia(corrida: EstadoCorrida): EntradaGeneracionTecnica {
  return { banco: 'PATAGONIA_B2', corrida, parametros: PARAMETROS_PATAGONIA_TECNICOS };
}

function bna(corrida: EstadoCorrida): EntradaGeneracionTecnica {
  return { banco: 'BNA_GT_HABERES', corrida, parametros: PARAMETROS_BNA_TECNICOS };
}

function generado(resultado: ResultadoGeneracionTecnica): ArchivoTecnicoGenerado {
  if (resultado.estado !== 'GENERADO_TECNICO') {
    throw new Error(`${resultado.codigo} ${String(resultado.detalle)}`);
  }
  return resultado;
}

function bytesDe(archivo: ArchivoTecnicoGenerado): Uint8Array {
  const bytes = copiaBytesArchivoTecnico(archivo);
  if (bytes === null) throw new Error('archivo sin contenido registrado');
  return bytes;
}

const CRLF = '\r\n';

function lineas(bytes: Uint8Array): string[] {
  const texto = new TextDecoder('ascii').decode(bytes);
  expect(texto.endsWith(CRLF)).toBe(true);
  return texto.slice(0, -CRLF.length).split(CRLF);
}

describe.each<[string, OpcionesEscenarioTecnico]>([
  ['A', ESCENARIO_TECNICO_A],
  ['B', ESCENARIO_TECNICO_B],
])('F15-H1 · corrida no registrada %s', (_nombre, opciones) => {
  it('no es un escenario autorizado de F14-E y la ruta sintética la rechaza', async () => {
    const corrida = await corridaTecnicaLista(opciones);
    expect(await escenarioAutorizadoDeCorrida(corrida)).toBeNull();
    const sintetico = await prepararTxtSinteticoCorridaPatagonia(corrida, PARAMETROS_SINTETICOS);
    expect(sintetico).toMatchObject({ estado: 'RECHAZADO', codigo: 'ESCENARIO_NO_AUTORIZADO' });
  });

  it('Patagonia: genera un TXT B.2 técnico con sus pagos, CRLF final y manifiesto', async () => {
    const archivo = generado(
      await generarArchivoTecnico(patagonia(await corridaTecnicaLista(opciones))),
    );
    const registros = lineas(bytesDe(archivo));
    expect(registros).toHaveLength(1 + 1 + opciones.patagonia);
    expect(registros.every((registro) => registro.length === 200)).toBe(true);
    expect(registros.filter((registro) => registro.startsWith('2'))).toHaveLength(
      opciones.patagonia,
    );
    const { manifiesto } = archivo;
    expect(manifiesto.cantidadPagos).toBe(opciones.patagonia);
    expect(manifiesto.registros.porTipo).toEqual({
      PAT_R0: 1,
      PAT_R1: 1,
      PAT_R2: opciones.patagonia,
    });
    expect(manifiesto.lotes).toHaveLength(1);
    expect(manifiesto.lotes?.[0]?.importeCentavos).toBe(manifiesto.importeTotalCentavos);
    expect(manifiesto.formato).toMatchObject({
      separador: 'CRLF',
      separadorFinal: true,
      issueSeparador: 'PAT-14',
      estadoSeparador: 'INTERPRETACION_PENDIENTE',
    });
  });

  it('Nación: genera un TXT GT200 técnico con sus pagos, CRLF final y manifiesto', async () => {
    const archivo = generado(await generarArchivoTecnico(bna(await corridaTecnicaLista(opciones))));
    const registros = lineas(bytesDe(archivo));
    expect(registros).toHaveLength(opciones.nacion + 2);
    expect(registros.every((registro) => registro.length === 200)).toBe(true);
    const { manifiesto } = archivo;
    expect(manifiesto.cantidadPagos).toBe(opciones.nacion);
    expect(manifiesto.registros.porTipo).toEqual({ BNA_R1: 1, BNA_R2: opciones.nacion, BNA_R3: 1 });
    expect(manifiesto.lotes).toBeNull();
    expect(manifiesto.formato).toMatchObject({ separador: 'CRLF', issueSeparador: 'BNA-9' });
  });
});

describe('F15-H1 · manifiesto, SHA y estado de homologación', () => {
  it('el manifiesto identifica exactamente los bytes y declara la homologación pendiente', async () => {
    const entrada = patagonia(await corridaTecnicaLista(ESCENARIO_TECNICO_A));
    const archivo = generado(await generarArchivoTecnico(entrada));
    const { manifiesto } = archivo;
    const bytes = bytesDe(archivo);
    expect(archivo.sha256).toBe(await calcularHuella(bytes));
    expect(manifiesto.sha256).toBe(archivo.sha256);
    expect(manifiesto.cantidadBytes).toBe(bytes.byteLength);
    expect(archivo.cantidadBytes).toBe(bytes.byteLength);
    expect(manifiesto.nombreArchivo).toBe(archivo.nombreArchivo);
    expect(archivo.nombreArchivo).toBe(
      `PRUEBA_TECNICA_NO_HOMOLOGADA_PATAGONIA_B2_${archivo.sha256.slice(0, 12).toUpperCase()}.TXT`,
    );
    expect(archivo.nombreArchivo.startsWith('ACRE')).toBe(false);
    const descarga = await descargaCapturada(archivo, entrada);
    expect(descarga.txt).toEqual(bytes);
    expect(descarga.contenido.nombreTxt).toBe(archivo.nombreArchivo);
    expect(descarga.manifiesto).toBe(serializarManifiestoGeneracionTecnica(manifiesto));
    expect(descarga.contenido.nombreManifiesto).toBe(
      archivo.nombreArchivo.replace(/\.TXT$/, '.MANIFIESTO.json'),
    );
    expect(manifiesto.etiqueta).toBe(ETIQUETA_GENERACION_TECNICA);
    expect(manifiesto.homologacion.estado).toBe('PENDIENTE_DE_HOMOLOGACION');
    expect(manifiesto.homologacion.interpretacionesPendientes).toContain('PAT-14');
    expect(manifiesto.productivo).toBe(false);
    expect(manifiesto.aptoParaPresentacionBancaria).toBe(false);
    expect(archivo.homologacion).toBe('PENDIENTE_DE_HOMOLOGACION');
    expect(archivo.productivo).toBe(false);
    expect(archivo.aptoParaPresentacionBancaria).toBe(false);
    expect(manifiesto.verificaciones).toMatchObject({
      inspeccion: 'OK',
      correspondenciaRegistroPago: 'OK',
      pagosVerificados: ESCENARIO_TECNICO_A.patagonia,
      importeVerificadoCentavos: manifiesto.importeTotalCentavos,
    });
    expect(manifiesto.origen.huellaInstantanea).toBe(archivo.instantanea.huella);
    // Lista explícita: el concepto (texto libre) no se exporta; queda en la huella.
    expect(manifiesto.parametros).toEqual({
      fechaPresentacion: PARAMETROS_PATAGONIA_TECNICOS.fechaPresentacion,
      fechaAcreditacion: PARAMETROS_PATAGONIA_TECNICOS.fechaAcreditacion,
      numeroEnvio: PARAMETROS_PATAGONIA_TECNICOS.numeroEnvio,
      camposLibresOmitidos: ['concepto'],
    });
  });

  it('alterar una copia de los bytes no altera lo que se descarga', async () => {
    const entrada = bna(await corridaTecnicaLista(ESCENARIO_TECNICO_A));
    const archivo = generado(await generarArchivoTecnico(entrada));
    const copia = bytesDe(archivo);
    copia[30] = copia[30] === 0x31 ? 0x32 : 0x31;
    expect(await calcularHuella(copia)).not.toBe(archivo.sha256);
    const descarga = await descargaCapturada(archivo, entrada);
    expect(await calcularHuella(descarga.txt)).toBe(archivo.sha256);
  });

  it('el manifiesto no contiene CUIL, CBU, cuentas, documentos ni nombres de la corrida', async () => {
    const corrida = await corridaTecnicaLista(ESCENARIO_TECNICO_A);
    const textos = [
      serializarManifiestoGeneracionTecnica(
        generado(await generarArchivoTecnico(patagonia(corrida))).manifiesto,
      ),
      serializarManifiestoGeneracionTecnica(
        generado(await generarArchivoTecnico(bna(corrida))).manifiesto,
      ),
    ].join('\n');
    const conciliacion = await conciliarCorrida(corrida);
    if (!conciliacion.ok) throw new Error(conciliacion.error);
    for (const fila of conciliacion.value.filas) {
      expect(textos).not.toContain(String(fila.linea.cuil));
      expect(textos).not.toContain(fila.linea.apellido);
    }
    for (const registro of corrida.maestro?.registros ?? []) {
      for (const valor of Object.values(registro)) {
        if (typeof valor === 'string' && valor.length >= 7) expect(textos).not.toContain(valor);
      }
    }
  });
});

describe('F15-H1 · equivalencia con la ruta sintética F14-E (sin tocar la compuerta)', () => {
  it('TXT_PATAGONIA_01: los bytes técnicos son idénticos a los de F14-E (SHA 9e910529…)', async () => {
    const corrida = await corridaAutorizadaLista();
    const sintetico = await prepararTxtSinteticoCorridaPatagonia(corrida, PARAMETROS_SINTETICOS);
    if (sintetico.estado !== 'PREPARADO') throw new Error(sintetico.codigo);
    const tecnico = generado(
      await generarArchivoTecnico({
        banco: 'PATAGONIA_B2',
        corrida,
        parametros: PARAMETROS_SINTETICOS,
      }),
    );
    expect(bytesDe(tecnico)).toEqual(sintetico.bytes);
    expect(tecnico.sha256).toBe(sintetico.manifiesto.sha256);
    expect(tecnico.sha256).toBe('9e91052905c1b8b419dd7992e03c2d615a36419cd1d17aaa2c62500b0c923884');
    expect(tecnico.manifiesto.importeTotalCentavos).toBe(sintetico.manifiesto.importeTotalCentavos);
  });
});

describe('F15-H1 · corridas inválidas: rechazo tipado y sin bytes', () => {
  it('corrida sin archivos importados', async () => {
    const resultado = await generarArchivoTecnico(patagonia(nuevaCorrida()));
    expect(resultado).toMatchObject({ estado: 'RECHAZADO', codigo: 'CORRIDA_INCOMPLETA' });
    expect('bytes' in resultado).toBe(false);
  });

  it('Patagonia sin selección explícita de tipo de liquidación', async () => {
    const corrida = await corridaTecnicaImportada(ESCENARIO_TECNICO_A);
    const resultado = await generarArchivoTecnico(patagonia(corrida));
    expect(resultado).toMatchObject({ estado: 'RECHAZADO', codigo: 'CORRIDA_NO_APTA' });
    expect('bytes' in resultado).toBe(false);
  });

  it('Nación sin selección explícita del identificador de haberes', async () => {
    const corrida = await corridaTecnicaImportada(ESCENARIO_TECNICO_A);
    const resultado = await generarArchivoTecnico(bna(corrida));
    expect(resultado).toMatchObject({ estado: 'RECHAZADO', codigo: 'CORRIDA_NO_APTA' });
    expect('bytes' in resultado).toBe(false);
  });

  it('parámetros Patagonia inválidos (envío fuera de 01–97)', async () => {
    const corrida = await corridaTecnicaLista(ESCENARIO_TECNICO_A);
    const resultado = await generarArchivoTecnico({
      banco: 'PATAGONIA_B2',
      corrida,
      parametros: { ...PARAMETROS_PATAGONIA_TECNICOS, numeroEnvio: '99' },
    });
    expect(resultado).toMatchObject({ estado: 'RECHAZADO', codigo: 'PARAMETROS_INVALIDOS' });
  });

  it('parámetros Nación inválidos (fecha inexistente): no hay bytes', async () => {
    const corrida = await corridaTecnicaLista(ESCENARIO_TECNICO_A);
    const resultado = await generarArchivoTecnico({
      banco: 'BNA_GT_HABERES',
      corrida,
      parametros: { ...PARAMETROS_BNA_TECNICOS, fechaCompensacion: '20260231' },
    });
    // F15-H3: rechazo tipado antes del mapeo (mismos validadores que el mapeo BNA).
    expect(resultado).toMatchObject({ estado: 'RECHAZADO', codigo: 'PARAMETROS_INVALIDOS' });
    expect('bytes' in resultado).toBe(false);
  });

  it.each<[string, Partial<typeof PARAMETROS_BNA_TECNICOS>, boolean]>([
    ['válidos', {}, true],
    [
      'criterio y referencia vacíos (validador vigente; BNA-11 pendiente)',
      { infoCriterioEmpresa: '', referenciaUnivoca: '' },
      true,
    ],
    ['envío de 6 dígitos', { numeroEnvio: '000001' }, true],
    ['envío vacío', { numeroEnvio: '' }, false],
    ['envío de 7 dígitos', { numeroEnvio: '1234567' }, false],
    ['criterio con minúsculas (BNA-8)', { infoCriterioEmpresa: 'haberes' }, false],
    ['criterio de 21 caracteres', { infoCriterioEmpresa: 'A'.repeat(21) }, false],
    ['referencia con signos', { referenciaUnivoca: 'REF-1' }, false],
  ])(
    'F15-H3 · parámetros Nación %s: genera solo si los validadores vigentes los aceptan',
    async (_caso, cambios, genera) => {
      const corrida = await corridaTecnicaLista(ESCENARIO_TECNICO_A);
      const parametros = { ...PARAMETROS_BNA_TECNICOS, ...cambios };
      expect(evaluarParametrosTecnicosBna(parametros).completos).toBe(genera);
      const resultado = await generarArchivoTecnico({
        banco: 'BNA_GT_HABERES',
        corrida,
        parametros,
      });
      if (genera) {
        expect(resultado.estado).toBe('GENERADO_TECNICO');
      } else {
        expect(resultado).toMatchObject({ estado: 'RECHAZADO', codigo: 'PARAMETROS_INVALIDOS' });
      }
    },
  );

  it('un banco sin filas asignadas no genera archivo vacío', async () => {
    const corrida = await corridaTecnicaLista({ ...ESCENARIO_TECNICO_A, nacion: 0 });
    const resultado = await generarArchivoTecnico(bna(corrida));
    expect(resultado).toMatchObject({
      estado: 'RECHAZADO',
      codigo: 'CORRIDA_NO_APTA',
      detalle: 'SIN_REGISTROS',
    });
  });

  it('perfil v2 (sin sección Patagonia) bloquea Patagonia', async () => {
    const corrida = await corridaTecnicaLista(ESCENARIO_TECNICO_A);
    const perfil = corrida.perfil;
    if (perfil?.schemaVersion !== '3') throw new Error('perfil v3 esperado');
    const { patagonia: seccionPatagonia, ...resto } = perfil;
    expect(seccionPatagonia.numeroEmpresa).toBe(ESCENARIO_TECNICO_A.numeroEmpresa);
    const v2 = conPerfil(corrida, { ...resto, schemaVersion: '2' });
    const resultado = await generarArchivoTecnico(patagonia(v2));
    expect(resultado).toMatchObject({ estado: 'RECHAZADO', codigo: 'CORRIDA_NO_APTA' });
  });
});

describe('F15-H1 · independencia entre bancos (D-106 punto 5)', () => {
  it('Nación sin selección no impide generar Patagonia', async () => {
    const importada = await corridaTecnicaImportada(ESCENARIO_TECNICO_A);
    const corrida = conSeleccionPatagonia(importada, ESCENARIO_TECNICO_A.descripcionesPatagonia);
    expect((await generarArchivoTecnico(bna(corrida))).estado).toBe('RECHAZADO');
    generado(await generarArchivoTecnico(patagonia(corrida)));
  });

  it('Patagonia sin selección no impide generar Nación', async () => {
    const importada = await corridaTecnicaImportada(ESCENARIO_TECNICO_A);
    const corrida = conSeleccionBna(importada, ESCENARIO_TECNICO_A.descripcionesNacion);
    expect((await generarArchivoTecnico(patagonia(corrida))).estado).toBe('RECHAZADO');
    generado(await generarArchivoTecnico(bna(corrida)));
  });
});

/** Corrida del escenario A con filas y registros alterados, y ambas selecciones aplicadas. */
async function corridaAlterada(
  alterar: (escenario: ReturnType<typeof escenarioTecnico>) => ReturnType<typeof escenarioTecnico>,
): Promise<EstadoCorrida> {
  const { filas, registros } = alterar(escenarioTecnico(ESCENARIO_TECNICO_A));
  const { perfil } = archivosEscenarioTecnico(ESCENARIO_TECNICO_A);
  let corrida = await corridaImportada({
    finnegans: finnegansXlsx(filas),
    maestro: maestroXlsx(registros),
    perfil,
  });
  corrida = conSeleccionPatagonia(corrida, ESCENARIO_TECNICO_A.descripcionesPatagonia);
  return conSeleccionBna(corrida, ESCENARIO_TECNICO_A.descripcionesNacion);
}

describe('F15-H1 · independencia entre bancos ante errores de datos', () => {
  it('un CBU inválido de un empleado de Nación bloquea solo Nación; Patagonia genera', async () => {
    const indiceNacion = ESCENARIO_TECNICO_A.patagonia;
    const corrida = await corridaAlterada(({ filas, registros }) => ({
      filas,
      registros: registros.map((registro, indice) => {
        if (indice !== indiceNacion) return registro;
        const cbu = registro.CBU;
        if (typeof cbu !== 'string') throw new Error('CBU sintético esperado como texto');
        // Altera el último dígito verificador: CBU estructuralmente inválido.
        const ultimo = cbu.at(-1) === '0' ? '1' : '0';
        return { ...registro, CBU: `${cbu.slice(0, -1)}${ultimo}` };
      }),
    }));
    const nacion = await generarArchivoTecnico(bna(corrida));
    expect(nacion).toMatchObject({ estado: 'RECHAZADO', codigo: 'CORRIDA_NO_APTA' });
    expect('bytes' in nacion).toBe(false);
    const archivo = generado(await generarArchivoTecnico(patagonia(corrida)));
    // Ningún empleado de Nación se omite en silencio ni se mezcla en el archivo Patagonia.
    expect(archivo.manifiesto.cantidadPagos).toBe(ESCENARIO_TECNICO_A.patagonia);
  });

  it('una fila sin banco (bloqueo global de la corrida) impide generar ambos bancos', async () => {
    const corrida = await corridaAlterada(({ filas, registros }) => ({
      filas: filas.map((fila, indice) => (indice === 0 ? { ...fila, Banco: '' } : fila)),
      registros,
    }));
    const resultados = [
      await generarArchivoTecnico(patagonia(corrida)),
      await generarArchivoTecnico(bna(corrida)),
    ];
    for (const resultado of resultados) {
      expect(resultado).toMatchObject({ estado: 'RECHAZADO', codigo: 'CORRIDA_NO_APTA' });
      expect('bytes' in resultado).toBe(false);
    }
  });
});

describe('F15-H1 · instantánea: una preparación obsoleta no es vigente', () => {
  it('vigente con la misma corrida y parámetros; obsoleta ante cualquier cambio', async () => {
    const corrida = await corridaTecnicaLista(ESCENARIO_TECNICO_A);
    const archivo = generado(await generarArchivoTecnico(patagonia(corrida)));
    expect(await instantaneaVigente(archivo, patagonia(corrida))).toBe(true);

    // Parámetros distintos.
    expect(
      await instantaneaVigente(archivo, {
        banco: 'PATAGONIA_B2',
        corrida,
        parametros: { ...PARAMETROS_PATAGONIA_TECNICOS, numeroEnvio: '02' },
      }),
    ).toBe(false);
    // Otro banco.
    expect(await instantaneaVigente(archivo, bna(corrida))).toBe(false);
    // Selección distinta (se retira la selección Nación: cambia la corrida).
    expect(
      await instantaneaVigente(
        archivo,
        patagonia({ ...corrida, seleccionIdentificadorHaberesBna: null }),
      ),
    ).toBe(false);
    // Otra corrida (otros Excel).
    expect(
      await instantaneaVigente(archivo, patagonia(await corridaTecnicaLista(ESCENARIO_TECNICO_B))),
    ).toBe(false);
  });

  it('cambiar los parámetros del llamador después de pedir la generación no altera el archivo', async () => {
    const corrida = await corridaTecnicaLista(ESCENARIO_TECNICO_A);
    const parametros = { ...PARAMETROS_PATAGONIA_TECNICOS };
    const promesa = generarArchivoTecnico({ banco: 'PATAGONIA_B2', corrida, parametros });
    parametros.numeroEnvio = '05';
    const archivo = generado(await promesa);
    expect(archivo.manifiesto.parametros.numeroEnvio).toBe('01');
  });
});

describe('F15-H1 · compuertas productivas intactas', () => {
  it('siguen en false y las fachadas productivas no generan bytes sobre la misma corrida', async () => {
    const corrida = await corridaTecnicaLista(ESCENARIO_TECNICO_A);
    generado(await generarArchivoTecnico(patagonia(corrida)));
    generado(await generarArchivoTecnico(bna(corrida)));
    expect(produccionPatagoniaHabilitada()).toBe(false);
    expect(produccionBnaHabilitada()).toBe(false);

    const conciliacion = await conciliarCorrida(corrida);
    if (!conciliacion.ok) throw new Error(conciliacion.error);
    const productivoPatagonia = generarPatagonia({
      perfil: corrida.perfil,
      conciliacion: conciliacion.value,
      parametros: {
        ...CONFIGURACION_TECNICA_VISTA_PREVIA_PATAGONIA,
        ...PARAMETROS_PATAGONIA_TECNICOS,
      },
      seleccionLiquidacionPatagonia: corrida.seleccionLiquidacionPatagonia,
      huellaFinnegans: corrida.huellaFinnegans,
    });
    expect(productivoPatagonia.estado).toBe('HOMOLOGACION_PATAGONIA_PENDIENTE');
    expect('bytes' in productivoPatagonia).toBe(false);
    const productivoBna = generarBna({
      perfil: corrida.perfil,
      conciliacion: conciliacion.value,
      parametros: { ...FORMATO_FISICO_TECNICO_BNA, ...PARAMETROS_BNA_TECNICOS },
      seleccionIdentificadorHaberesBna: corrida.seleccionIdentificadorHaberesBna,
      huellaFinnegans: corrida.huellaFinnegans,
    });
    expect(productivoBna.estado).toBe('HOMOLOGACION_BNA_PENDIENTE');
    expect('bytes' in productivoBna).toBe(false);
  });

  it('propiedades extra en la entrada no habilitan producción ni cambian el estado', async () => {
    const corrida = await corridaTecnicaLista(ESCENARIO_TECNICO_A);
    const entrada = {
      ...patagonia(corrida),
      produccionHabilitada: true,
      homologado: true,
      aptoParaPresentacionBancaria: true,
    } as unknown as EntradaGeneracionTecnica;
    const archivo = generado(await generarArchivoTecnico(entrada));
    expect(archivo.productivo).toBe(false);
    expect(archivo.aptoParaPresentacionBancaria).toBe(false);
    expect(archivo.manifiesto.homologacion.estado).toBe('PENDIENTE_DE_HOMOLOGACION');
    expect(produccionPatagoniaHabilitada()).toBe(false);
  });
});
