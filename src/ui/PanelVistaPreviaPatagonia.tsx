// F14-A/F14-D.2: panel de solo lectura de la vista previa técnica Patagonia B.2.
// No calcula reglas: recibe la vista ya derivada por `vistaPreviaPatagonia` y pinta
// métricas agregadas, incidencias por SourceRef, campos a corregir y la separación entre
// datos, decisiones de empresa, requisitos de homologación, parámetros de envío evaluados
// (F14-D.2: FALTANTE / INVALIDO / VALIDO_TECNICO, con su homologación aparte) y lo que
// sigue sin evaluar (siempre PAT-14). Nunca ofrece descarga ni muestra valores de cuentas,
// documentos o importes individuales.
import type { SourceRef } from '../domain/incidencias';
import type {
  CampoACorregirPatagonia,
  DecisionPendientePatagonia,
  EstadoParametroEnvioVistaPreviaPatagonia,
  EstadoVistaPreviaPatagonia,
  EvaluacionParametrosEnvioVistaPreviaPatagonia,
  SimulacionFormatoFisicoPatagonia,
  ParametroEnvioNoEvaluadoPatagonia,
  ProblemaDatoPatagonia,
  RequisitoHomologacionPatagonia,
  VistaPreviaPatagonia,
} from '../run/vistaPreviaPatagonia';
import { ETIQUETA_CAMPO_MAESTRO, etiquetaImporte } from './etiquetas';
import type { MotivoPropuestaNombrePatagonia } from '../run/propuestaNombrePatagonia';
import { Insignia, Mensaje, Metrica, Tarjeta, type Tono } from './componentes';

const ESTADO: Readonly<Record<EstadoVistaPreviaPatagonia, { texto: string; tono: Tono }>> = {
  SIN_CONCILIACION: { texto: 'Sin validación vigente', tono: 'neutral' },
  CONCILIACION_NO_CERRADA: { texto: 'Conciliación no cerrada', tono: 'atencion' },
  SIN_PAGOS_PATAGONIA: { texto: 'Sin filas Patagonia', tono: 'neutral' },
  REQUIERE_CORRECCIONES: { texto: 'Requiere correcciones', tono: 'peligro' },
  REQUIERE_DECISIONES: { texto: 'Requiere decisiones', tono: 'atencion' },
  CONFIGURACION_EMPRESA_PENDIENTE: { texto: 'Falta configuración de empresa', tono: 'atencion' },
  DATOS_COMPLETOS: { texto: 'Datos completos · no apto para enviar', tono: 'info' },
};

const RESUMEN: Readonly<Record<EstadoVistaPreviaPatagonia, string>> = {
  SIN_CONCILIACION:
    'Todavía no hay una validación vigente. Ejecutá el paso 3 para calcular la vista previa.',
  CONCILIACION_NO_CERRADA:
    'La conciliación global no está cerrada. Resolvé los pendientes del paso 3 antes de mirar Patagonia.',
  SIN_PAGOS_PATAGONIA:
    'La conciliación vigente no tiene filas asignadas a Banco Patagonia; no hay nada que representar.',
  REQUIERE_CORRECCIONES:
    'Hay datos faltantes o inválidos en las filas asignadas. Se listan por fila y por campo, sin exponer valores.',
  REQUIERE_DECISIONES:
    'Los datos están completos, pero faltan decisiones de empresa: tipo de liquidación del R2 o representación de apellidos y nombres que superan las 20 posiciones. La vista previa genera propuestas automáticas de abreviación y simula el campo vacío como alternativas diagnósticas; un nombre alternativo válido se muestra como representación provisional. Ninguna es una regla aprobada.',
  CONFIGURACION_EMPRESA_PENDIENTE:
    'Los datos están completos, pero falta la configuración de empresa v3 que aporta el número de EMPRESA.',
  DATOS_COMPLETOS:
    'Todas las filas asignadas se convierten en pagos representables. Esto no es una aptitud técnica: los parámetros de envío y la homologación siguen pendientes.',
};

