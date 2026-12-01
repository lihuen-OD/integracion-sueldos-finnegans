import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ChangeEvent,
  type ReactNode,
} from 'react';
import { XLSX_MIME_TYPE, downloadBytes } from '../export/download';
import type { LecturaFinnegans } from '../domain/liquidacion';
import type { LecturaMaestro } from '../domain/maestro';
import { mensajeErrorArchivo, leerFinnegansDeArchivo, leerMaestroDeArchivo } from './orquestacion';
import type { FilaPrellenada, ResumenPrellenado } from '../import/master/plantillaMaestro';
import { Boton, EncabezadoSeccion, Insignia, Mensaje } from './componentes';
import { identificadorArchivo } from './etiquetas';

type Origen = 'finnegans' | 'maestro';

/** Error de lectura por origen: el de un archivo no tapa ni borra el del otro. */
type Avisos = Readonly<Record<Origen, string | null>>;
const SIN_AVISOS: Avisos = { finnegans: null, maestro: null };

/**
 * F16-B: lo que se perdería al reemplazar un archivo, evaluado contra la corrida VIGENTE.
 * `firma` cambia con cualquier cambio de la corrida o de los borradores (R2 #1 P2-1): una
 * advertencia aceptada solo vale para la firma con que se mostró.
 */
export interface EvaluacionReemplazo {
  readonly perdidas: readonly string[];
  readonly firma: string;
}

interface DatosPendiente {
  /** Solicitud de lectura que lo produjo (R2 #2 P2-2). */
  readonly solicitud: number;
  readonly perdidas: readonly string[];
  readonly firma: string;
  /** La lista se recalculó porque la corrida cambió mientras esperaba confirmación. */
  readonly actualizada: boolean;
}

/** F16-B: archivo ya leído que espera confirmación antes de reemplazar al vigente. */
type ReemplazoPendiente =
  | (DatosPendiente & {
      readonly archivo: 'finnegans';
      readonly lectura: LecturaFinnegans;
      readonly huella: string;
    })
  | (DatosPendiente & {
      readonly archivo: 'maestro';
      readonly lectura: LecturaMaestro;
      readonly huella: string;
    });

interface Props {
  /** Registra Finnegans ya leído en la corrida (orquesta App). */
  readonly cargarFinnegans: (lectura: LecturaFinnegans, huellaArchivo: string) => void;
  /** Registra el maestro ya leído en la corrida (orquesta App). */
  readonly cargarMaestro: (lectura: LecturaMaestro, huellaArchivo: string) => void;
  /**
   * R2 #5 P2-1: liquidación EFECTIVAMENTE aplicada en la corrida (o null). El maestro
   * prellenado se deriva siempre de ella: elegir otro Excel no lo toca hasta que se aplique.
   */
  readonly finnegansAplicada: LecturaFinnegans | null;
  /** Estado actual de las cargas, para saber qué quedó cargado. */
  readonly cargado: {
    readonly finnegans: { readonly filas: number; readonly huella?: string } | null;
    readonly maestro: { readonly registros: number; readonly huella?: string } | null;
  };
  /** Botón solo-desarrollo para cargar una corrida demo con datos sintéticos. */
  readonly demo?: ReactNode;
  /** Contenido extra de la tarjeta del maestro: versión de revisión y descarga (T3-11/12). */
  readonly extrasMaestro?: ReactNode;
  /**
   * F16-B: lo que se perdería al reemplazar el archivo vigente (lista vacía: nada). Si no está
   * vacía, el archivo leído espera confirmación y la corrida no cambia hasta confirmar; al
   * confirmar se vuelve a evaluar y, si la corrida cambió, se pide confirmar de nuevo.
   */
  readonly evaluarReemplazo?: (archivo: 'finnegans' | 'maestro') => EvaluacionReemplazo;
}

const XLSX = '.xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

/**
 * R2 #3 P2-1: reemplazos pendientes INDEPENDIENTES por origen. Una selección de un archivo no
 * toca el candidato del otro; cada confirmación indica su origen y se revalida por separado.
 */
type Pendientes = Readonly<{
  finnegans: Extract<ReemplazoPendiente, { archivo: 'finnegans' }> | null;
  maestro: Extract<ReemplazoPendiente, { archivo: 'maestro' }> | null;
}>;
const SIN_PENDIENTES: Pendientes = { finnegans: null, maestro: null };

