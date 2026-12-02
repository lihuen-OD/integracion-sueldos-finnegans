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
import { Insignia, Mensaje, Metrica, Tarjeta, type Tono } from './componentes';
import { TablaNombresPatagonia } from './TablaNombresPatagonia';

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
    'Los datos están completos, pero faltan decisiones de empresa (por ejemplo, el tipo de liquidación del R2).',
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
          detalle="Filas cuyo nombre se escribe en el TXT"
          tono={vista.metricas.completos === vista.metricas.asignados ? 'exito' : 'atencion'}
        />
        <Metrica
          etiqueta="Abreviados"
          valor={
            <span data-testid="vista-metrica-abreviados">{String(vista.metricas.abreviados)}</span>
          }
          detalle="Nombre abreviado automáticamente (pendiente de homologación)"
          tono={vista.metricas.abreviados === 0 ? 'neutral' : 'atencion'}
        />
        <Metrica
          etiqueta="Pendientes"
          valor={String(vista.metricas.pendientes)}
          detalle="Filas sin representación"
          tono={vista.metricas.pendientes === 0 ? 'exito' : 'peligro'}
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
          detalle="Pagos cuyo nombre se escribe en el TXT"
        />
        <Metrica
          etiqueta="Importe con nombre abreviado"
          valor={etiquetaImporte(vista.metricas.importeAbreviado)}
          detalle="Incluido en el importe representado"
          tono={vista.metricas.importeAbreviado === 0n ? 'neutral' : 'atencion'}
        />
        <Metrica
          etiqueta="Importe pendiente"
          valor={etiquetaImporte(vista.metricas.importePendiente)}
          detalle="Diferencia sin representación"
          tono={vista.metricas.importePendiente === 0n ? 'exito' : 'atencion'}
        />
      </div>

      <TablaNombresPatagonia nombres={vista.nombres} testid="vista-nombres-patagonia" />

      {vista.nombresAlternativosNoUsados > 0 && (
        <p className="mt-2 text-xs text-slate-600" data-testid="vista-alternativos-no-usados">
          {`${String(vista.nombresAlternativosNoUsados)} empleado(s) tienen cargado un nombre bancario alternativo en el maestro: ese dato no se usa en el TXT (el TXT usa el apellido y nombre de Finnegans, abreviado si hace falta).`}
        </p>
      )}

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
