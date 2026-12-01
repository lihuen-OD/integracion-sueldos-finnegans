// F15-H3 (D-106): captura de los cuatro parámetros de envío de Banco Nación GT200 para la
// generación técnica. Solo interfaz: delega la evaluación en `evaluarParametrosTecnicosBna`,
// que reutiliza los validadores bancarios vigentes (los mismos del mapeo BNA). No propone
// valores, no transforma texto (BNA-8) y no valida día hábil (BNA-7). Los valores viven solo en
// la sesión (D-065). Completarlos no habilita producción ni declara el envío listo.
import type { ParametrosTecnicosBna } from './orquestacion';
import {
  evaluarParametrosTecnicosBna,
  mensajeParametroTecnicoBna,
  type ClaveParametroTecnicoBna,
} from './orquestacion';
import { CLASE_CAMPO, Mensaje, Tarjeta } from './componentes';

interface Props {
  readonly valor: ParametrosTecnicosBna;
  readonly cambiar: (siguientes: ParametrosTecnicosBna) => void;
}

interface Campo {
  readonly clave: ClaveParametroTecnicoBna;
  readonly etiqueta: string;
  readonly ayuda: string;
  readonly numerico: boolean;
}

// Etiquetas distintas de las de Patagonia (p. ej. «Número de envío»), para que cada campo se
// identifique sin ambigüedad.
const CAMPOS: readonly Campo[] = [
  {
    clave: 'fechaCompensacion',
    etiqueta: 'Fecha de compensación (Nación)',
    ayuda:
      'Fecha de compensación del envío, en formato AAAAMMDD. El documento del banco indica el día hábil anterior a la acreditación: la app solo controla que la fecha exista en el calendario; el día hábil no se verifica (BNA-7 pendiente).',
    numerico: true,
  },
  {
    clave: 'numeroEnvio',
    etiqueta: 'Nº de envío del día (Nación)',
    ayuda:
      'Identifica el envío dentro del día: según el documento del banco, 1 para el primer envío, 2 para el segundo. Solo dígitos (hasta 6). Sin valor predeterminado.',
    numerico: true,
  },
  {
    clave: 'infoCriterioEmpresa',
    etiqueta: 'Información criterio empresa (Nación)',
    ayuda:
      'Texto libre de la empresa en la cabecera del archivo: hasta 20 caracteres A–Z, 0–9 y espacios. Puede quedar vacío; si el banco lo acepta vacío sigue pendiente (BNA-11). No se incluye en el manifiesto.',
    numerico: false,
  },
  {
    clave: 'referenciaUnivoca',
    etiqueta: 'Referencia unívoca (Nación)',
    ayuda:
      'Referencia a criterio de la empresa que acompaña cada pago: hasta 15 caracteres A–Z, 0–9 y espacios. Puede quedar vacía. No se incluye en el manifiesto.',
    numerico: false,
  },
];

const ETIQUETA_CLAVE: Readonly<Record<ClaveParametroTecnicoBna, string>> = {
  fechaCompensacion: 'fecha de compensación',
  numeroEnvio: 'número de envío',
  infoCriterioEmpresa: 'información criterio empresa',
  referenciaUnivoca: 'referencia unívoca',
};

export function PanelParametrosTecnicosBna({ valor, cambiar }: Props) {
  const evaluacion = evaluarParametrosTecnicosBna(valor);
  const sinCompletar = [...evaluacion.faltantes, ...evaluacion.invalidos];

  function cambiarCampo(clave: ClaveParametroTecnicoBna, texto: string) {
    cambiar({ ...valor, [clave]: texto });
  }

  return (
    <Tarjeta
      titulo="Banco Nación · parámetros del envío (GT200)"
      descripcion="Se completan una vez por envío. Los separadores de línea (BNA-9) no se capturan acá."
      testid="panel-parametros-tecnicos-bna"
    >
      <Mensaje tono="info" rol="status" testid="parametros-bna-sesion">
        <p>
          Estos campos se conservan solo en esta sesión: no se guardan ni se envían a ningún lado.
          Completarlos <strong>no</strong> habilita ningún pago ni significa que el envío esté
          listo; la generación productiva de Banco Nación sigue bloqueada hasta la homologación
          bancaria.
        </p>
      </Mensaje>

      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        {CAMPOS.map((campo) => {
          const evaluacionCampo = evaluacion.campos[campo.clave];
          const id = `param-bna-${campo.clave}`;
          return (
            <div key={campo.clave}>
              <label htmlFor={id} className="text-sm font-medium text-slate-700">
                {campo.etiqueta}
              </label>
              <input
                id={id}
                type="text"
                inputMode={campo.numerico ? 'numeric' : 'text'}
                autoComplete="off"
                className={CLASE_CAMPO}
                value={valor[campo.clave]}
                onChange={(event) => {
                  cambiarCampo(campo.clave, event.target.value);
                }}
                data-testid={id}
                aria-describedby={`${id}-ayuda`}
              />
              <p id={`${id}-ayuda`} className="mt-1 text-xs text-slate-600">
                {campo.ayuda}
              </p>
              <p
                className={`mt-1 text-xs ${
                  evaluacionCampo.estado === 'VALIDO'
                    ? 'text-emerald-800'
                    : evaluacionCampo.estado === 'FALTANTE'
                      ? 'text-amber-800'
                      : 'text-red-800'
                }`}
                data-testid={`${id}-mensaje`}
              >
                {mensajeParametroTecnicoBna(evaluacionCampo)}
              </p>
            </div>
          );
        })}
      </div>

      <Mensaje
        tono={evaluacion.completos ? 'atencion' : 'info'}
        rol="status"
        testid="parametros-bna-resumen"
        className="mt-4"
      >
        {evaluacion.completos ? (
          <p>
            Los cuatro campos superan las validaciones de formato vigentes. Esto no significa que el
            envío esté listo: BNA-7, BNA-9 y BNA-11 siguen pendientes de homologación y la
            generación productiva permanece bloqueada.
          </p>
        ) : (
          <p>
            {`Todavía faltan o son inválidos: ${sinCompletar
              .map((clave) => ETIQUETA_CLAVE[clave])
              .join(', ')}. La validación y los resultados se pueden consultar igual.`}
          </p>
        )}
      </Mensaje>
    </Tarjeta>
  );
}
