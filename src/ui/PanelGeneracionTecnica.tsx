// F15-H2/H3 (D-106): panel común de generación técnica del TXT de un banco (Patagonia B.2 o
// Nación GT200) desde la corrida cargada, con cualquier par de Excel compatibles (sin lista de
// huellas). Extraído del panel de H2 sin cambiar su comportamiento: la máquina de estados, el
// control de vigencia y la entrega son los mismos para ambos bancos; solo cambian los textos y
// las filas del resumen, declarados como datos en `PRESENTACION`.
//
// La UI no decide reglas bancarias ni toca bytes: prepara con `generarArchivoTecnico` y descarga
// solo a través de `autorizarDescargaTecnica`, aportando el control de vigencia (entrada y
// revisión leídas en cada llamada, `AbortSignal` de cancelación/desmontaje). La descarga del TXT
// se inicia dentro de `entregar(descargar)`, sin esperas intermedias; el manifiesto de esa
// entrega se descarga con un clic separado (R2 #4). Las fallas asíncronas liberan el panel. El
// archivo es técnico: pendiente de homologación, sin garantía de aceptación bancaria; la app no
// envía archivos ni paga.
import { useLayoutEffect, useRef, useState } from 'react';
import { downloadBlob } from '../export/download';
import type { EstadoCorrida } from '../run/corrida';
import type { ParametrosEnvioCapturadosPatagonia } from '../run/parametrosEnvioPatagonia';
import {
  autorizarDescargaTecnica,
  generarArchivoTecnico,
  type ArchivoTecnicoGenerado,
  type BancoGeneracionTecnica,
  type CodigoRechazoGeneracionTecnica,
  type ContenidoDescargaTecnica,
  type ControlVigenciaDescarga,
  type EntradaGeneracionTecnica,
  type ManifiestoGeneracionTecnica,
  type MotivoDescargaNoAutorizada,
  type ParametrosTecnicosBna,
  type RechazoGeneracionTecnica,
} from './orquestacion';
import { Boton, Insignia } from './componentes';
import { etiquetaImporte } from './etiquetas';

/** Textos y filas propias de cada banco. Sin reglas bancarias: solo presentación. */
interface PresentacionBanco {
  /** Sufijo de los `data-testid` (`tecnico-<sufijo>-…`). */
  readonly sufijo: string;
  readonly titulo: string;
  readonly descripcion: string;
  readonly destino: string;
  readonly botonPreparar: string;
  readonly parametrosInvalidos: string;
  readonly corridaNoApta: string;
  readonly etiquetaPagos: string;
  readonly pagos: (manifiesto: ManifiestoGeneracionTecnica) => string;
  readonly parametros: (manifiesto: ManifiestoGeneracionTecnica) => string;
}

