// UI operativa (F16-B, D-107): recorrido de tres pasos —Cargar → Revisar y corregir →
// Descargar— sobre la corrida en memoria. Se muestra un paso por vez; los otros quedan
// montados y ocultos para no perder borradores (selecciones, configuración, preparaciones).
// La UI no implementa ni decide reglas de negocio: orquesta a través de `src/ui/orquestacion.ts`
// los contratos aprobados. Todo es local, sin red ni persistencia; «Reiniciar» descarta todo.
// F16-C: guardar un dato del maestro o registrar una decisión concilia automáticamente; la ficha
// sigue abierta (identidad por SourceRef) y, mientras se actualiza, se muestra el resultado
// anterior SIN acciones. Cargar archivos, configuración o tipos de haberes sigue pidiendo
// «Conciliar» explícito.
import { useCallback, useEffect, useRef, useState } from 'react';
import type { Destino } from '../domain/destino';
import type { SourceRef } from '../domain/incidencias';
import {
  evaluarReadiness,
  type BnaReadiness,
  type IncidenciaConciliada,
  type PatagoniaReadiness,
  type ResultadoConciliacion,
  type TipoDecision,
} from '../reconciliation';
import {
  conDecision,
  conFinnegans,
  conMaestro,
  conPerfil,
  nuevaCorrida,
  reiniciarCorrida,
} from '../run/corrida';
import type { LecturaFinnegans } from '../domain/liquidacion';
import type { LecturaMaestro } from '../domain/maestro';
import {
  conciliarCorrida,
  aplicarSeleccionesIdentificadorHaberesBnaCorrida,
  aplicarSeleccionesLiquidacionPatagoniaCorrida,
  crearDecisionAsignarDestino,
  crearDecisionConfirmarRevision,
  evaluarParametrosTecnicosBna,
  guardarEdicionMaestro,
  invalidarSeleccionIdentificadorHaberesBnaCorrida,
  invalidarSeleccionLiquidacionPatagoniaCorrida,
  seleccionarIdentificadoresHaberesBnaCorrida,
  seleccionarLiquidacionesPatagoniaCorrida,
} from './orquestacion';
import type { EstadoEdicion } from './EditorMaestro';
import { correrDemo } from './demo/datosDemo';
import { ZonaCarga, fechaLocal, type EvaluacionReemplazo } from './ZonaCarga';
import { XLSX_MIME_TYPE, downloadBytes } from '../export/download';
import { PanelPerfil } from './PanelPerfil';
import { PanelAccion } from './PanelAccion';
import { proyectarIncidencias } from './proyeccion';
import { PanelResumen } from './PanelResumen';
import { PanelIncidencias } from './PanelIncidencias';
import { PanelDecisiones } from './PanelDecisiones';
import { PanelReadiness } from './PanelReadiness';
import { DetalleFila, TablaFilas } from './TablaFilas';
import type { CompanyProfileImportado } from '../profile/contrato';
import type { MasterRecord } from '../domain/maestro';
import type { CampoEditableMaestroAmpliado } from '../run/edicionMaestro';
import { ETIQUETA_MOTIVO_CAMPO_BANCARIO } from './etiquetas';
import { mensajeErrorEdicion } from './orquestacion';
import { PanelTipoLiquidacionPatagonia } from './PanelTipoLiquidacionPatagonia';
import { PanelIdentificadorHaberesBna } from './PanelIdentificadorHaberesBna';
import { PanelDescargaHomologacionSintetica } from './PanelDescargaHomologacionSintetica';
import { PanelVistaPreviaPatagonia } from './PanelVistaPreviaPatagonia';
import { PanelTxtSinteticoCorridaPatagonia } from './PanelTxtSinteticoCorridaPatagonia';
import { PanelGeneracionTecnicaPatagonia } from './PanelGeneracionTecnicaPatagonia';
import { PanelGeneracionTecnicaBna } from './PanelGeneracionTecnicaBna';
import { PanelParametrosTecnicosBna } from './PanelParametrosTecnicosBna';
import { PanelEntregasTecnicas } from './PanelEntregasTecnicas';
import { ProveedorEntregasTecnicas, useEntregasTecnicas } from './historialEntregasTecnicas';
import { parametrosTecnicosBnaIniciales, type ParametrosTecnicosBna } from './orquestacion';
import { PanelParametrosEnvioPatagonia } from './PanelParametrosEnvioPatagonia';
import { vistaPreviaPatagonia } from '../run/vistaPreviaPatagonia';
import {
  parametrosEnvioPatagoniaIniciales,
  type ParametrosEnvioCapturadosPatagonia,
} from '../run/parametrosEnvioPatagonia';
import { PanelProblemas } from './PanelProblemas';
import { problemasPropiosPatagonia, type DestinoCorreccion } from './mensajesIncidencia';
import { resumenDescargaBna, resumenDescargaPatagonia } from './estadoDescarga';
import { TarjetaBancoDescarga } from './TarjetaBancoDescarga';
import { estadoPasoCargar } from './estadoCarga';
import {
  evaluarCorreccionCampo,
  mensajeCorreccion,
  mismaLinea,
  notaActualizacion,
  type CambioAutomatico,
  type NotaActualizacion,
} from './actualizacionAutomatica';
import type { ProblemaPatagoniaEntrada } from './mensajesIncidencia';
import {
  prepararArchivoAvance,
  leerArchivoAvance,
  planificarRecuperacion,
  type ErrorPrepararAvance,
  type ErrorLecturaAvance,
  type ErrorRecuperacion,
  type PlanRecuperacion,
} from '../run/archivoSesion';
import { PanelAvance, type Disponibilidad, type VistaRecuperacion } from './PanelAvance';
import type { AplicacionSeleccionesIdentificadorHaberesBna } from '../run/seleccionIdentificadorHaberesBna';
import type { AplicacionSeleccionesLiquidacionPatagonia } from '../run/seleccionLiquidacionPatagonia';
import {
  Boton,
  Desplegable,
  EncabezadoSeccion,
  Insignia,
  Metrica,
  ProgresoPasos,
  Tarjeta,
  Vacio,
  type PasoProgreso,
} from './componentes';

/** Los tres pasos operativos (F16-B, D-107). */
export type PasoOperativo = 'cargar' | 'revisar' | 'descargar';

/** Ficha abierta: referencia ESTABLE de la línea de Finnegans (nunca un índice de tabla). */
interface FichaAbierta {
  readonly ref: SourceRef;
  readonly enfoque: {
    readonly campo: CampoEditableMaestroAmpliado;
    readonly solicitud: number;
  } | null;
}

/** Destino de una navegación: qué recibe el foco y qué se lleva a la vista. */
interface DestinoNavegacion {
  readonly foco: Element | null;
  readonly vista: Element | null;
}

/**
 * Lleva el foco y la vista al destino después de mostrar el paso. R2 #4 P3: solo la ÚLTIMA
 * navegación pedida se ejecuta (cambiar de paso y abrir una ficha no compiten). R2 #5 P3: el
 * foco acompaña siempre a la navegación (sin desplazar: el único desplazamiento es el de la
 * vista); un destino que no es enfocable por sí mismo recibe tabIndex -1, así quien navega con
 * teclado no queda en una sección oculta y Tab sigue desde el destino.
 */
let navegacionVigente = 0;
function irAElemento(
  destino: () => DestinoNavegacion,
  bloque: ScrollLogicalPosition = 'start',
): void {
  navegacionVigente += 1;
  const propia = navegacionVigente;
  window.setTimeout(() => {
    if (propia !== navegacionVigente) return;
    const { foco, vista } = destino();
    if (foco instanceof HTMLElement) {
      if (foco.tabIndex < 0 && !foco.hasAttribute('tabindex')) foco.tabIndex = -1;
      foco.focus({ preventScroll: true });
    }
    if (vista instanceof HTMLElement && typeof vista.scrollIntoView === 'function') {
      vista.scrollIntoView({ block: bloque });
    }
  }, 0);
}

/** Encabezado (enfocable, tabIndex -1) de cada pantalla, destino del foco al cambiar de paso. */
const TITULO_PASO: Readonly<Record<PasoOperativo, string>> = {
  cargar: 'carga-titulo',
  revisar: 'revisar-titulo',
  descargar: 'resultados-titulo',
};

function porTestId(testid: string): () => Element | null {
  return () => document.querySelector(`[data-testid="${testid}"]`);
}

/**
 * Aviso del navegador al salir o recargar con trabajo en memoria (D-107 punto 5). Es una
 * protección básica: el navegador puede omitirlo y no evita cierres forzados; no hay
 * recuperación automática. Las descargas (enlaces con `download`) no lo disparan.
 */
function AvisoSalida({ hayTrabajo }: { readonly hayTrabajo: boolean }) {
  const { historial } = useEntregasTecnicas();
  const activo = hayTrabajo || historial.entregas.length > 0;
  useEffect(() => {
    if (!activo) return undefined;
    const avisar = (evento: BeforeUnloadEvent) => {
      evento.preventDefault();
    };
    window.addEventListener('beforeunload', avisar);
    return () => {
      window.removeEventListener('beforeunload', avisar);
    };
  }, [activo]);
  return null;
}

