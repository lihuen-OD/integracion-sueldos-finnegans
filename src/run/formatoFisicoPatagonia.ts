// F14-D.4: simulación de SOLO LECTURA del formato físico del TXT Patagonia B.2 (PAT-14).
// Es aritmética pura sobre conteos: no mapea, no serializa, no arma buffers ni bytes
// bancarios y no habilita ninguna descarga. El loteo NO se recalcula: se recibe el
// resultado que la vista previa ya obtuvo con la política vigente (`politica.loteo`).
//
// Evidencia (docs/04 §3.1 y §3.5.2; informe F14 §10.13):
// - 200 caracteres por registro: CONFIRMADO por el diseño (DRPS «longitud 200 caracteres»,
//   PAT-DR p.8); la longitud se lee de la spec canónica, no se duplica;
// - ASCII sin BOM: INFERIDO del modelo TXT del banco y de las restricciones de caracteres
//   (respuestas escritas 6 y 8); el banco no nombra un encoding;
// - CRLF entre registros y CRLF final: OBSERVADOS en el modelo TXT, sin respuesta escrita.
// PAT-14 sigue INTERPRETACION_PENDIENTE: la hipótesis propuesta no es obligatoria ni está
// confirmada por el banco.
import {
  crearRegistrosPatagonia,
  type ConfiguracionTecnicaPatagonia,
  type LotePropuestoPatagonia,
  type ResolucionPatagonia,
} from '../banks/patagonia-b2';

export type SeparadorRegistroPatagonia = 'CRLF' | 'LF';

export interface HipotesisFormatoFisicoPatagonia {
  readonly encoding: 'ASCII';
  readonly bom: false;
  readonly separador: SeparadorRegistroPatagonia;
  readonly separadorFinal: boolean;
}

/** Separadores PAT-14 con la forma que exige `crearSpecPatagoniaB2` (sin defaults). */
export type SeparadoresPat14Patagonia = Pick<
  ConfiguracionTecnicaPatagonia,
  'lineSeparator' | 'trailingSeparator'
>;

/**
 * FUENTE ÚNICA de la hipótesis técnica PAT-14 (D-101, D-103): CRLF entre registros y CRLF
 * después del último, como el modelo TXT recibido del banco. La consumen la vista previa
 * (spec de solo lectura) y el paquete sintético Patagonia; no es un default del motor, de la
 * spec ni del serializador. Es una hipótesis de homologación, NO una regla confirmada:
 * PAT-14 sigue INTERPRETACION_PENDIENTE.
 */
export const SEPARADORES_PAT14_PROPUESTOS_PATAGONIA: SeparadoresPat14Patagonia = Object.freeze({
  lineSeparator: '\r\n',
  trailingSeparator: true,
});

/**
 * Hipótesis propuesta (aprobada por el usuario el 30-11-2026): coincide con el modelo TXT
 * recibido del banco. Es una hipótesis de homologación, NO una regla confirmada. Los
 * separadores se derivan de `SEPARADORES_PAT14_PROPUESTOS_PATAGONIA`.
 */
export const HIPOTESIS_FORMATO_FISICO_PROPUESTA_PATAGONIA: HipotesisFormatoFisicoPatagonia =
  Object.freeze({
    encoding: 'ASCII',
    bom: false,
    separador: SEPARADORES_PAT14_PROPUESTOS_PATAGONIA.lineSeparator === '\r\n' ? 'CRLF' : 'LF',
    separadorFinal: SEPARADORES_PAT14_PROPUESTOS_PATAGONIA.trailingSeparator,
  });

/** Longitud por registro leída de la spec canónica (R0, R1 y R2 miden lo mismo). */
function longitudRegistroDeSpec(): number {
  const longitudes = new Set(
    crearRegistrosPatagonia({
      hipotesisRellenoPat1: 'ESPACIOS',
      hipotesisDependenciaPat2: 'ALFANUMERICA',
    }).map((registro) => registro.recordLength),
  );
  const [longitud] = [...longitudes];
  if (longitudes.size !== 1 || longitud === undefined) {
    throw new Error('Los registros Patagonia B.2 deben tener una única longitud.');
  }
  return longitud;
}

export const LONGITUD_REGISTRO_PATAGONIA: number = longitudRegistroDeSpec();

/** Bytes que ocupa un separador: CRLF = 0x0D 0x0A, LF = 0x0A. */
export function bytesSeparadorPatagonia(separador: SeparadorRegistroPatagonia): number {
  return separador === 'CRLF' ? 2 : 1;
}

export interface ConteoRegistrosPatagonia {
  readonly r0: 1;
  readonly r1: number;
  readonly r2: number;
  readonly total: number;
}