const MOTIVO: Readonly<Record<string, string>> = {
  NETO_AUSENTE: 'Neto ausente o no interpretable',
  NETO_NEGATIVO: 'Neto negativo',
  NETO_CERO: 'Neto cero',
  SIN_MAESTRO: 'Sin registro en el maestro',
  INCIDENCIA_PATAGONIA_BLOQUEANTE: 'Incidencia bloqueante de Patagonia',
  INCIDENCIA_PATAGONIA_EN_REVISION: 'Revisión pendiente de Patagonia',
  INCIDENCIA_GLOBAL_BLOQUEANTE: 'Incidencia global bloqueante',
  INCIDENCIA_GLOBAL_EN_REVISION: 'Revisión global pendiente',
  CAMPO_PATAGONIA_FALTANTE: 'Dato de cuenta Patagonia faltante',
  CAMPO_PATAGONIA_INVALIDO: 'Dato de cuenta Patagonia inválido',
  PROVINCIA_INCOMPATIBLE: 'Provincia incompatible con el tipo de documento',
  NOMBRE_PATAGONIA_NO_REPRESENTABLE: 'Apellido y nombre no representable',
  NOMBRE_PATAGONIA_ALTERNATIVO_PROVISIONAL:
    'Apellido y nombre representable solo con alternativa provisional',
  NOMBRE_PATAGONIA_PROPUESTA_PROVISIONAL:
    'Apellido y nombre representable solo con propuesta automática provisional',
  NOMBRE_PATAGONIA_ALTERNATIVO_INVALIDO: 'Nombre alternativo inválido',
  NOMBRE_LONGITUD_EXCEDIDA: 'Apellido y nombre supera las 20 posiciones de Patagonia',
  NOMBRE_CARACTER_NO_RESPALDADO: 'Apellido y nombre con caracteres no admitidos',
  NOMBRE_VACIO: 'Apellido y nombre vacío',
  DECISION_REQUERIDA: 'Decisión técnica PAT-9/P-14 ausente',
  DECISION_INVALIDA: 'Decisión técnica PAT-9/P-14 inválida',
};

function refTexto(ref: SourceRef): string {
  const archivo = ref.archivo === 'FINNEGANS' ? 'Finnegans' : 'Maestro';
  const partes = [archivo];
  if (ref.fila !== undefined) partes.push(`fila ${String(ref.fila)}`);
  if (ref.columna !== undefined) partes.push(`columna ${ref.columna}`);
  return partes.join(' · ');
}

function Refs({ refs }: { readonly refs: readonly SourceRef[] }) {
  if (refs.length === 0) return null;
  return (
    <span className="text-xs text-slate-500">
      {' '}
      ({refs.slice(0, 4).map(refTexto).join('; ')}
      {refs.length > 4 ? `; +${String(refs.length - 4)} más` : ''})
    </span>
  );
}

