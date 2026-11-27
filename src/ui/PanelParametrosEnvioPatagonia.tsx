// F14-D.1: panel de captura de los cuatro parámetros de envío Patagonia B.2 en el paso 5,
// junto a la vista previa. Solo interfaz: delega la evaluación en
// `evaluarParametrosEnvioPatagonia` (que reutiliza los validadores bancarios vigentes) y
// no duplica reglas ni introduce reglas paralelas.
//
// Límites que el panel declara y no transgrede:
// - los valores viven solo en la sesión de la app (D-065): no se guardan ni se envían;
// - no ofrece descarga, generación ni presentación bancaria, y ningún mensaje afirma que
//   el envío esté «listo» por completar los campos (PAT-5, PAT-12 y PAT-14 siguen abiertos);
// - no declara los parámetros evaluados en la vista previa: eso es F14-D.2;
// - la fecha de presentación se propone con hoy en Argentina y se marca como propuesta;
// - la fecha de acreditación y el número de envío no tienen valor predeterminado.
import { useState } from 'react';
import type {
  ClaveParametroEnvioPatagonia,
  ErrorFormatoParametroEnvio,
  EstadoCampoParametroEnvio,
  ParametrosEnvioCapturadosPatagonia,
} from '../run/parametrosEnvioPatagonia';
import {
  evaluarParametrosEnvioPatagonia,
  proponerFechaPresentacionPatagonia,
} from '../run/parametrosEnvioPatagonia';
import { CLASE_CAMPO, Insignia, Mensaje, Tarjeta } from './componentes';

interface Props {
  readonly valor: ParametrosEnvioCapturadosPatagonia;
  readonly cambiar: (siguientes: ParametrosEnvioCapturadosPatagonia) => void;
}

interface Campo {
  readonly clave: ClaveParametroEnvioPatagonia;
  readonly etiqueta: string;
  readonly ayuda: string;
}

const CAMPOS: readonly Campo[] = [
  {
    clave: 'fechaPresentacion',
    etiqueta: 'Fecha de presentación',
    ayuda:
      'R0, posiciones 14–21. Es el día en que se envía el archivo al banco. Formato AAAAMMDD. La fecha de hoy en Argentina se sugiere como propuesta: revisala y cambiala si corresponde; la app no la toma por confirmada.',
  },
  {
    clave: 'fechaAcreditacion',
    etiqueta: 'Fecha de acreditación',
    ayuda:
      'R1, posiciones 35–42. Es el día en que los fondos quedan disponibles para los empleados. Sin valor predeterminado. El banco define los plazos: la app no calcula días hábiles ni aplica acreditaciones no homologadas.',
  },
  {
    clave: 'numeroEnvio',
    etiqueta: 'Número de envío',
    ayuda:
      'R0, posiciones 22–23 y R1, posiciones 43–44 (deben coincidir entre sí). Dos dígitos, rango técnico 01–97, provisional mientras PAT-5 siga pendiente. Debe coincidir con el número registrado en la plataforma bancaria: la app no consulta esa plataforma.',
  },
  {
    clave: 'concepto',
    etiqueta: 'Concepto del R1',
    ayuda:
      'R1, posiciones 7–16, hasta 10 caracteres. Es el concepto de pago del registro 1; NO es el tipo de liquidación (R2) que se configura en el paso 2. PAT-12 sigue abierto por la contradicción sobre los caracteres permitidos.',
  },
];

const ETIQUETA_CLAVE: Readonly<Record<ClaveParametroEnvioPatagonia, string>> = {
  fechaPresentacion: 'fecha de presentación',
  fechaAcreditacion: 'fecha de acreditación',
  numeroEnvio: 'número de envío',
  concepto: 'concepto del R1',
};