/** Estructura `0 (1 2+)+`: un R0, un R1 por lote y un R2 por pago. */
export function conteoRegistrosPatagonia(
  lotes: readonly LotePropuestoPatagonia[],
): ConteoRegistrosPatagonia | null {
  if (lotes.length === 0 || lotes.some((lote) => lote.pagos.length === 0)) return null;
  const r2 = lotes.reduce((suma, lote) => suma + lote.pagos.length, 0);
  return { r0: 1, r1: lotes.length, r2, total: 1 + lotes.length + r2 };
}

/**
 * Tamaño hipotético: registros × longitud + separadores (entre registros y, si la
 * hipótesis lo incluye, después del último). Con CRLF y final: registros × 200 + registros × 2.
 */
export function tamanoHipoteticoPatagonia(
  totalRegistros: number,
  hipotesis: HipotesisFormatoFisicoPatagonia,
): number {
  if (!Number.isInteger(totalRegistros) || totalRegistros < 1) {
    throw new RangeError('La cantidad de registros debe ser un entero positivo.');
  }
  const separadores = hipotesis.separadorFinal ? totalRegistros : totalRegistros - 1;
  return (
    totalRegistros * LONGITUD_REGISTRO_PATAGONIA +
    separadores * bytesSeparadorPatagonia(hipotesis.separador)
  );
}

export type MotivoFormatoNoCalculablePatagonia =
  'SIN_CONCILIACION' | 'SIN_PAGOS' | 'PAGOS_PENDIENTES' | 'LOTEO_NO_RESUELTO';

interface BaseSimulacionFormatoFisicoPatagonia {
  readonly hipotesis: HipotesisFormatoFisicoPatagonia;
  readonly longitudRegistro: number;
  /** Siempre `true`: la simulación no es una regla bancaria confirmada (PAT-14). */
  readonly pendienteHomologacion: true;
}

export type SimulacionFormatoFisicoPatagonia =
  | (BaseSimulacionFormatoFisicoPatagonia & {
      readonly estado: 'CALCULADO';
      readonly registros: ConteoRegistrosPatagonia;
      readonly bytesHipoteticos: number;
    })
  | (BaseSimulacionFormatoFisicoPatagonia & {
      readonly estado: 'NO_CALCULABLE';
      readonly motivo: MotivoFormatoNoCalculablePatagonia;
    });

export interface EntradaSimulacionFormatoFisicoPatagonia {
  /** Pagos convertibles que la vista previa ya derivó; null si no hay conciliación. */
  readonly pagosConvertibles: number | null;
  /** Filas asignadas a Patagonia en la conciliación vigente. */
  readonly asignados: number;
  /** Resultado del loteo vigente de la vista previa; null si no se consultó. */
  readonly loteo: ResolucionPatagonia<readonly LotePropuestoPatagonia[]> | null;
}

/**
 * Simulación pura y determinista. Solo calcula cuando TODAS las filas asignadas son
 * convertibles y el loteo está resuelto: no estima archivos parciales ni inventa conteos.
 */
export function simularFormatoFisicoPatagonia(
  entrada: EntradaSimulacionFormatoFisicoPatagonia,
  hipotesis: HipotesisFormatoFisicoPatagonia = HIPOTESIS_FORMATO_FISICO_PROPUESTA_PATAGONIA,
): SimulacionFormatoFisicoPatagonia {
  const base = {
    hipotesis,
    longitudRegistro: LONGITUD_REGISTRO_PATAGONIA,
    pendienteHomologacion: true,
  } as const;
  const noCalculable = (motivo: MotivoFormatoNoCalculablePatagonia) =>
    ({ ...base, estado: 'NO_CALCULABLE', motivo }) as const;

  if (entrada.pagosConvertibles === null) return noCalculable('SIN_CONCILIACION');
  if (entrada.asignados === 0 || entrada.pagosConvertibles === 0) {
    return noCalculable(entrada.asignados === 0 ? 'SIN_PAGOS' : 'PAGOS_PENDIENTES');
  }
  if (entrada.pagosConvertibles < entrada.asignados) return noCalculable('PAGOS_PENDIENTES');
  const loteo = entrada.loteo;
  if (loteo?.estado !== 'RESUELTO') return noCalculable('LOTEO_NO_RESUELTO');
  const registros = conteoRegistrosPatagonia(loteo.valor);
  // Defensa: los lotes deben cubrir exactamente los pagos convertibles.
  if (registros?.r2 !== entrada.pagosConvertibles) return noCalculable('LOTEO_NO_RESUELTO');
  return {
    ...base,
    estado: 'CALCULADO',
    registros,
    bytesHipoteticos: tamanoHipoteticoPatagonia(registros.total, hipotesis),
  };
}