function ListaProblemas({
  titulo,
  problemas,
  vacio,
  testid,
}: {
  readonly titulo: string;
  readonly problemas: readonly ProblemaDatoPatagonia[];
  readonly vacio: string;
  readonly testid: string;
}) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-3" data-testid={testid}>
      <h4 className="text-sm font-semibold text-marca-950">{titulo}</h4>
      {problemas.length === 0 ? (
        <p className="mt-1 text-sm text-emerald-800">{vacio}</p>
      ) : (
        <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-slate-700">
          {problemas.map((problema, indice) => (
            <li key={`${problema.codigo}-${String(indice)}`}>
              {problema.detalle}
              {problema.campo === undefined ? null : (
                <span className="text-slate-500"> · {ETIQUETA_CAMPO_MAESTRO[problema.campo]}</span>
              )}
              <Refs refs={problema.refs} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function ListaDecisiones({
  decisiones,
}: {
  readonly decisiones: readonly DecisionPendientePatagonia[];
}) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-3" data-testid="vista-decisiones">
      <h4 className="text-sm font-semibold text-marca-950">Decisiones de empresa</h4>
      {decisiones.length === 0 ? (
        <p className="mt-1 text-sm text-emerald-800">Sin decisiones pendientes.</p>
      ) : (
        <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-slate-700">
          {decisiones.map((decision, indice) => (
            <li key={`${decision.codigo}-${String(indice)}`}>
              {decision.detalle}
              <Refs refs={decision.refs} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const MOTIVO_PROPUESTA: Readonly<Record<MotivoPropuestaNombrePatagonia, string>> = {
  APELLIDO_COMPLETO_NOMBRES_PARCIALES: 'Apellido completo y primeros nombres',
  APELLIDO_PARCIAL_NOMBRES_COMPLETOS: 'Todos los nombres y parte del apellido',
  APELLIDO_PARCIAL_NOMBRES_PARCIALES: 'Primer apellido y primer nombre',
};

function PropuestasNombre({
  propuestas,
}: {
  readonly propuestas: VistaPreviaPatagonia['propuestasNombre'];
}) {
  if (propuestas.length === 0) return null;
  return (
    <div
      className="mt-3 rounded-lg border border-sky-300 bg-sky-50 p-3"
      data-testid="vista-propuestas-nombre"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-sm font-semibold text-marca-950">
          Propuestas automáticas de abreviación (provisional)
        </h4>
        <Insignia tono="atencion">No es una regla aprobada</Insignia>
      </div>
      <p className="mt-1 text-sm text-slate-700">
        Se generan con palabras completas para los nombres que superan las 20 posiciones y no tienen
        un nombre bancario manual válido. No se aplican al Excel maestro ni reemplazan el nombre de
        Finnegans, no truncan ni abrevian palabras y no habilitan la generación. La aceptación de
        abreviaciones por Banco Patagonia sigue pendiente (PAT-9/P-14).
      </p>
      <ul className="mt-2 space-y-2">
        {propuestas.map((propuesta, indice) => (
          <li
            key={`${refTexto(propuesta.ref)}-${String(indice)}`}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
            data-testid={`vista-propuesta-${String(indice)}`}
          >
            <p className="text-xs text-slate-500">
              {refTexto(propuesta.ref)} · {MOTIVO_PROPUESTA[propuesta.motivo]}
            </p>
            <p className="mt-1">
              <span className="text-slate-500">Finnegans: </span>
              <span
                className="font-mono"
                data-testid={`vista-propuesta-original-${String(indice)}`}
              >
                {propuesta.original}
              </span>
            </p>
            <p>
              <span className="text-slate-500">Normalizado: </span>
              <span className="font-mono">
                {propuesta.normalizado} ({String(propuesta.normalizado.length)} / 20)
              </span>
            </p>
            <p>
              <span className="text-slate-500">Propuesta: </span>
              <span
                className="font-mono font-semibold"
                data-testid={`vista-propuesta-valor-${String(indice)}`}
              >
                {propuesta.propuesta} ({String(propuesta.propuesta.length)} / 20)
              </span>
            </p>
            <p
              className="mt-1 text-xs text-slate-600"
              data-testid={`vista-propuesta-motivo-${String(indice)}`}
            >
              {propuesta.detalle}
            </p>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-xs text-slate-600">
        Estas filas cuentan como provisionales. La propuesta es una simulación interna: si el banco
        no acepta abreviaciones, la fila sigue pendiente de revisión manual.
      </p>
    </div>
  );
}

function SimulacionNombreVacio({
  simulacion,
}: {
  readonly simulacion: VistaPreviaPatagonia['simulacionNombreVacio'];
}) {
  return (
    <div
      className="mt-3 rounded-lg border border-amber-300 bg-amber-50 p-3"
      data-testid="vista-simulacion-nombre-vacio"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-sm font-semibold text-marca-950">
          Simulación: «Apellido y Nombre» vacío (hipótesis)
        </h4>
        <Insignia tono="atencion">No es una regla productiva</Insignia>
      </div>
      <p className="mt-1 text-sm text-slate-700">{simulacion.detalle}</p>
      <div className="mt-2 grid gap-2 sm:grid-cols-3">
        <Metrica
          etiqueta="Filas simuladas"
          valor={<span data-testid="vista-simulacion-filas">{String(simulacion.filas)}</span>}
          detalle="Nombre de más de 20 sin alternativa válida"
          tono={simulacion.filas === 0 ? 'neutral' : 'atencion'}
        />
        <Metrica
          etiqueta="Importe simulado"
          valor={etiquetaImporte(simulacion.importe)}
          detalle="Sigue contando como pendiente"
        />
        <div className="rounded-lg border border-slate-200 bg-white px-3 py-2.5">
          <p className="text-xs font-medium tracking-wide text-slate-500 uppercase">
            Contenido simulado en R2 35–54
          </p>
          <code
            className="mt-1 block overflow-hidden rounded bg-slate-300 px-1 py-1 text-xs whitespace-pre"
            data-testid="vista-simulacion-campo"
          >
            {simulacion.campoVacio}
          </code>
          <p className="mt-0.5 text-xs text-slate-500">
            {String(simulacion.campoVacio.length)} espacios en blanco; el resto del registro no
            cambia.
          </p>
        </div>
      </div>
      <p className="mt-2 text-xs text-slate-600" data-testid="vista-simulacion-evidencia">
        {simulacion.evidencia}
      </p>
      <p className="mt-1 text-xs text-slate-600">
        Las filas simuladas siguen contando como pendientes y su decisión sigue abierta: la
        simulación no cambia el estado, no reemplaza la decisión de empresa y no habilita la
        generación ni la descarga.
      </p>
    </div>
  );
}

function ListaRequisitos({
  requisitos,
}: {
  readonly requisitos: readonly RequisitoHomologacionPatagonia[];
}) {
  return (
    <div
      className="rounded-lg border border-slate-200 bg-white p-3"
      data-testid="vista-homologacion"
    >
      <h4 className="text-sm font-semibold text-marca-950">
        Requisitos de homologación y pendientes bancarios
      </h4>
      <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-slate-700">
        {requisitos.map((requisito) => (
          <li key={requisito.codigo}>
            <code className="rounded bg-slate-100 px-1 py-0.5 text-xs">{requisito.codigo}</code>{' '}
            {requisito.detalle}
          </li>
        ))}
      </ul>
    </div>
  );
}

function ListaParametros({
  parametros,
}: {
  readonly parametros: readonly ParametroEnvioNoEvaluadoPatagonia[];
}) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-3" data-testid="vista-parametros">
      <h4 className="text-sm font-semibold text-marca-950">Parámetros de envío no evaluados</h4>
      <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-slate-700">
        {parametros.map((parametro) => (
          <li key={parametro.codigo}>
            <code className="rounded bg-slate-100 px-1 py-0.5 text-xs">{parametro.codigo}</code>{' '}
            {parametro.detalle}
          </li>
        ))}
      </ul>
    </div>
  );
}

const ESTADO_PARAMETRO: Readonly<
  Record<EstadoParametroEnvioVistaPreviaPatagonia, { texto: string; tono: Tono }>
> = {
  FALTANTE: { texto: 'Faltante', tono: 'atencion' },
  INVALIDO: { texto: 'Inválido', tono: 'peligro' },
  VALIDO_TECNICO: { texto: 'Válido técnico', tono: 'exito' },
};

function ListaParametrosEvaluados({
  evaluacion,
}: {
  readonly evaluacion: EvaluacionParametrosEnvioVistaPreviaPatagonia;
}) {
  return (
    <div
      className="rounded-lg border border-slate-200 bg-white p-3"
      data-testid="vista-parametros-evaluados"
    >
      <h4 className="text-sm font-semibold text-marca-950">Parámetros de envío (paso 5)</h4>
      <p className="mt-1 text-xs text-slate-600" data-testid="vista-parametros-conteo">
        {`${String(evaluacion.validosTecnicos.length)} válidos técnicos · ${String(
          evaluacion.faltantes.length,
        )} faltantes · ${String(evaluacion.invalidos.length)} inválidos`}
      </p>
      <ul className="mt-2 space-y-2 text-sm text-slate-700">
        {evaluacion.parametros.map((parametro) => (
          <li key={parametro.codigo} data-testid={`vista-parametro-${parametro.codigo}`}>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-medium">{parametro.etiqueta}</span>
              <Insignia tono={ESTADO_PARAMETRO[parametro.estado].tono}>
                <span data-testid={`vista-parametro-${parametro.codigo}-estado`}>
                  {ESTADO_PARAMETRO[parametro.estado].texto}
                </span>
              </Insignia>
            </div>
            <p className="text-xs">{parametro.detalle}</p>
            {parametro.advertencia === null ? null : (
              <p className="text-xs text-slate-600">{parametro.advertencia}</p>
            )}
            {parametro.homologacionPendiente.length === 0 ? null : (
              <p className="text-xs text-slate-600">
                {`Pendiente de homologación: ${parametro.homologacionPendiente.join(', ')}.`}
              </p>
            )}
          </li>
        ))}
      </ul>
      <p className="mt-2 text-xs text-amber-800" data-testid="vista-parametros-alcance">
        {evaluacion.todosValidosTecnicos
          ? 'Los cuatro parámetros cumplen las reglas técnicas implementadas hoy. Eso no significa que el envío esté listo ni que el banco los acepte: la generación productiva sigue bloqueada.'
          : 'Faltan o son inválidos algunos parámetros. Se corrigen en el paso 5 sin perder la validación; la vista previa se puede seguir consultando.'}
      </p>
      <div
        className="mt-3 border-t border-slate-200 pt-2"
        data-testid="vista-parametros-homologacion"
      >
        <h5 className="text-xs font-semibold text-marca-950">
          Pendientes de homologación de los parámetros (no son errores del operador)
        </h5>
        <ul className="mt-1 list-disc space-y-1 pl-5 text-xs text-slate-700">
          {evaluacion.homologacionPendiente.map((requisito) => (
            <li key={requisito.codigo}>
              <code className="rounded bg-slate-100 px-1 py-0.5">{requisito.codigo}</code>{' '}
              {requisito.detalle}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

const MOTIVO_FORMATO_NO_CALCULABLE: Readonly<
  Record<Extract<SimulacionFormatoFisicoPatagonia, { estado: 'NO_CALCULABLE' }>['motivo'], string>
> = {
  SIN_CONCILIACION: 'No hay una validación vigente.',
  SIN_PAGOS: 'No hay pagos asignados a Banco Patagonia.',
  PAGOS_PENDIENTES:
    'Hay filas asignadas a Patagonia que todavía no se pueden convertir en pago: se calcula cuando estén todas.',
  LOTEO_NO_RESUELTO: 'El loteo técnico no se puede resolver con los pagos actuales.',
};

const FORMATO_NUMERO = new Intl.NumberFormat('es-AR');

function FormatoFisico({ simulacion }: { readonly simulacion: SimulacionFormatoFisicoPatagonia }) {
  const separador =
    simulacion.hipotesis.separador === 'CRLF' ? 'CRLF (retorno de carro + salto de línea)' : 'LF';
  return (
    <div className="mt-3 grid gap-3 lg:grid-cols-2" data-testid="vista-formato-fisico">
      <div
        className="rounded-lg border border-slate-200 bg-white p-3"
        data-testid="vista-formato-estructura"
      >
        <h4 className="text-sm font-semibold text-marca-950">
          Estructura técnica del TXT · simulación
        </h4>
        <p className="mt-1 text-xs text-slate-600">
          Cálculo hipotético a partir de los pagos y lotes vigentes. No se generan bytes ni
          archivos.
        </p>
        <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm text-slate-700">
          <dt className="font-medium">Codificación</dt>
          <dd data-testid="vista-formato-encoding">ASCII sin BOM</dd>
          <dt className="font-medium">Longitud</dt>
          <dd data-testid="vista-formato-longitud">
            {`${String(simulacion.longitudRegistro)} posiciones por registro`}
          </dd>
          <dt className="font-medium">Separador propuesto</dt>
          <dd data-testid="vista-formato-separador">{separador}</dd>
          <dt className="font-medium">Separador final propuesto</dt>
          <dd data-testid="vista-formato-final">
            {simulacion.hipotesis.separadorFinal
              ? `${simulacion.hipotesis.separador} después del último registro`
              : 'Sin separador después del último registro'}
          </dd>
          {simulacion.estado === 'CALCULADO' ? (
            <>
              <dt className="font-medium">Registros</dt>
              <dd data-testid="vista-formato-registros">
                {`R0: ${String(simulacion.registros.r0)} · R1: ${FORMATO_NUMERO.format(
                  simulacion.registros.r1,
                )} · R2: ${FORMATO_NUMERO.format(simulacion.registros.r2)} · Total: ${FORMATO_NUMERO.format(
                  simulacion.registros.total,
                )}`}
              </dd>
              <dt className="font-medium">Tamaño hipotético</dt>
              <dd data-testid="vista-formato-bytes">
                {`${FORMATO_NUMERO.format(simulacion.bytesHipoteticos)} bytes`}
              </dd>
            </>
          ) : (
            <>
              <dt className="font-medium">Registros y tamaño</dt>
              <dd data-testid="vista-formato-no-calculable">
                {`No calculable. ${MOTIVO_FORMATO_NO_CALCULABLE[simulacion.motivo]}`}
              </dd>
            </>
          )}
        </dl>
      </div>
      <div
        className="rounded-lg border border-amber-200 bg-amber-50 p-3"
        data-testid="vista-formato-homologacion"
      >
        <h4 className="text-sm font-semibold text-marca-950">
          Homologación bancaria · PAT-14 pendiente
        </h4>
        <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-slate-700">
          <li>Los 200 caracteres por registro están confirmados por el diseño del banco.</li>
          <li>
            ASCII sin BOM se infiere del modelo TXT recibido y de las restricciones de caracteres;
            el banco no nombró un encoding.
          </li>
          <li>
            CRLF entre registros y CRLF final coinciden con el modelo TXT recibido, pero Banco
            Patagonia no confirmó por escrito el encoding, los separadores ni el salto final.
          </li>
          <li>
            Esta simulación no declara el archivo apto para pagos reales ni habilita su generación o
            descarga.
          </li>
        </ul>
      </div>
    </div>
  );
}

function ListaCampos({ campos }: { readonly campos: readonly CampoACorregirPatagonia[] }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-3" data-testid="vista-campos">
      <h4 className="text-sm font-semibold text-marca-950">Campos a corregir</h4>
      {campos.length === 0 ? (
        <p className="mt-1 text-sm text-emerald-800">Sin campos a corregir.</p>
      ) : (
        <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-slate-700">
          {campos.map((campo) => (
            <li key={campo.campo}>
              {ETIQUETA_CAMPO_MAESTRO[campo.campo]} ·{' '}
              {campo.motivo === 'FALTANTE' ? 'faltante' : 'inválido'}
              <Refs refs={campo.refs} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function PanelVistaPreviaPatagonia({
  vista,
}: {
  readonly vista: VistaPreviaPatagonia | null;
}) {
  if (vista === null) {
    return (
      <Tarjeta
        titulo="Banco Patagonia · vista previa técnica (B.2)"
        acciones={<Insignia tono="neutral">Sin validación vigente</Insignia>}
        testid="vista-previa-patagonia"
      >
        <p className="text-sm text-slate-600">
          La vista previa se calcula sobre la validación vigente. Todavía no hay resultados para
          mostrar.
        </p>
      </Tarjeta>
    );
  }

  const estado = ESTADO[vista.estado];
  return (
    <Tarjeta
      titulo="Banco Patagonia · vista previa técnica (B.2)"
      descripcion="Adaptador de solo lectura sobre la conciliación vigente. No genera bytes, no calcula nombre de archivo y no permite descargar."
      acciones={
        <Insignia tono={estado.tono} className="">
          <span data-testid="estado-vista-previa-patagonia">{estado.texto}</span>
        </Insignia>
      }
      testid="vista-previa-patagonia"
    >
      <p className="text-sm text-slate-700">{RESUMEN[vista.estado]}</p>

      <Mensaje tono="atencion" rol="note" className="mt-3" testid="vista-previa-sin-descarga">
        {vista.evaluacionParametrosEnvio === null ? (
          <p>
            Esta vista no declara aptitud técnica: la fecha de presentación, la fecha de
            acreditación, el número de envío, el concepto del R1 y los separadores de PAT-14 no se
            evalúan acá. La homologación bancaria sigue pendiente.
          </p>
        ) : (
          <p>
            Esta vista no declara aptitud técnica ni un archivo apto para pagos: los cuatro
            parámetros del paso 5 se evalúan con las reglas técnicas vigentes, pero el encoding y
            los separadores de PAT-14 no se evalúan y la homologación bancaria sigue pendiente.
          </p>
        )}
      </Mensaje>

      <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <Metrica
          etiqueta="Asignados"
          valor={String(vista.metricas.asignados)}
          detalle="Filas de Patagonia en la conciliación"
        />
        <Metrica
          etiqueta="Completos"
          valor={String(vista.metricas.completos)}
          detalle="Filas con nombre original representable"
          tono={vista.metricas.completos === vista.metricas.asignados ? 'exito' : 'atencion'}
        />
        <Metrica
          etiqueta="Provisionales"
          valor={String(vista.metricas.provisionales)}
          detalle="Solo con nombre alternativo (PAT-9 pendiente)"
          tono={vista.metricas.provisionales === 0 ? 'neutral' : 'atencion'}
        />
        <Metrica
          etiqueta="Propuestas"
          valor={
            <span data-testid="vista-metrica-propuestas">{String(vista.metricas.propuestas)}</span>
          }
          detalle="Abreviación automática provisional (sin homologar)"
          tono={vista.metricas.propuestas === 0 ? 'neutral' : 'atencion'}
        />
        <Metrica
          etiqueta="Pendientes"
          valor={String(vista.metricas.pendientes)}
          detalle="Filas sin representación"
          tono={
            vista.metricas.pendientes === 0
              ? vista.metricas.provisionales === 0 && vista.metricas.propuestas === 0
                ? 'exito'
                : 'atencion'
              : 'peligro'
          }
        />
        <Metrica
          etiqueta="Importe total"
          valor={etiquetaImporte(vista.metricas.importeTotal)}
          detalle="Total asignado a Patagonia"
        />
        <Metrica
          etiqueta="Importe asignado"
          valor={etiquetaImporte(vista.metricas.importeAsignado)}
          detalle="Según la cobertura"
        />
        <Metrica
          etiqueta="Importe representado"
          valor={etiquetaImporte(vista.metricas.importeRepresentado)}
          detalle="Pagos con nombre original representable"
        />
        <Metrica
          etiqueta="Importe provisional"
          valor={etiquetaImporte(vista.metricas.importeProvisional)}
          detalle="Solo con nombre alternativo"
          tono={vista.metricas.importeProvisional === 0n ? 'neutral' : 'atencion'}
        />
        <Metrica
          etiqueta="Importe propuesto"
          valor={etiquetaImporte(vista.metricas.importePropuesta)}
          detalle="Solo con abreviación automática"
          tono={vista.metricas.importePropuesta === 0n ? 'neutral' : 'atencion'}
        />
        <Metrica
          etiqueta="Importe pendiente"
          valor={etiquetaImporte(vista.metricas.importePendiente)}
          detalle="Diferencia sin representación"
          tono={
            vista.metricas.importePendiente === 0n &&
            vista.metricas.importeProvisional === 0n &&
            vista.metricas.importePropuesta === 0n
              ? 'exito'
              : 'atencion'
          }
        />
      </div>

      <PropuestasNombre propuestas={vista.propuestasNombre} />

      <SimulacionNombreVacio simulacion={vista.simulacionNombreVacio} />

      <div className="mt-4 grid gap-3 lg:grid-cols-2">
        <ListaProblemas
          titulo="Datos faltantes"
          problemas={vista.problemas.datosFaltantes}
          vacio="Sin datos faltantes."
          testid="vista-datos-faltantes"
        />
        <ListaProblemas
          titulo="Datos inválidos"
          problemas={vista.problemas.datosInvalidos}
          vacio="Sin datos inválidos."
          testid="vista-datos-invalidos"
        />
        <ListaDecisiones decisiones={vista.problemas.decisionesDeEmpresa} />
        <ListaCampos campos={vista.camposACorregir} />
      </div>

      <div className="mt-3 grid gap-3 lg:grid-cols-2">
        <ListaRequisitos requisitos={vista.pendientesBancarios} />
        <ListaParametros parametros={vista.problemas.parametrosEnvioNoEvaluados} />
        {vista.evaluacionParametrosEnvio === null ? null : (
          <ListaParametrosEvaluados evaluacion={vista.evaluacionParametrosEnvio} />
        )}
      </div>

      <FormatoFisico simulacion={vista.formatoFisico} />

      <div
        className="mt-3 rounded-lg border border-slate-200 bg-white p-3"
        data-testid="vista-incidencias"
      >
        <h4 className="text-sm font-semibold text-marca-950">Incidencias por fila</h4>
        {vista.incidencias.length === 0 ? (
          <p className="mt-1 text-sm text-emerald-800">Sin incidencias en filas asignadas.</p>
        ) : (
          <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-slate-700">
            {vista.incidencias.map((incidencia, indice) => (
              <li key={`${refTexto(incidencia.ref)}-${String(indice)}`}>
                {refTexto(incidencia.ref)} ·{' '}
                {MOTIVO[incidencia.codigo] ?? MOTIVO[incidencia.motivo] ?? incidencia.motivo}
                {incidencia.campo === undefined ? null : (
                  <span className="text-slate-500">
                    {' '}
                    · {ETIQUETA_CAMPO_MAESTRO[incidencia.campo]}
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </Tarjeta>
  );
}
