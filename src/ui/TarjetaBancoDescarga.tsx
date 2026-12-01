// F16-B — Tarjeta de un banco en el paso «Descargar»: pagos, importe, estado y la acción
// principal. No decide nada: el estado viene de `estadoDescarga` y la preparación/descarga del
// TXT sigue siendo el `PanelGeneracionTecnica` de F15 sin cambios de control (vigencia,
// confirmación explícita, entrega de un solo uso y manifiesto en el historial de sesión).
import type { ReactNode } from 'react';
import type { Destino } from '../domain/destino';
import { Boton, Desplegable, Insignia, Metrica, type Tono } from './componentes';
import {
  ETIQUETA_ESTADO_DESCARGA,
  type EstadoDescargaBanco,
  type ResumenDescargaBanco,
} from './estadoDescarga';
import { ETIQUETA_DESTINO, etiquetaImporte } from './etiquetas';

const TONO_ESTADO: Readonly<Record<EstadoDescargaBanco, Tono>> = {
  SIN_VALIDAR: 'neutral',
  SIN_PAGOS: 'neutral',
  BLOQUEO_GENERAL: 'peligro',
  NECESITA_CORRECCIONES: 'peligro',
  FALTA_CONFIGURACION: 'atencion',
  FALTAN_PARAMETROS: 'atencion',
  LISTO_PARA_PREPARAR: 'exito',
};

interface Props {
  readonly destino: Destino;
  readonly resumen: ResumenDescargaBanco;
  readonly irARevisar: () => void;
  readonly irACargar: () => void;
  /** Captura de parámetros de envío del banco (paneles existentes). */
  readonly parametros: ReactNode;
  /** Panel de generación técnica; null sin resultado vigente. */
  readonly generacion: ReactNode;
  /** Contenido de «Detalles técnicos» del banco. */
  readonly detalles: ReactNode;
}

export function TarjetaBancoDescarga({
  destino,
  resumen,
  irARevisar,
  irACargar,
  parametros,
  generacion,
  detalles,
}: Props) {
  return (
    <section
      className="rounded-2xl border border-slate-300 bg-white p-4 shadow-sm sm:p-5"
      aria-labelledby={`tarjeta-descarga-${destino}-titulo`}
      data-testid={`tarjeta-descarga-${destino}`}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h3
          id={`tarjeta-descarga-${destino}-titulo`}
          className="text-xl font-semibold text-marca-950"
        >
          {ETIQUETA_DESTINO[destino]}
        </h3>
        <Insignia tono={TONO_ESTADO[resumen.estado]}>
          <span data-testid={`estado-descarga-${destino}`}>
            {ETIQUETA_ESTADO_DESCARGA[resumen.estado]}
          </span>
        </Insignia>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2">
        <Metrica
          etiqueta="Pagos"
          valor={
            <span data-testid={`pagos-descarga-${destino}`}>
              {resumen.pagos === null ? '—' : String(resumen.pagos)}
            </span>
          }
          detalle="Empleados asignados a este banco"
        />
        <Metrica
          etiqueta="Importe total"
          valor={
            <span data-testid={`importe-descarga-${destino}`}>
              {resumen.importe === null ? '—' : `$${etiquetaImporte(resumen.importe)}`}
            </span>
          }
        />
      </div>
      <p className="mt-2 text-sm text-slate-700" data-testid={`detalle-descarga-${destino}`}>
        {resumen.detalle}
      </p>
      {(resumen.estado === 'NECESITA_CORRECCIONES' || resumen.estado === 'BLOQUEO_GENERAL') && (
        <Boton
          variante="primario"
          className="mt-2"
          data-testid={`ir-a-revisar-${destino}`}
          onClick={irARevisar}
        >
          Ver y corregir los problemas
        </Boton>
      )}
      {resumen.estado === 'FALTA_CONFIGURACION' && (
        <Boton className="mt-2" data-testid={`ir-a-cargar-${destino}`} onClick={irACargar}>
          Ir a Cargar la configuración de la empresa
        </Boton>
      )}

      <div className="mt-4 space-y-4">
        {parametros}
        {generacion ?? (
          <p className="rounded-lg bg-slate-50 p-3 text-sm text-slate-600">
            Validá los datos para poder preparar el archivo.
          </p>
        )}
        <Desplegable titulo="Detalles técnicos" testid={`detalles-banco-${destino}`}>
          {detalles}
        </Desplegable>
      </div>
    </section>
  );
}
