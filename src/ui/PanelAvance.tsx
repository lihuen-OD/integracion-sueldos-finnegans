// F16-D (D-107): guardar y recuperar el avance con un archivo explícito y sin datos personales.
// Solo presentación: la App arma, valida, planifica y aplica (src/run/archivoSesion.ts). Nada
// se guarda solo ni en el navegador; recuperar siempre muestra antes qué se recupera y qué no,
// y nunca habilita pagos ni restaura TXT.
import { useState } from 'react';
import type { PlanRecuperacion } from '../run/archivoSesion';
import { TAMANO_MAXIMO_AVANCE } from '../run/archivoSesion';
import { Boton, Mensaje } from './componentes';

export type VistaRecuperacion =
  | { readonly fase: 'VERIFICANDO' }
  | {
      readonly fase: 'PREVIA';
      readonly plan: PlanRecuperacion;
      /** Motivo por el que ya no se puede aplicar (null: se puede). */
      readonly bloqueo: string | null;
    }
  | { readonly fase: 'APLICADA'; readonly plan: PlanRecuperacion }
  | { readonly fase: 'ERROR'; readonly mensaje: string }
  | null;

export type Disponibilidad =
  { readonly disponible: true } | { readonly disponible: false; readonly motivo: string };

interface Props {
  readonly guardar: Disponibilidad;
  readonly onGuardar: () => void;
  readonly cambiosMaestro: number;
  readonly onExportarMaestro: () => void;
  readonly recuperar: Disponibilidad;
  readonly onElegirAvance: (texto: string) => void;
  readonly onArchivoInvalido: (mensaje: string) => void;
  /** Por qué no se descargó el avance (null si no hubo error). */
  readonly errorGuardar: string | null;
  readonly recuperacion: VistaRecuperacion;
  readonly onAplicar: () => void;
  readonly onCancelar: () => void;
}

const ETIQUETA_BANCO = { BNA_GT_HABERES: 'Banco Nación', PATAGONIA_B2: 'Banco Patagonia' } as const;

/** Qué se recupera y qué no, en palabras y sin datos. */
export function resumenRecuperacion(plan: PlanRecuperacion): {
  readonly recuperado: readonly string[];
  readonly noRecuperado: readonly string[];
} {
  const recuperado: string[] = [];
  const noRecuperado: string[] = [];
  const { decisiones, seleccionesBna, seleccionesPatagonia } = plan.recuperado;
  if (seleccionesBna > 0)
    recuperado.push(`Tipos de haberes de Banco Nación (${String(seleccionesBna)}).`);
  if (seleccionesPatagonia > 0) {
    recuperado.push(`Tipos de haberes de Banco Patagonia (${String(seleccionesPatagonia)}).`);
  }
  if (decisiones > 0) {
    recuperado.push(`Decisiones tomadas (${String(decisiones)}).`);
    // Detalle visible antes de confirmar: el control del archivo no es una firma.
    for (const banco of ['BNA_GT_HABERES', 'PATAGONIA_B2'] as const) {
      const cantidad = plan.recuperado.asignaciones[banco];
      if (cantidad > 0) {
        recuperado.push(
          `Empleados sin banco en Finnegans asignados a ${ETIQUETA_BANCO[banco]} (${String(cantidad)}).`,
        );
      }
    }
    if (plan.recuperado.confirmaciones > 0) {
      recuperado.push(`Revisiones confirmadas (${String(plan.recuperado.confirmaciones)}).`);
    }
  }
  if (plan.cambiosMaestro > 0 && plan.maestroCoincide) {
    recuperado.push(
      `Los ${String(plan.cambiosMaestro)} cambio(s) del maestro: están en el maestro con tus cambios que cargaste.`,
    );
  }
  if (recuperado.length === 0)
    recuperado.push('Nada: el avance no tenía tipos de haberes ni decisiones.');

  if (plan.cambiosMaestro > 0 && !plan.maestroCoincide) {
    noRecuperado.push(
      `Los ${String(plan.cambiosMaestro)} cambio(s) del maestro: el maestro cargado no es el que descargaste con tus cambios. Cargá ese archivo y volvé a elegir el avance.`,
    );
  } else if (!plan.maestroCoincide) {
    noRecuperado.push('El maestro cargado no es el mismo que usaste al guardar el avance.');
  }
  const n = plan.noRecuperado;
  if (n.decisionesMaestroDistinto > 0) {
    noRecuperado.push(
      `${String(n.decisionesMaestroDistinto)} decisión(es) que dependen del maestro: el maestro no coincide.`,
    );
  }
  if (n.decisionesSinIncidencia > 0) {
    noRecuperado.push(
      `${String(n.decisionesSinIncidencia)} decisión(es): ya no corresponden a los archivos cargados.`,
    );
  }
  for (const banco of ['BNA_GT_HABERES', 'PATAGONIA_B2'] as const) {
    const perdidas = n.seleccionesSinDescripcion[banco] + n.seleccionesRechazadas[banco];
    if (perdidas > 0) {
      noRecuperado.push(
        `${String(perdidas)} tipo(s) de haberes de ${ETIQUETA_BANCO[banco]}: no corresponden a la liquidación cargada. Elegilos de nuevo.`,
      );
    }
  }
  noRecuperado.push(
    'Nunca se guardan: configuración de la empresa, datos de envío, TXT ni manifiestos.',
  );
  return { recuperado, noRecuperado };
}

