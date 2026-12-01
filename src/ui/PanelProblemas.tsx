// F16-B — Problemas de la corrida en palabras del operador. Usa el catálogo F16-A
// (`mensajesIncidencia`) sobre el resultado VIGENTE: no recalcula niveles, alcance ni
// resolubilidad. Agrupa casos repetidos, ordena por gravedad y ofrece una acción solo cuando
// el catálogo indica un destino real. Los códigos técnicos quedan en «Detalles técnicos».
// No afirma que nada quedó corregido: el estado lo da siempre la última conciliación.
import { useMemo, useState } from 'react';
import type { FilaConciliada, IncidenciaConciliada } from '../reconciliation';
import {
  mensajeIncidencia,
  mensajeProblemaPatagonia,
  type DestinoCorreccion,
  type GravedadVisible,
  type MensajeIncidencia,
  type ProblemaPatagoniaEntrada,
} from './mensajesIncidencia';
import { Boton, Desplegable, Insignia, type Tono } from './componentes';

interface Props {
  readonly incidencias: readonly IncidenciaConciliada[];
  readonly filas: readonly FilaConciliada[];
  /** Problemas propios de la vista previa Patagonia (no duplican la conciliación). */
  readonly problemasPatagonia: readonly ProblemaPatagoniaEntrada[];
  /** Problemas Patagonia que solo se ven en el detalle de la vista previa. */
  readonly problemasPatagoniaEnDetalle: number;
  readonly accionar: (correccion: DestinoCorreccion) => void;
}

interface Grupo {
  readonly clave: string;
  readonly gravedad: GravedadVisible;
  readonly primero: MensajeIncidencia;
  readonly mensajes: readonly MensajeIncidencia[];
}

const ORDEN: readonly GravedadVisible[] = ['BLOQUEA', 'REVISAR', 'INFORMACION', 'RESUELTA'];

const ETIQUETA_GRAVEDAD: Readonly<Record<GravedadVisible, string>> = {
  BLOQUEA: 'Bloquea',
  REVISAR: 'Para revisar',
  INFORMACION: 'Información',
  RESUELTA: 'Resuelta',
};

const TONO_GRAVEDAD: Readonly<Record<GravedadVisible, Tono>> = {
  BLOQUEA: 'peligro',
  REVISAR: 'atencion',
  INFORMACION: 'neutral',
  RESUELTA: 'exito',
};

/** Casos visibles por grupo antes de «Ver todos». */
const VISIBLES = 5;

function agrupar(mensajes: readonly MensajeIncidencia[]): readonly Grupo[] {
  const grupos = new Map<string, MensajeIncidencia[]>();
  for (const mensaje of mensajes) {
    // R2 #4 P2-2: un grupo reúne solo casos con EXACTAMENTE el mismo diagnóstico (gravedad,
    // código, motivo, título, banco, campo, consecuencia y solución): ningún empleado ve la
    // solución de otro. La ubicación y la instrucción de cada caso se muestran por caso.
    const clave = JSON.stringify([
      mensaje.gravedad,
      mensaje.tecnico.codigo,
      mensaje.tecnico.motivo,
      mensaje.titulo,
      mensaje.banco,
      mensaje.campo?.clave ?? null,
      mensaje.consecuencia,
      mensaje.solucion,
    ]);
    const lista = grupos.get(clave);
    if (lista === undefined) grupos.set(clave, [mensaje]);
    else lista.push(mensaje);
  }
  return [...grupos.entries()]
    .map(([clave, lista]) => {
      const primero = lista[0];
      if (primero === undefined) throw new Error(`grupo vacío: ${clave}`);
      return { clave, gravedad: primero.gravedad, primero, mensajes: lista };
    })
    .sort(
      (a, b) =>
        ORDEN.indexOf(a.gravedad) - ORDEN.indexOf(b.gravedad) ||
        b.mensajes.length - a.mensajes.length ||
        a.clave.localeCompare(b.clave),
    );
}

function descripcionEmpleado(mensaje: MensajeIncidencia): string {
  switch (mensaje.empleado.tipo) {
    case 'UNICO':
      return `${mensaje.empleado.nombre} · Legajo ${mensaje.empleado.legajo}`;
    case 'VARIOS':
      return `Varios empleados (${String(mensaje.empleado.refsFilas.length)})`;
    case 'NINGUNO':
      return 'Sin empleado asociado';
  }
}

function Caso({
  mensaje,
  accionar,
}: {
  readonly mensaje: MensajeIncidencia;
  readonly accionar: Props['accionar'];
}) {
  const correccion = mensaje.correccion;
  return (
    <li
      className="flex flex-wrap items-start justify-between gap-2 border-t border-slate-100 py-2 first:border-0"
      data-testid="caso-problema"
    >
      <div className="min-w-0 text-sm">
        <p className="font-medium text-slate-900" data-testid="caso-empleado">
          {descripcionEmpleado(mensaje)}
        </p>
        <p className="text-xs text-slate-600">
          {[mensaje.campo === null ? null : `Dato: ${mensaje.campo.etiqueta}`, mensaje.ubicacion]
            .filter((parte) => parte !== null)
            .join(' · ')}
        </p>
        {correccion.tipo === 'REEMPLAZAR_ARCHIVO' && (
          <p className="mt-1 text-xs text-slate-700" data-testid="caso-instruccion">
            {correccion.instruccion}
          </p>
        )}
      </div>
      {mensaje.etiquetaAccion !== null && (
        <Boton
          variante={correccion.tipo === 'REEMPLAZAR_ARCHIVO' ? 'secundario' : 'primario'}
          className="px-2.5 py-1 text-xs"
          data-testid={`accion-problema-${correccion.tipo}`}
          onClick={() => {
            accionar(correccion);
          }}
        >
          {correccion.tipo === 'REEMPLAZAR_ARCHIVO'
            ? 'Ir a Cargar para reemplazar'
            : mensaje.etiquetaAccion}
        </Boton>
      )}
    </li>
  );
}

