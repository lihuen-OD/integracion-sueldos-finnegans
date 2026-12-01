// D-104 (F14-E): arma la corrida del escenario sintético autorizado tal como lo hace la UI:
// lee los XLSX con el mismo adaptador, registra Finnegans, maestro y perfil en la corrida y
// aplica las selecciones explícitas por descripción exacta (Patagonia y Nación).
import { perfilVersionadoDesdeBytes } from '../../src/profile';
import {
  conFinnegans,
  conMaestro,
  conPerfil,
  nuevaCorrida,
  type EstadoCorrida,
} from '../../src/run/corrida';
import type { ParametrosEnvioCapturadosPatagonia } from '../../src/run/parametrosEnvioPatagonia';
import { aplicarSeleccionesIdentificadorHaberesBnaCorrida } from '../../src/run/seleccionIdentificadorHaberesBna';
import { aplicarSeleccionesLiquidacionPatagoniaCorrida } from '../../src/run/seleccionLiquidacionPatagonia';
import { leerFinnegansDeArchivo, leerMaestroDeArchivo } from '../../src/ui/orquestacion';
import {
  DESCRIPCIONES_PATAGONIA_TXT,
  finnegansTxtPatagoniaXlsx,
  maestroTxtPatagoniaXlsx,
  perfilTxtPatagoniaJson,
} from '../fixtures/synthetic/escenarioTxtPatagonia';

export interface ArchivosCorrida {
  readonly finnegans: Uint8Array;
  readonly maestro: Uint8Array;
  readonly perfil: string;
}

export function archivosEscenarioAutorizado(): ArchivosCorrida {
  return {
    finnegans: finnegansTxtPatagoniaXlsx(),
    maestro: maestroTxtPatagoniaXlsx(),
    perfil: perfilTxtPatagoniaJson(),
  };
}

/** Corrida importada (sin selecciones), como queda tras cargar los tres archivos. */
export async function corridaImportada(archivos: ArchivosCorrida): Promise<EstadoCorrida> {
  const finnegans = await leerFinnegansDeArchivo(archivos.finnegans);
  const maestro = await leerMaestroDeArchivo(archivos.maestro);
  const perfil = perfilVersionadoDesdeBytes(new TextEncoder().encode(archivos.perfil));
  if (!finnegans.ok || !maestro.ok || !perfil.ok) {
    throw new Error('archivos sintéticos ilegibles');
  }
  let estado = conPerfil(nuevaCorrida(), perfil.value);
  estado = conFinnegans(estado, finnegans.value.lectura, finnegans.value.huellaArchivo);
  return conMaestro(estado, maestro.value.lectura, maestro.value.huellaArchivo);
}

/** Aplica la selección explícita Patagonia (001 para todas) y Nación (`0000`). */
export function conSelecciones(estado: EstadoCorrida): EstadoCorrida {
  const huella = estado.huellaFinnegans ?? '';
  const patagonia = aplicarSeleccionesLiquidacionPatagoniaCorrida(
    estado,
    DESCRIPCIONES_PATAGONIA_TXT.map((descripcionOriginal) => ({
      huellaFinnegans: huella,
      destino: 'PATAGONIA_B2' as const,
      descripcionOriginal,
      codigoTipoLiquidacion: '001' as const,
    })),
  );
  if (!patagonia.ok) throw new Error('selección Patagonia sintética inválida');
  const bna = aplicarSeleccionesIdentificadorHaberesBnaCorrida(patagonia.value.estado, [
    {
      huellaFinnegans: huella,
      destino: 'BNA_GT_HABERES' as const,
      descripcionOriginal: 'NOVIEMBRE Agrario',
      codigoIdentificadorHaberes: '0000' as const,
    },
  ]);
  if (!bna.ok) throw new Error('selección Nación sintética inválida');
  return bna.value.estado;
}

export async function corridaAutorizadaLista(): Promise<EstadoCorrida> {
  return conSelecciones(await corridaImportada(archivosEscenarioAutorizado()));
}

export const PARAMETROS_SINTETICOS: ParametrosEnvioCapturadosPatagonia = Object.freeze({
  fechaPresentacion: '20261201',
  fechaAcreditacion: '20261204',
  numeroEnvio: '01',
  concepto: 'HAB1126',
});