function Lista({
  titulo,
  items,
  testid,
}: {
  titulo: string;
  items: readonly string[];
  testid: string;
}) {
  return (
    <div className="mt-2">
      <p className="text-sm font-semibold text-slate-800">{titulo}</p>
      <ul className="mt-1 list-disc space-y-0.5 pl-5 text-sm text-slate-700" data-testid={testid}>
        {items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </div>
  );
}

export function PanelAvance({
  guardar,
  onGuardar,
  cambiosMaestro,
  onExportarMaestro,
  recuperar,
  onElegirAvance,
  onArchivoInvalido,
  errorGuardar,
  recuperacion,
  onAplicar,
  onCancelar,
}: Props) {
  const [claveEntrada, setClaveEntrada] = useState(0);
  const leyendo = recuperacion?.fase === 'VERIFICANDO';
  const resumen =
    recuperacion?.fase === 'PREVIA' || recuperacion?.fase === 'APLICADA'
      ? resumenRecuperacion(recuperacion.plan)
      : null;
  return (
    <section
      className="mt-8 rounded-xl border border-slate-300 bg-white p-4 shadow-sm"
      aria-labelledby="avance-titulo"
      data-testid="panel-avance"
    >
      <h3 id="avance-titulo" className="text-lg font-semibold text-marca-950" tabIndex={-1}>
        Guardar o recuperar el avance
      </h3>
      <p className="mt-1 text-sm text-slate-600">
        Por si cerrás la página: guarda los tipos de haberes y las decisiones en un archivo sin
        datos personales. No guarda los Excel, la configuración, los datos de envío ni los TXT.
      </p>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Boton
          variante="primario"
          onClick={onGuardar}
          disabled={!guardar.disponible}
          data-testid="boton-guardar-avance"
        >
          Descargar archivo de avance
        </Boton>
        {!guardar.disponible && (
          <span className="text-sm text-slate-600" data-testid="motivo-guardar-avance">
            {guardar.motivo}
          </span>
        )}
      </div>
      {errorGuardar !== null && (
        <div className="mt-2" data-testid="error-guardar-avance">
          <Mensaje tono="peligro" rol="alert">
            {errorGuardar}
          </Mensaje>
        </div>
      )}
      {cambiosMaestro > 0 && (
        <div
          className="mt-2 rounded-lg bg-amber-50 p-2.5 text-sm text-amber-950"
          data-testid="aviso-avance-maestro"
        >
          <p>
            {`Tus ${String(cambiosMaestro)} cambio(s) del maestro no van en el archivo de avance. Descargá también el maestro con tus cambios: tiene datos personales, guardalo en un lugar seguro.`}
          </p>
          <button
            type="button"
            className="mt-1 font-medium underline"
            onClick={onExportarMaestro}
            data-testid="boton-avance-exportar-maestro"
          >
            Descargar maestro con mis cambios (XLSX)
          </button>
        </div>
      )}

      <div className="mt-4 border-t border-slate-200 pt-3">
        <label className="text-sm font-medium text-slate-800" htmlFor="entrada-avance">
          Recuperar un avance guardado
        </label>
        <p className="text-xs text-slate-600">
          Primero cargá la misma liquidación y el maestro (el que tiene tus cambios, si los hubo).
        </p>
        <input
          key={claveEntrada}
          id="entrada-avance"
          type="file"
          accept=".json,application/json"
          className="mt-2 block text-sm"
          disabled={!recuperar.disponible}
          data-testid="entrada-avance"
          onChange={(evento) => {
            const archivo = evento.currentTarget.files?.[0];
            setClaveEntrada((clave) => clave + 1);
            if (archivo === undefined) return;
            if (archivo.size > TAMANO_MAXIMO_AVANCE) {
              onArchivoInvalido('El archivo no es un archivo de avance de esta aplicación.');
              return;
            }
            void archivo.text().then(onElegirAvance, () => {
              onArchivoInvalido('No se pudo leer el archivo elegido.');
            });
          }}
        />
        {!recuperar.disponible && (
          <p className="mt-1 text-sm text-slate-600" data-testid="motivo-recuperar-avance">
            {recuperar.motivo}
          </p>
        )}
        {leyendo && (
          <p className="mt-1 text-sm text-slate-600" role="status">
            Verificando el avance contra los archivos cargados…
          </p>
        )}
      </div>

      {recuperacion?.fase === 'ERROR' && (
        <div className="mt-3" data-testid="error-avance">
          <Mensaje tono="peligro" rol="alert">
            {recuperacion.mensaje}
          </Mensaje>
        </div>
      )}
      {recuperacion?.fase === 'PREVIA' && resumen !== null && (
        <div
          className="mt-3 rounded-lg border border-sky-200 bg-sky-50 p-3"
          data-testid="previa-avance"
        >
          <p className="text-sm font-semibold text-sky-950">
            {`Avance guardado el ${recuperacion.plan.guardado}. ¿Recuperarlo?`}
          </p>
          <Lista titulo="Se recupera" items={resumen.recuperado} testid="avance-se-recupera" />
          <Lista
            titulo="No se recupera"
            items={resumen.noRecuperado}
            testid="avance-no-se-recupera"
          />
          {recuperacion.bloqueo !== null && (
            <p
              role="alert"
              className="mt-2 rounded-md bg-amber-100 px-2 py-1.5 text-sm text-amber-950"
              data-testid="bloqueo-avance"
            >
              {recuperacion.bloqueo}
            </p>
          )}
          <div className="mt-3 flex flex-wrap gap-2">
            <Boton
              variante="primario"
              onClick={onAplicar}
              disabled={recuperacion.bloqueo !== null}
              data-testid="aplicar-avance"
            >
              Recuperar
            </Boton>
            <Boton onClick={onCancelar} data-testid="cancelar-avance">
              Cancelar
            </Boton>
          </div>
        </div>
      )}
      {recuperacion?.fase === 'APLICADA' && resumen !== null && (
        <div
          role="status"
          className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50 p-3"
          data-testid="avance-recuperado"
        >
          <p className="text-sm font-semibold text-emerald-950">Avance recuperado.</p>
          <Lista titulo="Se recuperó" items={resumen.recuperado} testid="avance-recuperado-lista" />
          <Lista
            titulo="No se recuperó"
            items={resumen.noRecuperado}
            testid="avance-no-recuperado-lista"
          />
          <p className="mt-2 text-sm text-emerald-950">
            Recuperar no prepara ni habilita pagos: revisá los resultados y prepará los TXT de
            nuevo.
          </p>
        </div>
      )}
    </section>
  );
}