/** Identificador de cada estado de corrida (por identidad de objeto, sin datos). */
const IDS_ESTADO = new WeakMap<object, number>();
let siguienteIdEstado = 0;
function idEstado(estado: object): number {
  let id = IDS_ESTADO.get(estado);
  if (id === undefined) {
    siguienteIdEstado += 1;
    id = siguienteIdEstado;
    IDS_ESTADO.set(estado, id);
  }
  return id;
}

/** Borradores de tipos de haberes elegidos y no aplicados (firma o null), por banco. */
interface Borradores {
  readonly BNA_GT_HABERES: string | null;
  readonly PATAGONIA_B2: string | null;
}
const SIN_BORRADORES: Borradores = { BNA_GT_HABERES: null, PATAGONIA_B2: null };

/** R2 #5 P2-2: TXT preparado, vigente y todavía no descargado, por banco. */
interface Preparados {
  readonly BNA_GT_HABERES: boolean;
  readonly PATAGONIA_B2: boolean;
}
const SIN_PREPARADOS: Preparados = { BNA_GT_HABERES: false, PATAGONIA_B2: false };

/** Problemas propios de la vista previa Patagonia de un resultado (vacío sin resultado). */
interface ProblemasPatagoniaVista {
  readonly propios: readonly ProblemaPatagoniaEntrada[];
  readonly enDetalle: number;
}
const SIN_PROBLEMAS_PATAGONIA: ProblemasPatagoniaVista = { propios: [], enDetalle: 0 };

/**
 * F16-C: conciliación en curso. Mientras dura, el paso Revisar muestra el resultado ANTERIOR
 * (si lo hay) sin acciones; ningún otro consumidor lo usa: readiness, Descargar y la
 * generación técnica ven «sin resultado» hasta que llega el nuevo.
 */
interface Actualizacion {
  readonly anterior: ResultadoConciliacion | null;
  readonly problemasPatagonia: ProblemasPatagoniaVista;
  /** Hay un cambio del operador (edición o decisión) en curso de aplicarse. */
  readonly porCambio: boolean;
}

/** F16-C: el campo guardado se evalúa solo con el resultado de SU conciliación. */
interface ConfirmacionEdicion {
  readonly ref: SourceRef;
  readonly campo: CampoEditableMaestroAmpliado;
  readonly resultado: ResultadoConciliacion;
}

/**
 * F16-D: recuperación de un avance, ligada a la solicitud que la verificó y a la corrida exacta
 * sobre la que se planificó (R3 HIGH): elegir otro archivo reemplaza cualquier vista previa por
 * «verificando» con una identidad nueva; solo la verificación de ESA identidad puede publicar.
 */
type EstadoRecuperacion =
  | { readonly fase: 'VERIFICANDO'; readonly solicitud: number }
  | {
      readonly fase: 'PREVIA';
      readonly solicitud: number;
      readonly plan: PlanRecuperacion;
      readonly idBase: number;
      readonly generacion: number;
    }
  | { readonly fase: 'APLICADA'; readonly plan: PlanRecuperacion }
  | { readonly fase: 'ERROR'; readonly mensaje: string };

/** Tipos de haberes recuperados: los paneles de selección se montan con ellos aplicados. */
interface SeleccionesRecuperadas {
  readonly versionFinnegans: number;
  readonly BNA_GT_HABERES: AplicacionSeleccionesIdentificadorHaberesBna | null;
  readonly PATAGONIA_B2: AplicacionSeleccionesLiquidacionPatagonia | null;
}

const MENSAJE_LECTURA_AVANCE: Readonly<Record<ErrorLecturaAvance, string>> = {
  NO_ES_AVANCE: 'El archivo no es un archivo de avance de esta aplicación.',
  VERSION_INCOMPATIBLE:
    'El archivo de avance es de otra versión de la aplicación y no se puede usar.',
  DANADO: 'El archivo de avance está dañado o fue modificado. No se recuperó nada.',
};

const MENSAJE_GUARDAR_AVANCE: Readonly<Record<ErrorPrepararAvance, string>> = {
  ARCHIVOS_FALTANTES: 'Cargá la liquidación y el maestro.',
  RESULTADO_NO_VIGENTE: 'Conciliá antes de guardar: así se guardan tus decisiones vigentes.',
  EXCEDE_LIMITES:
    'El avance supera lo que la aplicación puede guardar y recuperar (30.000 decisiones y 10.000 tipos de haberes por banco). No se descargó ningún archivo.',
  NO_VERIFICABLE:
    'No se pudo comprobar que el avance se pueda volver a recuperar. No se descargó ningún archivo.',
};

/** Por qué una vista previa ya no se puede aplicar (null si sigue vigente). */
const BLOQUEO_CORRIDA_CAMBIADA =
  'La corrida cambió después de elegir el avance (archivos, configuración, tipos de haberes o decisiones). Volvé a elegirlo. No se recuperó nada.';
const BLOQUEO_BORRADORES =
  'Hay tipos de haberes elegidos sin aplicar: recuperar el avance los reemplazaría. Dejalos sin elegir o cancelá la recuperación.';

const MENSAJE_RECUPERACION: Readonly<Record<ErrorRecuperacion, string>> = {
  ARCHIVOS_FALTANTES: 'Cargá primero la liquidación y el maestro.',
  CORRIDA_CON_TRABAJO:
    'Para recuperar, empezá con los archivos recién cargados: esta corrida ya tiene cambios, decisiones o tipos de haberes. Reiniciá y volvé a cargarlos.',
  OTRA_LIQUIDACION:
    'El avance es de otra liquidación. Cargá la misma liquidación de Finnegans con la que lo guardaste. No se recuperó nada.',
  VERIFICACION_FALLIDA:
    'No se pudo verificar el avance contra los archivos cargados. No se recuperó nada.',
};

/** Fecha y hora local AAAA-MM-DD HH:MM (solo para mostrar y nombrar el archivo). */
function fechaHoraLocal(): string {
  const ahora = new Date();
  const dos = (n: number) => String(n).padStart(2, '0');
  return `${fechaLocal()} ${dos(ahora.getHours())}:${dos(ahora.getMinutes())}`;
}

const ERROR_ACTUALIZACION =
  'No se pudieron actualizar los resultados. Tus cambios quedaron guardados: presioná «Conciliar ahora» para reintentar.';

/**
 * Devuelve el foco a un destino solo si quedó perdido (en el cuerpo, en un elemento
 * desmontado o deshabilitado durante la actualización). No desplaza la vista.
 */
function recuperarFoco(buscar: () => Element | null): void {
  window.setTimeout(() => {
    const activo = document.activeElement;
    const perdido =
      activo === null ||
      activo === document.body ||
      !activo.isConnected ||
      (activo instanceof HTMLElement && activo.matches(':disabled'));
    if (!perdido) return;
    const destino = buscar();
    if (destino instanceof HTMLElement) {
      if (!destino.hasAttribute('tabindex')) destino.tabIndex = -1;
      destino.focus({ preventScroll: true });
    }
  }, 0);
}

