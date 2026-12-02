// Editor UPDATE-only del maestro (T3-11, D-066). Cero reglas acá: valida el motor F2 vía
// `editarMaestro` (orquestada por App) y la UI solo pinta etiquetas humanas, estados
// VACIO/VALIDO/INVALIDO y mensajes. Sin estructuras internas al operador.
import { useState } from 'react';
import type { CampoBancario, MasterRecord } from '../domain/maestro';
import { CAMPOS_EDITABLES_MAESTRO, CAMPOS_BANCARIOS } from '../domain/maestro';
import type { CampoEditableMaestroAmpliado } from '../run/edicionMaestro';
import {
  MAX_LONGITUD_NOMBRE_BANCARIO_PATAGONIA,
  analizarNombreOriginalPatagonia,
  evaluarNombreBancarioPatagonia,
} from '../run/nombreBancarioPatagonia';
import { nombreBancarioPatagoniaDesdeFinnegans } from '../run/trazaNombrePatagonia';
import {
  ETIQUETA_CAMPO_MAESTRO,
  ETIQUETA_MOTIVO_CAMPO_BANCARIO,
  ETIQUETA_NOMBRE_BANCARIO_PATAGONIA,
  etiquetaCampoMaestro,
  type CampoMaestroVista,
} from './etiquetas';
import { Boton, CLASE_CAMPO, Insignia } from './componentes';

/** Campos que el editor UPDATE-only puede guardar: los bancarios y el nombre alternativo. */
export type CampoEdicionMaestro = CampoEditableMaestroAmpliado;

/** Resultado de la guardia, ya traducido por el orquestador (App). */
export interface EstadoEdicion {
  readonly campo: CampoEdicionMaestro;
  readonly ok: boolean;
  readonly mensaje: string;
  /**
   * F16-C: situación de un dato guardado. ACTUALIZANDO mientras corre la conciliación
   * automática; CORREGIDO o PERSISTE solo con el resultado de esa conciliación.
   */
  readonly situacion?: 'ACTUALIZANDO' | 'CORREGIDO' | 'PERSISTE';
}

/** Aviso de un campo: error (no se guardó), guardado y su situación tras conciliar. */
function AvisoCampo({ estado, campo }: { readonly estado: EstadoEdicion; readonly campo: string }) {
  const clase = !estado.ok
    ? 'bg-red-50 text-red-800'
    : estado.situacion === 'PERSISTE'
      ? 'bg-amber-50 text-amber-900'
      : estado.situacion === 'ACTUALIZANDO'
        ? 'bg-slate-100 text-slate-800'
        : 'bg-emerald-50 text-emerald-800';
  return (
    <p
      role={estado.ok ? 'status' : 'alert'}
      aria-live="polite"
      className={`mt-2 rounded-md px-2 py-1.5 text-sm ${clase}`}
      data-testid={estado.ok ? 'aviso-edicion' : `error-edicion-${campo}`}
      data-situacion={estado.situacion}
    >
      {estado.mensaje}
    </p>
  );
}

interface Props {
  readonly registro: MasterRecord;
  readonly apellido: string;
  readonly nombre: string;
  readonly guardar: (campo: CampoEditableMaestroAmpliado, texto: string) => void;
  readonly estado: EstadoEdicion | null;
  /** F16-B: campo a abrir en edición y enfocar al llegar desde «Corregir». */
  readonly enfoque?: CampoEditableMaestroAmpliado | null;
}

/**
 * Enfoca el campo al montarse (solo cuando se llegó desde «Corregir»), sin desplazar: la app
 * lleva la vista al campo al terminar la navegación (R2 #4 P3), así nada la saca de lugar.
 */
function enfocarAlMontar(activo: boolean) {
  return (input: HTMLInputElement | null) => {
    if (!activo || input === null) return;
    input.focus({ preventScroll: true });
  };
}

/* Referencia legible, nunca controles editables (D-066): solo identidad. */
function Referencia({
  etiqueta,
  valor,
  testid,
}: {
  readonly etiqueta: string;
  readonly valor: string;
  readonly testid: string;
}) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-2.5 text-sm" data-testid={testid}>
      <dt className="text-xs font-semibold tracking-wide text-slate-500 uppercase">{etiqueta}</dt>
      <dd className="mt-0.5">
        {valor === '' ? '(vacío)' : valor} <span className="text-slate-500">(solo referencia)</span>
      </dd>
    </div>
  );
}

function valorDato(campo: CampoMaestroVista): string {
  return etiquetaCampoMaestro(campo);
}