const PRESENTACION: Readonly<Record<BancoGeneracionTecnica, PresentacionBanco>> = {
  PATAGONIA_B2: {
    sufijo: 'patagonia',
    titulo: 'TXT técnico de Banco Patagonia (Plan Sueldos B.2) desde esta corrida',
    descripcion:
      'Genera el archivo desde la liquidación, el maestro y la configuración cargados, aplicando las mismas validaciones de la conciliación y del formato B.2. El formato no está homologado por el banco: no hay garantía de aceptación. La aplicación no envía archivos al banco ni autoriza ni ejecuta pagos.',
    destino: 'Banco Patagonia · Plan Sueldos B.2',
    botonPreparar: 'Preparar TXT técnico Patagonia',
    parametrosInvalidos: 'Completá los parámetros de envío Patagonia con valores válidos.',
    corridaNoApta:
      'La corrida tiene errores bloqueantes o datos incompletos para Banco Patagonia (revisá los resultados, el tipo de liquidación y las incidencias). No se generó ningún archivo.',
    etiquetaPagos: 'Pagos · lotes',
    pagos: (manifiesto) =>
      `${String(manifiesto.cantidadPagos)} pagos · ${String(manifiesto.lotes?.length ?? 0)} lote(s)`,
    parametros: (manifiesto) =>
      'fechaPresentacion' in manifiesto.parametros
        ? `Presentación ${manifiesto.parametros.fechaPresentacion} · acreditación ${manifiesto.parametros.fechaAcreditacion} · envío ${manifiesto.parametros.numeroEnvio} (el concepto no se incluye en el manifiesto)`
        : '—',
  },
  BNA_GT_HABERES: {
    sufijo: 'nacion',
    titulo: 'TXT técnico de Banco Nación (Pagos GT Haberes, GT200) desde esta corrida',
    descripcion:
      'Genera el archivo desde la liquidación, el maestro y la configuración cargados, aplicando las mismas validaciones de la conciliación y del formato GT200 (tipo de pago SUE, clase 1). El formato no está homologado por el banco: no hay garantía de aceptación. La aplicación no envía archivos al banco ni autoriza ni ejecuta pagos.',
    destino: 'Banco Nación · Pagos GT Haberes (GT200)',
    botonPreparar: 'Preparar TXT técnico Nación',
    parametrosInvalidos: 'Completá los parámetros de envío de Banco Nación con valores válidos.',
    corridaNoApta:
      'La corrida tiene errores bloqueantes o datos incompletos para Banco Nación (revisá los resultados, el identificador de haberes y las incidencias). No se generó ningún archivo.',
    etiquetaPagos: 'Pagos',
    pagos: (manifiesto) => `${String(manifiesto.cantidadPagos)} pagos (GT200 no usa lotes)`,
    parametros: (manifiesto) =>
      'fechaCompensacion' in manifiesto.parametros
        ? `Compensación ${manifiesto.parametros.fechaCompensacion} (día hábil no verificado, BNA-7) · envío ${manifiesto.parametros.numeroEnvio} (la información criterio empresa y la referencia unívoca no se incluyen en el manifiesto)`
        : '—',
  },
};

function mensajeRechazo(
  codigo: CodigoRechazoGeneracionTecnica,
  presentacion: PresentacionBanco,
): string {
  switch (codigo) {
    case 'CORRIDA_INCOMPLETA':
      return 'Falta la liquidación, el maestro o la configuración de la empresa en la corrida.';
    case 'PARAMETROS_INVALIDOS':
      return presentacion.parametrosInvalidos;
    case 'CORRIDA_NO_APTA':
      return presentacion.corridaNoApta;
    case 'GENERACION_FALLIDA':
      return 'El archivo no superó la serialización o la inspección de bytes. No se generó ningún archivo.';
    case 'CORRESPONDENCIA_FALLIDA':
      return 'Los registros del archivo no coinciden con los pagos conciliados. No se generó ningún archivo.';
    case 'VERIFICACION_FINAL_FALLIDA':
      return 'La verificación final de bytes no coincidió. No se generó ningún archivo.';
    case 'INSTANTANEA_MODIFICADA':
      return 'La corrida cambió durante la preparación. Prepará el archivo nuevamente.';
  }
}

function esRegistro(valor: unknown): valor is Readonly<Record<string, unknown>> {
  return typeof valor === 'object' && valor !== null;
}

/**
 * Detalle tipado del rechazo, sin valores de datos: estado de la capa que rechazó, su motivo,
 * los CÓDIGOS de las incidencias bloqueantes y los puntos de política sin resolver.
 */
export function detalleRechazoTecnico(rechazo: RechazoGeneracionTecnica): string | null {
  const partes: string[] = [];
  if (rechazo.detalle !== null) partes.push(rechazo.detalle);
  const diagnostico: unknown = rechazo.diagnostico;
  if (esRegistro(diagnostico)) {
    const { motivo, incidencias, puntos } = diagnostico;
    if (typeof motivo === 'string' && motivo !== rechazo.detalle) partes.push(motivo);
    if (Array.isArray(incidencias) && incidencias.length > 0) {
      const codigos = new Set<string>();
      for (const incidencia of incidencias as readonly unknown[]) {
        if (esRegistro(incidencia) && typeof incidencia['codigo'] === 'string') {
          codigos.add(incidencia['codigo']);
        }
      }
      partes.push(`${String(incidencias.length)} incidencia(s): ${[...codigos].join(', ')}`);
    }
    if (Array.isArray(puntos) && puntos.length > 0) {
      partes.push(
        `sin resolver: ${(puntos as readonly unknown[]).filter((p) => typeof p === 'string').join(', ')}`,
      );
    }
  }
  return partes.length === 0 ? null : partes.join(' · ');
}