const ETIQUETA_ORIGEN: Readonly<Record<Origen, string>> = {
  finnegans: 'la liquidación de Finnegans',
  maestro: 'el maestro de empleados',
};

/** Fecha local AAAA-MM-DD (la del equipo del operador, no UTC). */
export function fechaLocal(): string {
  const ahora = new Date();
  const dos = (n: number) => String(n).padStart(2, '0');
  return `${String(ahora.getFullYear())}-${dos(ahora.getMonth() + 1)}-${dos(ahora.getDate())}`;
}

/** Zona de carga de los dos archivos de entrada. Muestra solo conteos, nunca valores. */
export function ZonaCarga({
  cargarFinnegans,
  cargarMaestro,
  finnegansAplicada,
  cargado,
  demo,
  extrasMaestro,
  evaluarReemplazo,
}: Props) {
  const [avisos, setAvisos] = useState<Avisos>(SIN_AVISOS);
  const setAviso = (origen: Origen, mensaje: string | null) => {
    setAvisos((actuales) => ({ ...actuales, [origen]: mensaje }));
  };
  const [pendientes, setPendientesEstado] = useState<Pendientes>(SIN_PENDIENTES);
  // La fuente de verdad de los reemplazos pendientes es esta referencia (se actualiza en el
  // mismo turno): un segundo clic o una continuación vieja no pueden aplicar uno ya resuelto.
  const pendientesVigentes = useRef<Pendientes>(SIN_PENDIENTES);
  const setPendiente = (origen: Origen, valor: ReemplazoPendiente | null) => {
    if (valor !== null && valor.archivo !== origen) return;
    pendientesVigentes.current = { ...pendientesVigentes.current, [origen]: valor };
    setPendientesEstado(pendientesVigentes.current);
  };
  // Evaluación de la corrida VIGENTE (último render confirmado), no la de cuando empezó la
  // lectura asíncrona del archivo.
  const evaluar = useRef(evaluarReemplazo);
  // Tras desmontar (p. ej. reinicio de la corrida) ninguna lectura en curso aplica nada.
  const montado = useRef(true);
  useLayoutEffect(() => {
    evaluar.current = evaluarReemplazo;
  }, [evaluarReemplazo]);
  useLayoutEffect(() => {
    montado.current = true;
    return () => {
      montado.current = false;
      pendientesVigentes.current = SIN_PENDIENTES;
    };
  }, []);

  /** Se consulta en cada punto (también después de un `await`), nunca se asume. */
  const sigueMontado = () => montado.current;

  // R2 #2 P2-2: identificador monotónico de solicitud por origen. Cada selección nueva invalida
  // las anteriores del mismo archivo: solo la más reciente puede publicar un candidato
  // pendiente, un error o aplicar la carga, aunque las lecturas terminen en otro orden.
  const solicitudes = useRef({ finnegans: 0, maestro: 0 });
  const solicitudVigente = (archivo: 'finnegans' | 'maestro', propia: number) =>
    sigueMontado() && solicitudes.current[archivo] === propia;

  function evaluarAhora(archivo: 'finnegans' | 'maestro'): EvaluacionReemplazo {
    return evaluar.current?.(archivo) ?? { perdidas: [], firma: '' };
  }
  // R2 #5 P2-1: el prellenado queda asociado a la lectura de la que se preparó y solo se
  // muestra si esa lectura sigue aplicada. Lo prepara un efecto sobre la liquidación
  // aplicada (no la selección de archivo): una selección posterior, un reemplazo pendiente,
  // cancelado o fallido no lo descartan; confirmar un reemplazo lo actualiza; al reiniciar la
  // zona se remonta y la preparación anterior se descarta (limpieza del efecto).
  const [prellenado, setPrellenado] = useState<{
    readonly lectura: LecturaFinnegans;
    readonly filas: readonly FilaPrellenada[];
    readonly resumen: ResumenPrellenado;
  } | null>(null);
  useEffect(() => {
    if (finnegansAplicada === null) return undefined;
    const preparacion = { descartada: false };
    void (async () => {
      try {
        const { prellenarDesdeFinnegans } = await import('../import/master/plantillaMaestro');
        if (preparacion.descartada) return;
        const preparado = prellenarDesdeFinnegans(finnegansAplicada);
        setPrellenado({ lectura: finnegansAplicada, ...preparado });
      } catch {
        // Sin prellenado: la descarga de la plantilla prellenada queda deshabilitada.
      }
    })();
    return () => {
      preparacion.descartada = true;
    };
  }, [finnegansAplicada]);
  const plantilla =
    prellenado !== null && prellenado.lectura === finnegansAplicada ? prellenado : null;
  const inputFinnegans = useRef<HTMLInputElement>(null);
  const inputMaestro = useRef<HTMLInputElement>(null);

  async function leer(archivo: 'finnegans' | 'maestro', event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (file === undefined) {
      return;
    }
    solicitudes.current[archivo] += 1;
    const propia = solicitudes.current[archivo];
    const vigente = () => solicitudVigente(archivo, propia);
    // La selección nueva reemplaza al candidato y al error anteriores SOLO de su origen.
    setPendiente(archivo, null);
    setAviso(archivo, null);
    const datos = { solicitud: propia, actualizada: false };
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      if (!vigente()) return;
      if (archivo === 'finnegans') {
        const leido = await leerFinnegansDeArchivo(bytes);
        if (!vigente()) return;
        if (!leido.ok) {
          setAviso(archivo, mensajeErrorArchivo(leido.error));
          return;
        }
        const evaluacion = evaluarAhora('finnegans');
        if (evaluacion.perdidas.length > 0) {
          setPendiente(archivo, {
            archivo,
            lectura: leido.value.lectura,
            huella: leido.value.huellaArchivo,
            ...evaluacion,
            ...datos,
          });
          return;
        }
        aplicarFinnegans(leido.value.lectura, leido.value.huellaArchivo, propia);
      } else {
        const leido = await leerMaestroDeArchivo(bytes);
        if (!vigente()) return;
        if (!leido.ok) {
          setAviso(archivo, mensajeErrorArchivo(leido.error));
          return;
        }
        const evaluacion = evaluarAhora('maestro');
        if (evaluacion.perdidas.length > 0) {
          setPendiente(archivo, {
            archivo,
            lectura: leido.value.lectura,
            huella: leido.value.huellaArchivo,
            ...evaluacion,
            ...datos,
          });
          return;
        }
        cargarMaestro(leido.value.lectura, leido.value.huellaArchivo);
      }
    } catch {
      if (vigente()) setAviso(archivo, 'Error inesperado al leer el archivo.');
    } finally {
      // Solo la solicitud vigente limpia el selector (una vieja no toca el de una nueva).
      if (vigente()) {
        if (inputFinnegans.current !== null && archivo === 'finnegans') {
          inputFinnegans.current.value = '';
        }
        if (inputMaestro.current !== null && archivo === 'maestro') {
          inputMaestro.current.value = '';
        }
      }
    }
  }

  function aplicarFinnegans(lectura: LecturaFinnegans, huella: string, propia: number): void {
    if (!solicitudVigente('finnegans', propia)) return;
    cargarFinnegans(lectura, huella);
  }

  function confirmarReemplazo(origen: Origen): void {
    const elegido = pendientesVigentes.current[origen];
    if (elegido === null) return;
    // R2 #1 P2-1: la advertencia aceptada debe seguir describiendo la corrida vigente. Si
    // cambió (otra corrección, decisión, selección o borrador), no se aplica: se muestra la
    // lista recalculada y se exige una confirmación nueva.
    // El candidato debe seguir siendo la selección más reciente de su origen.
    if (!solicitudVigente(elegido.archivo, elegido.solicitud)) {
      setPendiente(origen, null);
      return;
    }
    const vigente = evaluarAhora(elegido.archivo);
    if (vigente.firma !== elegido.firma) {
      setPendiente(origen, { ...elegido, ...vigente, actualizada: true });
      return;
    }
    // Se retira en el mismo turno: no puede aplicarse dos veces.
    setPendiente(origen, null);
    if (elegido.archivo === 'finnegans') {
      aplicarFinnegans(elegido.lectura, elegido.huella, elegido.solicitud);
    } else {
      cargarMaestro(elegido.lectura, elegido.huella);
    }
  }

  async function descargarPlantilla(prellenada: boolean) {
    const maestro = await import('../import/master/plantillaMaestro');
    const fecha = fechaLocal();
    // El nombre lleva fecha SOLO si es prellenada (docs/03 §B.4); la vacía queda base.
    const prellenando = prellenada && plantilla !== null;
    const bytes = await maestro.generarPlantillaMaestro({
      fechaGeneracion: fecha,
      ...(prellenando ? { filas: plantilla.filas } : {}),
    });
    downloadBytes(
      bytes,
      maestro.nombreArchivoMaestro(prellenando ? fecha : undefined),
      XLSX_MIME_TYPE,
    );
  }

  const filas = cargado.finnegans;
  const registros = cargado.maestro;

  /** Confirmación y error de un origen, dentro de la tarjeta de ese archivo. */
  function avisosDe(origen: Origen, huellaVigente: string | undefined) {
    const pendiente = pendientes[origen];
    const error = avisos[origen];
    return (
      <div aria-live="polite">
        {pendiente !== null && (
          <Mensaje
            tono="atencion"
            rol="alert"
            className="mt-3"
            testid="confirmacion-reemplazo"
            titulo={
              origen === 'finnegans'
                ? '¿Reemplazar la liquidación de Finnegans?'
                : '¿Reemplazar el maestro de empleados?'
            }
          >
            <div data-origen={origen} data-testid={`confirmacion-reemplazo-${origen}`}>
              {pendiente.actualizada && (
                <p className="mb-1 font-semibold" data-testid="reemplazo-actualizado">
                  La corrida cambió mientras esperaba tu confirmación. Revisá la lista actualizada y
                  confirmá de nuevo.
                </p>
              )}
              {/* R2 #3 P3: se identifica al candidato por su huella, nunca por el nombre del
                  archivo (puede contener CUIL, CBU u otros datos). */}
              <p data-testid="reemplazo-archivo">
                {`Archivo nuevo para ${ETIQUETA_ORIGEN[origen]}: identificador ${identificadorArchivo(pendiente.huella)}${huellaVigente === undefined ? '' : ` (reemplaza a ${identificadorArchivo(huellaVigente)})`}. Ya se leyó, pero todavía no se aplicó. Si lo reemplazás:`}
              </p>
              <ul className="mt-1 list-disc pl-5" data-testid="perdidas-reemplazo">
                {pendiente.perdidas.length === 0 ? (
                  <li>No se pierde trabajo hecho en la aplicación.</li>
                ) : (
                  pendiente.perdidas.map((perdida) => <li key={perdida}>{perdida}</li>)
                )}
              </ul>
              <div className="mt-3 flex flex-wrap gap-2">
                <Boton
                  variante="peligro"
                  data-testid="confirmar-reemplazo"
                  onClick={() => {
                    confirmarReemplazo(origen);
                  }}
                >
                  Reemplazar y descartar
                </Boton>
                <Boton
                  data-testid="cancelar-reemplazo"
                  onClick={() => {
                    setPendiente(origen, null);
                  }}
                >
                  Cancelar y conservar el actual
                </Boton>
              </div>
            </div>
          </Mensaje>
        )}
        {error !== null && (
          <Mensaje tono="peligro" rol="alert" className="mt-3" testid={`error-${origen}`}>
            {error}
          </Mensaje>
        )}
      </div>
    );
  }

  return (
    <section
      id="paso-carga"
      className="scroll-mt-24"
      aria-labelledby="carga-titulo"
      data-testid="zona-carga"
    >
      <EncabezadoSeccion
        id="carga-titulo"
        enfocable
        numero="1"
        titulo="Cargar archivos"
        descripcion="La liquidación de Finnegans, el maestro de empleados y la configuración de la empresa. Todo se procesa en esta computadora."
      />

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <div
          className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5"
          data-testid="tarjeta-finnegans"
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h3 className="font-semibold text-marca-950">Liquidación de Finnegans (XLSX)</h3>
              <p className="mt-0.5 text-sm text-slate-600">
                Es la fuente de las filas, el banco y el tipo de liquidación.
              </p>
            </div>
            <Insignia tono="atencion">Obligatorio</Insignia>
          </div>
          <label
            htmlFor="archivo-finnegans"
            className="mt-4 block text-sm font-medium text-slate-700"
          >
            Archivo de la liquidación
          </label>
          <input
            id="archivo-finnegans"
            ref={inputFinnegans}
            type="file"
            accept={XLSX}
            autoComplete="off"
            onChange={(event) => void leer('finnegans', event)}
            className="mt-1 block w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm file:mr-3 file:rounded-md file:border-0 file:bg-marca-900 file:px-3 file:py-1.5 file:text-sm file:font-semibold file:text-white hover:file:bg-marca-800"
          />
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Insignia tono={filas === null ? 'neutral' : 'exito'}>
              {filas === null ? 'Pendiente' : 'Cargada'}
            </Insignia>
            <p data-testid="estado-finnegans" className="text-sm text-slate-700">
              {filas === null ? 'Sin cargar.' : `Cargada: ${String(filas.filas)} filas leídas.`}
            </p>
          </div>
          {filas?.huella !== undefined && (
            <p className="mt-1 text-xs text-slate-600" data-testid="id-archivo-finnegans">
              {`Identificador del archivo: ${identificadorArchivo(filas.huella)}`}
            </p>
          )}
          {avisosDe('finnegans', filas?.huella)}
        </div>

        <div
          className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5"
          data-testid="tarjeta-maestro"
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h3 className="font-semibold text-marca-950">Maestro de empleados (XLSX)</h3>
              <p className="mt-0.5 text-sm text-slate-600">
                Aporta CUIL, CBU y los datos de cuenta de Banco Patagonia.
              </p>
            </div>
            <Insignia tono="atencion">Obligatorio</Insignia>
          </div>
          <label
            htmlFor="archivo-maestro"
            className="mt-4 block text-sm font-medium text-slate-700"
          >
            Archivo del maestro
          </label>
          <input
            id="archivo-maestro"
            ref={inputMaestro}
            type="file"
            accept={XLSX}
            autoComplete="off"
            onChange={(event) => void leer('maestro', event)}
            className="mt-1 block w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm file:mr-3 file:rounded-md file:border-0 file:bg-marca-900 file:px-3 file:py-1.5 file:text-sm file:font-semibold file:text-white hover:file:bg-marca-800"
          />
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Insignia tono={registros === null ? 'neutral' : 'exito'}>
              {registros === null ? 'Pendiente' : 'Cargado'}
            </Insignia>
            <p data-testid="estado-maestro" className="text-sm text-slate-700">
              {registros === null
                ? 'Sin cargar.'
                : `Cargado: ${String(registros.registros)} registros.`}
            </p>
          </div>
          {registros?.huella !== undefined && (
            <p className="mt-1 text-xs text-slate-600" data-testid="id-archivo-maestro">
              {`Identificador del archivo: ${identificadorArchivo(registros.huella)}`}
            </p>
          )}
          {avisosDe('maestro', registros?.huella)}
          {extrasMaestro}
          <div className="mt-3 flex flex-wrap gap-2">
            <Boton onClick={() => void descargarPlantilla(false)}>
              Descargar plantilla del maestro (vacía)
            </Boton>
            <Boton disabled={plantilla === null} onClick={() => void descargarPlantilla(true)}>
              Descargar maestro prellenado
            </Boton>
          </div>
          <p data-testid="prellenado" className="mt-2 text-sm text-slate-600">
            {plantilla === null
              ? 'Cargá la liquidación de Finnegans para prellenar la plantilla del maestro.'
              : `Prellenado listo: ${String(plantilla.resumen.prellenadas)} filas · omitidas por CUIL inválido: ${String(plantilla.resumen.omitidasCuilInvalido)} · por CUIL repetido: ${String(plantilla.resumen.omitidasCuilRepetido)} · por legajo ilegible: ${String(plantilla.resumen.omitidasLegajoIlegible)}.`}
          </p>
        </div>
      </div>

      {demo !== undefined && demo !== null && (
        <div className="mt-4 rounded-lg border border-slate-300 bg-slate-50 p-3">
          <p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
            Solo para desarrollo
          </p>
          <div className="mt-1">{demo}</div>
        </div>
      )}
    </section>
  );
}
