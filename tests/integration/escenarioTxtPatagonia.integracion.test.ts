// D-104 (F14-E): el escenario sintético autorizado es determinista y su registro en
// `src/run/escenariosSinteticosAutorizados.ts` coincide EXACTAMENTE con los archivos que
// generan los fixtures: huellas de los dos XLSX, huella lógica del maestro, huella del perfil
// canónico, cantidades e importe total Patagonia. Lee los XLSX con el mismo adaptador que la UI.
import { describe, expect, it } from 'vitest';
import { CATALOGO_BANCOS } from '../../src/domain/destino';
import { calcularHuella } from '../../src/import/huella';
import { perfilVersionadoDesdeBytes, serializarPerfilV3 } from '../../src/profile';
import {
  escenarioSinteticoPorHuellaFinnegans,
  huellaCanonica,
} from '../../src/run/escenariosSinteticosAutorizados';
import { evaluarAptitudTecnicaPatagonia } from '../../src/run/generacionPatagonia';
import { CONFIGURACION_TECNICA_VISTA_PREVIA_PATAGONIA } from '../../src/run/vistaPreviaPatagonia';
import { huellaRevisionMaestro, revisionMaestroImportada } from '../../src/run/revision';
import {
  conciliarCorrida,
  leerFinnegansDeArchivo,
  leerMaestroDeArchivo,
} from '../../src/ui/orquestacion';
import {
  escenarioTxtPatagonia,
  finnegansTxtPatagoniaXlsx,
  ID_ESCENARIO_TXT_PATAGONIA,
  maestroTxtPatagoniaXlsx,
  perfilTxtPatagoniaJson,
} from '../fixtures/synthetic/escenarioTxtPatagonia';
import { textoDeCelda } from '../fixtures/synthetic/escenarios';
import { corridaAutorizadaLista, PARAMETROS_SINTETICOS } from './helpersTxtSinteticoPatagonia';

/** Pagos Patagonia de la corrida autorizada, calculados por el núcleo vigente. */
async function pagosPatagoniaAutorizados() {
  const estado = await corridaAutorizadaLista();
  const conciliacion = await conciliarCorrida(estado);
  if (!conciliacion.ok) throw new Error(conciliacion.error);
  const aptitud = evaluarAptitudTecnicaPatagonia({
    perfil: estado.perfil,
    conciliacion: conciliacion.value,
    parametros: { ...CONFIGURACION_TECNICA_VISTA_PREVIA_PATAGONIA, ...PARAMETROS_SINTETICOS },
    seleccionLiquidacionPatagonia: estado.seleccionLiquidacionPatagonia,
    huellaFinnegans: estado.huellaFinnegans,
  });
  if (aptitud.estado !== 'APTO_TECNICAMENTE') throw new Error(aptitud.estado);
  return aptitud.pagos;
}

async function valoresObservados() {
  const finnegans = await leerFinnegansDeArchivo(finnegansTxtPatagoniaXlsx());
  const maestro = await leerMaestroDeArchivo(maestroTxtPatagoniaXlsx());
  const perfil = perfilVersionadoDesdeBytes(new TextEncoder().encode(perfilTxtPatagoniaJson()));
  if (!finnegans.ok || !maestro.ok || !perfil.ok || perfil.value.schemaVersion !== '3') {
    throw new Error('el escenario sintético no se pudo leer');
  }
  const netos = escenarioTxtPatagonia().netosPatagoniaCentavos;
  return {
    id: ID_ESCENARIO_TXT_PATAGONIA,
    huellaArchivoFinnegans: finnegans.value.huellaArchivo,
    huellaContenidoFinnegans: await huellaCanonica(finnegans.value.lectura),
    huellaArchivoMaestro: maestro.value.huellaArchivo,
    huellaRevisionMaestro: await huellaRevisionMaestro(
      revisionMaestroImportada(maestro.value.lectura),
    ),
    huellaPerfil: await calcularHuella(new TextEncoder().encode(serializarPerfilV3(perfil.value))),
    filasFinnegans: finnegans.value.lectura.lineas.length,
    pagosPatagonia: netos.length,
    importeTotalPatagoniaCentavos: netos.reduce((total, neto) => total + neto, 0n),
    huellaPagosPatagonia: await huellaCanonica(await pagosPatagoniaAutorizados()),
  };
}

describe('D-104 · escenario sintético autorizado TXT Patagonia', () => {
  it('los archivos del escenario son deterministas', async () => {
    expect(await calcularHuella(finnegansTxtPatagoniaXlsx())).toBe(
      await calcularHuella(finnegansTxtPatagoniaXlsx()),
    );
    expect(await calcularHuella(maestroTxtPatagoniaXlsx())).toBe(
      await calcularHuella(maestroTxtPatagoniaXlsx()),
    );
    expect(perfilTxtPatagoniaJson()).toBe(perfilTxtPatagoniaJson());
  });

  it('el registro de src coincide exactamente con los archivos generados', async () => {
    const observados = await valoresObservados();
    const registrado = escenarioSinteticoPorHuellaFinnegans(observados.huellaArchivoFinnegans);
    expect({ ...registrado }).toEqual(observados);
  });

  it('el catálogo de bancos del perfil del escenario es el catálogo vigente', () => {
    const perfil = JSON.parse(perfilTxtPatagoniaJson()) as { catalogoBancos: unknown };
    expect(perfil.catalogoBancos).toEqual(CATALOGO_BANCOS);
  });

  it('todos los nombres Patagonia del escenario entran en 20 posiciones (PAT-9 sigue pendiente)', () => {
    const { filas } = escenarioTxtPatagonia();
    for (const fila of filas) {
      const texto = `${textoDeCelda(fila.Apellido)} ${textoDeCelda(fila.Nombre)}`;
      expect(texto.length).toBeLessThanOrEqual(20);
    }
  });
});
