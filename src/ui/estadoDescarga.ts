// F16-B — Estado de cada banco en el paso «Descargar». Es una LECTURA de lo que ya calcularon
// la readiness de conciliación, la vista previa Patagonia y los validadores de parámetros:
// no decide aptitud ni habilita nada. «Listo para preparar» solo significa que no hay
// problemas conocidos; la preparación (`generarArchivoTecnico`) vuelve a verificar todo y
// puede rechazar. Nunca se afirma homologación ni aptitud para pagos.
import type { Centavos } from '../domain/money';
import type { BankReadiness } from '../reconciliation';
import type { Destino } from '../domain/destino';
import type { VistaPreviaPatagonia } from '../run/vistaPreviaPatagonia';

export type EstadoDescargaBanco =
  | 'SIN_VALIDAR'
  | 'SIN_PAGOS'
  | 'BLOQUEO_GENERAL'
  | 'NECESITA_CORRECCIONES'
  | 'FALTA_CONFIGURACION'
  | 'FALTAN_PARAMETROS'
  | 'LISTO_PARA_PREPARAR';

export interface ResumenDescargaBanco {
  readonly estado: EstadoDescargaBanco;
  /** Empleados asignados al banco en el último resultado (null sin resultado). */
  readonly pagos: number | null;
  readonly importe: Centavos | null;
  /** Problemas conocidos que impiden preparar (bloqueos + revisiones + datos de la vista). */
  readonly problemas: number;
  /** Frase breve para la tarjeta. */
  readonly detalle: string;
}

export const ETIQUETA_ESTADO_DESCARGA: Readonly<Record<EstadoDescargaBanco, string>> = {
  SIN_VALIDAR: 'Falta validar los datos',
  SIN_PAGOS: 'Sin pagos para este banco',
  BLOQUEO_GENERAL: 'Requiere revisión',
  NECESITA_CORRECCIONES: 'Necesita correcciones',
  FALTA_CONFIGURACION: 'Falta la configuración de la empresa',
  FALTAN_PARAMETROS: 'Faltan datos de envío',
  LISTO_PARA_PREPARAR: 'Listo para preparar',
};

interface Entrada<D extends Destino> {
  readonly readiness: BankReadiness<D> | null;
  /** `true` si los parámetros de envío del banco están completos y con formato válido. */
  readonly parametrosCompletos: boolean;
}

function base<D extends Destino>(
  readiness: BankReadiness<D>,
): Pick<ResumenDescargaBanco, 'pagos' | 'importe'> {
  return { pagos: readiness.asignadas.cantidad, importe: readiness.asignadas.importe };
}

/**
 * Lectura de la readiness respetando SU precedencia (`readiness.estado`, primer motivo en el
 * orden de `src/reconciliation/readiness.ts`): la UI no reordena reglas. R2 #1 P2-5: un
 * bloqueo global prevalece sobre «sin registros» aunque el banco todavía no tenga filas.
 */
function desdeReadiness<D extends Destino>(
  readiness: BankReadiness<D>,
): ResumenDescargaBanco | null {
  const problemas = readiness.bloqueantes + readiness.revisionesSinResolver;
  switch (readiness.estado) {
    case 'BLOQUEADO_POR_CONCILIACION_GLOBAL':
      return {
        ...base(readiness),
        estado: 'BLOQUEO_GENERAL',
        problemas,
        detalle: 'Hay problemas generales de la corrida que impiden preparar cualquier archivo.',
      };
    case 'SIN_REGISTROS':
      return {
        ...base(readiness),
        estado: 'SIN_PAGOS',
        problemas: 0,
        detalle: 'La liquidación no tiene empleados para este banco.',
      };
    case 'BLOQUEADO':
    case 'REQUIERE_REVISION':
      return {
        ...base(readiness),
        estado: 'NECESITA_CORRECCIONES',
        problemas,
        detalle: `${String(problemas)} problema(s) de este banco por resolver.`,
      };
    case 'CONFIGURACION_INCOMPLETA':
      return {
        ...base(readiness),
        estado: 'FALTA_CONFIGURACION',
        problemas: 0,
        detalle: 'Cargá una configuración de empresa compatible con este banco.',
      };
    case 'GENERADOR_NO_HABILITADO':
    case 'LISTO_PARA_GENERAR':
      return null;
  }
}

function cierre<D extends Destino>(
  readiness: BankReadiness<D>,
  parametrosCompletos: boolean,
): ResumenDescargaBanco {
  return parametrosCompletos
    ? {
        ...base(readiness),
        estado: 'LISTO_PARA_PREPARAR',
        problemas: 0,
        detalle: 'Sin problemas conocidos. Al preparar se verifica todo de nuevo.',
      }
    : {
        ...base(readiness),
        estado: 'FALTAN_PARAMETROS',
        problemas: 0,
        detalle: 'Completá los datos de envío de este banco.',
      };
}

const SIN_VALIDAR: ResumenDescargaBanco = {
  estado: 'SIN_VALIDAR',
  pagos: null,
  importe: null,
  problemas: 0,
  detalle: 'Validá los datos para ver el estado de este banco.',
};

export function resumenDescargaBna(entrada: Entrada<'BNA_GT_HABERES'>): ResumenDescargaBanco {
  if (entrada.readiness === null) return SIN_VALIDAR;
  return (
    desdeReadiness(entrada.readiness) ?? cierre(entrada.readiness, entrada.parametrosCompletos)
  );
}

export function resumenDescargaPatagonia(
  entrada: Entrada<'PATAGONIA_B2'> & { readonly vista: VistaPreviaPatagonia | null },
): ResumenDescargaBanco {
  const { readiness, vista } = entrada;
  if (readiness === null) return SIN_VALIDAR;
  const porReadiness = desdeReadiness(readiness);
  if (porReadiness !== null) return porReadiness;
  if (vista !== null) {
    const p = vista.problemas;
    const problemas =
      p.datosFaltantes.length + p.datosInvalidos.length + p.decisionesDeEmpresa.length;
    if (vista.estado === 'REQUIERE_CORRECCIONES' || vista.estado === 'REQUIERE_DECISIONES') {
      return {
        ...base(readiness),
        estado: 'NECESITA_CORRECCIONES',
        problemas,
        detalle: `${String(problemas)} dato(s) o decisión(es) de Banco Patagonia por resolver.`,
      };
    }
    if (vista.estado === 'CONFIGURACION_EMPRESA_PENDIENTE') {
      return {
        ...base(readiness),
        estado: 'FALTA_CONFIGURACION',
        problemas: 0,
        detalle: 'La configuración de la empresa no alcanza para Banco Patagonia.',
      };
    }
  }
  return cierre(readiness, entrada.parametrosCompletos);
}
