// F16-D (D-107): archivo de AVANCE exportable/restaurable, explícito y sin datos personales.
//
// Qué guarda: tipos de haberes aplicados (por banco) y decisiones del operador que estaban
// APLICADAS en el resultado vigente, ligados a los insumos por huellas. Nunca guarda CUIL,
// CBU, nombres, legajos, importes, descripciones, nombres de archivo u hoja, filas, contenido
// de los Excel, configuración de la empresa, parámetros de envío, TXT ni manifiestos. Las
// descripciones e incidencias se guardan como huellas ligadas a la liquidación exacta (no se
// pueden reutilizar con otra). Las huellas se codifican en base64url: nunca tienen forma de
// CUIL/CBU.
//
// Cómo recupera: sobre la misma liquidación (huella de archivo exacta) y un maestro recién
// cargado, sin cambios, decisiones ni tipos aplicados. Concilia, ubica cada decisión por su
// incidencia (misma identidad, todavía resoluble por el mismo tipo) y la vuelve a crear con
// los datos observados HOY, solo si la observación es verificablemente la misma que cuando se
// guardó: las que observan el maestro, solo si el contenido del maestro coincide con el del
// avance. Reaplica los tipos de haberes con la validación completa de siempre y concilia de
// nuevo para verificar que todo lo recuperado quedó aplicado; si no, no recupera nada.
//
// Los cambios del maestro NO están en el avance (tienen datos bancarios): se recuperan
// cargando el «maestro con mis cambios» (D-066), cuyo contenido se verifica por huella.
// El control de integridad detecta archivos dañados o editados a mano; no es una firma.
import type { Destino } from '../domain/destino';
import { calcularHuella } from '../import/huella';
import {
  decisionAsignarDestino,
  decisionConfirmarRevision,
  type DecisionOperador,
  type IncidenciaConciliada,
  type ResultadoConciliacion,
} from '../reconciliation';
import type { Result } from '../shared/result';
import { conciliarCorrida } from './conciliacionCorrida';
import type { EstadoCorrida } from './corrida';
import { serializacionCanonicaMaestro } from './revision';
import {
  aplicarSeleccionesIdentificadorHaberesBnaCorrida,
  seleccionarIdentificadoresHaberesBnaCorrida,
  type AplicacionSeleccionesIdentificadorHaberesBna,
} from './seleccionIdentificadorHaberesBna';
import {
  aplicarSeleccionesLiquidacionPatagoniaCorrida,
  seleccionarLiquidacionesPatagoniaCorrida,
  type AplicacionSeleccionesLiquidacionPatagonia,
} from './seleccionLiquidacionPatagonia';

export const FORMATO_AVANCE = 'CONVERSOR_HABERES_AVANCE';
export const VERSION_AVANCE = 1;
// Límites ÚNICOS de exportación e importación (R3, 02-12-2026): todo avance que se entrega
// vuelve a importarse. Cada fila tiene a lo sumo tres incidencias resolubles por decisión
// (banco vacío, legajo, neto): 30.000 decisiones cubren 10.000 empleados; los tipos de haberes
// no superan las descripciones. En formato compacto, el peor caso (30.000 asignaciones + 10.000
// tipos por banco) ocupa ≈ 4,7 MiB, dentro de 5 MiB: lectura y SHA-256 locales sin costo
// apreciable. Por encima, no se entrega el archivo y se explica.
/** Tamaño máximo del archivo, en bytes UTF-8. */
export const TAMANO_MAXIMO_AVANCE = 5 * 1024 * 1024;
export const MAXIMO_DECISIONES_AVANCE = 30_000;
/** Por banco. */
export const MAXIMO_SELECCIONES_AVANCE = 10_000;
const PATRON_HUELLA = /^[A-Za-z0-9_-]{43}$/;
const PATRON_CODIGO = /^[0-9A-Z]{1,6}$/;
const PATRON_GUARDADO = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/;
const DESTINOS: readonly Destino[] = ['BNA_GT_HABERES', 'PATAGONIA_B2'];