function datoBancario(registro: MasterRecord, campo: CampoBancario): CampoMaestroVista {
  if (campo === 'CBU') {
    return registro.cbu;
  }
  const clave: Record<Exclude<CampoBancario, 'CBU'>, keyof MasterRecord['patagonia']> = {
    PAT_TIPO_CUENTA: 'tipoCuenta',
    PAT_NUMERO_CUENTA: 'numeroCuenta',
    PAT_CODIGO_BANCO: 'codigoBanco',
    PAT_CODIGO_SUCURSAL: 'codigoSucursal',
    PAT_TIPO_DOCUMENTO: 'tipoDocumento',
    PAT_NUMERO_DOCUMENTO: 'numeroDocumento',
    PAT_PROVINCIA_DOCUMENTO: 'provinciaDocumento',
    PAT_CODIGO_DEPENDENCIA: 'codigoDependencia',
  };
  return registro.patagonia[clave[campo]];
}

/** Un campo: valor humano + estado, edición explícita con validación del motor. */
function CampoEditable({
  registro,
  campo,
  guardar,
  estado,
  enfocar,
}: {
  readonly registro: MasterRecord;
  readonly campo: CampoBancario;
  readonly guardar: Props['guardar'];
  readonly estado: EstadoEdicion | null;
  readonly enfocar: boolean;
}) {
  const esEditable = (CAMPOS_EDITABLES_MAESTRO as readonly string[]).includes(campo);
  const [editando, setEditando] = useState(enfocar && esEditable);
  const dato = datoBancario(registro, campo);
  const idInput = `editar-${campo}`;
  return (
    <div
      className={`mt-2 rounded-lg border bg-white p-2.5 ${enfocar ? 'border-marca-500 ring-2 ring-marca-200' : 'border-slate-200'}`}
      data-testid={`campo-maestro-${campo}`}
      data-enfocado={enfocar ? 'si' : undefined}
    >
      <div className="flex items-baseline justify-between gap-2">
        <dt className="text-sm font-medium text-slate-800">{ETIQUETA_CAMPO_MAESTRO[campo]}</dt>
        {esEditable && !editando && (
          <button
            type="button"
            data-testid={`boton-editar-${campo}`}
            onClick={() => {
              setEditando(true);
            }}
            className="rounded-md border border-slate-300 bg-white px-2 py-0.5 text-xs font-medium hover:bg-slate-50"
          >
            Editar
          </button>
        )}
      </div>
      <dd className="mt-0.5 text-sm">
        <span className={dato.estado === 'VALIDO' ? 'text-slate-900' : 'text-slate-700'}>
          {valorDato(dato)}
        </span>
        {dato.estado === 'INVALIDO' && (
          <span className="text-red-700">
            {' '}
            · dato inválido ({ETIQUETA_MOTIVO_CAMPO_BANCARIO[dato.motivo]})
          </span>
        )}
        {esEditable && <span className="text-slate-500"> · editable</span>}
        {!esEditable && <span className="text-slate-500"> · solo referencia</span>}
      </dd>
      {esEditable && editando && (
        <form
          className="mt-2 rounded-lg bg-slate-50 p-2"
          onSubmit={(event) => {
            event.preventDefault();
            const entrada = event.currentTarget.elements.namedItem(idInput);
            if (entrada instanceof HTMLInputElement) {
              guardar(campo, entrada.value);
              setEditando(false);
            }
          }}
        >
          <label className="text-sm font-medium text-slate-700" htmlFor={idInput}>
            {ETIQUETA_CAMPO_MAESTRO[campo]} — nuevo valor
          </label>
          <input
            id={idInput}
            data-testid={`entrada-${campo}`}
            ref={enfocarAlMontar(enfocar)}
            name={idInput}
            type="text"
            defaultValue={dato.estado === 'VACIO' ? '' : dato.texto}
            autoComplete="off"
            className={CLASE_CAMPO}
          />
          <div className="mt-2 flex flex-wrap gap-2">
            <Boton variante="primario" type="submit" data-testid={`guardar-${campo}`}>
              Guardar
            </Boton>
            <Boton
              data-testid={`cancelar-${campo}`}
              onClick={() => {
                setEditando(false);
              }}
            >
              Cancelar
            </Boton>
          </div>
          <p className="mt-1 text-xs text-slate-600">Vaciar el campo borra el dato.</p>
        </form>
      )}
      {estado !== null && estado.campo === campo && <AvisoCampo estado={estado} campo={campo} />}
    </div>
  );
}

/**
 * Nombre bancario alternativo (F14-C). No es un dato de cuenta: solo una representación
 * provisional del apellido y nombre para el campo R2 (35–54) de Patagonia cuando el nombre
 * de Finnegans supera 20 posiciones. Muestra el original, la longitud normalizada y el
 * estado del alternativo, y advierte que PAT-9 sigue pendiente de homologación.
 */