export function App() {
  const [estado, setEstado] = useState(nuevaCorrida);
  const [resultado, setResultadoConciliacion] = useState<ResultadoConciliacion | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [mensajeCorrida, setMensajeCorrida] = useState<string | null>(null);
  const [ficha, setFicha] = useState<FichaAbierta | null>(null);
  const [empujandoDemo, setEmpujandoDemo] = useState(false);
  const [estadoEdicion, setEstadoEdicion] = useState<EstadoEdicion | null>(null);
  const [versionFinnegans, setVersionFinnegans] = useState(0);
  // La configuración de la empresa se reinicia al reiniciar la corrida o al cargar la demo,
  // pero no al guardar o importar: así el formulario conserva lo que el operador completó.
  const [versionConfiguracion, setVersionConfiguracion] = useState(0);
  const [paso, setPaso] = useState<PasoOperativo>('cargar');
  // F14-D.1: parámetros de envío Patagonia capturados por el operador. Solo viven en la
  // sesión (D-065): no se persisten, no se reenvían y no invalidan la conciliación.
  const [parametrosEnvioPatagonia, setParametrosEnvioPatagonia] =
    useState<ParametrosEnvioCapturadosPatagonia>(parametrosEnvioPatagoniaIniciales);
  // F15-H3: parámetros de envío Nación para la generación técnica. Solo en la sesión (D-065).
  const [parametrosTecnicosBna, setParametrosTecnicosBna] = useState<ParametrosTecnicosBna>(
    parametrosTecnicosBnaIniciales,
  );
  const ticketConciliacion = useRef(0);
  // F16-C: ticket de la conciliación en curso (0 = ninguna). Bloquea ediciones y decisiones
  // mientras se actualiza, además de deshabilitar sus controles.
  const conciliacionEnCurso = useRef(0);
  // Contexto de la actualización automática en curso: si el operador pulsa «Conciliar» antes
  // de que termine, la conciliación nueva lo hereda (no se pierde la confirmación ni la nota).
  const contextoEnCurso = useRef<{
    readonly cambio: CambioAutomatico;
    readonly anterior: ResultadoConciliacion | null;
    readonly preparados: Preparados;
  } | null>(null);
  const [actualizacion, setActualizacion] = useState<Actualizacion | null>(null);
  const [nota, setNota] = useState<NotaActualizacion | null>(null);
  const [confirmacionEdicion, setConfirmacionEdicion] = useState<ConfirmacionEdicion | null>(null);
  const solicitudEnfoque = useRef(0);
  // F16-D: guardar/recuperar el avance (archivo explícito, sin datos personales).
  const [recuperacion, setRecuperacion] = useState<EstadoRecuperacion | null>(null);
  const [errorGuardarAvance, setErrorGuardarAvance] = useState<string | null>(null);
  // Identidad de cada lectura de avance (monotónica). Descartar deja la recuperación en null:
  // ninguna verificación en curso puede publicar después (ver `elegirAvance`).
  const solicitudAvance = useRef(0);
  const descartarRecuperacion = () => {
    solicitudAvance.current += 1;
    setRecuperacion(null);
  };
  const [seleccionesRecuperadas, setSeleccionesRecuperadas] =
    useState<SeleccionesRecuperadas | null>(null);
  // R2 #1 P2-2: cada reinicio abre una generación nueva de la corrida. Las cargas asíncronas
  // (Excel, configuración, demo) iniciadas en una generación anterior no aplican nada, y la
  // zona de carga se remonta (descarta reemplazos pendientes y su estado).
  const [generacion, setGeneracion] = useState(0);
  const generacionVigente = useRef(0);
  const esGeneracionVigente = (propia: number) => propia === generacionVigente.current;
  // R2 #1 P2-3: borradores de tipos de haberes informados por los paneles de selección.
  const [borradores, setBorradores] = useState<Borradores>(SIN_BORRADORES);
  const notificarBorradorBna = useCallback((firma: string | null) => {
    setBorradores((prev) =>
      prev.BNA_GT_HABERES === firma ? prev : { ...prev, BNA_GT_HABERES: firma },
    );
  }, []);
  const notificarBorradorPatagonia = useCallback((firma: string | null) => {
    setBorradores((prev) =>
      prev.PATAGONIA_B2 === firma ? prev : { ...prev, PATAGONIA_B2: firma },
    );
  }, []);
  // R2 #5 P2-2: preparaciones vigentes informadas por los paneles de generación técnica.
  const [preparados, setPreparados] = useState<Preparados>(SIN_PREPARADOS);
  const notificarPreparadoBna = useCallback((preparada: boolean) => {
    setPreparados((prev) =>
      prev.BNA_GT_HABERES === preparada ? prev : { ...prev, BNA_GT_HABERES: preparada },
    );
  }, []);
  const notificarPreparadoPatagonia = useCallback((preparada: boolean) => {
    setPreparados((prev) =>
      prev.PATAGONIA_B2 === preparada ? prev : { ...prev, PATAGONIA_B2: preparada },
    );
  }, []);
  // El feedback de edición es del EMPLEADO de la ficha; se descarta al abrir/cerrar la ficha,
  // al reemplazar insumos, al cargar el perfil, la demo, al reiniciar o al conciliar.
  const limpiarEdicion = () => {
    setEstadoEdicion(null);
    setConfirmacionEdicion(null);
  };

  /**
   * Muestra un paso. Con `buscar`, el foco y la vista van a ese elemento de la pantalla; sin él
   * (o si no existe), el foco va al encabezado de la pantalla y la vista al inicio de `main`.
   */
  function navegar(destino: PasoOperativo, buscar?: () => Element | null) {
    setPaso(destino);
    irAElemento(() => {
      const objetivo = buscar?.() ?? null;
      return objetivo !== null
        ? { foco: objetivo, vista: objetivo }
        : {
            foco: document.getElementById(TITULO_PASO[destino]),
            vista: document.querySelector('main'),
          };
    });
  }

  /** Invalida resultados visibles y cualquier conciliación asíncrona todavía en curso. */
  function invalidarConciliacion(mensaje?: string) {
    ticketConciliacion.current += 1;
    conciliacionEnCurso.current = 0;
    contextoEnCurso.current = null;
    setResultadoConciliacion(null);
    setActualizacion(null);
    setNota(null);
    setConfirmacionEdicion(null);
    // Auditoría A: el pedido de «Corregir» (abrir y enfocar un campo) se consume una vez; al
    // volver a mostrarse la ficha tras conciliar, no reabre el campo ni roba el foco.
    setFicha((actual) => (actual?.enfoque ? { ...actual, enfoque: null } : actual));
    if (mensaje !== undefined) {
      setMensajeCorrida(mensaje);
    }
  }

  /**
   * Concilia `estadoActual`. Solo el último pedido publica (ticket); cualquier cambio de la
   * corrida posterior lo invalida. Con `cambio` (F16-C) es la conciliación automática de una
   * edición o decisión: informa qué cambió con el resultado NUEVO y devuelve el foco perdido.
   * Una falla no descarta lo guardado: deja la corrida sin resultado y permite reintentar.
   */
  async function conciliar(
    estadoActual = estado,
    cambioPedido: CambioAutomatico | null = null,
    { mostrarAnterior = true }: { readonly mostrarAnterior?: boolean } = {},
  ) {
    const heredado =
      cambioPedido === null && conciliacionEnCurso.current !== 0 ? contextoEnCurso.current : null;
    const ticket = ++ticketConciliacion.current;
    conciliacionEnCurso.current = ticket;
    const cambio = cambioPedido ?? heredado?.cambio ?? null;
    // Qué se muestra en Revisar mientras tanto: el resultado vigente o el que ya se estaba
    // mostrando durante otra actualización (nunca uno invalidado por un cambio de insumos).
    const anterior = mostrarAnterior
      ? (heredado?.anterior ?? resultado ?? actualizacion?.anterior ?? null)
      : null;
    const problemasAnteriores =
      resultado !== null
        ? problemasPatagonia
        : (actualizacion?.problemasPatagonia ?? SIN_PROBLEMAS_PATAGONIA);
    const preparadosAlCambiar = heredado?.preparados ?? preparados;
    contextoEnCurso.current =
      cambio === null ? null : { cambio, anterior, preparados: preparadosAlCambiar };
    setResultadoConciliacion(null);
    setActualizacion({
      anterior,
      problemasPatagonia: anterior === null ? SIN_PROBLEMAS_PATAGONIA : problemasAnteriores,
      porCambio: cambio !== null,
    });
    setNota(null);
    setConfirmacionEdicion(null);
    let r: Awaited<ReturnType<typeof conciliarCorrida>>;
    try {
      r = await conciliarCorrida(estadoActual);
    } catch {
      if (ticket !== ticketConciliacion.current) return;
      conciliacionEnCurso.current = 0;
      contextoEnCurso.current = null;
      setActualizacion(null);
      setAviso(ERROR_ACTUALIZACION);
      if (cambio?.tipo === 'EDICION') limpiarEdicion();
      recuperarFoco(porTestId('aviso-orquesta'));
      return;
    }
    if (ticket !== ticketConciliacion.current) {
      return;
    }
    conciliacionEnCurso.current = 0;
    contextoEnCurso.current = null;
    setActualizacion(null);
    if (!r.ok) {
      setResultadoConciliacion(null);
      setAviso(
        r.error === 'FINNEGANS_AUSENTE'
          ? 'Todavía falta cargar la liquidación de Finnegans.'
          : 'Todavía falta cargar el maestro de empleados.',
      );
      return;
    }
    setAviso(null);
    setMensajeCorrida(null);
    limpiarEdicion();
    setResultadoConciliacion(r.value);
    setPaso((actual) => (actual === 'cargar' ? 'revisar' : actual));
    if (cambio === null) return;
    setNota(
      notaActualizacion({ cambio, anterior, nuevo: r.value, preparados: preparadosAlCambiar }),
    );
    if (cambio.tipo === 'EDICION') {
      setConfirmacionEdicion({ ref: cambio.ref, campo: cambio.campo, resultado: r.value });
      recuperarFoco(() =>
        document.querySelector('[data-testid="detalle-fila"] [data-testid="aviso-edicion"]'),
      );
    } else {
      recuperarFoco(porTestId('nota-actualizacion'));
    }
  }

  function cargarFinnegans(lectura: LecturaFinnegans, huella: string) {
    if (!esGeneracionVigente(generacion)) return;
    invalidarConciliacion('Cambió la liquidación de Finnegans. Volvé a conciliar.');
    descartarRecuperacion();
    limpiarEdicion();
    setFicha(null);
    setVersionFinnegans((version) => version + 1);
    setEstado((prev) => conFinnegans(prev, lectura, huella));
  }

  function cargarMaestro(lectura: LecturaMaestro, huella: string) {
    if (!esGeneracionVigente(generacion)) return;
    invalidarConciliacion('Cambió el maestro de empleados. Volvé a conciliar.');
    descartarRecuperacion();
    limpiarEdicion();
    setEstado((prev) => conMaestro(prev, lectura, huella));
  }

  /**
   * F16-B: lo que se pierde al reemplazar un Excel ya cargado (vacío: no pide confirmación),
   * con la firma de la corrida y los borradores vigentes (R2 #1 P2-1): si la firma cambia
   * antes de confirmar, la advertencia se recalcula y se vuelve a pedir confirmación.
   */
  function evaluarReemplazo(archivo: 'finnegans' | 'maestro'): EvaluacionReemplazo {
    const firma = [
      String(generacion),
      String(idEstado(estado)),
      borradores.BNA_GT_HABERES ?? '-',
      borradores.PATAGONIA_B2 ?? '-',
      preparados.BNA_GT_HABERES ? 'txt-bna' : '-',
      preparados.PATAGONIA_B2 ? 'txt-patagonia' : '-',
    ].join('|');
    return { perdidas: perdidasAlReemplazar(archivo), firma };
  }

  function perdidasAlReemplazar(archivo: 'finnegans' | 'maestro'): readonly string[] {
    const perdidas: string[] = [];
    const decisiones = estado.decisiones.length;
    if (archivo === 'finnegans') {
      if (estado.finnegans === null) return [];
      if (estado.seleccionIdentificadorHaberesBna !== null) {
        perdidas.push('Las selecciones aplicadas de identificador de haberes de Banco Nación.');
      }
      if (borradores.BNA_GT_HABERES !== null) {
        perdidas.push(
          'Los identificadores de haberes de Banco Nación elegidos y todavía no aplicados.',
        );
      }
      if (estado.seleccionLiquidacionPatagonia !== null) {
        perdidas.push('Las selecciones aplicadas de tipo de liquidación de Banco Patagonia.');
      }
      if (borradores.PATAGONIA_B2 !== null) {
        perdidas.push(
          'Los tipos de liquidación de Banco Patagonia elegidos y todavía no aplicados.',
        );
      }
    } else {
      const revision = estado.maestroRevision;
      if (revision === null) return [];
      if (revision.numero > 0) {
        perdidas.push(
          `Los ${String(revision.numero)} cambio(s) hechos en el maestro desde la aplicación. Si los necesitás, descargá antes «Descargar maestro con mis cambios».`,
        );
      }
    }
    if (decisiones > 0) {
      perdidas.push(
        `${String(decisiones)} decisión(es) registradas pueden dejar de aplicarse con el archivo nuevo.`,
      );
    }
    // R2 #5 P2-2: cualquier reemplazo cambia la corrida y descarta el TXT preparado (no se
    // reutiliza un TXT obsoleto). Texto fijo, sin datos de la corrida.
    if (preparados.BNA_GT_HABERES) {
      perdidas.push(
        'El TXT de Banco Nación preparado y todavía no descargado: tendrás que prepararlo de nuevo.',
      );
    }
    if (preparados.PATAGONIA_B2) {
      perdidas.push(
        'El TXT de Banco Patagonia preparado y todavía no descargado: tendrás que prepararlo de nuevo.',
      );
    }
    return perdidas;
  }

  function cargarPerfil(perfilValidado: CompanyProfileImportado) {
    if (!esGeneracionVigente(generacion)) return;
    // El perfil entra en conciliarCorrida (catalogoBancos): un perfil nuevo invalida el
    // resultado anterior; la conciliación queda a cargo del próximo «Conciliar» explícito.
    invalidarConciliacion('Cambió la configuración de la empresa. Volvé a conciliar.');
    limpiarEdicion();
    setEstado((prev) => conPerfil(prev, perfilValidado));
  }

  function guardarEdicion(
    ref: SourceRef,
    registro: MasterRecord,
    campo: CampoEditableMaestroAmpliado,
    texto: string,
  ): void {
    // F16-C: una edición sobre un resultado que se está actualizando no se acepta (los
    // controles ya están deshabilitados; esto evita carreras si algo los dispara igual).
    if (conciliacionEnCurso.current !== 0) return;
    const r = guardarEdicionMaestro(estado, registro, campo, texto);
    if (!r.ok) {
      setEstadoEdicion({
        campo,
        ok: false,
        mensaje:
          r.error.caso === 'VALOR_INVALIDO'
            ? `El dato no se acepta: ${ETIQUETA_MOTIVO_CAMPO_BANCARIO[r.error.motivo]}`
            : mensajeErrorEdicion(r.error.caso),
      });
      return;
    }
    // F16-C: se concilia solo. No se afirma la corrección hasta tener el resultado nuevo; el
    // pedido de «Corregir» (abrir y enfocar el campo) ya se consumió y no se repite.
    setFicha((actual) => (actual?.enfoque ? { ...actual, enfoque: null } : actual));
    setEstado(r.estado);
    setEstadoEdicion({
      campo,
      ok: true,
      mensaje: 'Dato guardado. Actualizando resultados…',
      situacion: 'ACTUALIZANDO',
    });
    void conciliar(r.estado, { tipo: 'EDICION', ref, campo });
  }

  function registrarDecision(
    incidencia: IncidenciaConciliada,
    tipo: TipoDecision,
    destino?: Destino,
  ) {
    if (incidencia.resoluble === undefined) {
      return; // El motor marcó que ya no sigue resoluble: nada por hacer.
    }
    // F16-C: no se decide sobre un resultado que se está actualizando.
    if (conciliacionEnCurso.current !== 0) return;
    const decision =
      tipo === 'ASIGNAR_DESTINO' && destino !== undefined
        ? crearDecisionAsignarDestino(estado, incidencia, destino)
        : crearDecisionConfirmarRevision(estado, incidencia);
    // Asignar un banco a una fila (sin banco en Finnegans) cambia qué filas cubre la selección
    // de ESE banco: su snapshot se invalida para exigir una aplicación completa nueva. F16-C:
    // la del otro banco no cambia de cobertura y se conserva (su resolución igual revalida el
    // snapshot completo contra las líneas efectivas y falla cerrada ante cualquier diferencia).
    const conDecisionRegistrada = conDecision(estado, decision);
    const bancoAsignado = decision.tipo === 'ASIGNAR_DESTINO' ? decision.destino : null;
    const estadoNuevo =
      bancoAsignado === 'BNA_GT_HABERES'
        ? invalidarSeleccionIdentificadorHaberesBnaCorrida(conDecisionRegistrada)
        : bancoAsignado === 'PATAGONIA_B2'
          ? invalidarSeleccionLiquidacionPatagoniaCorrida(conDecisionRegistrada)
          : conDecisionRegistrada;
    // Auditoría B: si la decisión de banco invalidó selecciones aplicadas, se avisa.
    const seleccionesInvalidadas =
      (bancoAsignado === 'BNA_GT_HABERES' && estado.seleccionIdentificadorHaberesBna !== null) ||
      (bancoAsignado === 'PATAGONIA_B2' && estado.seleccionLiquidacionPatagonia !== null)
        ? bancoAsignado
        : null;
    // F16-C: se concilia solo; la nota del resultado nuevo confirma si se aplicó.
    setEstado(estadoNuevo);
    void conciliar(estadoNuevo, {
      tipo: 'DECISION',
      decisionId: decision.id,
      seleccionesInvalidadas,
    });
  }

  async function cargarDemo() {
    setEmpujandoDemo(true);
    const propia = generacion;
    try {
      const demo = await correrDemo();
      if (!esGeneracionVigente(propia)) return;
      invalidarConciliacion('Se cargó una corrida de demostración. Presioná «Conciliar».');
      descartarRecuperacion();
      setEstado((prev) =>
        conMaestro(
          conFinnegans(
            conPerfil(prev, demo.perfil),
            demo.finnegans.lectura,
            demo.finnegans.huellaArchivo,
          ),
          demo.maestro.lectura,
          demo.maestro.huellaArchivo,
        ),
      );
      limpiarEdicion();
      setFicha(null);
      setVersionFinnegans((version) => version + 1);
      setVersionConfiguracion((version) => version + 1);
    } finally {
      setEmpujandoDemo(false);
    }
  }

  async function exportarMaestro(): Promise<void> {
    const revision = estado.maestroRevision;
    const maestro = estado.maestro;
    if (revision === null || maestro === null) {
      return;
    }
    const fecha = fechaLocal();
    const modulo = await import('../import/master/maestroRevisionXlsx');
    const bytes = await modulo.generarMaestroEditado(revision, fecha);
    downloadBytes(bytes, modulo.nombreMaestroEditado(fecha, revision.numero), XLSX_MIME_TYPE);
  }

  /**
   * F16-D: descarga el avance (sin datos personales). Solo con resultado vigente si hay
   * decisiones: se guardan las que ese resultado aplicó.
   */
  async function guardarAvance(): Promise<void> {
    setErrorGuardarAvance(null);
    // R3 MEDIUM: solo se entrega un archivo que pasa los mismos límites y la misma lectura que
    // el importador.
    const r = await prepararArchivoAvance(estado, resultado, fechaHoraLocal());
    if (!r.ok) {
      setErrorGuardarAvance(MENSAJE_GUARDAR_AVANCE[r.error]);
      return;
    }
    const nombre = `avance-conciliacion-${r.value.archivo.guardado.replace(' ', '-').replace(':', '')}.json`;
    downloadBytes(r.value.bytes, nombre, 'application/json');
  }

  /**
   * F16-D: valida el avance y planifica la recuperación (sin aplicar nada todavía). R3 HIGH:
   * la vista previa anterior se invalida al instante y solo esta solicitud puede publicar su
   * vista previa o su error, y solo si sigue siendo la vigente.
   */
  async function elegirAvance(texto: string): Promise<void> {
    const solicitud = ++solicitudAvance.current;
    const propia = generacion;
    const base = estado;
    const idBase = idEstado(base);
    setRecuperacion({ fase: 'VERIFICANDO', solicitud });
    const publicar = (siguiente: EstadoRecuperacion) => {
      setRecuperacion((actual) =>
        actual?.fase === 'VERIFICANDO' && actual.solicitud === solicitud ? siguiente : actual,
      );
    };
    try {
      const avance = await leerArchivoAvance(texto);
      if (!avance.ok) {
        publicar({ fase: 'ERROR', mensaje: MENSAJE_LECTURA_AVANCE[avance.error] });
        return;
      }
      const plan = await planificarRecuperacion(base, avance.value, new Date().toISOString());
      publicar(
        plan.ok
          ? { fase: 'PREVIA', solicitud, plan: plan.value, idBase, generacion: propia }
          : { fase: 'ERROR', mensaje: MENSAJE_RECUPERACION[plan.error] },
      );
    } catch {
      publicar({ fase: 'ERROR', mensaje: MENSAJE_RECUPERACION.VERIFICACION_FALLIDA });
    }
  }

  /**
   * Bloqueo de una vista previa (null si se puede aplicar). Se evalúa en cada render y otra vez
   * al confirmar: la corrida y los borradores deben seguir siendo los de la verificación.
   */
  function bloqueoPrevia(previa: Extract<EstadoRecuperacion, { fase: 'PREVIA' }>): string | null {
    if (previa.generacion !== generacion || previa.idBase !== idEstado(estado)) {
      return BLOQUEO_CORRIDA_CAMBIADA;
    }
    return hayBorradores ? BLOQUEO_BORRADORES : null;
  }

  /** F16-D: aplica el plan confirmado, solo si la vista previa sigue vigente. */
  function aplicarAvance(): void {
    // Al confirmar se vuelve a exigir: que sea la vista previa de la última solicitud, de la
    // misma corrida y sin borradores.
    if (
      recuperacion?.fase !== 'PREVIA' ||
      recuperacion.solicitud !== solicitudAvance.current ||
      bloqueoPrevia(recuperacion) !== null
    ) {
      return;
    }
    const { plan } = recuperacion;
    const version = versionFinnegans + 1;
    invalidarConciliacion();
    limpiarEdicion();
    setFicha(null);
    setEstado(plan.estado);
    setSeleccionesRecuperadas({
      versionFinnegans: version,
      BNA_GT_HABERES: plan.aplicaciones.BNA_GT_HABERES,
      PATAGONIA_B2: plan.aplicaciones.PATAGONIA_B2,
    });
    setVersionFinnegans(version);
    solicitudAvance.current += 1;
    setRecuperacion({ fase: 'APLICADA', plan });
    // El resultado previo es de la corrida sin lo recuperado: no se muestra mientras tanto.
    void conciliar(plan.estado, null, { mostrarAnterior: false });
  }

  function reiniciar() {
    const confirmado = window.confirm(
      '¿Reiniciar la corrida? Se descarta todo lo cargado y las decisiones guardadas en memoria.',
    );
    if (!confirmado) {
      return;
    }
    // Nueva generación: invalida cargas en curso y remonta la zona de carga y los paneles de
    // selección. El historial de manifiestos de la sesión NO se toca (vive en su proveedor).
    generacionVigente.current += 1;
    setGeneracion(generacionVigente.current);
    setBorradores(SIN_BORRADORES);
    setPreparados(SIN_PREPARADOS);
    descartarRecuperacion();
    setSeleccionesRecuperadas(null);
    setEstado(reiniciarCorrida());
    invalidarConciliacion();
    setAviso(null);
    setMensajeCorrida(null);
    setFicha(null);
    setVersionFinnegans((version) => version + 1);
    setVersionConfiguracion((version) => version + 1);
    setParametrosEnvioPatagonia(parametrosEnvioPatagoniaIniciales());
    setParametrosTecnicosBna(parametrosTecnicosBnaIniciales());
    limpiarEdicion();
    setPaso('cargar');
  }

  function invalidarSeleccionPatagonia() {
    invalidarConciliacion('Cambió la selección de Banco Patagonia. Volvé a conciliar.');
    setEstado((actual) => invalidarSeleccionLiquidacionPatagoniaCorrida(actual));
  }

  function invalidarSeleccionBna() {
    invalidarConciliacion('Cambió la selección de Banco Nación. Volvé a conciliar.');
    setEstado((actual) => invalidarSeleccionIdentificadorHaberesBnaCorrida(actual));
  }

  function aplicarSeleccionesBna(entrada: unknown) {
    const aplicacion = aplicarSeleccionesIdentificadorHaberesBnaCorrida(estado, entrada);
    invalidarConciliacion('Cambió la selección de Banco Nación. Volvé a conciliar.');
    if (!aplicacion.ok) {
      setEstado((actual) => invalidarSeleccionIdentificadorHaberesBnaCorrida(actual));
      return { ok: false as const, error: aplicacion.error };
    }
    setEstado(aplicacion.value.estado);
    setAviso(null);
    setFicha(null);
    limpiarEdicion();
    return { ok: true as const, value: aplicacion.value.aplicacion };
  }

  function aplicarSeleccionesPatagonia(entrada: unknown) {
    const aplicacion = aplicarSeleccionesLiquidacionPatagoniaCorrida(estado, entrada);
    invalidarConciliacion('Cambió la selección de Banco Patagonia. Volvé a conciliar.');
    if (!aplicacion.ok) {
      setEstado((actual) => invalidarSeleccionLiquidacionPatagoniaCorrida(actual));
      return { ok: false as const, error: aplicacion.error };
    }
    setEstado(aplicacion.value.estado);
    setAviso(null);
    setFicha(null);
    limpiarEdicion();
    return { ok: true as const, value: aplicacion.value.aplicacion };
  }

  function abrirFicha(ref: SourceRef, campo: CampoEditableMaestroAmpliado | null) {
    limpiarEdicion();
    setFicha({
      ref,
      enfoque: campo === null ? null : { campo, solicitud: ++solicitudEnfoque.current },
    });
    setPaso('revisar');
    // Una sola navegación: al campo pedido (enfocado y centrado) o a la ficha.
    if (campo === null) {
      irAElemento(() => {
        const detalle = porTestId('detalle-fila')();
        return { foco: detalle, vista: detalle };
      });
    } else {
      irAElemento(() => {
        const entrada = document.querySelector(
          `[data-testid="detalle-fila"] [data-testid="entrada-${campo}"]`,
        );
        return { foco: entrada, vista: entrada };
      }, 'center');
    }
  }

  /** F16-B: destino de la acción de un problema. Solo navega; no aplica cambios. */
  function accionar(correccion: DestinoCorreccion): void {
    switch (correccion.tipo) {
      case 'EDITAR_CAMPO':
        abrirFicha(correccion.refFila, correccion.campo);
        return;
      case 'DECIDIR': {
        const id = correccion.incidenciaId;
        navegar(
          'revisar',
          () =>
            [...document.querySelectorAll('[data-accion-incidencia]')].find(
              (elemento) => elemento.getAttribute('data-accion-incidencia') === id,
            ) ?? null,
        );
        return;
      }
      case 'VER_INCIDENCIA':
        if (correccion.refFila !== null) {
          abrirFicha(correccion.refFila, null);
        } else {
          navegar('revisar', porTestId('panel-problemas'));
        }
        return;
      case 'CONFIGURAR_TIPO_HABERES':
        navegar('cargar', porTestId(`seleccion-${correccion.banco}`));
        return;
      case 'REEMPLAZAR_ARCHIVO':
        navegar(
          'cargar',
          porTestId(correccion.archivo === 'FINNEGANS' ? 'tarjeta-finnegans' : 'tarjeta-maestro'),
        );
        return;
      case 'SIN_ACCION':
        return;
    }
  }

  const ambos = estado.finnegans !== null && estado.maestroRevision !== null;
  const resolver = (
    incidencia: IncidenciaConciliada,
    tipo: TipoDecision,
    destino?: Destino,
  ): void => {
    registrarDecision(incidencia, tipo, destino);
  };
  // F16-C: lo que muestra Revisar. Durante una actualización, el resultado anterior SIN
  // acciones; todo lo demás (readiness, Descargar, generación) usa solo `resultado` vigente.
  const actualizando = actualizacion !== null;
  const visible = resultado ?? actualizacion?.anterior ?? null;
  const proyeccion = visible === null ? null : proyectarIncidencias(visible.incidencias);
  // La configuración de la empresa satisface la parte de perfil de la readiness (v2/v3 para
  // BNA y v3 para Patagonia), pero NUNCA habilita el generador productivo.
  const configuracionBnaCompleta =
    estado.perfil !== null &&
    (estado.perfil.schemaVersion === '2' || estado.perfil.schemaVersion === '3');
  const configuracionPatagoniaCompleta = estado.perfil?.schemaVersion === '3';
  const readiness: {
    readonly bna: BnaReadiness;
    readonly patagonia: PatagoniaReadiness;
  } | null =
    resultado === null
      ? null
      : evaluarReadiness(resultado, {
          configuracionCompleta: {
            BNA_GT_HABERES: configuracionBnaCompleta,
            PATAGONIA_B2: configuracionPatagoniaCompleta,
          },
          generadorHabilitado: { BNA_GT_HABERES: false, PATAGONIA_B2: false },
        });
  const preparacionSeleccionPatagonia = seleccionarLiquidacionesPatagoniaCorrida(estado, []);
  const preparacionSeleccionBna = seleccionarIdentificadoresHaberesBnaCorrida(estado, []);
  // F14-A: la vista previa se deriva SIEMPRE del resultado vigente; sin resultado no existe.
  const vistaPatagonia =
    resultado === null
      ? null
      : vistaPreviaPatagonia({
          perfil: estado.perfil,
          conciliacion: resultado,
          seleccionLiquidacionPatagonia: estado.seleccionLiquidacionPatagonia,
          huellaFinnegans: estado.huellaFinnegans ?? '',
          parametrosEnvio: parametrosEnvioPatagonia,
        });
  const problemasPatagonia: ProblemasPatagoniaVista =
    vistaPatagonia === null
      ? SIN_PROBLEMAS_PATAGONIA
      : problemasPropiosPatagonia(vistaPatagonia.problemas);
  const problemasPatagoniaVisibles =
    resultado !== null
      ? problemasPatagonia
      : (actualizacion?.problemasPatagonia ?? SIN_PROBLEMAS_PATAGONIA);

  const descripcionesBna = preparacionSeleccionBna.ok
    ? preparacionSeleccionBna.value.pendientes
    : [];
  const descripcionesPatagonia = preparacionSeleccionPatagonia.ok
    ? preparacionSeleccionPatagonia.value.pendientes
    : [];
  const snapshotBna = estado.seleccionIdentificadorHaberesBna;
  const snapshotPatagonia = estado.seleccionLiquidacionPatagonia;
  const pendientesSeleccionBna =
    snapshotBna === null ? descripcionesBna.length : snapshotBna.pendientes.length;
  const pendientesSeleccionPatagonia =
    snapshotPatagonia === null
      ? descripcionesPatagonia.length
      : snapshotPatagonia.pendientes.length;
  const pendientesSeleccion = pendientesSeleccionBna + pendientesSeleccionPatagonia;

  const resumenBna = resumenDescargaBna({
    readiness: readiness?.bna ?? null,
    parametrosCompletos: evaluarParametrosTecnicosBna(parametrosTecnicosBna).completos,
  });
  const resumenPatagonia = resumenDescargaPatagonia({
    readiness: readiness?.patagonia ?? null,
    vista: vistaPatagonia,
    parametrosCompletos: vistaPatagonia?.evaluacionParametrosEnvio?.todosValidosTecnicos ?? false,
  });

  const problemasAbiertos =
    resultado === null
      ? 0
      : resultado.incidencias.filter(
          (incidencia) => incidencia.resolucion === undefined && incidencia.nivel !== 'INFORMACION',
        ).length + problemasPatagonia.propios.length;
  const filaFicha =
    ficha === null || visible === null
      ? undefined
      : visible.filas.find((fila) => mismaLinea(fila.linea.ref, ficha.ref));
  // F16-C: el dato guardado se informa como corregido (o no) SOLO con el resultado de su propia
  // conciliación y en la ficha del mismo empleado.
  const estadoEdicionVisible: EstadoEdicion | null =
    confirmacionEdicion !== null &&
    resultado !== null &&
    confirmacionEdicion.resultado === resultado &&
    filaFicha !== undefined &&
    mismaLinea(filaFicha.linea.ref, confirmacionEdicion.ref)
      ? (() => {
          const evaluacion = evaluarCorreccionCampo(
            filaFicha,
            confirmacionEdicion.campo,
            resultado.filas,
            problemasPatagonia.propios,
          );
          return {
            campo: confirmacionEdicion.campo,
            ok: true,
            mensaje: mensajeCorreccion(evaluacion),
            situacion: evaluacion.situacion,
          };
        })()
      : estadoEdicion;

  // R2 #2 P3: una sola fuente para el estado, los faltantes y el texto del paso Cargar.
  const carga = estadoPasoCargar({
    finnegans: estado.finnegans !== null,
    maestro: estado.maestroRevision !== null,
    configuracionEmpresa: estado.perfil !== null,
    tiposHaberesPendientes: pendientesSeleccion,
  });
  const bancosListos = [resumenBna, resumenPatagonia].filter(
    (r) => r.estado === 'LISTO_PARA_PREPARAR',
  ).length;

  const pasos: readonly PasoProgreso[] = [
    {
      id: 'cargar',
      numero: '1',
      titulo: 'Cargar',
      detalle: carga.detalle,
      estado: carga.completo ? 'completo' : 'en-curso',
    },
    {
      id: 'revisar',
      numero: '2',
      titulo: 'Revisar y corregir',
      detalle: !ambos
        ? 'Primero cargá los archivos'
        : actualizando
          ? 'Actualizando…'
          : resultado === null
            ? 'Falta conciliar'
            : problemasAbiertos === 0
              ? 'Sin problemas abiertos'
              : `${String(problemasAbiertos)} problema(s) abierto(s)`,
      estado: !ambos
        ? 'pendiente'
        : resultado === null
          ? 'en-curso'
          : problemasAbiertos === 0
            ? 'completo'
            : 'bloqueado',
    },
    {
      id: 'descargar',
      numero: '3',
      titulo: 'Descargar',
      detalle: actualizando
        ? 'Actualizando…'
        : resultado === null
          ? 'Falta conciliar'
          : `${String(bancosListos)} de 2 bancos listos`,
      estado: resultado === null ? 'pendiente' : bancosListos > 0 ? 'en-curso' : 'bloqueado',
    },
  ];

  // F16-D: disponibilidad de guardar y recuperar el avance (motivo en palabras).
  const guardarDisponible: Disponibilidad = !ambos
    ? { disponible: false, motivo: 'Cargá la liquidación y el maestro.' }
    : actualizando
      ? { disponible: false, motivo: 'Esperá a que terminen de actualizarse los resultados.' }
      : estado.decisiones.length > 0 && resultado === null
        ? {
            disponible: false,
            motivo: 'Conciliá antes de guardar: así se guardan tus decisiones vigentes.',
          }
        : { disponible: true };
  const hayBorradores = borradores.BNA_GT_HABERES !== null || borradores.PATAGONIA_B2 !== null;
  const cambiosMaestro = estado.maestroRevision?.numero ?? 0;
  const recuperarDisponible: Disponibilidad = !ambos
    ? { disponible: false, motivo: 'Primero cargá la liquidación y el maestro.' }
    : estado.decisiones.length > 0 ||
        cambiosMaestro > 0 ||
        estado.seleccionIdentificadorHaberesBna !== null ||
        estado.seleccionLiquidacionPatagonia !== null ||
        hayBorradores
      ? {
          disponible: false,
          motivo:
            'Solo sobre archivos recién cargados, sin cambios, decisiones ni tipos de haberes elegidos.',
        }
      : { disponible: true };
  const vistaRecuperacion: VistaRecuperacion =
    recuperacion === null
      ? null
      : recuperacion.fase === 'ERROR' || recuperacion.fase === 'VERIFICANDO'
        ? recuperacion
        : recuperacion.fase === 'PREVIA'
          ? { fase: 'PREVIA', plan: recuperacion.plan, bloqueo: bloqueoPrevia(recuperacion) }
          : { fase: 'APLICADA', plan: recuperacion.plan };
  const recuperadasVigentes =
    seleccionesRecuperadas !== null && seleccionesRecuperadas.versionFinnegans === versionFinnegans
      ? seleccionesRecuperadas
      : null;

  const hayTrabajo =
    estado.finnegans !== null || estado.maestroRevision !== null || estado.perfil !== null;

  return (
    // F15-H3 (R2 #5 P2): historial de entregas técnicas de la sesión, en la raíz estable de la
    // app para que ningún manifiesto se pierda al cambiar la corrida, el paso o un panel.
    <ProveedorEntregasTecnicas>
      <AvisoSalida hayTrabajo={hayTrabajo} />
      <div className="min-h-screen bg-slate-100">
        <header className="bg-marca-950 text-white">
          <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h1 className="text-2xl font-semibold tracking-tight">
                Conciliación de liquidaciones
              </h1>
              <p className="mt-1 text-sm text-marca-200">
                De Finnegans a los archivos de Banco Nación y Banco Patagonia.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3" data-testid="corrida-barra">
              <p className="text-sm text-marca-50" data-testid="resumen-carga">
                {[
                  `Finnegans: ${estado.finnegans === null ? 'pendiente' : 'cargada'}`,
                  `Maestro: ${estado.maestroRevision === null ? 'pendiente' : 'cargado'}`,
                  `Empresa: ${estado.perfil === null ? 'sin configurar' : 'configurada'}`,
                ].join(' · ')}
              </p>
              <button
                type="button"
                onClick={() => {
                  navegar('cargar', porTestId('panel-avance'));
                }}
                data-testid="boton-ir-avance"
                className="rounded-lg border border-marca-500 px-3 py-1.5 text-sm font-medium text-marca-50 hover:bg-marca-800"
              >
                Guardar avance
              </button>
              <button
                type="button"
                onClick={reiniciar}
                data-testid="boton-reiniciar"
                className="rounded-lg border border-marca-500 px-3 py-1.5 text-sm font-medium text-marca-50 hover:bg-marca-800"
              >
                Reiniciar corrida (descarta todo)
              </button>
            </div>
          </div>
        </header>

        {/* Único aviso de homologación de la aplicación (F16-B: sin repeticiones). */}
        <div className="border-b border-amber-300 bg-amber-50">
          <p role="note" className="mx-auto max-w-6xl px-4 py-2 text-sm text-amber-950">
            <strong>No apto para pagos.</strong> Los TXT quedan pendientes de homologación bancaria.
            Todo se procesa en esta computadora, sin internet ni almacenamiento.
          </p>
        </div>

        <ProgresoPasos
          pasos={pasos}
          activoId={paso}
          onNavegar={(id) => {
            navegar(id as PasoOperativo);
          }}
        />

        <main className="mx-auto max-w-6xl px-4 py-6">
          {/* Barra de validación: visible en los tres pasos (conciliación explícita, F16-B). */}
          <section
            className="mb-6 flex flex-col gap-3 rounded-xl border border-slate-300 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between"
            aria-label="Validación de la corrida"
            data-testid="paso-conciliar"
          >
            <div aria-live="polite" className="text-sm">
              {actualizando ? (
                <p className="text-slate-700" data-testid="actualizando-resultados">
                  {actualizacion.porCambio
                    ? 'Actualizando resultados con tu cambio…'
                    : 'Conciliando…'}
                </p>
              ) : resultado === null ? (
                <p className="text-amber-800" data-testid="sin-conciliar">
                  {ambos
                    ? (mensajeCorrida ??
                      'Los archivos están listos. Conciliá para ver empleados, problemas y bancos.')
                    : 'Cargá Finnegans y el maestro para habilitar la conciliación.'}
                </p>
              ) : (
                <p className="text-emerald-800" data-testid="conciliacion-vigente">
                  Resultados al día: corresponden al estado actual de la corrida.
                </p>
              )}
              {!actualizando && resultado !== null && nota !== null && (
                <div
                  className="mt-1 rounded-md bg-sky-50 px-2 py-1.5 text-sky-950"
                  data-testid="nota-actualizacion"
                >
                  {nota.lineas.map((linea) => (
                    <p key={linea}>{linea}</p>
                  ))}
                  {nota.accion === 'TIPOS_HABERES' && (
                    <button
                      type="button"
                      className="mt-1 font-medium underline"
                      data-testid="nota-ir-tipos-haberes"
                      onClick={() => {
                        navegar('cargar', porTestId('paso-selecciones'));
                      }}
                    >
                      Ir a tipos de haberes
                    </button>
                  )}
                  {nota.accion === 'DECISIONES' && (
                    <button
                      type="button"
                      className="mt-1 font-medium underline"
                      data-testid="nota-ir-decisiones"
                      onClick={() => {
                        navegar('revisar', porTestId('panel-accion'));
                      }}
                    >
                      Ver decisiones pendientes
                    </button>
                  )}
                </div>
              )}
              {aviso !== null && (
                <p
                  role="alert"
                  data-testid="aviso-orquesta"
                  className="mt-1 font-medium text-red-800"
                >
                  {aviso}
                </p>
              )}
            </div>
            <Boton
              variante="primario"
              className="px-5 py-2.5 text-base"
              onClick={() => void conciliar()}
              disabled={!ambos}
              data-testid="boton-conciliar"
            >
              {resultado === null ? 'Conciliar ahora' : 'Conciliar nuevamente'}
            </Boton>
          </section>

          {/* ---------------------------------- Paso 1 · Cargar ---------------------------------- */}
          <div hidden={paso !== 'cargar'} data-testid="pantalla-cargar">
            <ZonaCarga
              key={`zona-carga-${String(generacion)}`}
              cargarFinnegans={cargarFinnegans}
              cargarMaestro={cargarMaestro}
              finnegansAplicada={estado.finnegans}
              evaluarReemplazo={evaluarReemplazo}
              extrasMaestro={
                estado.maestroRevision === null ? null : (
                  <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50 p-2.5">
                    <p className="text-sm font-medium" data-testid="revision-maestro">
                      {`Versión del maestro: ${String(estado.maestroRevision.numero)}`}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      El archivo original no se modifica: tus cambios viven en esta sesión.
                    </p>
                    <button
                      type="button"
                      data-testid="boton-exportar-maestro"
                      onClick={() => void exportarMaestro()}
                      className="mt-2 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium hover:bg-slate-100"
                    >
                      Descargar maestro con mis cambios (XLSX)
                    </button>
                  </div>
                )
              }
              cargado={{
                finnegans:
                  estado.finnegans === null
                    ? null
                    : {
                        filas: estado.finnegans.lineas.length,
                        ...(estado.huellaFinnegans === null
                          ? {}
                          : { huella: estado.huellaFinnegans }),
                      },
                maestro:
                  estado.maestroRevision === null
                    ? null
                    : {
                        registros: estado.maestroRevision.registros.length,
                        ...(estado.huellaMaestro === null ? {} : { huella: estado.huellaMaestro }),
                      },
              }}
              demo={
                import.meta.env.DEV ? (
                  <Boton
                    onClick={() => void cargarDemo()}
                    disabled={empujandoDemo}
                    data-testid="boton-demo"
                  >
                    Cargar corrida demo (desarrollo, datos sintéticos)
                  </Boton>
                ) : null
              }
            />
            <div className="mt-6" data-testid="paso-empresa">
              <PanelPerfil
                key={`configuracion-${String(versionConfiguracion)}`}
                perfil={estado.perfil}
                cargarPerfil={cargarPerfil}
              />
            </div>

            <section
              id="paso-selecciones"
              className="mt-8"
              aria-labelledby="selecciones-titulo"
              data-testid="paso-selecciones"
            >
              <EncabezadoSeccion
                id="selecciones-titulo"
                titulo="Tipos de haberes"
                descripcion="Elegí, por cada descripción de Finnegans, el identificador de Banco Nación y el tipo de liquidación de Banco Patagonia. La aplicación no los elige por vos."
                acciones={
                  estado.finnegans === null ? undefined : (
                    <Insignia tono={pendientesSeleccion === 0 ? 'exito' : 'atencion'}>
                      <span data-testid="estado-tipos-haberes">
                        {pendientesSeleccion === 0
                          ? 'Completo'
                          : `${String(pendientesSeleccion)} sin elegir`}
                      </span>
                    </Insignia>
                  )
                }
              />
              {estado.finnegans === null ? (
                <p className="mt-3 text-sm text-slate-600">
                  Se habilita al cargar la liquidación de Finnegans.
                </p>
              ) : (
                <div className="mt-4 space-y-4">
                  <div className="grid gap-2 sm:grid-cols-2">
                    <Metrica
                      etiqueta="Descripciones Banco Nación"
                      valor={String(descripcionesBna.length)}
                      detalle={
                        pendientesSeleccionBna === 0
                          ? 'Sin pendientes de selección'
                          : `${String(pendientesSeleccionBna)} sin selección aplicada`
                      }
                      tono={pendientesSeleccionBna === 0 ? 'exito' : 'atencion'}
                    />
                    <Metrica
                      etiqueta="Descripciones Banco Patagonia"
                      valor={String(descripcionesPatagonia.length)}
                      detalle={
                        pendientesSeleccionPatagonia === 0
                          ? 'Sin pendientes de selección'
                          : `${String(pendientesSeleccionPatagonia)} sin selección aplicada`
                      }
                      tono={pendientesSeleccionPatagonia === 0 ? 'exito' : 'atencion'}
                    />
                  </div>
                  <div data-testid="seleccion-BNA_GT_HABERES">
                    {descripcionesBna.length > 0 ? (
                      <PanelIdentificadorHaberesBna
                        key={`bna-${String(versionFinnegans)}`}
                        huellaFinnegans={
                          preparacionSeleccionBna.ok
                            ? preparacionSeleccionBna.value.huellaFinnegans
                            : ''
                        }
                        descripciones={descripcionesBna}
                        aplicar={aplicarSeleccionesBna}
                        invalidar={invalidarSeleccionBna}
                        notificarBorrador={notificarBorradorBna}
                        aplicacionVigente={estado.seleccionIdentificadorHaberesBna !== null}
                        aplicacionInicial={recuperadasVigentes?.BNA_GT_HABERES ?? null}
                      />
                    ) : (
                      <Tarjeta
                        titulo="Banco Nación · identificador de haberes"
                        descripcion="No hay descripciones de Banco Nación en esta liquidación."
                      />
                    )}
                  </div>
                  <div data-testid="seleccion-PATAGONIA_B2">
                    {descripcionesPatagonia.length > 0 ? (
                      <PanelTipoLiquidacionPatagonia
                        key={`patagonia-${String(versionFinnegans)}`}
                        huellaFinnegans={
                          preparacionSeleccionPatagonia.ok
                            ? preparacionSeleccionPatagonia.value.huellaFinnegans
                            : ''
                        }
                        descripciones={descripcionesPatagonia}
                        aplicar={aplicarSeleccionesPatagonia}
                        invalidar={invalidarSeleccionPatagonia}
                        notificarBorrador={notificarBorradorPatagonia}
                        aplicacionVigente={estado.seleccionLiquidacionPatagonia !== null}
                        aplicacionInicial={recuperadasVigentes?.PATAGONIA_B2 ?? null}
                      />
                    ) : (
                      <Tarjeta
                        titulo="Banco Patagonia · tipo de liquidación (R2)"
                        descripcion="No hay descripciones de Banco Patagonia en esta liquidación."
                      />
                    )}
                  </div>
                </div>
              )}
            </section>
            <PanelAvance
              guardar={guardarDisponible}
              onGuardar={() => void guardarAvance()}
              cambiosMaestro={cambiosMaestro}
              onExportarMaestro={() => void exportarMaestro()}
              recuperar={recuperarDisponible}
              onElegirAvance={(texto) => void elegirAvance(texto)}
              onArchivoInvalido={(mensaje) => {
                solicitudAvance.current += 1;
                setRecuperacion({ fase: 'ERROR', mensaje });
              }}
              errorGuardar={errorGuardarAvance}
              recuperacion={vistaRecuperacion}
              onAplicar={aplicarAvance}
              onCancelar={() => {
                descartarRecuperacion();
              }}
            />
          </div>

          {/* ------------------------------ Paso 2 · Revisar y corregir ------------------------------ */}
          <div hidden={paso !== 'revisar'} data-testid="pantalla-revisar">
            <EncabezadoSeccion
              id="revisar-titulo"
              enfocable
              numero="2"
              titulo="Revisar y corregir"
              descripcion="Empleados, importes y problemas. Al guardar una corrección o una decisión, los resultados se actualizan solos."
            />
            <section id="paso-revision" className="mt-4" data-testid="paso-revision">
              {visible === null || proyeccion === null ? (
                <Vacio
                  titulo={
                    ambos
                      ? 'Los resultados no están al día.'
                      : 'Todavía faltan archivos para revisar.'
                  }
                  acciones={
                    ambos ? undefined : (
                      <Boton
                        variante="primario"
                        onClick={() => {
                          navegar('cargar');
                        }}
                      >
                        Ir a Cargar
                      </Boton>
                    )
                  }
                >
                  <p>
                    {ambos
                      ? 'Presioná «Conciliar» arriba para ver empleados, problemas y estados actualizados.'
                      : 'Cargá la liquidación de Finnegans y el maestro de empleados.'}
                  </p>
                </Vacio>
              ) : (
                // F16-C: durante la actualización se ve el resultado anterior, pero ningún
                // control actúa sobre él (fieldset deshabilitado + guardas en App).
                <fieldset
                  disabled={actualizando}
                  aria-busy={actualizando}
                  className="m-0 min-w-0 space-y-6 border-0 p-0"
                  data-testid="revision-contenido"
                  data-actualizando={actualizando ? 'si' : 'no'}
                >
                  <PanelResumen resultado={visible} />
                  <PanelAccion
                    accionables={proyeccion.accionables}
                    filas={visible.filas}
                    resolver={resolver}
                  />
                  <PanelProblemas
                    incidencias={visible.incidencias}
                    filas={visible.filas}
                    problemasPatagonia={problemasPatagoniaVisibles.propios}
                    problemasPatagoniaEnDetalle={problemasPatagoniaVisibles.enDetalle}
                    accionar={accionar}
                  />
                  <TablaFilas
                    resultado={visible}
                    abrirFila={(indice) => {
                      const fila = visible.filas[indice];
                      if (fila !== undefined) abrirFicha(fila.linea.ref, null);
                    }}
                    resolver={resolver}
                  />
                  {filaFicha !== undefined && (
                    <DetalleFila
                      fila={filaFicha}
                      cerrar={() => {
                        setFicha(null);
                        limpiarEdicion();
                      }}
                      resolver={resolver}
                      guardarEdicion={(campo, texto) => {
                        if (filaFicha.registro !== null) {
                          guardarEdicion(filaFicha.linea.ref, filaFicha.registro, campo, texto);
                        }
                      }}
                      estadoEdicion={estadoEdicionVisible}
                      enfoque={ficha?.enfoque ?? null}
                    />
                  )}
                  <Desplegable titulo="Historial de decisiones" testid="desplegable-decisiones">
                    <PanelDecisiones
                      aplicadas={visible.decisiones.aplicadas}
                      noAplicadas={visible.decisiones.noAplicadas}
                    />
                  </Desplegable>
                  <Desplegable
                    titulo="Todas las incidencias (detalle técnico)"
                    testid="desplegable-incidencias"
                  >
                    <PanelIncidencias incidencias={visible.incidencias} filas={visible.filas} />
                  </Desplegable>
                  <div className="flex justify-end">
                    <Boton
                      variante="primario"
                      data-testid="continuar-descargar"
                      onClick={() => {
                        navegar('descargar');
                      }}
                    >
                      Continuar a Descargar →
                    </Boton>
                  </div>
                </fieldset>
              )}
            </section>
          </div>

          {/* ---------------------------------- Paso 3 · Descargar ---------------------------------- */}
          <div hidden={paso !== 'descargar'} data-testid="pantalla-descargar">
            <section id="paso-resultados" data-testid="paso-resultados">
              <EncabezadoSeccion
                id="resultados-titulo"
                enfocable
                numero="3"
                titulo="Descargar"
                descripcion="Prepará y descargá el TXT y el manifiesto de cada banco. La aplicación no envía archivos ni ejecuta pagos."
              />
              {resultado === null && (
                <p className="mt-3 text-sm text-amber-800" data-testid="descargar-sin-resultado">
                  {actualizando
                    ? 'Actualizando resultados: el estado de cada banco aparece en un momento.'
                    : 'Todavía no hay un resultado vigente: conciliá para ver el estado de cada banco.'}
                </p>
              )}
              <div className="mt-4 grid gap-6 xl:grid-cols-2">
                <TarjetaBancoDescarga
                  destino="BNA_GT_HABERES"
                  resumen={resumenBna}
                  irARevisar={() => {
                    navegar('revisar', porTestId('panel-problemas'));
                  }}
                  irACargar={() => {
                    navegar('cargar', porTestId('paso-empresa'));
                  }}
                  parametros={
                    <PanelParametrosTecnicosBna
                      valor={parametrosTecnicosBna}
                      cambiar={setParametrosTecnicosBna}
                    />
                  }
                  generacion={
                    resultado === null ? null : (
                      <PanelGeneracionTecnicaBna
                        estado={estado}
                        parametros={parametrosTecnicosBna}
                        notificarPreparacion={notificarPreparadoBna}
                      />
                    )
                  }
                  detalles={
                    <Tarjeta
                      titulo="Banco Nación · GT 200 (producción)"
                      tono="peligro"
                      testid="produccion-bloqueada-BNA_GT_HABERES"
                      acciones={<Insignia tono="peligro">Bloqueado</Insignia>}
                    >
                      <ul className="list-disc space-y-1 pl-5 text-sm text-slate-700">
                        <li>Salida pendiente de homologación bancaria.</li>
                        <li>Generador productivo no habilitado.</li>
                        <li>No apto para pagos reales.</li>
                      </ul>
                    </Tarjeta>
                  }
                />
                <TarjetaBancoDescarga
                  destino="PATAGONIA_B2"
                  resumen={resumenPatagonia}
                  irARevisar={() => {
                    navegar('revisar', porTestId('panel-problemas'));
                  }}
                  irACargar={() => {
                    navegar('cargar', porTestId('paso-empresa'));
                  }}
                  parametros={
                    <PanelParametrosEnvioPatagonia
                      valor={parametrosEnvioPatagonia}
                      cambiar={setParametrosEnvioPatagonia}
                    />
                  }
                  generacion={
                    resultado === null ? null : (
                      <PanelGeneracionTecnicaPatagonia
                        estado={estado}
                        parametros={parametrosEnvioPatagonia}
                        notificarPreparacion={notificarPreparadoPatagonia}
                      />
                    )
                  }
                  detalles={
                    <div className="space-y-4">
                      {vistaPatagonia !== null && (
                        <PanelVistaPreviaPatagonia vista={vistaPatagonia} />
                      )}
                      <Tarjeta
                        titulo="Banco Patagonia · B.2 (producción)"
                        tono="peligro"
                        testid="produccion-bloqueada-PATAGONIA_B2"
                        acciones={<Insignia tono="peligro">Bloqueado</Insignia>}
                      >
                        <ul className="list-disc space-y-1 pl-5 text-sm text-slate-700">
                          <li>Catálogo documentado provisional, no confirmado ni homologado.</li>
                          <li>Generador productivo no habilitado.</li>
                          <li>No apto para pagos reales.</li>
                        </ul>
                      </Tarjeta>
                    </div>
                  }
                />
              </div>

              {/* F15-H3 (R2 #5 P2): fuera del condicional de resultado, para que los manifiestos
                de los TXT ya solicitados sigan disponibles al cambiar la corrida. */}
              <div className="mt-6">
                <PanelEntregasTecnicas />
              </div>

              {readiness !== null && (
                <Desplegable
                  className="mt-6"
                  titulo="Estado de conciliación por banco (detalle)"
                  testid="desplegable-readiness"
                >
                  <PanelReadiness bna={readiness.bna} patagonia={readiness.patagonia} />
                </Desplegable>
              )}

              <Desplegable
                className="mt-6"
                titulo="Pruebas de formato (archivos sintéticos, no productivos)"
                testid="pruebas-formato"
              >
                <div className="space-y-6">
                  {resultado !== null && (
                    // D-104 (F14-E): TXT de prueba desde la corrida, solo para escenarios
                    // sintéticos autorizados por huella; la fachada vuelve a verificar todo.
                    <PanelTxtSinteticoCorridaPatagonia
                      estado={estado}
                      parametros={parametrosEnvioPatagonia}
                    />
                  )}
                  <PanelDescargaHomologacionSintetica />
                </div>
              </Desplegable>
            </section>
          </div>
        </main>
      </div>
    </ProveedorEntregasTecnicas>
  );
}