const ETIQUETA_ERROR: Readonly<Record<ErrorFormatoParametroEnvio, string>> = {
  FECHA_INVALIDA: 'Formato inválido: se esperan 8 dígitos AAAAMMDD.',
  NUMERO_ENVIO_INVALIDO: 'Formato inválido: se esperan exactamente 2 dígitos.',
  NUMERO_ENVIO_PROHIBIDO:
    'Fuera del rango técnico 01–97: 00 y 99 no se aceptan (PAT-5 pendiente de homologación).',
  TEXTO_VACIO: 'No puede quedar vacío.',
  CARACTER_NO_ASCII:
    'Solo admite caracteres ASCII imprimibles; ñ, acentos y signos quedan fuera mientras PAT-12 siga abierto.',
  LONGITUD_EXCEDIDA: 'Supera las 10 posiciones del concepto (R1).',
};

function mensajeEstado(
  estado: EstadoCampoParametroEnvio,
  error: ErrorFormatoParametroEnvio | null,
): string {
  switch (estado) {
    case 'FALTANTE':
      return 'Falta completar.';
    case 'CALENDARIO_INVALIDO':
      return 'La fecha no existe en el calendario (control interno de la interfaz, no una regla bancaria).';
    case 'FORMATO_INVALIDO':
      return error === null ? 'Formato inválido.' : ETIQUETA_ERROR[error];
    case 'VALIDO':
      return 'Formato válido (no implica aprobación bancaria).';
  }
}

export function PanelParametrosEnvioPatagonia({ valor, cambiar }: Props) {
  const evaluacion = evaluarParametrosEnvioPatagonia(valor);
  const sinCompletar = [...evaluacion.faltantes, ...evaluacion.invalidos];
  // La propuesta se muestra como lo que es: una sugerencia del día, editable y jamás
  // aceptada sola como decisión confirmada del operador.
  const [propuestaFecha] = useState(() => proponerFechaPresentacionPatagonia());

  function cambiarCampo(clave: ClaveParametroEnvioPatagonia, texto: string) {
    cambiar({ ...valor, [clave]: texto });
  }

  return (
    <Tarjeta
      titulo="Banco Patagonia · parámetros del envío (B.2)"
      descripcion="Se completan una vez por envío. Los separadores de PAT-14 no se capturan acá."
      testid="panel-parametros-envio-patagonia"
    >
      <Mensaje tono="info" rol="status" testid="parametros-envio-sesion">
        <p>
          Estos campos se conservan solo en esta sesión: no se guardan ni se envían a ningún lado.
          Completarlos <strong>no</strong> habilita ningún pago ni significa que el envío esté
          listo; la generación productiva de Patagonia sigue bloqueada hasta la homologación
          bancaria.
        </p>
      </Mensaje>

      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        {CAMPOS.map((campo) => {
          const evaluacionCampo = evaluacion.campos[campo.clave];
          const id = `param-envio-${campo.clave}`;
          return (
            <div key={campo.clave}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label htmlFor={id} className="text-sm font-medium text-slate-700">
                  {campo.etiqueta}
                </label>
                {campo.clave === 'fechaPresentacion' ? (
                  <Insignia tono="info">
                    <span data-testid="param-envio-propuesta-fecha">{`Hoy en Argentina: ${propuestaFecha} · propuesta`}</span>
                  </Insignia>
                ) : null}
              </div>
              <input
                id={id}
                type="text"
                inputMode={campo.clave === 'concepto' ? 'text' : 'numeric'}
                autoComplete="off"
                className={CLASE_CAMPO}
                value={valor[campo.clave]}
                onChange={(event) => {
                  cambiarCampo(campo.clave, event.target.value);
                }}
                data-testid={`param-envio-${campo.clave}`}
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
                data-testid={`param-envio-${campo.clave}-mensaje`}
              >
                {mensajeEstado(evaluacionCampo.estado, evaluacionCampo.errorFormato)}
              </p>
            </div>
          );
        })}
      </div>

      <Mensaje
        tono={evaluacion.completos ? 'atencion' : 'info'}
        rol="status"
        testid="parametros-envio-resumen"
        className="mt-4"
      >
        {evaluacion.completos ? (
          <p>
            Los cuatro campos tienen formato válido. Esto no significa que el envío esté listo:
            PAT-5, PAT-12 y PAT-14 siguen pendientes de homologación y la generación productiva
            permanece bloqueada.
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
