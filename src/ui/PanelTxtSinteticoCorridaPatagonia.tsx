// D-104 (F14-E): TXT de PRUEBA de Banco Patagonia generado desde la corrida cargada, solo si
// la corrida es un escenario sintético autorizado (lista cerrada de huellas). La UI no decide
// nada: muestra lo que devuelve la fachada, recompone y compara el SHA antes de crear el Blob y
// nunca ofrece la acción para una nómina que no sea un escenario autorizado.
import { useEffect, useRef, useState } from 'react';
import { downloadBytes } from '../export/download';
import type { EstadoCorrida } from '../run/corrida';
import type { ParametrosEnvioCapturadosPatagonia } from '../run/parametrosEnvioPatagonia';
import {
  escenarioAutorizadoDeCorrida,
  prepararTxtSinteticoCorridaPatagonia,
  serializarManifiestoTxtSinteticoPatagonia,
  TXT_SINTETICO_MIME_TYPE,
  type ManifiestoTxtSinteticoPatagonia,
  type ResultadoTxtSinteticoCorridaPatagonia,
  type TxtSinteticoCorridaPatagoniaPreparado,
} from './orquestacion';
import { Boton, Insignia } from './componentes';

const MIME_MANIFIESTO = 'application/json;charset=utf-8';

function bytesIguales(a: Uint8Array, b: Uint8Array): boolean {
  if (a.byteLength !== b.byteLength) return false;
  return a.every((byte, indice) => byte === b[indice]);
}

/** Centavos en texto decimal entero → formato argentino (`4.674.139,95`). */
function importeVisible(centavos: string): string {
  const texto = centavos.padStart(3, '0');
  const enteros = texto.slice(0, -2).replace(/\B(?=(?:[0-9]{3})+$)/g, '.');
  return `${enteros},${texto.slice(-2)}`;
}

function mensajeRechazo(resultado: ResultadoTxtSinteticoCorridaPatagonia): string {
  if (resultado.estado === 'PREPARADO') return '';
  switch (resultado.codigo) {
    case 'COMPUERTA_PRODUCTIVA_ABIERTA':
      return 'La generación de prueba está deshabilitada en este estado de la aplicación.';
    case 'ESCENARIO_NO_AUTORIZADO':
    case 'MAESTRO_NO_AUTORIZADO':
    case 'PERFIL_NO_AUTORIZADO':
    case 'CANTIDADES_NO_COINCIDEN':
    case 'CONTENIDO_NO_AUTORIZADO':
      return 'La corrida no coincide con un escenario sintético autorizado. No se generó ningún archivo.';
    case 'DECISIONES_NO_ADMITIDAS':
      return 'El escenario autorizado no admite decisiones del operador sobre las filas.';
    case 'MAESTRO_EDITADO':
      return 'El maestro fue editado después de importarlo: el escenario autorizado no admite ediciones.';
    case 'PARAMETROS_INVALIDOS':
      return 'Completá los parámetros de envío con valores válidos.';
    case 'CORRIDA_INCOMPLETA':
      return 'Falta la liquidación o el maestro de la corrida.';
    case 'APTITUD_RECHAZADA':
    case 'COBERTURA_INCOMPLETA':
    case 'SELECCION_INCONSISTENTE':
      return 'La corrida todavía no está técnicamente completa (selección, datos o cobertura).';
    case 'SERIALIZACION_RECHAZADA':
    case 'INSPECCION_RECHAZADA':
    case 'VERIFICACION_BYTES_FALLIDA':
      return 'Las verificaciones de bytes no coincidieron. No se generó ningún archivo.';
  }
}

export interface PropsPanelTxtSinteticoCorridaPatagonia {
  readonly estado: EstadoCorrida;
  readonly parametros: ParametrosEnvioCapturadosPatagonia;
}

interface Insumos {
  readonly estado: EstadoCorrida;
  readonly parametros: ParametrosEnvioCapturadosPatagonia;
}

/**
 * Instantánea INMUTABLE de una preparación: insumos exactos, número de vigencia, copia de los
 * bytes, SHA y manifiesto congelado. Una confirmación solo puede descargar los bytes de su
 * propia instantánea y solo si la vigencia no cambió durante la operación asíncrona.
 */
interface Instantanea {
  readonly insumos: Insumos;
  readonly vigencia: number;
  readonly nombreArchivo: string;
  readonly bytes: Uint8Array;
  readonly sha256: string;
  readonly manifiesto: ManifiestoTxtSinteticoPatagonia;
  /** Tras descargar el TXT queda solo el manifiesto: la descarga TXT no se reactiva. */
  readonly txtDescargado: boolean;
}