export interface SeleccionGuardada {
  /** Huella de la descripción de Finnegans ligada a la liquidación. */
  readonly descripcion: string;
  readonly codigo: string;
}

export type DecisionGuardada =
  | { readonly incidencia: string; readonly tipo: 'CONFIRMAR_REVISION' }
  | { readonly incidencia: string; readonly tipo: 'ASIGNAR_DESTINO'; readonly destino: Destino };

export interface ContenidoAvance {
  readonly formato: typeof FORMATO_AVANCE;
  readonly version: typeof VERSION_AVANCE;
  /** Fecha y hora local de guardado (AAAA-MM-DD HH:MM), solo para mostrar. */
  readonly guardado: string;
  readonly finnegans: { readonly huella: string };
  readonly maestro: { readonly contenido: string; readonly cambios: number };
  readonly selecciones: {
    readonly BNA_GT_HABERES: readonly SeleccionGuardada[] | null;
    readonly PATAGONIA_B2: readonly SeleccionGuardada[] | null;
  };
  readonly decisiones: readonly DecisionGuardada[];
}

export interface ArchivoAvance extends ContenidoAvance {
  /** Huella de integridad del contenido canónico (detecta daños o ediciones manuales). */
  readonly control: string;
}

// ---------------------------------------------------------------------------------------------
// Huellas
// ---------------------------------------------------------------------------------------------

