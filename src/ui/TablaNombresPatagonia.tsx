// D-108: tabla de trazabilidad del nombre bancario Patagonia (R2 35–54). Se usa en la vista
// previa y en el resumen antes de descargar con la MISMA traza (`trazaNombresPatagonia`), que
// sale de la función que escribe el TXT. Solo presentación: no calcula nombres ni reglas.
import type { SourceRef } from '../domain/incidencias';
import type {
  ReglaNombreBancarioPatagonia,
  TrazaNombreBancarioPatagonia,
  TrazaNombresPatagonia,
} from '../run/trazaNombrePatagonia';
import { Insignia } from './componentes';

export const ETIQUETA_REGLA_NOMBRE: Readonly<Record<ReglaNombreBancarioPatagonia, string>> = {
  SIN_ABREVIACION: 'Sin cambios',
  NOMBRES_CON_INICIALES: 'Nombres abreviados con iniciales',
  APELLIDOS_CON_INICIALES: 'Apellidos secundarios abreviados',
  RECORTE_FINAL: 'Primer apellido recortado',
};

function filaTexto(ref: SourceRef): string {
  return ref.fila === undefined ? '—' : String(ref.fila);
}

function Tabla({
  filas,
  testid,
}: {
  readonly filas: readonly TrazaNombreBancarioPatagonia[];
  readonly testid: string;
}) {
  return (
    <div className="mt-2 overflow-x-auto">
      <table className="min-w-full text-left text-sm" data-testid={testid}>
        <thead className="text-xs text-slate-500">
          <tr>
            <th className="py-1 pr-3 font-medium">Legajo</th>
            <th className="py-1 pr-3 font-medium">Fila Finnegans</th>
            <th className="py-1 pr-3 font-medium">Apellido y nombre en Finnegans</th>
            <th className="py-1 pr-3 font-medium">Nombre en el TXT</th>
            <th className="py-1 pr-3 font-medium">Abreviación</th>
          </tr>
        </thead>
        <tbody>
          {filas.map((fila, indice) => (
            <tr
              key={`${fila.ref.archivo}-${String(fila.ref.fila ?? indice)}-${String(indice)}`}
              className={fila.abreviado ? 'bg-amber-50' : undefined}
              data-testid={`${testid}-fila-${String(indice)}`}
              data-abreviado={fila.abreviado ? 'si' : 'no'}
            >
              <td className="py-1 pr-3 font-mono">{fila.legajo ?? 'sin legajo'}</td>
              <td className="py-1 pr-3">{filaTexto(fila.ref)}</td>
              <td
                className="py-1 pr-3 font-mono"
                data-testid={`${testid}-original-${String(indice)}`}
              >
                {fila.original}
              </td>
              <td
                className="py-1 pr-3 font-mono font-semibold"
                data-testid={`${testid}-bancario-${String(indice)}`}
              >
                {fila.bancario}
                <span className="ml-1 text-xs font-normal text-slate-500">
                  ({String(fila.bancario.length)}/20)
                </span>
              </td>
              <td className="py-1 pr-3" data-testid={`${testid}-regla-${String(indice)}`}>
                {fila.abreviado ? (
                  <Insignia tono="atencion">{`Abreviado · ${ETIQUETA_REGLA_NOMBRE[fila.regla]}`}</Insignia>
                ) : (
                  'No'
                )}
                {fila.posibleColision && (
                  <span className="ml-1">
                    <Insignia tono="peligro">Posible colisión</Insignia>
                  </span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/**
 * Muestra cuántos nombres se abreviaron, la lista de abreviados (visible) y la lista completa
 * de nombres del TXT (desplegable). Las colisiones se señalan sin afirmar identidad.
 */
export function TablaNombresPatagonia({
  nombres,
  testid,
}: {
  readonly nombres: TrazaNombresPatagonia;
  readonly testid: string;
}) {
  if (nombres.filas.length === 0) return null;
  const abreviados = nombres.filas.filter((fila) => fila.abreviado);
  return (
    <div className="mt-3 rounded-lg border border-amber-300 bg-white p-3" data-testid={testid}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-sm font-semibold text-marca-950">
          Nombres que se escriben en el TXT (Apellido y nombre, R2 35–54)
        </h4>
        <Insignia tono="atencion">Abreviación pendiente de homologación</Insignia>
      </div>
      <p className="mt-1 text-sm text-slate-700" data-testid={`${testid}-conteo`}>
        {`${String(nombres.abreviados)} de ${String(nombres.filas.length)} empleado(s) con nombre abreviado automáticamente.`}
      </p>
      <p className="mt-1 text-xs text-slate-600">
        Los nombres de más de 20 posiciones se abrevian con una regla automática y determinista
        (D-108): se conservan los apellidos y se pasan a iniciales los nombres secundarios. El dato
        de Finnegans no se modifica. Banco Patagonia todavía no confirmó que acepte abreviaciones:
        este archivo sirve para la prueba de homologación.
      </p>
      {nombres.colisiones.length > 0 && (
        <p className="mt-2 text-xs text-red-800" data-testid={`${testid}-colisiones`}>
          {`${String(nombres.colisiones.length)} nombre(s) del TXT quedan iguales para más de un pago después de abreviar. Eso no indica que sean la misma persona ni personas distintas (el banco acredita por cuenta y documento): revisá esos casos.`}
        </p>
      )}
      {abreviados.length > 0 && <Tabla filas={abreviados} testid={`${testid}-abreviados`} />}
      <details className="mt-2">
        <summary className="cursor-pointer text-xs font-semibold text-marca-800">
          {`Ver todos los nombres del TXT (${String(nombres.filas.length)})`}
        </summary>
        <Tabla filas={nombres.filas} testid={`${testid}-todos`} />
      </details>
    </div>
  );
}