function crearInstantanea(
  insumos: Insumos,
  vigencia: number,
  resultado: TxtSinteticoCorridaPatagoniaPreparado,
): Instantanea {
  const manifiesto = Object.freeze(
    structuredClone(resultado.manifiesto),
  ) as ManifiestoTxtSinteticoPatagonia;
  return Object.freeze({
    insumos,
    vigencia,
    nombreArchivo: resultado.nombreArchivo,
    bytes: resultado.bytes.slice(),
    sha256: resultado.manifiesto.sha256,
    manifiesto,
    txtDescargado: false,
  });
}

export function PanelTxtSinteticoCorridaPatagonia({
  estado,
  parametros,
}: PropsPanelTxtSinteticoCorridaPatagonia) {
  // Cada resultado guarda los insumos con que se calculó y solo se muestra mientras sigan
  // siendo los vigentes: un cambio de corrida o de parámetros lo invalida sin efectos.
  const [verificacion, setVerificacion] = useState<{
    readonly estado: EstadoCorrida;
    readonly id: string | null;
  } | null>(null);
  const [instantanea, setInstantanea] = useState<Instantanea | null>(null);
  const [aviso, setAviso] = useState<{ readonly insumos: Insumos; readonly texto: string } | null>(
    null,
  );
  // Operación asíncrona en curso, atada a sus insumos y a su ticket: un cambio de corrida o de
  // parámetros la deja de considerar en curso de inmediato (no bloquea «Preparar TXT») y solo
  // la propia operación puede retirarla al terminar, nunca una anterior.
  const [operacion, setOperacion] = useState<{
    readonly insumos: Insumos;
    readonly ticket: number;
  } | null>(null);
  // `ticket`: acciones del operador. `vigencia`: cambia (sin pasar por el estado de React) cada
  // vez que cambian la corrida o los parámetros y también al desmontar el panel, porque React
  // ejecuta el cleanup en ambos casos. Toda operación asíncrona compara ambos antes de actuar.
  const ticket = useRef(0);
  const vigencia = useRef(0);

  useEffect(() => {
    return () => {
      vigencia.current += 1;
    };
  }, [estado, parametros]);

  useEffect(() => {
    let activo = true;
    void escenarioAutorizadoDeCorrida(estado).then((encontrado) => {
      if (activo) setVerificacion({ estado, id: encontrado?.id ?? null });
    });
    return () => {
      activo = false;
    };
  }, [estado]);

  const vigente = (insumos: Insumos): boolean =>
    insumos.estado === estado && insumos.parametros === parametros;
  const escenario = verificacion?.estado === estado ? verificacion.id : undefined;
  const preparacion = instantanea !== null && vigente(instantanea.insumos) ? instantanea : null;
  const diagnostico = aviso !== null && vigente(aviso.insumos) ? aviso.texto : null;
  const ocupado = operacion !== null && vigente(operacion.insumos);

  function iniciar(insumos: Insumos): number {
    const propio = ++ticket.current;
    setOperacion({ insumos, ticket: propio });
    return propio;
  }

  /** Retira la operación en curso solo si sigue siendo `propio` (vigente o caducada). */
  function terminar(propio: number): void {
    setOperacion((actual) => (actual?.ticket === propio ? null : actual));
  }

  async function preparar(): Promise<void> {
    const insumos: Insumos = { estado, parametros };
    const vigenciaInicial = vigencia.current;
    const propio = iniciar(insumos);
    setInstantanea(null);
    setAviso(null);
    const resultado = await prepararTxtSinteticoCorridaPatagonia(estado, parametros);
    terminar(propio);
    if (propio !== ticket.current || vigenciaInicial !== vigencia.current) return;
    if (resultado.estado !== 'PREPARADO') {
      setAviso({ insumos, texto: mensajeRechazo(resultado) });
      return;
    }
    setInstantanea(crearInstantanea(insumos, vigenciaInicial, resultado));
  }

  function cancelar(): void {
    // Solo una preparación todavía no descargada: tras solicitar la descarga se ofrece cerrar.
    if (preparacion === null || preparacion.txtDescargado) return;
    ticket.current += 1;
    setInstantanea(null);
    setOperacion(null);
    setAviso({
      insumos: { estado, parametros },
      texto: 'Descarga cancelada. No se creó ningún archivo.',
    });
  }

  async function confirmar(): Promise<void> {
    const confirmada = preparacion;
    if (
      confirmada === null ||
      confirmada.txtDescargado ||
      confirmada.vigencia !== vigencia.current
    ) {
      return;
    }
    const propio = iniciar(confirmada.insumos);
    setAviso(null);
    // Recompone desde los insumos de la instantánea y compara antes de crear el Blob.
    const fresca = await prepararTxtSinteticoCorridaPatagonia(
      confirmada.insumos.estado,
      confirmada.insumos.parametros,
    );
    // Si mientras tanto cambió la corrida, los parámetros o el panel se desmontó, la
    // confirmación caduca: no se descarga nada ni se reutiliza una confirmación anterior.
    terminar(propio);
    if (propio !== ticket.current || confirmada.vigencia !== vigencia.current) return;
    if (fresca.estado !== 'PREPARADO') {
      setInstantanea(null);
      setAviso({ insumos: confirmada.insumos, texto: mensajeRechazo(fresca) });
      return;
    }
    const integra =
      fresca.nombreArchivo === confirmada.nombreArchivo &&
      fresca.manifiesto.sha256 === confirmada.sha256 &&
      bytesIguales(fresca.bytes, confirmada.bytes);
    if (!integra) {
      setInstantanea(null);
      setAviso({
        insumos: confirmada.insumos,
        texto: 'La integridad cambió desde la vista previa. Prepará el archivo nuevamente.',
      });
      return;
    }
    downloadBytes(confirmada.bytes.slice(), confirmada.nombreArchivo, TXT_SINTETICO_MIME_TYPE);
    setInstantanea(Object.freeze({ ...confirmada, txtDescargado: true }));
    setAviso({
      insumos: confirmada.insumos,
      texto: `Descarga de prueba iniciada: ${confirmada.nombreArchivo}. El manifiesto sigue disponible.`,
    });
  }

  function descargarManifiesto(): void {
    // Solo el manifiesto de la instantánea vigente; nunca reactiva la descarga del TXT.
    if (preparacion?.vigencia !== vigencia.current) return;
    const texto = serializarManifiestoTxtSinteticoPatagonia(preparacion.manifiesto);
    downloadBytes(
      new TextEncoder().encode(texto),
      preparacion.nombreArchivo.replace(/\.TXT$/, '_MANIFIESTO.json'),
      MIME_MANIFIESTO,
    );
  }

  function cerrarManifiesto(): void {
    // El TXT ya se entregó al navegador: cerrar solo oculta el manifiesto conservado.
    if (!preparacion?.txtDescargado) return;
    setInstantanea(null);
    setAviso({
      insumos: preparacion.insumos,
      texto: `Manifiesto cerrado. La descarga de ${preparacion.nombreArchivo} ya fue solicitada al navegador.`,
    });
  }

  const manifiesto = preparacion?.manifiesto;

  return (
    <section
      className="rounded-2xl border-2 border-dashed border-sky-400 bg-sky-50 p-4 sm:p-6"
      aria-labelledby="txt-corrida-titulo"
      data-testid="panel-txt-sintetico-corrida"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-bold tracking-widest text-sky-800 uppercase">
            Solo escenarios sintéticos autorizados · no es un archivo de pago
          </p>
          <h3 id="txt-corrida-titulo" className="mt-1 text-lg font-semibold text-sky-950">
            TXT de prueba de Banco Patagonia desde esta corrida
          </h3>
          <p className="mt-1 max-w-3xl text-sm text-slate-700">
            Disponible únicamente cuando la liquidación, el maestro y la configuración cargados son
            exactamente los archivos de un escenario sintético autorizado (se verifican sus huellas
            SHA-256, cantidades e importes). Con cualquier otra nómina no se genera nada.
          </p>
        </div>
        <Insignia tono="sintetico">SINTÉTICO · NO PRODUCTIVO</Insignia>
      </div>

      {escenario === undefined && (
        <p className="mt-3 text-sm text-slate-600">Verificando el origen de la corrida…</p>
      )}

      {escenario === null && (
        <p
          className="mt-3 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700"
          data-testid="txt-corrida-no-autorizada"
        >
          Esta corrida no corresponde a un escenario sintético autorizado: no se puede generar un
          TXT desde ella. La generación productiva sigue bloqueada.
        </p>
      )}

      {typeof escenario === 'string' && (
        <>
          <p className="mt-3 rounded-lg border border-sky-300 bg-white px-3 py-2 text-sm font-semibold text-amber-900">
            Escenario sintético autorizado{' '}
            <span data-testid="txt-corrida-escenario">{escenario}</span>. ARCHIVO DE PRUEBA, NO
            PRODUCTIVO — NO HOMOLOGADO. No lo envíes al banco ni lo uses para pagar haberes.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Boton
              data-testid="preparar-txt-corrida"
              disabled={ocupado}
              onClick={() => void preparar()}
            >
              Preparar TXT de prueba desde esta corrida
            </Boton>
          </div>
        </>
      )}

      {manifiesto !== undefined && preparacion !== null && (
        <div
          className="mt-4 rounded-xl border border-slate-300 bg-white p-4 text-sm shadow-sm"
          data-testid="manifiesto-txt-corrida"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="font-semibold text-marca-950">Manifiesto</h4>
            <Insignia tono="sintetico">Prueba, no pago</Insignia>
          </div>
          <dl className="mt-3 grid gap-x-4 gap-y-2 sm:grid-cols-[13rem_1fr]">
            <dt className="font-medium text-slate-600">Archivo</dt>
            <dd className="break-all" data-testid="txt-corrida-nombre">
              {preparacion.nombreArchivo}
            </dd>
            <dt className="font-medium text-slate-600">Registros</dt>
            <dd data-testid="txt-corrida-registros">
              {`${String(manifiesto.registros.total)} (R0 1 · R1 ${String(manifiesto.registros.r1)} · R2 ${String(manifiesto.registros.r2)})`}
            </dd>
            <dt className="font-medium text-slate-600">Pagos · lotes</dt>
            <dd data-testid="txt-corrida-pagos">
              {`${String(manifiesto.cantidadPagos)} pagos · ${String(manifiesto.cantidadLotes)} lote(s)`}
            </dd>
            <dt className="font-medium text-slate-600">Importe total</dt>
            <dd data-testid="txt-corrida-importe">{`$ ${importeVisible(manifiesto.importeTotalCentavos)}`}</dd>
            <dt className="font-medium text-slate-600">Bytes</dt>
            <dd data-testid="txt-corrida-bytes">{String(manifiesto.cantidadBytes)}</dd>
            <dt className="font-medium text-slate-600">SHA-256</dt>
            <dd className="break-all font-mono text-xs" data-testid="txt-corrida-sha256">
              {manifiesto.sha256}
            </dd>
            <dt className="font-medium text-slate-600">Formato</dt>
            <dd data-testid="txt-corrida-formato">
              {`${String(manifiesto.formato.longitudRegistro)} posiciones · ASCII sin BOM · ${manifiesto.formato.separador}${manifiesto.formato.separadorFinal ? ' con separador final' : ''} · hipótesis PAT-14 pendiente de homologación`}
            </dd>
            <dt className="font-medium text-slate-600">Parámetros</dt>
            <dd data-testid="txt-corrida-parametros">
              {`Presentación ${manifiesto.parametros.fechaPresentacion} · acreditación ${manifiesto.parametros.fechaAcreditacion} · envío ${manifiesto.parametros.numeroEnvio} · concepto ${manifiesto.parametros.concepto}`}
            </dd>
          </dl>
          <div className="mt-3 flex flex-wrap gap-2">
            {!preparacion.txtDescargado && (
              <Boton
                variante="primario"
                data-testid="confirmar-txt-corrida"
                disabled={ocupado}
                onClick={() => void confirmar()}
              >
                Confirmar y descargar TXT de prueba
              </Boton>
            )}
            <Boton
              data-testid="descargar-manifiesto-txt-corrida"
              disabled={ocupado}
              onClick={descargarManifiesto}
            >
              Descargar manifiesto
            </Boton>
            {preparacion.txtDescargado ? (
              <Boton data-testid="cerrar-manifiesto-txt-corrida" onClick={cerrarManifiesto}>
                Cerrar manifiesto
              </Boton>
            ) : (
              <Boton data-testid="cancelar-txt-corrida" disabled={ocupado} onClick={cancelar}>
                Cancelar
              </Boton>
            )}
          </div>
        </div>
      )}

      <div aria-live="polite">
        {ocupado && <p className="mt-2 text-sm text-slate-600">Comprobando bytes de prueba…</p>}
        {diagnostico !== null && (
          <p className="mt-2 text-sm text-slate-700" data-testid="diagnostico-txt-corrida">
            {diagnostico}
          </p>
        )}
      </div>
    </section>
  );
}
