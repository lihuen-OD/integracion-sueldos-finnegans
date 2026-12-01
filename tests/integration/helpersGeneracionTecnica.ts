// F15-H1: arma corridas como la UI (mismo adaptador XLSX, mismo puente) para escenarios
// sintéticos arbitrarios y aplica selecciones explícitas por descripción exacta.
import type { EstadoCorrida } from '../../src/run/corrida';
import {
  autorizarDescargaTecnica,
  type ArchivoTecnicoGenerado,
  type ContenidoDescargaTecnica,
  type ControlVigenciaDescarga,
  type EntradaGeneracionTecnica,
  type ParametrosTecnicosBna,
} from '../../src/run/generacionTecnica';
import type { ParametrosEnvioCapturadosPatagonia } from '../../src/run/parametrosEnvioPatagonia';
import { aplicarSeleccionesIdentificadorHaberesBnaCorrida } from '../../src/run/seleccionIdentificadorHaberesBna';
import { aplicarSeleccionesLiquidacionPatagoniaCorrida } from '../../src/run/seleccionLiquidacionPatagonia';
import {
  archivosEscenarioTecnico,
  type OpcionesEscenarioTecnico,
} from '../fixtures/synthetic/escenarioGeneracionTecnica';
import { corridaImportada } from './helpersTxtSinteticoPatagonia';

export function conSeleccionPatagonia(
  estado: EstadoCorrida,
  descripciones: readonly string[],
): EstadoCorrida {
  const huella = estado.huellaFinnegans ?? '';
  const resultado = aplicarSeleccionesLiquidacionPatagoniaCorrida(
    estado,
    descripciones.map((descripcionOriginal) => ({
      huellaFinnegans: huella,
      destino: 'PATAGONIA_B2' as const,
      descripcionOriginal,
      codigoTipoLiquidacion: '001' as const,
    })),
  );
  if (!resultado.ok) throw new Error('selección Patagonia sintética inválida');
  return resultado.value.estado;
}

export function conSeleccionBna(
  estado: EstadoCorrida,
  descripciones: readonly string[],
): EstadoCorrida {
  const huella = estado.huellaFinnegans ?? '';
  const resultado = aplicarSeleccionesIdentificadorHaberesBnaCorrida(
    estado,
    descripciones.map((descripcionOriginal) => ({
      huellaFinnegans: huella,
      destino: 'BNA_GT_HABERES' as const,
      descripcionOriginal,
      codigoIdentificadorHaberes: '0000' as const,
    })),
  );
  if (!resultado.ok) throw new Error('selección Nación sintética inválida');
  return resultado.value.estado;
}

/** Corrida importada del escenario, sin selecciones. */
export async function corridaTecnicaImportada(
  opciones: OpcionesEscenarioTecnico,
): Promise<EstadoCorrida> {
  return corridaImportada(archivosEscenarioTecnico(opciones));
}

/** Corrida importada con ambas selecciones explícitas aplicadas. */
export async function corridaTecnicaLista(
  opciones: OpcionesEscenarioTecnico,
): Promise<EstadoCorrida> {
  let estado = await corridaTecnicaImportada(opciones);
  if (opciones.patagonia > 0) {
    estado = conSeleccionPatagonia(estado, opciones.descripcionesPatagonia);
  }
  if (opciones.nacion > 0) {
    estado = conSeleccionBna(estado, opciones.descripcionesNacion);
  }
  return estado;
}

export const PARAMETROS_PATAGONIA_TECNICOS: ParametrosEnvioCapturadosPatagonia = Object.freeze({
  fechaPresentacion: '20261201',
  fechaAcreditacion: '20261204',
  numeroEnvio: '01',
  concepto: 'HAB1126',
});

export const PARAMETROS_BNA_TECNICOS: ParametrosTecnicosBna = Object.freeze({
  fechaCompensacion: '20261203',
  numeroEnvio: '1',
  infoCriterioEmpresa: 'PAGO DE HABERES',
  referenciaUnivoca: 'HABERES DIC2026',
});

/** Control de vigencia sin cambios: la entrada y la revisión no cambian durante la prueba. */
export function controlFijo(entrada: EntradaGeneracionTecnica): ControlVigenciaDescarga {
  return {
    entradaActual: () => entrada,
    revisionActual: () => 0,
    revisionEsperada: 0,
    senal: new AbortController().signal,
  };
}

export interface DescargaCapturada {
  readonly contenido: ContenidoDescargaTecnica;
  readonly txt: Uint8Array;
  readonly manifiesto: string;
}

/** Autoriza y entrega con un control fijo; devuelve lo que recibiría el navegador. */
export async function descargaCapturada(
  archivo: ArchivoTecnicoGenerado,
  entrada: EntradaGeneracionTecnica,
): Promise<DescargaCapturada> {
  const autorizacion = await autorizarDescargaTecnica(archivo, controlFijo(entrada));
  if (autorizacion.estado !== 'AUTORIZADA') throw new Error(autorizacion.motivo);
  const capturados: ContenidoDescargaTecnica[] = [];
  const entrega = autorizacion.entregar((contenido) => {
    capturados.push(contenido);
  });
  const contenido = capturados[0];
  if (entrega.estado !== 'ENTREGADA' || contenido === undefined) throw new Error('no entregada');
  return {
    contenido,
    txt: new Uint8Array(await contenido.txt.arrayBuffer()),
    manifiesto: await contenido.manifiesto.text(),
  };
}