function mensajeNoAutorizada(motivo: MotivoDescargaNoAutorizada): string {
  switch (motivo) {
    case 'CANCELADA':
      return 'Descarga cancelada. No se descargó ningún archivo.';
    case 'REVISION_CAMBIADA':
    case 'ENTRADA_CAMBIADA':
    case 'INSTANTANEA_OBSOLETA':
      return 'La corrida, la configuración o los parámetros cambiaron. No se descargó ningún archivo: prepará el archivo nuevamente.';
    case 'ARCHIVO_DESCONOCIDO':
    case 'MANIFIESTO_NO_COINCIDE':
    case 'BYTES_NO_COINCIDEN':
      return 'La verificación de integridad no coincidió. No se descargó ningún archivo.';
  }
}

/** Props por banco: el tipo de parámetros queda atado al banco (unión discriminada). */
export type PropsPanelGeneracionTecnica =
  | {
      readonly banco: 'PATAGONIA_B2';
      readonly estado: EstadoCorrida;
      readonly parametros: ParametrosEnvioCapturadosPatagonia;
    }
  | {
      readonly banco: 'BNA_GT_HABERES';
      readonly estado: EstadoCorrida;
      readonly parametros: ParametrosTecnicosBna;
    };

/** Insumos de una operación: los mismos props, comparados por identidad. */
type Insumos = PropsPanelGeneracionTecnica;

/** Preparación vigente: el archivo técnico (inmutable) y la revisión con que se preparó. */
interface Preparacion {
  readonly insumos: Insumos;
  readonly revision: number;
  readonly archivo: ArchivoTecnicoGenerado;
}

/**
 * TXT ya entregado al navegador (R2 #4 P2): se conserva el `Blob` del manifiesto recibido en
 * la MISMA entrega (no se regenera ni se recalcula la corrida) para descargarlo con un clic
 * explícito separado, repetible. No depende de la vigencia de la corrida: describe ese TXT
 * (nombre, SHA-256, bytes), que ya no puede volver a descargarse sin una preparación nueva.
 */
interface Entregado {
  readonly nombreTxt: string;
  readonly sha256: string;
  readonly cantidadBytes: number;
  readonly manifiesto: Blob;
  readonly nombreManifiesto: string;
}

const MENSAJE_ERROR_INTERNO =
  'No se pudo completar la operación por un error interno de verificación. No se descargó ningún archivo. Podés intentarlo de nuevo.';

function entradaDe(insumos: Insumos): EntradaGeneracionTecnica {
  return insumos.banco === 'PATAGONIA_B2'
    ? { banco: insumos.banco, corrida: insumos.estado, parametros: insumos.parametros }
    : { banco: insumos.banco, corrida: insumos.estado, parametros: insumos.parametros };
}

/** Copia de los props (sin campos extra) para conservar la identidad de cada insumo. */
function insumosDe(props: PropsPanelGeneracionTecnica): Insumos {
  return props.banco === 'PATAGONIA_B2'
    ? { banco: props.banco, estado: props.estado, parametros: props.parametros }
    : { banco: props.banco, estado: props.estado, parametros: props.parametros };
}