async function huellaTexto(texto: string): Promise<string> {
  const hex = await calcularHuella(new TextEncoder().encode(texto));
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i += 1) {
    bytes[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  let binario = '';
  for (const byte of bytes) binario += String.fromCharCode(byte);
  return btoa(binario).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

const huellaLiquidacion = (huellaFinnegans: string) => huellaTexto(`finnegans|${huellaFinnegans}`);
const huellaDescripcion = (huellaFinnegans: string, descripcion: string) =>
  huellaTexto(`descripcion|${huellaFinnegans}|${descripcion}`);
const huellaIncidencia = (huellaFinnegans: string, incidenciaId: string) =>
  huellaTexto(`incidencia|${huellaFinnegans}|${incidenciaId}`);

/** Huella del CONTENIDO del maestro vigente (registros), independiente del número de versión. */
function huellaContenidoMaestro(estado: EstadoCorrida): Promise<string> {
  const registros = estado.maestroRevision?.registros ?? [];
  return huellaTexto(serializacionCanonicaMaestro({ numero: 0, registros }));
}

/** Contenido en orden fijo de claves: base del control de integridad. */
function canonico(contenido: ContenidoAvance): string {
  const seleccion = (lista: readonly SeleccionGuardada[] | null) =>
    lista === null ? null : lista.map((s) => ({ descripcion: s.descripcion, codigo: s.codigo }));
  return JSON.stringify({
    formato: contenido.formato,
    version: contenido.version,
    guardado: contenido.guardado,
    finnegans: { huella: contenido.finnegans.huella },
    maestro: { contenido: contenido.maestro.contenido, cambios: contenido.maestro.cambios },
    selecciones: {
      BNA_GT_HABERES: seleccion(contenido.selecciones.BNA_GT_HABERES),
      PATAGONIA_B2: seleccion(contenido.selecciones.PATAGONIA_B2),
    },
    decisiones: contenido.decisiones.map((d) =>
      d.tipo === 'ASIGNAR_DESTINO'
        ? { incidencia: d.incidencia, tipo: d.tipo, destino: d.destino }
        : { incidencia: d.incidencia, tipo: d.tipo },
    ),
  });
}

// ---------------------------------------------------------------------------------------------
// Exportación
// ---------------------------------------------------------------------------------------------

export type ErrorGuardarAvance = 'ARCHIVOS_FALTANTES' | 'RESULTADO_NO_VIGENTE';

/**
 * Arma el avance de la corrida. `resultadoVigente` debe ser el resultado de conciliar ESTE
 * estado (o null si no hay): solo se guardan las decisiones que ese resultado aplicó.
 */
export async function crearArchivoAvance(
  estado: EstadoCorrida,
  resultadoVigente: ResultadoConciliacion | null,
  guardado: string,
): Promise<Result<ArchivoAvance, ErrorGuardarAvance>> {
  const huellaFinnegans = estado.huellaFinnegans;
  if (estado.finnegans === null || huellaFinnegans === null || estado.maestroRevision === null) {
    return { ok: false, error: 'ARCHIVOS_FALTANTES' };
  }
  if (estado.decisiones.length > 0 && resultadoVigente === null) {
    return { ok: false, error: 'RESULTADO_NO_VIGENTE' };
  }
  const seleccionesBna = estado.seleccionIdentificadorHaberesBna;
  const seleccionesPatagonia = estado.seleccionLiquidacionPatagonia;
  const contenido: ContenidoAvance = {
    formato: FORMATO_AVANCE,
    version: VERSION_AVANCE,
    guardado,
    finnegans: { huella: await huellaLiquidacion(huellaFinnegans) },
    maestro: {
      contenido: await huellaContenidoMaestro(estado),
      cambios: estado.maestroRevision.numero,
    },
    selecciones: {
      BNA_GT_HABERES:
        seleccionesBna === null
          ? null
          : await Promise.all(
              seleccionesBna.seleccionesValidadas.map(async (s) => ({
                descripcion: await huellaDescripcion(huellaFinnegans, s.descripcionOriginal),
                codigo: s.codigoIdentificadorHaberes,
              })),
            ),
      PATAGONIA_B2:
        seleccionesPatagonia === null
          ? null
          : await Promise.all(
              seleccionesPatagonia.seleccionesValidadas.map(async (s) => ({
                descripcion: await huellaDescripcion(huellaFinnegans, s.descripcionOriginal),
                codigo: s.codigoTipoLiquidacion,
              })),
            ),
    },
    decisiones: await Promise.all(
      (resultadoVigente?.decisiones.aplicadas ?? []).map(
        async (decision): Promise<DecisionGuardada> => {
          const incidencia = await huellaIncidencia(huellaFinnegans, decision.incidenciaId);
          return decision.tipo === 'ASIGNAR_DESTINO'
            ? { incidencia, tipo: 'ASIGNAR_DESTINO', destino: decision.destino }
            : { incidencia, tipo: 'CONFIRMAR_REVISION' };
        },
      ),
    ),
  };
  return { ok: true, value: { ...contenido, control: await huellaTexto(canonico(contenido)) } };
}

/** Texto del archivo (JSON compacto: el tamaño entra en los límites por construcción). */
export function serializarAvance(archivo: ArchivoAvance): string {
  return `${JSON.stringify(archivo)}\n`;
}

function bytesUtf8(texto: string): number {
  return new TextEncoder().encode(texto).byteLength;
}

export type ErrorPrepararAvance = ErrorGuardarAvance | 'EXCEDE_LIMITES' | 'NO_VERIFICABLE';

/**
 * Lo único que la App descarga: crea el avance, aplica los MISMOS límites que el importador
 * y lo vuelve a leer con el importador. Si algo no pasa, no se entrega ningún archivo.
 */
export async function prepararArchivoAvance(
  estado: EstadoCorrida,
  resultadoVigente: ResultadoConciliacion | null,
  guardado: string,
): Promise<
  Result<{ readonly archivo: ArchivoAvance; readonly bytes: Uint8Array }, ErrorPrepararAvance>
> {
  const creado = await crearArchivoAvance(estado, resultadoVigente, guardado);
  if (!creado.ok) return creado;
  const { selecciones, decisiones } = creado.value;
  if (
    decisiones.length > MAXIMO_DECISIONES_AVANCE ||
    (selecciones.BNA_GT_HABERES?.length ?? 0) > MAXIMO_SELECCIONES_AVANCE ||
    (selecciones.PATAGONIA_B2?.length ?? 0) > MAXIMO_SELECCIONES_AVANCE
  ) {
    return { ok: false, error: 'EXCEDE_LIMITES' };
  }
  const texto = serializarAvance(creado.value);
  const bytes = new TextEncoder().encode(texto);
  if (bytes.byteLength > TAMANO_MAXIMO_AVANCE) return { ok: false, error: 'EXCEDE_LIMITES' };
  const releido = await leerArchivoAvance(texto);
  if (!releido.ok) return { ok: false, error: 'NO_VERIFICABLE' };
  return { ok: true, value: { archivo: creado.value, bytes } };
}

// ---------------------------------------------------------------------------------------------
// Validación (todo o nada)
// ---------------------------------------------------------------------------------------------

export type ErrorLecturaAvance = 'NO_ES_AVANCE' | 'VERSION_INCOMPATIBLE' | 'DANADO';

function esObjeto(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === 'object' && valor !== null && !Array.isArray(valor);
}

function clavesExactas(valor: Record<string, unknown>, claves: readonly string[]): boolean {
  const propias = Object.keys(valor);
  return propias.length === claves.length && claves.every((clave) => Object.hasOwn(valor, clave));
}

function esHuella(valor: unknown): valor is string {
  return typeof valor === 'string' && PATRON_HUELLA.test(valor);
}

function leerSelecciones(valor: unknown): readonly SeleccionGuardada[] | null | undefined {
  if (valor === null) return null;
  if (!Array.isArray(valor) || valor.length > MAXIMO_SELECCIONES_AVANCE) return undefined;
  const vistas = new Set<string>();
  const lista: SeleccionGuardada[] = [];
  for (const item of valor as unknown[]) {
    if (!esObjeto(item) || !clavesExactas(item, ['descripcion', 'codigo'])) return undefined;
    const { descripcion, codigo } = item;
    if (!esHuella(descripcion) || typeof codigo !== 'string' || !PATRON_CODIGO.test(codigo)) {
      return undefined;
    }
    if (vistas.has(descripcion)) return undefined;
    vistas.add(descripcion);
    lista.push({ descripcion, codigo });
  }
  return lista;
}

function leerDecisiones(valor: unknown): readonly DecisionGuardada[] | undefined {
  if (!Array.isArray(valor) || valor.length > MAXIMO_DECISIONES_AVANCE) return undefined;
  const vistas = new Set<string>();
  const lista: DecisionGuardada[] = [];
  for (const item of valor as unknown[]) {
    if (!esObjeto(item) || !esHuella(item['incidencia']) || vistas.has(item['incidencia'])) {
      return undefined;
    }
    vistas.add(item['incidencia']);
    if (item['tipo'] === 'CONFIRMAR_REVISION' && clavesExactas(item, ['incidencia', 'tipo'])) {
      lista.push({ incidencia: item['incidencia'], tipo: 'CONFIRMAR_REVISION' });
    } else if (
      item['tipo'] === 'ASIGNAR_DESTINO' &&
      clavesExactas(item, ['incidencia', 'tipo', 'destino']) &&
      DESTINOS.includes(item['destino'] as Destino)
    ) {
      lista.push({
        incidencia: item['incidencia'],
        tipo: 'ASIGNAR_DESTINO',
        destino: item['destino'] as Destino,
      });
    } else {
      return undefined;
    }
  }
  return lista;
}

/** Valida estructura, versión e integridad. Ante cualquier error, rechaza el archivo entero. */
export async function leerArchivoAvance(
  texto: string,
): Promise<Result<ArchivoAvance, ErrorLecturaAvance>> {
  // Bytes UTF-8 (el mismo criterio que el archivo elegido y que la exportación).
  if (texto.length > TAMANO_MAXIMO_AVANCE || bytesUtf8(texto) > TAMANO_MAXIMO_AVANCE) {
    return { ok: false, error: 'NO_ES_AVANCE' };
  }
  let datos: unknown;
  try {
    datos = JSON.parse(texto);
  } catch {
    return { ok: false, error: 'NO_ES_AVANCE' };
  }
  if (!esObjeto(datos) || datos['formato'] !== FORMATO_AVANCE) {
    return { ok: false, error: 'NO_ES_AVANCE' };
  }
  if (datos['version'] !== VERSION_AVANCE) return { ok: false, error: 'VERSION_INCOMPATIBLE' };
  const danado = { ok: false, error: 'DANADO' } as const;
  if (
    !clavesExactas(datos, [
      'formato',
      'version',
      'guardado',
      'finnegans',
      'maestro',
      'selecciones',
      'decisiones',
      'control',
    ])
  ) {
    return danado;
  }
  const { guardado, finnegans, maestro, selecciones, decisiones, control } = datos;
  if (typeof guardado !== 'string' || !PATRON_GUARDADO.test(guardado)) return danado;
  if (
    !esObjeto(finnegans) ||
    !clavesExactas(finnegans, ['huella']) ||
    !esHuella(finnegans['huella'])
  ) {
    return danado;
  }
  if (
    !esObjeto(maestro) ||
    !clavesExactas(maestro, ['contenido', 'cambios']) ||
    !esHuella(maestro['contenido']) ||
    typeof maestro['cambios'] !== 'number' ||
    !Number.isSafeInteger(maestro['cambios']) ||
    maestro['cambios'] < 0
  ) {
    return danado;
  }
  if (!esObjeto(selecciones) || !clavesExactas(selecciones, DESTINOS)) return danado;
  const bna = leerSelecciones(selecciones['BNA_GT_HABERES']);
  const patagonia = leerSelecciones(selecciones['PATAGONIA_B2']);
  const listaDecisiones = leerDecisiones(decisiones);
  if (bna === undefined || patagonia === undefined || listaDecisiones === undefined) return danado;
  if (!esHuella(control)) return danado;
  const contenido: ContenidoAvance = {
    formato: FORMATO_AVANCE,
    version: VERSION_AVANCE,
    guardado,
    finnegans: { huella: finnegans['huella'] },
    maestro: { contenido: maestro['contenido'], cambios: maestro['cambios'] },
    selecciones: { BNA_GT_HABERES: bna, PATAGONIA_B2: patagonia },
    decisiones: listaDecisiones,
  };
  if ((await huellaTexto(canonico(contenido))) !== control) return danado;
  return { ok: true, value: { ...contenido, control } };
}

// ---------------------------------------------------------------------------------------------
// Plan de recuperación
// ---------------------------------------------------------------------------------------------

export type ErrorRecuperacion =
  'ARCHIVOS_FALTANTES' | 'CORRIDA_CON_TRABAJO' | 'OTRA_LIQUIDACION' | 'VERIFICACION_FALLIDA';

/** Por qué una parte del avance no se recupera (sin datos: solo causas y cantidades). */
export interface NoRecuperado {
  readonly decisionesSinIncidencia: number;
  readonly decisionesMaestroDistinto: number;
  readonly seleccionesSinDescripcion: {
    readonly BNA_GT_HABERES: number;
    readonly PATAGONIA_B2: number;
  };
  readonly seleccionesRechazadas: {
    readonly BNA_GT_HABERES: number;
    readonly PATAGONIA_B2: number;
  };
}

export interface PlanRecuperacion {
  /** Corrida resultante (los mismos Excel + decisiones y tipos de haberes recuperados). */
  readonly estado: EstadoCorrida;
  readonly aplicaciones: {
    readonly BNA_GT_HABERES: AplicacionSeleccionesIdentificadorHaberesBna | null;
    readonly PATAGONIA_B2: AplicacionSeleccionesLiquidacionPatagonia | null;
  };
  readonly guardado: string;
  readonly recuperado: {
    readonly decisiones: number;
    /** Empleados sin banco en Finnegans a los que se vuelve a asignar banco, por banco. */
    readonly asignaciones: { readonly BNA_GT_HABERES: number; readonly PATAGONIA_B2: number };
    readonly confirmaciones: number;
    readonly seleccionesBna: number;
    readonly seleccionesPatagonia: number;
  };
  readonly noRecuperado: NoRecuperado;
  /** El maestro cargado tiene exactamente el contenido del avance. */
  readonly maestroCoincide: boolean;
  /** Cambios que tenía el maestro al guardar el avance (no viajan en el avance). */
  readonly cambiosMaestro: number;
}

function observaMaestro(incidencia: IncidenciaConciliada): boolean {
  return incidencia.resoluble?.observado.huellas.maestro !== undefined;
}

/**
 * Planifica (sin aplicar nada) la recuperación del avance sobre la corrida recién cargada.
 * Puro respecto de la UI: la App muestra el plan y lo aplica solo si el operador confirma.
 */
export async function planificarRecuperacion(
  estado: EstadoCorrida,
  avance: ArchivoAvance,
  momento: string,
): Promise<Result<PlanRecuperacion, ErrorRecuperacion>> {
  const huellaFinnegans = estado.huellaFinnegans;
  if (estado.finnegans === null || huellaFinnegans === null || estado.maestroRevision === null) {
    return { ok: false, error: 'ARCHIVOS_FALTANTES' };
  }
  if (
    estado.decisiones.length > 0 ||
    estado.maestroRevision.numero > 0 ||
    estado.seleccionIdentificadorHaberesBna !== null ||
    estado.seleccionLiquidacionPatagonia !== null
  ) {
    return { ok: false, error: 'CORRIDA_CON_TRABAJO' };
  }
  if ((await huellaLiquidacion(huellaFinnegans)) !== avance.finnegans.huella) {
    return { ok: false, error: 'OTRA_LIQUIDACION' };
  }
  const maestroCoincide = (await huellaContenidoMaestro(estado)) === avance.maestro.contenido;

  // 1. Decisiones: por incidencia de la conciliación de los Excel recién cargados. Se hace en
  // pasadas porque una decisión (asignar banco) puede hacer aparecer la incidencia de otra.
  let decisionesMaestroDistinto = 0;
  const decisiones: DecisionOperador[] = [];
  let pendientes: readonly DecisionGuardada[] = avance.decisiones;
  while (pendientes.length > 0) {
    const conciliacion = await conciliarCorrida({ ...estado, decisiones });
    if (!conciliacion.ok) return { ok: false, error: 'ARCHIVOS_FALTANTES' };
    const porHuella = new Map<string, IncidenciaConciliada>();
    for (const incidencia of conciliacion.value.incidencias) {
      if (incidencia.resoluble !== undefined && incidencia.resolucion === undefined) {
        porHuella.set(await huellaIncidencia(huellaFinnegans, incidencia.id), incidencia);
      }
    }
    const siguientes: DecisionGuardada[] = [];
    let huboProgreso = false;
    for (const guardada of pendientes) {
      const incidencia = porHuella.get(guardada.incidencia);
      if (incidencia === undefined || incidencia.resoluble?.por !== guardada.tipo) {
        siguientes.push(guardada);
        continue;
      }
      huboProgreso = true;
      if (observaMaestro(incidencia) && !maestroCoincide) {
        decisionesMaestroDistinto += 1;
        continue;
      }
      const datos = { id: `d-${String(decisiones.length + 1)}`, momento };
      decisiones.push(
        guardada.tipo === 'ASIGNAR_DESTINO'
          ? decisionAsignarDestino(incidencia, guardada.destino, datos)
          : decisionConfirmarRevision(incidencia, datos),
      );
    }
    pendientes = siguientes;
    if (!huboProgreso) break;
  }
  const decisionesSinIncidencia = pendientes.length;
  let recuperado: EstadoCorrida = { ...estado, decisiones };

  // 2. Tipos de haberes: después de las decisiones (un banco asignado cambia la cobertura).
  const sinDescripcion = { BNA_GT_HABERES: 0, PATAGONIA_B2: 0 };
  const rechazadas = { BNA_GT_HABERES: 0, PATAGONIA_B2: 0 };
  const vincular = async (
    guardadas: readonly SeleccionGuardada[],
    descripciones: readonly string[],
    destino: Destino,
  ) => {
    const porHuellaDescripcion = new Map<string, string>();
    for (const descripcion of descripciones) {
      porHuellaDescripcion.set(await huellaDescripcion(huellaFinnegans, descripcion), descripcion);
    }
    const vinculadas: { descripcionOriginal: string; codigo: string }[] = [];
    for (const guardada of guardadas) {
      const descripcionOriginal = porHuellaDescripcion.get(guardada.descripcion);
      if (descripcionOriginal === undefined) sinDescripcion[destino] += 1;
      else vinculadas.push({ descripcionOriginal, codigo: guardada.codigo });
    }
    return vinculadas;
  };

  let aplicacionBna: AplicacionSeleccionesIdentificadorHaberesBna | null = null;
  const guardadasBna = avance.selecciones.BNA_GT_HABERES;
  if (guardadasBna !== null) {
    const disponibles = seleccionarIdentificadoresHaberesBnaCorrida(recuperado, []);
    const vinculadas = await vincular(
      guardadasBna,
      disponibles.ok ? disponibles.value.pendientes.map((p) => p.descripcionOriginal) : [],
      'BNA_GT_HABERES',
    );
    const aplicada = aplicarSeleccionesIdentificadorHaberesBnaCorrida(
      recuperado,
      vinculadas.map((v) => ({
        huellaFinnegans,
        descripcionOriginal: v.descripcionOriginal,
        destino: 'BNA_GT_HABERES',
        codigoIdentificadorHaberes: v.codigo,
      })),
    );
    if (aplicada.ok) {
      recuperado = aplicada.value.estado;
      aplicacionBna = aplicada.value.aplicacion;
    } else {
      rechazadas.BNA_GT_HABERES = vinculadas.length;
    }
  }

  let aplicacionPatagonia: AplicacionSeleccionesLiquidacionPatagonia | null = null;
  const guardadasPatagonia = avance.selecciones.PATAGONIA_B2;
  if (guardadasPatagonia !== null) {
    const disponibles = seleccionarLiquidacionesPatagoniaCorrida(recuperado, []);
    const vinculadas = await vincular(
      guardadasPatagonia,
      disponibles.ok ? disponibles.value.pendientes.map((p) => p.descripcionOriginal) : [],
      'PATAGONIA_B2',
    );
    const aplicada = aplicarSeleccionesLiquidacionPatagoniaCorrida(
      recuperado,
      vinculadas.map((v) => ({
        huellaFinnegans,
        descripcionOriginal: v.descripcionOriginal,
        destino: 'PATAGONIA_B2',
        codigoTipoLiquidacion: v.codigo,
      })),
    );
    if (aplicada.ok) {
      recuperado = aplicada.value.estado;
      aplicacionPatagonia = aplicada.value.aplicacion;
    } else {
      rechazadas.PATAGONIA_B2 = vinculadas.length;
    }
  }

  // 3. Verificación: todo lo recuperado debe quedar aplicado por el motor. Si no, nada.
  const final = await conciliarCorrida(recuperado);
  if (!final.ok) return { ok: false, error: 'VERIFICACION_FALLIDA' };
  const aplicadas = new Set(final.value.decisiones.aplicadas.map((d) => d.id));
  if (decisiones.some((d) => !aplicadas.has(d.id))) {
    return { ok: false, error: 'VERIFICACION_FALLIDA' };
  }

  return {
    ok: true,
    value: {
      estado: recuperado,
      aplicaciones: { BNA_GT_HABERES: aplicacionBna, PATAGONIA_B2: aplicacionPatagonia },
      guardado: avance.guardado,
      recuperado: {
        decisiones: decisiones.length,
        asignaciones: {
          BNA_GT_HABERES: decisiones.filter(
            (d) => d.tipo === 'ASIGNAR_DESTINO' && d.destino === 'BNA_GT_HABERES',
          ).length,
          PATAGONIA_B2: decisiones.filter(
            (d) => d.tipo === 'ASIGNAR_DESTINO' && d.destino === 'PATAGONIA_B2',
          ).length,
        },
        confirmaciones: decisiones.filter((d) => d.tipo === 'CONFIRMAR_REVISION').length,
        seleccionesBna: aplicacionBna?.seleccionesValidadas.length ?? 0,
        seleccionesPatagonia: aplicacionPatagonia?.seleccionesValidadas.length ?? 0,
      },
      noRecuperado: {
        decisionesSinIncidencia,
        decisionesMaestroDistinto,
        seleccionesSinDescripcion: sinDescripcion,
        seleccionesRechazadas: rechazadas,
      },
      maestroCoincide,
      cambiosMaestro: avance.maestro.cambios,
    },
  };
}