function CampoNombreBancario({
  registro,
  apellido,
  nombre,
  guardar,
  estado,
  enfocar,
}: {
  readonly registro: MasterRecord;
  readonly apellido: string;
  readonly nombre: string;
  readonly guardar: Props['guardar'];
  readonly estado: EstadoEdicion | null;
  readonly enfocar: boolean;
}) {
  const [editando, setEditando] = useState(enfocar);
  const analisis = analizarNombreOriginalPatagonia(apellido, nombre);
  const evaluacion = evaluarNombreBancarioPatagonia(registro.patNombreBancario);
  const idInput = 'editar-PAT_NOMBRE_BANCARIO';
  const nombreOriginal = `${apellido} ${nombre}`.trim();
  const nombreTxt = nombreBancarioPatagoniaDesdeFinnegans(apellido, nombre);

  const motivoOriginal =
    analisis.error === null
      ? 'El nombre de Finnegans entra en las 20 posiciones; no requiere alternativa.'
      : analisis.error === 'NOMBRE_LONGITUD_EXCEDIDA'
        ? `Supera las ${String(MAX_LONGITUD_NOMBRE_BANCARIO_PATAGONIA)} posiciones: el TXT técnico usa la abreviación automática «${nombreTxt ?? ''}» (D-108, pendiente de homologación). El nombre alternativo no se usa en el TXT.`
        : analisis.error === 'NOMBRE_CARACTER_NO_RESPALDADO'
          ? 'El nombre de Finnegans tiene caracteres no admitidos. Corregilo en Finnegans: un nombre alternativo no reemplaza esa corrección.'
          : analisis.error === 'NOMBRE_VACIO'
            ? 'El nombre de Finnegans está vacío. Corregilo en Finnegans: un nombre alternativo no reemplaza esa corrección.'
            : 'No se pudo evaluar el nombre original con la regla vigente.';

  const motivoAlternativo =
    evaluacion.estado === 'VACIO'
      ? 'Sin nombre alternativo cargado.'
      : evaluacion.estado === 'VALIDO'
        ? `Válido como dato del maestro, pero no se usa en el TXT (D-108): el TXT usa el apellido y nombre de Finnegans.`
        : evaluacion.error === 'NOMBRE_LONGITUD_EXCEDIDA'
          ? `No válido: supera las ${String(MAX_LONGITUD_NOMBRE_BANCARIO_PATAGONIA)} posiciones después de normalizar. No se trunca.`
          : evaluacion.error === 'NOMBRE_VACIO'
            ? 'No válido: quedó vacío después de quitar espacios.'
            : 'No válido: contiene caracteres fuera de A–Z y espacio después de quitar tildes/diéresis y convertir Ñ→N.';

  return (
    <div
      className={`mt-2 rounded-lg border bg-white p-2.5 ${enfocar ? 'border-marca-500 ring-2 ring-marca-200' : 'border-slate-200'}`}
      data-testid="campo-maestro-PAT_NOMBRE_BANCARIO"
      data-enfocado={enfocar ? 'si' : undefined}
    >
      <div className="flex items-baseline justify-between gap-2">
        <dt className="text-sm font-medium text-slate-800">{ETIQUETA_NOMBRE_BANCARIO_PATAGONIA}</dt>
        {!editando && (
          <button
            type="button"
            data-testid="boton-editar-PAT_NOMBRE_BANCARIO"
            onClick={() => {
              setEditando(true);
            }}
            className="rounded-md border border-slate-300 bg-white px-2 py-0.5 text-xs font-medium hover:bg-slate-50"
          >
            Editar
          </button>
        )}
      </div>
      <dd className="mt-1 space-y-1 text-sm">
        <p>
          <span className="text-slate-600">Nombre en Finnegans:</span>{' '}
          <span className="text-slate-900">
            {nombreOriginal === '' ? '(vacío)' : nombreOriginal}
          </span>
        </p>
        <p data-testid="nombre-original-longitud">
          <span className="text-slate-600">Normalizado:</span>{' '}
          <span className="text-slate-900">
            {analisis.normalizado === '' ? '(vacío)' : analisis.normalizado}
          </span>{' '}
          <span className="text-slate-600">
            · {String(analisis.longitud)} / {String(MAX_LONGITUD_NOMBRE_BANCARIO_PATAGONIA)}{' '}
            posiciones
          </span>
        </p>
        <p className="text-xs text-slate-600">{motivoOriginal}</p>
        <p data-testid="nombre-alternativo-estado">
          <span className="text-slate-600">Alternativo:</span>{' '}
          <span className={evaluacion.estado === 'INVALIDO' ? 'text-red-700' : 'text-slate-900'}>
            {registro.patNombreBancario === '' ? '(vacío)' : registro.patNombreBancario}
          </span>{' '}
          <span className="text-slate-600">· {motivoAlternativo}</span>
        </p>
        {evaluacion.estado === 'VALIDO' && (
          <p className="text-xs text-slate-600" data-testid="nombre-alternativo-normalizado">
            Normalizado: «{evaluacion.normalizado}» (no se escribe en el TXT).
          </p>
        )}
        <p className="rounded-md bg-amber-50 px-2 py-1.5 text-xs text-amber-900">
          PAT-9/P-14 sigue pendiente de homologación bancaria. El TXT técnico usa el apellido y
          nombre de Finnegans, abreviado automáticamente si supera 20 posiciones (D-108); el nombre
          alternativo del maestro no lo reemplaza.
        </p>
      </dd>
      {editando && (
        <form
          className="mt-2 rounded-lg bg-slate-50 p-2"
          onSubmit={(event) => {
            event.preventDefault();
            const entrada = event.currentTarget.elements.namedItem(idInput);
            if (entrada instanceof HTMLInputElement) {
              guardar('PAT_NOMBRE_BANCARIO', entrada.value);
              setEditando(false);
            }
          }}
        >
          <label className="text-sm font-medium text-slate-700" htmlFor={idInput}>
            {ETIQUETA_NOMBRE_BANCARIO_PATAGONIA} — nuevo valor
          </label>
          <input
            id={idInput}
            data-testid="entrada-PAT_NOMBRE_BANCARIO"
            ref={enfocarAlMontar(enfocar)}
            name={idInput}
            type="text"
            defaultValue={registro.patNombreBancario}
            autoComplete="off"
            className={CLASE_CAMPO}
          />
          <p className="mt-1 text-xs text-slate-600">
            Se normaliza a mayúsculas, sin tildes/diéresis y con Ñ→N. Solo A–Z y espacio, hasta{' '}
            {String(MAX_LONGITUD_NOMBRE_BANCARIO_PATAGONIA)} posiciones. No se trunca. Vaciar el
            campo borra el dato.
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            <Boton variante="primario" type="submit" data-testid="guardar-PAT_NOMBRE_BANCARIO">
              Guardar
            </Boton>
            <Boton
              data-testid="cancelar-PAT_NOMBRE_BANCARIO"
              onClick={() => {
                setEditando(false);
              }}
            >
              Cancelar
            </Boton>
          </div>
        </form>
      )}
      {estado !== null && estado.campo === 'PAT_NOMBRE_BANCARIO' && (
        <AvisoCampo estado={estado} campo="PAT_NOMBRE_BANCARIO" />
      )}
    </div>
  );
}