function TarjetaGrupo({
  grupo,
  accionar,
}: {
  readonly grupo: Grupo;
  readonly accionar: Props['accionar'];
}) {
  const [todos, setTodos] = useState(false);
  const { primero, mensajes } = grupo;
  const visibles = todos ? mensajes : mensajes.slice(0, VISIBLES);
  const motivos = [...new Set(mensajes.map((m) => m.tecnico.motivo).filter((m) => m !== null))];
  return (
    <li
      className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
      data-testid="grupo-problema"
      data-gravedad={grupo.gravedad}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <p className="font-semibold text-marca-950" data-testid="grupo-problema-titulo">
          {primero.titulo}
        </p>
        <div className="flex flex-wrap gap-1.5">
          <Insignia tono={TONO_GRAVEDAD[grupo.gravedad]}>
            {ETIQUETA_GRAVEDAD[grupo.gravedad]}
          </Insignia>
          <Insignia tono="marca">{primero.etiquetaBanco}</Insignia>
          <Insignia>{`${String(mensajes.length)} ${mensajes.length === 1 ? 'caso' : 'casos'}`}</Insignia>
        </div>
      </div>
      <p className="mt-1 text-sm text-slate-700">{primero.consecuencia}</p>
      <p className="mt-1 text-sm text-slate-900" data-testid="grupo-problema-solucion">
        <strong>Qué hacer:</strong> {primero.solucion}
      </p>
      <ul className="mt-2 list-none pl-0">
        {visibles.map((mensaje, indice) => (
          <Caso key={indice} mensaje={mensaje} accionar={accionar} />
        ))}
      </ul>
      {mensajes.length > VISIBLES && (
        <Boton
          variante="fantasma"
          className="mt-1 px-2 py-1 text-xs"
          data-testid="ver-todos-casos"
          onClick={() => {
            setTodos((valor) => !valor);
          }}
        >
          {todos ? 'Ver menos' : `Ver los ${String(mensajes.length)} casos`}
        </Boton>
      )}
      <details className="mt-2 text-xs text-slate-500">
        <summary className="cursor-pointer">Detalles técnicos</summary>
        <p className="mt-1 font-mono" data-testid="grupo-problema-codigo">
          {primero.tecnico.codigo}
          {motivos.length > 0 ? ` · ${motivos.join(', ')}` : ''}
        </p>
        {primero.tecnico.detalleMotor !== null && (
          <p className="mt-1">{primero.tecnico.detalleMotor}</p>
        )}
      </details>
    </li>
  );
}

export function PanelProblemas({
  incidencias,
  filas,
  problemasPatagonia,
  problemasPatagoniaEnDetalle,
  accionar,
}: Props) {
  const grupos = useMemo(
    () =>
      agrupar([
        ...incidencias.map((incidencia) => mensajeIncidencia(incidencia, filas)),
        ...problemasPatagonia.map((problema) => mensajeProblemaPatagonia(problema, filas)),
      ]),
    [incidencias, filas, problemasPatagonia],
  );
  const principales = grupos.filter((g) => g.gravedad === 'BLOQUEA' || g.gravedad === 'REVISAR');
  const secundarios = grupos.filter(
    (g) => g.gravedad === 'INFORMACION' || g.gravedad === 'RESUELTA',
  );
  const contar = (gravedad: GravedadVisible) =>
    grupos.filter((g) => g.gravedad === gravedad).reduce((n, g) => n + g.mensajes.length, 0);
  const bloquean = contar('BLOQUEA');
  const revisar = contar('REVISAR');

  return (
    <section aria-labelledby="problemas-titulo" data-testid="panel-problemas">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <h3 id="problemas-titulo" className="text-lg font-semibold text-marca-950">
          Problemas a resolver
        </h3>
        <p className="text-sm text-slate-700" data-testid="problemas-conteo">
          {`${String(bloquean)} bloquean · ${String(revisar)} para revisar · ${String(contar('INFORMACION'))} informativos`}
        </p>
      </div>
      {principales.length === 0 ? (
        <p
          className="mt-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900"
          data-testid="sin-problemas"
        >
          No hay problemas que bloqueen o requieran revisión en el último resultado.
        </p>
      ) : (
        <ul className="mt-3 list-none space-y-3 pl-0" data-testid="lista-problemas">
          {principales.map((grupo) => (
            <TarjetaGrupo key={grupo.clave} grupo={grupo} accionar={accionar} />
          ))}
        </ul>
      )}
      {problemasPatagoniaEnDetalle > 0 && (
        <p className="mt-2 text-sm text-slate-600" data-testid="problemas-patagonia-en-detalle">
          {`Banco Patagonia informa ${String(problemasPatagoniaEnDetalle)} problema(s) más vinculados a los de arriba; el detalle está en Descargar › Banco Patagonia › Detalles técnicos.`}
        </p>
      )}
      {secundarios.length > 0 && (
        <Desplegable
          className="mt-3"
          testid="problemas-secundarios"
          titulo={`Información y casos resueltos (${String(secundarios.reduce((n, g) => n + g.mensajes.length, 0))})`}
        >
          <ul className="list-none space-y-3 pl-0">
            {secundarios.map((grupo) => (
              <TarjetaGrupo key={grupo.clave} grupo={grupo} accionar={accionar} />
            ))}
          </ul>
        </Desplegable>
      )}
    </section>
  );
}