export function PanelGeneracionTecnica(props: PropsPanelGeneracionTecnica) {
  const { banco, estado, parametros } = props;
  const presentacion = PRESENTACION[banco];
  const sufijo = presentacion.sufijo;
  const [preparacion, setPreparacion] = useState<Preparacion | null>(null);
  const [entregado, setEntregado] = useState<Entregado | null>(null);
  const [confirmada, setConfirmada] = useState(false);
  const [aviso, setAviso] = useState<{
    readonly insumos: Insumos;
    readonly texto: string;
    readonly detalle: string | null;
  } | null>(null);
  const [operacion, setOperacion] = useState<{
    readonly insumos: Insumos;
    readonly ticket: number;
  } | null>(null);

  // `entrada`: insumos VIGENTES, leídos por el control en cada verificación. `revision`:
  // cambia al cambiar el banco, la corrida o los parámetros y al desmontar (cleanup). Ambos se
  // actualizan en un efecto de layout, dentro del mismo commit que el cambio, de modo que
  // ninguna continuación asíncrona observa una entrada nueva con la revisión vieja.
  const entrada = useRef<EntradaGeneracionTecnica>(entradaDe(insumosDe(props)));
  const revision = useRef(0);
  const ticket = useRef(0);
  const abortoDescarga = useRef<AbortController | null>(null);

  useLayoutEffect(() => {
    entrada.current =
      banco === 'PATAGONIA_B2'
        ? { banco, corrida: estado, parametros }
        : { banco, corrida: estado, parametros };
    return () => {
      revision.current += 1;
      abortoDescarga.current?.abort();
    };
  }, [banco, estado, parametros]);

  const vigente = (insumos: Insumos): boolean =>
    insumos.banco === banco && insumos.estado === estado && insumos.parametros === parametros;
  const actual = preparacion !== null && vigente(preparacion.insumos) ? preparacion : null;
  const diagnostico = aviso !== null && vigente(aviso.insumos) ? aviso : null;
  const ocupado = operacion !== null && vigente(operacion.insumos);

  function iniciar(insumos: Insumos): number {
    const propio = ++ticket.current;
    setOperacion({ insumos, ticket: propio });
    return propio;
  }

  function terminar(propio: number): void {
    setOperacion((enCurso) => (enCurso?.ticket === propio ? null : enCurso));
  }

  /** Una operación sigue vigente si es la última acción y los insumos no cambiaron. */
  function operacionVigente(propio: number, revisionInicial: number): boolean {
    return propio === ticket.current && revisionInicial === revision.current;
  }

  async function preparar(): Promise<void> {
    const insumos = insumosDe(props);
    const revisionInicial = revision.current;
    const propio = iniciar(insumos);
    setPreparacion(null);
    setConfirmada(false);
    setAviso(null);
    let resultado: Awaited<ReturnType<typeof generarArchivoTecnico>>;
    try {
      resultado = await generarArchivoTecnico(entradaDe(insumos));
    } catch {
      // R2 #4 P2: una falla (p. ej. Web Crypto) no deja el panel ocupado. Solo la operación
      // vigente informa, sin el texto del error; una caducada no toca el estado.
      if (operacionVigente(propio, revisionInicial)) {
        setAviso({ insumos, texto: MENSAJE_ERROR_INTERNO, detalle: null });
      }
      return;
    } finally {
      terminar(propio);
    }
    if (!operacionVigente(propio, revisionInicial)) return;
    if (resultado.estado === 'RECHAZADO') {
      setAviso({
        insumos,
        texto: mensajeRechazo(resultado.codigo, presentacion),
        detalle: detalleRechazoTecnico(resultado),
      });
      return;
    }
    setPreparacion(Object.freeze({ insumos, revision: revisionInicial, archivo: resultado }));
  }

  async function confirmar(): Promise<void> {
    const elegida = actual;
    if (elegida === null || !confirmada || elegida.revision !== revision.current) return;
    const propio = iniciar(elegida.insumos);
    setAviso(null);
    const aborto = new AbortController();
    abortoDescarga.current = aborto;
    const control: ControlVigenciaDescarga = {
      entradaActual: () => entrada.current,
      revisionActual: () => revision.current,
      revisionEsperada: elegida.revision,
      senal: aborto.signal,
    };
    let autorizacion: Awaited<ReturnType<typeof autorizarDescargaTecnica>>;
    try {
      autorizacion = await autorizarDescargaTecnica(elegida.archivo, control);
    } catch {
      // Nada se entregó: la preparación sigue disponible para reintentar a mano.
      if (operacionVigente(propio, elegida.revision) && !aborto.signal.aborted) {
        setAviso({ insumos: elegida.insumos, texto: MENSAJE_ERROR_INTERNO, detalle: null });
      }
      return;
    } finally {
      terminar(propio);
      if (abortoDescarga.current === aborto) abortoDescarga.current = null;
    }
    // Operación caducada (cancelada, desmontada, otra acción u otros insumos): sin efectos.
    if (!operacionVigente(propio, elegida.revision) || aborto.signal.aborted) return;
    if (autorizacion.estado === 'NO_AUTORIZADA') {
      setPreparacion(null);
      setAviso({
        insumos: elegida.insumos,
        texto: mensajeNoAutorizada(autorizacion.motivo),
        detalle: null,
      });
      return;
    }
    // Sin `await` entre la autorización y la entrega: `entregar` revalida en este mismo turno
    // y, si sigue vigente, inicia UNA descarga (el TXT). El manifiesto de esa misma entrega se
    // conserva para un clic explícito separado (R2 #4 P2: dos descargas programáticas
    // seguidas pueden ser bloqueadas parcialmente por el navegador).
    const recibido: { manifiesto: { readonly blob: Blob; readonly nombre: string } | null } = {
      manifiesto: null,
    };
    let entrega: ReturnType<typeof autorizacion.entregar>;
    try {
      entrega = autorizacion.entregar((contenido: ContenidoDescargaTecnica) => {
        recibido.manifiesto = { blob: contenido.manifiesto, nombre: contenido.nombreManifiesto };
        downloadBlob(contenido.txt, contenido.nombreTxt);
      });
    } catch {
      // La entrega es de un solo uso y ya se consumió; no se reintenta automáticamente.
      setPreparacion(null);
      setAviso({
        insumos: elegida.insumos,
        texto:
          'No se pudo confirmar que el navegador iniciara la descarga. Si la necesitás, prepará el archivo nuevamente.',
        detalle: null,
      });
      return;
    }
    const manifiesto = recibido.manifiesto;
    if (entrega.estado === 'NO_ENTREGADA' || manifiesto === null) {
      setPreparacion(null);
      setAviso({
        insumos: elegida.insumos,
        texto:
          'La corrida o los parámetros cambiaron antes de descargar. No se descargó ningún archivo.',
        detalle: null,
      });
      return;
    }
    setPreparacion(null);
    setConfirmada(false);
    setEntregado(
      Object.freeze({
        nombreTxt: autorizacion.nombreArchivo,
        sha256: autorizacion.sha256,
        cantidadBytes: autorizacion.cantidadBytes,
        manifiesto: manifiesto.blob,
        nombreManifiesto: manifiesto.nombre,
      }),
    );
    setAviso({
      insumos: elegida.insumos,
      texto: `Se solicitó al navegador la descarga de ${autorizacion.nombreArchivo}. Descargá también su manifiesto con el botón correspondiente.`,
      detalle: null,
    });
  }

  function descargarManifiesto(): void {
    // Clic explícito: el mismo `Blob` recibido en la entrega del TXT, sin regenerarlo.
    if (entregado === null) return;
    downloadBlob(entregado.manifiesto, entregado.nombreManifiesto);
    setAviso({
      insumos: insumosDe(props),
      texto: `Se solicitó al navegador la descarga de ${entregado.nombreManifiesto}.`,
      detalle: null,
    });
  }

  function cancelar(): void {
    ticket.current += 1;
    abortoDescarga.current?.abort();
    abortoDescarga.current = null;
    setOperacion(null);
    setPreparacion(null);
    setConfirmada(false);
    setAviso({
      insumos: insumosDe(props),
      texto: 'Preparación cancelada. No se descargó ningún archivo.',
      detalle: null,
    });
  }

  function cerrarEntregado(): void {
    if (entregado === null) return;
    setEntregado(null);
    setAviso({
      insumos: insumosDe(props),
      texto: `Se cerró el detalle de ${entregado.nombreTxt}; su descarga ya había sido solicitada al navegador.`,
      detalle: null,
    });
  }

  const manifiesto = actual?.archivo.manifiesto;

  return (
    <section
      className="rounded-2xl border-2 border-amber-300 bg-amber-50/40 p-4 sm:p-6"
      aria-labelledby={`generacion-tecnica-${sufijo}-titulo`}
      data-testid={`panel-generacion-tecnica-${sufijo}`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-bold tracking-widest text-amber-900 uppercase">
            Generación técnica · pendiente de homologación bancaria
          </p>
          <h3
            id={`generacion-tecnica-${sufijo}-titulo`}
            className="mt-1 text-lg font-semibold text-marca-950"
          >
            {presentacion.titulo}
          </h3>
          <p className="mt-1 max-w-3xl text-sm text-slate-700">{presentacion.descripcion}</p>
        </div>
        <Insignia tono="atencion">PENDIENTE DE HOMOLOGACIÓN</Insignia>
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        <Boton
          data-testid={`preparar-tecnico-${sufijo}`}
          disabled={ocupado}
          onClick={() => void preparar()}
        >
          {presentacion.botonPreparar}
        </Boton>
      </div>

      {manifiesto !== undefined && actual !== null && (
        <div
          className="mt-4 rounded-xl border border-slate-300 bg-white p-4 text-sm shadow-sm"
          data-testid={`resumen-tecnico-${sufijo}`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="font-semibold text-marca-950">Resumen antes de descargar</h4>
            <Insignia tono="atencion">No homologado · no ejecuta pagos</Insignia>
          </div>
          <p
            className="mt-2 text-xs font-semibold text-amber-900"
            data-testid={`tecnico-${sufijo}-etiqueta`}
          >
            {manifiesto.etiqueta}
          </p>
          <dl className="mt-3 grid gap-x-4 gap-y-2 sm:grid-cols-[14rem_1fr]">
            <dt className="font-medium text-slate-600">Destino</dt>
            <dd data-testid={`tecnico-${sufijo}-destino`}>{presentacion.destino}</dd>
            <dt className="font-medium text-slate-600">Archivo</dt>
            <dd className="break-all" data-testid={`tecnico-${sufijo}-nombre`}>
              {manifiesto.nombreArchivo}
            </dd>
            <dt className="font-medium text-slate-600">Registros</dt>
            <dd data-testid={`tecnico-${sufijo}-registros`}>
              {`${String(manifiesto.registros.total)} (${Object.entries(
                manifiesto.registros.porTipo,
              )
                // Identificadores internos `PAT_R2`/`BNA_R2` → `R2`.
                .map(
                  ([tipo, cantidad]) => `${tipo.slice(tipo.indexOf('_') + 1)} ${String(cantidad)}`,
                )
                .join(' · ')})`}
            </dd>
            <dt className="font-medium text-slate-600">{presentacion.etiquetaPagos}</dt>
            <dd data-testid={`tecnico-${sufijo}-pagos`}>{presentacion.pagos(manifiesto)}</dd>
            <dt className="font-medium text-slate-600">Importe total</dt>
            <dd data-testid={`tecnico-${sufijo}-importe`}>
              {etiquetaImporte(BigInt(manifiesto.importeTotalCentavos))}
            </dd>
            <dt className="font-medium text-slate-600">Verificaciones</dt>
            <dd data-testid={`tecnico-${sufijo}-verificaciones`}>
              {`Inspección OK · correspondencia registro ↔ pago OK (${String(manifiesto.verificaciones.pagosVerificados)} pagos, ${etiquetaImporte(BigInt(manifiesto.verificaciones.importeVerificadoCentavos))})`}
            </dd>
            <dt className="font-medium text-slate-600">Excluidas (neto cero)</dt>
            <dd data-testid={`tecnico-${sufijo}-exclusiones`}>
              {String(manifiesto.exclusiones.netoCero)}
            </dd>
            <dt className="font-medium text-slate-600">Fechas y envío</dt>
            <dd data-testid={`tecnico-${sufijo}-parametros`}>
              {presentacion.parametros(manifiesto)}
            </dd>
            <dt className="font-medium text-slate-600">Origen</dt>
            <dd className="font-mono text-xs" data-testid={`tecnico-${sufijo}-origen`}>
              {`Liquidación ${manifiesto.origen.huellaArchivoFinnegans.slice(0, 12)}… · maestro ${manifiesto.origen.huellaArchivoMaestro.slice(0, 12)}… (versión ${String(manifiesto.origen.numeroRevisionMaestro)}) · ${String(manifiesto.origen.cantidadDecisiones)} decisión(es)`}
            </dd>
            <dt className="font-medium text-slate-600">Bytes</dt>
            <dd data-testid={`tecnico-${sufijo}-bytes`}>{String(manifiesto.cantidadBytes)}</dd>
            <dt className="font-medium text-slate-600">SHA-256</dt>
            <dd className="font-mono text-xs break-all" data-testid={`tecnico-${sufijo}-sha256`}>
              {manifiesto.sha256}
            </dd>
            <dt className="font-medium text-slate-600">Formato</dt>
            <dd data-testid={`tecnico-${sufijo}-formato`}>
              {`${String(manifiesto.formato.longitudRegistro)} posiciones · ASCII sin BOM · ${manifiesto.formato.separador}${manifiesto.formato.separadorFinal ? ' con separador final' : ''} · ${manifiesto.formato.issueSeparador} pendiente de homologación`}
            </dd>
            <dt className="font-medium text-slate-600">Interpretaciones pendientes</dt>
            <dd data-testid={`tecnico-${sufijo}-pendientes`}>
              {manifiesto.homologacion.interpretacionesPendientes.length === 0
                ? 'Ninguna informada'
                : manifiesto.homologacion.interpretacionesPendientes.join(' · ')}
            </dd>
          </dl>

          <label className="mt-4 flex items-start gap-2 text-sm text-slate-800">
            <input
              type="checkbox"
              className="mt-1"
              data-testid={`confirmar-revision-tecnico-${sufijo}`}
              checked={confirmada}
              disabled={ocupado}
              onChange={(evento) => {
                setConfirmada(evento.target.checked);
              }}
            />
            <span>
              Revisé destino, totales, cantidades, fechas y excepciones. Entiendo que es un archivo
              técnico pendiente de homologación, sin garantía de aceptación bancaria, y que la
              aplicación no envía archivos ni ejecuta pagos.
            </span>
          </label>

          <div className="mt-3 flex flex-wrap gap-2">
            <Boton
              variante="primario"
              data-testid={`descargar-tecnico-${sufijo}`}
              disabled={ocupado || !confirmada}
              onClick={() => void confirmar()}
            >
              Confirmar y descargar TXT
            </Boton>
            <Boton data-testid={`cancelar-tecnico-${sufijo}`} onClick={cancelar}>
              Cancelar
            </Boton>
          </div>
        </div>
      )}

      {entregado !== null && (
        <div
          className="mt-4 rounded-xl border border-slate-300 bg-white p-4 text-sm shadow-sm"
          data-testid={`entregado-tecnico-${sufijo}`}
        >
          <h4 className="font-semibold text-marca-950">TXT técnico solicitado al navegador</h4>
          <dl className="mt-2 grid gap-x-4 gap-y-1 sm:grid-cols-[10rem_1fr]">
            <dt className="font-medium text-slate-600">Archivo</dt>
            <dd className="break-all" data-testid={`entregado-tecnico-${sufijo}-nombre`}>
              {entregado.nombreTxt}
            </dd>
            <dt className="font-medium text-slate-600">Bytes</dt>
            <dd>{String(entregado.cantidadBytes)}</dd>
            <dt className="font-medium text-slate-600">SHA-256</dt>
            <dd
              className="font-mono text-xs break-all"
              data-testid={`entregado-tecnico-${sufijo}-sha256`}
            >
              {entregado.sha256}
            </dd>
          </dl>
          <p className="mt-2 text-slate-700">
            El manifiesto de este TXT se descarga por separado. No se puede volver a descargar el
            mismo TXT sin preparar el archivo nuevamente.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Boton
              variante="primario"
              data-testid={`descargar-manifiesto-tecnico-${sufijo}`}
              onClick={descargarManifiesto}
            >
              Descargar manifiesto
            </Boton>
            <Boton data-testid={`cerrar-tecnico-${sufijo}`} onClick={cerrarEntregado}>
              Cerrar
            </Boton>
          </div>
        </div>
      )}

      <div aria-live="polite">
        {ocupado && (
          <p className="mt-2 text-sm text-slate-600" data-testid={`tecnico-${sufijo}-ocupado`}>
            Verificando la corrida y los bytes…
          </p>
        )}
        {diagnostico !== null && (
          <p className="mt-2 text-sm text-slate-800" data-testid={`diagnostico-tecnico-${sufijo}`}>
            {diagnostico.texto}
            {diagnostico.detalle !== null && (
              <>
                {' '}
                <span className="font-mono text-xs text-slate-600">({diagnostico.detalle})</span>
              </>
            )}
          </p>
        )}
      </div>
    </section>
  );
}