export function EditorMaestro({
  registro,
  apellido,
  nombre,
  guardar,
  estado,
  enfoque = null,
}: Props) {
  const patagonia: readonly CampoBancario[] = CAMPOS_BANCARIOS.filter((campo) => campo !== 'CBU');
  return (
    <section
      className="mt-4 rounded-xl border border-slate-300 bg-white p-4 shadow-sm"
      aria-labelledby="maestro-titulo"
      data-testid="datos-maestro"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h3 id="maestro-titulo" className="text-lg font-semibold text-marca-950">
          Datos del maestro de este empleado
        </h3>
        <Insignia tono="info">Edición de esta sesión</Insignia>
      </div>
      <p className="mt-1 text-sm text-slate-600">
        Cambios de banco y datos de cuenta. También podés vaciar un dato; la conciliación muestra
        después si a algún banco le falta algo.
      </p>
      <dl className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3" data-testid="referencia-identidad">
        <Referencia etiqueta="CUIL" valor={registro.cuilTexto} testid="referencia-cuil" />
        <Referencia
          etiqueta="Legajo"
          valor={registro.legajo ?? '(ilegible)'}
          testid="referencia-legajo"
        />
        <Referencia
          etiqueta="Nombre de referencia"
          valor={registro.apellidoNombreRef}
          testid="referencia-nombre"
        />
      </dl>
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <div
          className="rounded-lg border border-slate-200 bg-slate-50 p-3"
          data-testid="maestro-bna"
        >
          <h4 className="font-semibold text-marca-950">Banco Nación</h4>
          <dl>
            <CampoEditable
              registro={registro}
              campo="CBU"
              guardar={guardar}
              estado={estado}
              enfocar={enfoque === 'CBU'}
            />
          </dl>
        </div>
        <div
          className="rounded-lg border border-slate-200 bg-slate-50 p-3"
          data-testid="maestro-patagonia"
        >
          <h4 className="font-semibold text-marca-950">Banco Patagonia</h4>
          <dl>
            {patagonia.map((campo) => (
              <CampoEditable
                key={campo}
                registro={registro}
                campo={campo}
                guardar={guardar}
                estado={estado}
                enfocar={enfoque === campo}
              />
            ))}
            <CampoNombreBancario
              registro={registro}
              apellido={apellido}
              nombre={nombre}
              guardar={guardar}
              estado={estado}
              enfocar={enfoque === 'PAT_NOMBRE_BANCARIO'}
            />
          </dl>
        </div>
      </div>
    </section>
  );
}
