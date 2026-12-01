// F15-H3, corrección R2 #5 P2 (D-106): entregas técnicas de la sesión. Lista cada TXT técnico
// solicitado al navegador (banco, nombre, bytes, SHA-256) y permite descargar su manifiesto con
// un clic explícito, descartar una entrega o limpiar el historial. Vive fuera del panel de
// generación: no depende de la conciliación vigente. No descarga TXT: el historial no los tiene.
import { useState } from 'react';
import { downloadBlob } from '../export/download';
import { useEntregasTecnicas, type EntregaTecnicaRegistrada } from './historialEntregasTecnicas';
import { Boton, Insignia } from './componentes';

const DESTINO: Readonly<Record<EntregaTecnicaRegistrada['banco'], string>> = {
  PATAGONIA_B2: 'Banco Patagonia · B.2',
  BNA_GT_HABERES: 'Banco Nación · GT200',
};

export function PanelEntregasTecnicas() {
  const { historial, descartar, limpiar } = useEntregasTecnicas();
  const [aviso, setAviso] = useState<string | null>(null);
  // R2 #6 P2: la confirmación queda atada a la versión del historial que vio el operador al
  // pedirla. Si el historial cambió (alta, descarte o limpieza), la confirmación deja de
  // mostrarse en ese mismo render y `limpiar` vuelve a verificar la versión antes de borrar.
  const [limpiezaSolicitada, setLimpiezaSolicitada] = useState<number | null>(null);
  const confirmandoLimpieza = limpiezaSolicitada === historial.version;
  // R2 #7 P3: el aviso de limpieza se deriva del resultado ya aplicado al estado del historial
  // para ESTA solicitud, nunca de haber invocado `limpiar`.
  const [limpiezaEnCurso, setLimpiezaEnCurso] = useState<number | null>(null);
  const resultadoLimpieza =
    limpiezaEnCurso !== null && historial.ultimaLimpieza?.solicitud === limpiezaEnCurso
      ? historial.ultimaLimpieza.resultado
      : null;
  const avisoLimpieza =
    resultadoLimpieza === 'LIMPIADO'
      ? 'Se limpió el historial de entregas técnicas.'
      : resultadoLimpieza === 'RECHAZADA'
        ? 'No se eliminó ninguna entrega: el historial cambió antes de aplicar la limpieza. Si querés limpiarlo, volvé a solicitar la limpieza y confirmala.'
        : null;
  const avisoVisible = avisoLimpieza ?? aviso;

  if (historial.entregas.length === 0 && avisoVisible === null) return null;

  function avisar(texto: string): void {
    setLimpiezaEnCurso(null);
    setAviso(texto);
  }

  function descargarManifiesto(entrega: EntregaTecnicaRegistrada): void {
    // El mismo `Blob` recibido en la entrega del TXT; repetible y sin regenerar la corrida.
    downloadBlob(entrega.manifiesto, entrega.nombreManifiesto);
    avisar(`Se solicitó al navegador la descarga de ${entrega.nombreManifiesto}.`);
  }

  return (
    <section
      className="rounded-2xl border border-slate-300 bg-white p-4 shadow-sm sm:p-6"
      aria-labelledby="entregas-tecnicas-titulo"
      data-testid="historial-entregas-tecnicas"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 id="entregas-tecnicas-titulo" className="text-lg font-semibold text-marca-950">
            Entregas técnicas de esta sesión
          </h3>
          <p className="mt-1 max-w-3xl text-sm text-slate-700">
            TXT técnicos ya solicitados al navegador y el manifiesto de cada uno. Se conservan solo
            en memoria mientras la aplicación esté abierta, aunque cambies la liquidación o la
            corrida. Desde acá no se puede volver a descargar un TXT: para otro archivo hay que
            prepararlo de nuevo.
          </p>
        </div>
        <Insignia tono="atencion">PENDIENTE DE HOMOLOGACIÓN</Insignia>
      </div>

      {historial.entregas.length === 0 ? (
        <p className="mt-3 text-sm text-slate-600" data-testid="historial-entregas-vacio">
          No quedan entregas en el historial.
        </p>
      ) : (
        <ul className="mt-4 space-y-3">
          {historial.entregas.map((entrega) => {
            const id = String(entrega.id);
            return (
              <li
                key={id}
                className="rounded-xl border border-slate-200 p-3 text-sm"
                data-testid={`entrega-tecnica-${id}`}
                data-banco={entrega.banco}
              >
                <dl className="grid gap-x-4 gap-y-1 sm:grid-cols-[10rem_1fr]">
                  <dt className="font-medium text-slate-600">Entrega</dt>
                  <dd data-testid={`entrega-tecnica-${id}-banco`}>
                    {`N.º ${id} · ${DESTINO[entrega.banco]}`}
                  </dd>
                  <dt className="font-medium text-slate-600">TXT solicitado</dt>
                  <dd className="break-all" data-testid={`entrega-tecnica-${id}-nombre`}>
                    {entrega.nombreTxt}
                  </dd>
                </dl>
                {/* F16-B: tamaño y SHA-256 en «Detalles técnicos» (plegado). */}
                <details className="mt-1 text-xs text-slate-600">
                  <summary className="cursor-pointer font-semibold text-marca-800">
                    Detalles técnicos
                  </summary>
                  <dl className="mt-1 grid gap-x-4 gap-y-1 sm:grid-cols-[10rem_1fr]">
                    <dt className="font-medium text-slate-600">Bytes</dt>
                    <dd data-testid={`entrega-tecnica-${id}-bytes`}>
                      {String(entrega.cantidadBytes)}
                    </dd>
                    <dt className="font-medium text-slate-600">SHA-256</dt>
                    <dd
                      className="font-mono text-xs break-all"
                      data-testid={`entrega-tecnica-${id}-sha256`}
                    >
                      {entrega.sha256}
                    </dd>
                  </dl>
                </details>
                <div className="mt-2 flex flex-wrap gap-2">
                  <Boton
                    variante="primario"
                    data-testid={`descargar-manifiesto-${id}`}
                    onClick={() => {
                      descargarManifiesto(entrega);
                    }}
                  >
                    Descargar manifiesto
                  </Boton>
                  <Boton
                    data-testid={`descartar-entrega-${id}`}
                    onClick={() => {
                      descartar(entrega.id);
                      avisar(
                        `Se descartó la entrega N.º ${id}; su TXT ya había sido solicitado al navegador.`,
                      );
                    }}
                  >
                    Descartar
                  </Boton>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {historial.entregas.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {confirmandoLimpieza ? (
            <>
              <span className="text-sm text-slate-800">
                ¿Descartar todas las entregas? Sus manifiestos dejarán de estar disponibles.
              </span>
              <Boton
                data-testid="confirmar-limpiar-historial-entregas"
                onClick={() => {
                  setAviso(null);
                  setLimpiezaSolicitada(null);
                  setLimpiezaEnCurso(limpiar(historial.version));
                }}
              >
                Sí, limpiar
              </Boton>
              <Boton
                data-testid="cancelar-limpiar-historial-entregas"
                onClick={() => {
                  setLimpiezaSolicitada(null);
                }}
              >
                No
              </Boton>
            </>
          ) : (
            <Boton
              data-testid="limpiar-historial-entregas"
              onClick={() => {
                setLimpiezaSolicitada(historial.version);
              }}
            >
              Limpiar historial
            </Boton>
          )}
        </div>
      )}

      <div aria-live="polite">
        {avisoVisible !== null && (
          <p className="mt-2 text-sm text-slate-800" data-testid="historial-entregas-aviso">
            {avisoVisible}
          </p>
        )}
      </div>
    </section>
  );
}
