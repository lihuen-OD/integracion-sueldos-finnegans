// F16-A — Catálogo centralizado de mensajes de incidencia (UX operativa). Traduce lo que el
// motor YA calculó (código, nivel, alcance, refs, campo, resoluble) a un mensaje breve para el
// operador y a un destino de corrección. Es PRESENTACIONAL y puro:
// - no decide niveles, alcance, resolubilidad ni bloqueos (vienen del motor);
// - nunca incluye valores de celdas (CUIL, CBU, importes): solo etiquetas y ubicaciones
//   (archivo/hoja/fila/columna), igual que `Incidencia.detalle` (regla 10);
// - asocia un empleado solo por identidad EXACTA de fila (hoja + fila de Finnegans, o la
//   fila del maestro cruzada con esa línea); una incidencia global sin fila no se asigna a
//   nadie, y si las refs apuntan a varias filas no se elige ninguna;
// - ofrece editar solo campos que el editor UPDATE-only admite (D-066/D-096, F14-C) y solo si
//   la fila tiene registro del maestro; ofrece decidir solo si el motor marcó la incidencia
//   como resoluble y sin resolver. En cualquier otro caso indica qué Excel corregir.
import type {
  AlcanceIncidencia,
  CodigoIncidencia,
  NivelIncidencia,
  SourceRef,
} from '../domain/incidencias';
import type { Destino } from '../domain/destino';
import { CAMPOS_BANCARIOS, CAMPOS_EDITABLES_MAESTRO, type CampoBancario } from '../domain/maestro';
import type { MotivoCampoInvalido } from '../domain/maestro';
import type { FilaConciliada, IncidenciaConciliada, TipoDecision } from '../reconciliation';
import type { CampoEditableMaestroAmpliado } from '../run/edicionMaestro';
import type { MotivoNoConvertiblePatagonia } from '../run/generacionPatagonia';
import type {
  ClasificacionProblemasPatagonia,
  CodigoProblemaDatoPatagonia,
  DecisionPendientePatagonia,
  IncidenciaVistaPreviaPatagonia,
  MotivoIncidenciaVistaPreviaPatagonia,
} from '../run/vistaPreviaPatagonia';
import {
  ETIQUETA_CAMPO_MAESTRO,
  ETIQUETA_DESTINO,
  ETIQUETA_MOTIVO_CAMPO_BANCARIO,
  ETIQUETA_NOMBRE_BANCARIO_PATAGONIA,
} from './etiquetas';

// ---------------------------------------------------------------------------------------------
// Tipos públicos
// ---------------------------------------------------------------------------------------------

/** Excel de origen que el operador debe corregir y volver a cargar. */
export type ArchivoOrigen = 'FINNEGANS' | 'MAESTRO';

/** Gravedad en palabras del operador (derivada del nivel del motor, nunca recalculada). */
export type GravedadVisible = 'BLOQUEA' | 'REVISAR' | 'INFORMACION' | 'RESUELTA';

/** Empleado al que se refiere la incidencia, resuelto solo por identidad exacta de fila. */
export type EmpleadoIncidencia =
  | {
      readonly tipo: 'UNICO';
      /** Referencia estable de la línea de Finnegans (nunca un índice de tabla). */
      readonly refFila: SourceRef;
      readonly nombre: string;
      readonly legajo: string;
    }
  | { readonly tipo: 'VARIOS'; readonly refsFilas: readonly SourceRef[] }
  | { readonly tipo: 'NINGUNO' };

/** A dónde lleva la acción del mensaje. */
export type DestinoCorreccion =
  | {
      /** Abrir la ficha del empleado con el campo editable en foco. */
      readonly tipo: 'EDITAR_CAMPO';
      readonly refFila: SourceRef;
      readonly campo: CampoEditableMaestroAmpliado;
    }
  | {
      /** Decisión del operador soportada por el motor para esta incidencia. */
      readonly tipo: 'DECIDIR';
      readonly incidenciaId: string;
      readonly decision: TipoDecision;
      readonly refFila: SourceRef | null;
    }
  | {
      /** Selección explícita del tipo de haberes del banco (por descripción de Finnegans). */
      readonly tipo: 'CONFIGURAR_TIPO_HABERES';
      readonly banco: Destino;
    }
  | {
      /** Ver la incidencia de conciliación que frena el pago (vista previa Patagonia). */
      readonly tipo: 'VER_INCIDENCIA';
      readonly incidenciaId: string | null;
      readonly refFila: SourceRef | null;
    }
  | {
      /** El dato no se edita en la app: corregir el Excel y reemplazarlo. */
      readonly tipo: 'REEMPLAZAR_ARCHIVO';
      readonly archivo: ArchivoOrigen;
      readonly instruccion: string;
    }
  | { readonly tipo: 'SIN_ACCION' };

export interface MensajeIncidencia {
  readonly gravedad: GravedadVisible;
  /** Frase breve: qué pasa, sin códigos ni valores. */
  readonly titulo: string;
  /** Qué impide (por nivel y alcance). */
  readonly consecuencia: string;
  /** Qué hacer, concreto. */
  readonly solucion: string;
  /** Banco afectado; null si es global (afecta a la corrida completa). */
  readonly banco: Destino | null;
  readonly etiquetaBanco: string;
  readonly alcance: AlcanceIncidencia;
  readonly campo: { readonly clave: string; readonly etiqueta: string } | null;
  readonly empleado: EmpleadoIncidencia;
  /** Ubicación en el Excel (archivo, hoja, fila, columna), sin valores. */
  readonly ubicacion: string | null;
  readonly correccion: DestinoCorreccion;
  /** Texto del botón de acción; null si no hay acción. */
  readonly etiquetaAccion: string | null;
  /** Solo para «Detalles técnicos». */
  readonly tecnico: {
    readonly codigo: string;
    readonly motivo: string | null;
    readonly detalleMotor: string | null;
  };
}

// ---------------------------------------------------------------------------------------------
// Catálogo de incidencias de conciliación (todos los `CodigoIncidencia`)
// ---------------------------------------------------------------------------------------------

/**
 * Cómo se corrige cada código, de forma estática. Los destinos dinámicos se resuelven con los
 * datos de la incidencia: un campo bancario solo es editable si `campo` es editable y la fila
 * única tiene registro; una decisión solo si el motor la marcó `resoluble`.
 */
type FormaCorreccion =
  'EDITAR_CAMPO_BANCARIO' | 'DECISION' | 'TIPO_HABERES' | 'ARCHIVO' | 'NINGUNA';

interface EntradaCatalogo {
  /** Título fijo, o función del campo afectado (campos bancarios). */
  readonly titulo: string | ((campo: string) => string);
  readonly solucion: string;
  readonly forma: FormaCorreccion;
  /** Excel a corregir si no se resuelve en la app. `REF`: el archivo de la primera ref. */
  readonly origen: ArchivoOrigen | 'REF' | null;
}

export const CATALOGO_INCIDENCIAS: Readonly<Record<CodigoIncidencia, EntradaCatalogo>> = {
  ESTRUCTURA_INVALIDA: {
    titulo: 'El archivo no tiene el formato esperado.',
    solucion:
      'Verificá que sea el Excel correcto, sin columnas ni hojas modificadas, y volvé a cargarlo.',
    forma: 'ARCHIVO',
    origen: 'REF',
  },
  COLUMNA_DESCONOCIDA: {
    titulo: 'El archivo tiene una columna que la aplicación no reconoce.',
    solucion: 'Quitá o renombrá la columna indicada y volvé a cargar el archivo.',
    forma: 'ARCHIVO',
    origen: 'REF',
  },
  FORMULA_EN_CELDA: {
    titulo: 'Una celda tiene una fórmula en lugar de un valor.',
    solucion: 'Reemplazá la fórmula por su valor (Pegar como valores) y volvé a cargar el archivo.',
    forma: 'ARCHIVO',
    origen: 'REF',
  },
  CELDA_NUMERICA_EN_TEXTO: {
    titulo: 'Un identificador está guardado como número y Excel pudo perder ceros o dígitos.',
    solucion:
      'Poné la celda en formato Texto, escribí el valor completo y volvé a cargar el archivo.',
    forma: 'ARCHIVO',
    origen: 'REF',
  },
  TIPO_CELDA_INVALIDO: {
    titulo: 'Una celda tiene un tipo de dato que no se admite.',
    solucion:
      'Escribí el dato como texto o número simple, sin formatos especiales, y volvé a cargar el archivo.',
    forma: 'ARCHIVO',
    origen: 'REF',
  },
  FILAS_VACIAS_IGNORADAS: {
    titulo: 'Se ignoraron filas completamente vacías.',
    solucion: 'No hace falta hacer nada.',
    forma: 'NINGUNA',
    origen: null,
  },
  HOJA_FINNEGANS_OCULTA: {
    titulo: 'La hoja de Finnegans está oculta en el archivo; se procesó igual.',
    solucion: 'No hace falta hacer nada.',
    forma: 'NINGUNA',
    origen: null,
  },
  VERSION_MAESTRO_NO_SOPORTADA: {
    titulo: 'El maestro no usa la versión de plantilla esperada.',
    solucion:
      'Pasá los datos a la plantilla vigente del maestro (con su hoja Control) y volvé a cargarlo.',
    forma: 'ARCHIVO',
    origen: 'MAESTRO',
  },
  CAMPO_REQUERIDO_FALTANTE: {
    titulo: 'Falta un dato obligatorio.',
    solucion: 'Completá el dato en el Excel indicado y volvé a cargarlo.',
    forma: 'ARCHIVO',
    origen: 'REF',
  },
  CUIL_INVALIDO: {
    titulo: 'El CUIL no es válido (formato o dígito verificador).',
    solucion:
      'El CUIL no se edita en la aplicación: corregilo en el Excel indicado y volvé a cargarlo.',
    forma: 'ARCHIVO',
    origen: 'REF',
  },
  CUIL_REPETIDO_FINNEGANS: {
    titulo: 'El mismo CUIL aparece en más de una fila de la liquidación.',
    solucion:
      'Dejá una sola fila por empleado en Finnegans y volvé a cargar la liquidación. La aplicación no suma ni elige filas.',
    forma: 'ARCHIVO',
    origen: 'FINNEGANS',
  },
  CUIL_REPETIDO_MAESTRO: {
    titulo: 'El mismo CUIL aparece en más de un registro del maestro.',
    solucion:
      'Dejá un solo registro por CUIL en el maestro y volvé a cargarlo. La aplicación no elige registros.',
    forma: 'ARCHIVO',
    origen: 'MAESTRO',
  },
  LEGAJO_REPETIDO_MAESTRO: {
    titulo: 'El mismo legajo aparece en más de un registro del maestro.',
    solucion: 'Corregí el legajo repetido en el maestro y volvé a cargarlo.',
    forma: 'ARCHIVO',
    origen: 'MAESTRO',
  },
  NETO_CERO: {
    titulo: 'El neto es cero: este empleado no se incluye en el pago.',
    solucion:
      'Si es correcto, no hace falta hacer nada. Si no, corregí la liquidación en Finnegans y volvé a cargarla.',
    forma: 'NINGUNA',
    origen: null,
  },
  IMPORTE_INVALIDO: {
    titulo: 'Un importe no se puede interpretar.',
    solucion:
      'Corregí el importe en Finnegans y volvé a cargar la liquidación. Los importes no se editan en la aplicación.',
    forma: 'ARCHIVO',
    origen: 'FINNEGANS',
  },
  NETO_NEGATIVO: {
    titulo: 'El neto es negativo.',
    solucion:
      'Revisá la liquidación en Finnegans y volvé a cargarla. Los importes no se editan en la aplicación.',
    forma: 'ARCHIVO',
    origen: 'FINNEGANS',
  },
  SIN_MAESTRO: {
    titulo: 'Este empleado no está en el maestro.',
    solucion: 'Agregá al empleado en el maestro (con su CUIL y legajo exactos) y volvé a cargarlo.',
    forma: 'ARCHIVO',
    origen: 'MAESTRO',
  },
  MAESTRO_SIN_LIQUIDACION: {
    titulo: 'Un registro del maestro no figura en esta liquidación.',
    solucion: 'No impide el pago. Si el empleado debía cobrar, revisá la liquidación en Finnegans.',
    forma: 'NINGUNA',
    origen: null,
  },
  LEGAJO_NO_COINCIDE: {
    titulo: 'El legajo es distinto en Finnegans y en el maestro.',
    solucion:
      'Si es la misma persona, confirmá la revisión. Si no, corregí el legajo en el Excel que corresponda y volvé a cargarlo.',
    forma: 'DECISION',
    origen: 'MAESTRO',
  },
  BANCO_VACIO: {
    titulo: 'Finnegans no indica el banco de este empleado.',
    solucion:
      'Elegí el banco de pago para este empleado, o completalo en Finnegans y volvé a cargar la liquidación.',
    forma: 'DECISION',
    origen: 'FINNEGANS',
  },
  BANCO_NO_SOPORTADO: {
    titulo: 'El banco indicado en Finnegans no es Banco Nación ni Banco Patagonia.',
    solucion:
      'Corregí el banco en Finnegans y volvé a cargar la liquidación. La aplicación no reasigna bancos.',
    forma: 'ARCHIVO',
    origen: 'FINNEGANS',
  },
  BANCO_INCOMPATIBLE_MAESTRO: {
    titulo: 'El banco de Finnegans no coincide con los datos de cuenta del maestro.',
    solucion:
      'Revisá el banco en Finnegans y los datos de cuenta en el maestro; corregí el Excel que esté mal y volvé a cargarlo.',
    forma: 'ARCHIVO',
    origen: 'FINNEGANS',
  },
  CBU_FALTANTE: {
    titulo: 'Falta el CBU de este empleado.',
    solucion: 'Cargá el CBU en la ficha del empleado.',
    forma: 'EDITAR_CAMPO_BANCARIO',
    origen: 'MAESTRO',
  },
  CBU_INVALIDO: {
    titulo: 'El CBU de este empleado no es válido.',
    solucion: 'Corregí el CBU en la ficha del empleado.',
    forma: 'EDITAR_CAMPO_BANCARIO',
    origen: 'MAESTRO',
  },
  DATO_PATAGONIA_FALTANTE: {
    titulo: (campo) => `Falta el dato «${campo}» de la cuenta Banco Patagonia.`,
    solucion: 'Completá el dato en la ficha del empleado.',
    forma: 'EDITAR_CAMPO_BANCARIO',
    origen: 'MAESTRO',
  },
  DATO_PATAGONIA_INVALIDO: {
    titulo: (campo) => `El dato «${campo}» de la cuenta Banco Patagonia no es válido.`,
    solucion: 'Corregí el dato en la ficha del empleado.',
    forma: 'EDITAR_CAMPO_BANCARIO',
    origen: 'MAESTRO',
  },
  LIQUIDACION_SIN_MAPEO: {
    titulo: 'Falta definir el tipo de haberes para la descripción de esta liquidación.',
    solucion:
      'Elegí el tipo de haberes para cada descripción de Finnegans. La aplicación no lo elige por vos.',
    forma: 'TIPO_HABERES',
    origen: null,
  },
  NETO_NO_CUADRA_COMPONENTES: {
    titulo: 'El neto no coincide con remunerativo + no remunerativo − descuento.',
    solucion:
      'Si el neto es correcto, confirmá la revisión. Si no, corregí la liquidación en Finnegans y volvé a cargarla.',
    forma: 'DECISION',
    origen: 'FINNEGANS',
  },
  LEGAJO_NOMBRE_INCONSISTENTE: {
    titulo: 'La columna «Legajoapellidonombre» no empieza con el legajo del empleado.',
    solucion: 'Revisá esa columna en Finnegans y volvé a cargar la liquidación.',
    forma: 'ARCHIVO',
    origen: 'FINNEGANS',
  },
  DECISION_NO_APLICADA: {
    titulo: 'Una decisión anterior ya no corresponde a los datos actuales.',
    solucion:
      'Revisá de nuevo el problema original: si sigue pendiente, figura en esta lista con su acción.',
    forma: 'NINGUNA',
    origen: null,
  },
};

// ---------------------------------------------------------------------------------------------
// Auxiliares (puros, sin valores de celdas)
// ---------------------------------------------------------------------------------------------

const ETIQUETA_ARCHIVO: Readonly<Record<ArchivoOrigen, string>> = {
  FINNEGANS: 'la liquidación de Finnegans',
  MAESTRO: 'el maestro de empleados',
};

const ETIQUETA_ARCHIVO_CORTA: Readonly<Record<ArchivoOrigen, string>> = {
  FINNEGANS: 'Liquidación de Finnegans',
  MAESTRO: 'Maestro de empleados',
};

/** Etiquetas de encabezados conocidos que no son campos bancarios. */
const ETIQUETA_ENCABEZADO: Readonly<Record<string, string>> = {
  Cuil: 'CUIL',
  CUIL: 'CUIL',
  Legajo: 'Legajo',
  LEGAJO: 'Legajo',
  Banco: 'Banco',
  Neto: 'Neto',
  Remunerativo: 'Remunerativo',
  'No remunerativo': 'No remunerativo',
  Descuento: 'Descuento',
  Descripcion: 'Descripción',
  Legajoapellidonombre: 'Legajoapellidonombre',
  Apellido: 'Apellido',
  Nombre: 'Nombre',
  APELLIDO_NOMBRE_REF: 'Apellido y nombre (referencia)',
  PAT_NOMBRE_BANCARIO: ETIQUETA_NOMBRE_BANCARIO_PATAGONIA,
  APELLIDO_NOMBRE_FINNEGANS: 'Apellido y Nombre (Finnegans)',
};

function esCampoBancario(campo: string): campo is CampoBancario {
  return (CAMPOS_BANCARIOS as readonly string[]).includes(campo);
}

function esCampoEditable(campo: string): campo is CampoEditableMaestroAmpliado {
  return (
    campo === 'PAT_NOMBRE_BANCARIO' ||
    (CAMPOS_EDITABLES_MAESTRO as readonly string[]).includes(campo)
  );
}

export function etiquetaCampoIncidencia(campo: string): string {
  if (esCampoBancario(campo)) return ETIQUETA_CAMPO_MAESTRO[campo];
  return ETIQUETA_ENCABEZADO[campo] ?? `columna «${campo}»`;
}

function esMotivoCampo(motivo: string): motivo is MotivoCampoInvalido {
  return Object.hasOwn(ETIQUETA_MOTIVO_CAMPO_BANCARIO, motivo);
}

/**
 * «Maestro de empleados · fila 7 · columna C». Sin valores ni nombre de hoja: el nombre de una
 * hoja lo elige quien arma el Excel y puede contener CUIL, CBU u otros identificadores
 * (R2 #4 P2-1). La referencia completa (con hoja) se conserva internamente para ubicar al
 * empleado; solo no se publica.
 */
export function ubicacionRef(ref: SourceRef): string {
  const partes = [ETIQUETA_ARCHIVO_CORTA[ref.archivo]];
  if (ref.fila !== undefined) partes.push(`fila ${String(ref.fila)}`);
  if (ref.columna !== undefined) partes.push(`columna ${ref.columna}`);
  return partes.join(' · ');
}

function ubicacionRefs(refs: readonly SourceRef[]): string | null {
  const primera = refs[0];
  if (primera === undefined) return null;
  return refs.length === 1
    ? ubicacionRef(primera)
    : `${ubicacionRef(primera)} (y ${String(refs.length - 1)} ubicación(es) más)`;
}

function claveFila(ref: SourceRef): string | null {
  return ref.fila === undefined ? null : [ref.archivo, ref.hoja ?? '', String(ref.fila)].join('|');
}

/** Índice por (archivo, hoja, fila) de cada línea y de su registro cruzado; uno por resultado. */
const INDICES = new WeakMap<
  readonly FilaConciliada[],
  ReadonlyMap<string, readonly FilaConciliada[]>
>();

function indiceFilas(
  filas: readonly FilaConciliada[],
): ReadonlyMap<string, readonly FilaConciliada[]> {
  const existente = INDICES.get(filas);
  if (existente !== undefined) return existente;
  const indice = new Map<string, FilaConciliada[]>();
  const agregar = (clave: string | null, fila: FilaConciliada) => {
    if (clave === null) return;
    const lista = indice.get(clave);
    if (lista === undefined) indice.set(clave, [fila]);
    else lista.push(fila);
  };
  for (const fila of filas) {
    if (fila.linea.ref.archivo === 'FINNEGANS') agregar(claveFila(fila.linea.ref), fila);
    if (fila.registro !== null && fila.registro.ref.archivo === 'MAESTRO') {
      agregar(claveFila(fila.registro.ref), fila);
    }
  }
  INDICES.set(filas, indice);
  return indice;
}

/**
 * Filas conciliadas a las que apuntan las refs, por identidad exacta: una ref de Finnegans
 * debe coincidir en hoja y fila con la línea; una ref del maestro, con el registro cruzado de
 * la línea. Nunca por nombre, CUIL ni índice.
 */
function filasDeRefs(
  refs: readonly SourceRef[],
  filas: readonly FilaConciliada[],
): readonly FilaConciliada[] {
  const indice = indiceFilas(filas);
  const encontradas = new Set<FilaConciliada>();
  for (const ref of refs) {
    const clave = claveFila(ref);
    if (clave === null) continue;
    for (const fila of indice.get(clave) ?? []) encontradas.add(fila);
  }
  return [...encontradas];
}

export function empleadoDeRefs(
  refs: readonly SourceRef[],
  filas: readonly FilaConciliada[],
): { readonly empleado: EmpleadoIncidencia; readonly fila: FilaConciliada | null } {
  const encontradas = filasDeRefs(refs, filas);
  const unica = encontradas.length === 1 ? encontradas[0] : undefined;
  if (unica !== undefined) {
    return {
      empleado: {
        tipo: 'UNICO',
        refFila: unica.linea.ref,
        nombre: unica.linea.legajoApellidoNombre || '(empleado sin nombre legible)',
        legajo: unica.linea.legajo ?? '(ilegible)',
      },
      fila: unica,
    };
  }
  if (encontradas.length > 1) {
    return {
      empleado: { tipo: 'VARIOS', refsFilas: encontradas.map((f) => f.linea.ref) },
      fila: null,
    };
  }
  return { empleado: { tipo: 'NINGUNO' }, fila: null };
}

function archivoDe(origen: EntradaCatalogo['origen'], refs: readonly SourceRef[]): ArchivoOrigen {
  if (origen === 'FINNEGANS' || origen === 'MAESTRO') return origen;
  return refs[0]?.archivo ?? 'FINNEGANS';
}

function reemplazarArchivo(
  archivo: ArchivoOrigen,
  refs: readonly SourceRef[],
): Extract<DestinoCorreccion, { tipo: 'REEMPLAZAR_ARCHIVO' }> {
  const ref = refs.find((r) => r.archivo === archivo);
  const donde = ref === undefined ? ETIQUETA_ARCHIVO[archivo] : ubicacionRef(ref);
  return {
    tipo: 'REEMPLAZAR_ARCHIVO',
    archivo,
    instruccion: `Corregí el dato en ${donde} y volvé a cargar ${ETIQUETA_ARCHIVO[archivo]} con «Reemplazar».`,
  };
}

function bancoDe(alcance: AlcanceIncidencia): Destino | null {
  return alcance === 'GLOBAL' ? null : alcance;
}

function etiquetaBancoDe(banco: Destino | null): string {
  return banco === null ? 'Todos los bancos' : ETIQUETA_DESTINO[banco];
}

function gravedadDe(nivel: NivelIncidencia): Exclude<GravedadVisible, 'RESUELTA'> {
  switch (nivel) {
    case 'BLOQUEANTE':
      return 'BLOQUEA';
    case 'REQUIERE_REVISION':
      return 'REVISAR';
    case 'INFORMACION':
      return 'INFORMACION';
  }
}

export function consecuenciaDe(gravedad: GravedadVisible, banco: Destino | null): string {
  switch (gravedad) {
    case 'BLOQUEA':
      return banco === null
        ? 'Impide preparar los archivos de todos los bancos.'
        : `Impide preparar el archivo de ${ETIQUETA_DESTINO[banco]}.`;
    case 'REVISAR':
      return banco === null
        ? 'Hasta que se resuelva, no se puede preparar ningún archivo.'
        : `Hasta que se resuelva, no se puede preparar el archivo de ${ETIQUETA_DESTINO[banco]}.`;
    case 'INFORMACION':
      return 'No impide preparar los archivos.';
    case 'RESUELTA':
      return 'Resuelta por tu decisión; queda registrada en la corrida.';
  }
}

export function etiquetaAccionDe(correccion: DestinoCorreccion): string | null {
  switch (correccion.tipo) {
    case 'EDITAR_CAMPO':
      return 'Corregir';
    case 'DECIDIR':
      return correccion.decision === 'ASIGNAR_DESTINO' ? 'Elegir banco' : 'Revisar y confirmar';
    case 'CONFIGURAR_TIPO_HABERES':
      return 'Definir tipo de haberes';
    case 'VER_INCIDENCIA':
      return 'Ver problema';
    case 'REEMPLAZAR_ARCHIVO':
      return 'Cómo corregirlo';
    case 'SIN_ACCION':
      return null;
  }
}

// ---------------------------------------------------------------------------------------------
// Mensaje de una incidencia de conciliación
// ---------------------------------------------------------------------------------------------

/**
 * Mensaje y destino de corrección de una incidencia del resultado vigente. `filas` debe ser
 * el `resultado.filas` de la MISMA conciliación que produjo la incidencia.
 */
export function mensajeIncidencia(
  incidencia: IncidenciaConciliada,
  filas: readonly FilaConciliada[],
): MensajeIncidencia {
  const entrada = CATALOGO_INCIDENCIAS[incidencia.codigo];
  const banco = bancoDe(incidencia.alcance);
  const { empleado, fila } = empleadoDeRefs(incidencia.refs, filas);
  const campo =
    incidencia.campo === undefined
      ? null
      : { clave: incidencia.campo, etiqueta: etiquetaCampoIncidencia(incidencia.campo) };
  const titulo =
    typeof entrada.titulo === 'string'
      ? entrada.titulo
      : entrada.titulo(campo?.etiqueta ?? 'dato de cuenta');

  const resuelta = incidencia.resolucion !== undefined;
  const correccion = resuelta
    ? ({ tipo: 'SIN_ACCION' } as const)
    : destinoIncidencia(incidencia, entrada, fila);

  let solucion = entrada.solucion;
  if (correccion.tipo === 'REEMPLAZAR_ARCHIVO' && entrada.forma !== 'ARCHIVO') {
    // La acción en la app no está disponible para esta incidencia: no se la sugiere.
    solucion = correccion.instruccion;
  } else if (
    correccion.tipo === 'EDITAR_CAMPO' &&
    incidencia.motivo !== undefined &&
    esMotivoCampo(incidencia.motivo)
  ) {
    solucion = `${solucion} Motivo: ${ETIQUETA_MOTIVO_CAMPO_BANCARIO[incidencia.motivo]}.`;
  }

  const gravedad: GravedadVisible = resuelta ? 'RESUELTA' : gravedadDe(incidencia.nivel);
  return {
    gravedad,
    titulo,
    consecuencia: consecuenciaDe(gravedad, banco),
    solucion: resuelta ? 'No hace falta hacer nada más.' : solucion,
    banco,
    etiquetaBanco: etiquetaBancoDe(banco),
    alcance: incidencia.alcance,
    campo,
    empleado,
    ubicacion: ubicacionRefs(incidencia.refs),
    correccion,
    etiquetaAccion: etiquetaAccionDe(correccion),
    tecnico: {
      codigo: incidencia.codigo,
      motivo: incidencia.motivo ?? null,
      detalleMotor: incidencia.detalle.trim() === '' ? null : incidencia.detalle,
    },
  };
}

function destinoIncidencia(
  incidencia: IncidenciaConciliada,
  entrada: EntradaCatalogo,
  fila: FilaConciliada | null,
): DestinoCorreccion {
  // La resolubilidad la decide el motor (decisiones.ts); el catálogo solo la presenta.
  if (incidencia.resoluble !== undefined) {
    return {
      tipo: 'DECIDIR',
      incidenciaId: incidencia.id,
      decision: incidencia.resoluble.por,
      refFila: fila?.linea.ref ?? null,
    };
  }
  switch (entrada.forma) {
    case 'EDITAR_CAMPO_BANCARIO': {
      const campo = incidencia.campo;
      if (
        campo !== undefined &&
        esCampoEditable(campo) &&
        fila !== null &&
        fila.registro !== null
      ) {
        return { tipo: 'EDITAR_CAMPO', refFila: fila.linea.ref, campo };
      }
      return reemplazarArchivo('MAESTRO', incidencia.refs);
    }
    case 'TIPO_HABERES': {
      const banco = bancoDe(incidencia.alcance);
      return banco === null ? { tipo: 'SIN_ACCION' } : { tipo: 'CONFIGURAR_TIPO_HABERES', banco };
    }
    case 'DECISION':
      // Sin `resoluble` el motor no admite la decisión: solo queda corregir el Excel.
      return reemplazarArchivo(archivoDe(entrada.origen, incidencia.refs), incidencia.refs);
    case 'ARCHIVO':
      return reemplazarArchivo(archivoDe(entrada.origen, incidencia.refs), incidencia.refs);
    case 'NINGUNA':
      return { tipo: 'SIN_ACCION' };
  }
}

// ---------------------------------------------------------------------------------------------
// Problemas propios de la vista previa Banco Patagonia (códigos que no son CodigoIncidencia)
// ---------------------------------------------------------------------------------------------

/** Todos los códigos que la vista previa Patagonia puede informar. */
export type CodigoVistaPreviaPatagonia =
  | CodigoProblemaDatoPatagonia
  | DecisionPendientePatagonia['codigo']
  | IncidenciaVistaPreviaPatagonia['codigo']
  | MotivoIncidenciaVistaPreviaPatagonia
  | MotivoNoConvertiblePatagonia;

/** Los que no tienen entrada en `CATALOGO_INCIDENCIAS`. */
export type CodigoPropioPatagonia = Exclude<CodigoVistaPreviaPatagonia, CodigoIncidencia>;

/**
 * Contrato real del nombre Patagonia (R2 #2 P2-1): el TXT técnico (`generarTecnicoPatagonia`,
 * `erroresNombresPatagonia`) valida y usa SOLO Apellido + Nombre de Finnegans, sin truncar.
 * El nombre bancario alternativo del maestro (`PAT_NOMBRE_BANCARIO`) y la propuesta automática
 * solo existen en la vista previa como representación provisional: nunca habilitan el TXT.
 * - `EDITAR_NOMBRE`: solo para un alternativo inválido (corregirlo o vaciarlo resuelve ESE
 *   dato del maestro, no el bloqueo del TXT).
 * - `NOMBRE_FINNEGANS`: dato de origen vacío o con caracteres no admitidos: corregir Finnegans
 *   y reemplazar.
 * - `NOMBRE_LARGO` (R2 #3 P3): nombre de origen válido pero de más de 20 posiciones: hace falta
 *   una representación aprobada por el banco; no se recomienda alterar el dato real y no se
 *   ofrece acción (se indica el dato y se remite al responsable técnico).
 * - `EXTERNA`: requiere una regla o decisión externa (consultar al responsable técnico).
 */
type FormaPatagonia =
  | 'EDITAR_NOMBRE'
  | 'NOMBRE_FINNEGANS'
  | 'NOMBRE_LARGO'
  | 'EXTERNA'
  | 'EDITAR_CAMPO'
  | 'EDITAR_PROVINCIA'
  | 'VER_INCIDENCIA'
  | 'TIPO_HABERES'
  | 'ARCHIVO_FINNEGANS'
  | 'NINGUNA';

interface EntradaPatagonia {
  readonly titulo: string;
  readonly solucion: string;
  readonly gravedad: Exclude<GravedadVisible, 'RESUELTA'>;
  readonly forma: FormaPatagonia;
}

const REVISAR_PATAGONIA = 'Revisalo antes de preparar el archivo de Banco Patagonia.';
const NOMBRE_TXT_ES_FINNEGANS =
  'El TXT usa el apellido y nombre de Finnegans: el nombre bancario alternativo del maestro no lo reemplaza.';
const CORREGIR_NOMBRE_FINNEGANS =
  'Corregí Apellido y Nombre en la liquidación de Finnegans y volvé a cargarla.';
const NOMBRE_LARGO =
  'No modifiques el nombre real para que entre: el TXT no lo trunca ni usa el nombre alternativo o la abreviación propuesta. Este pago necesita una representación del nombre aprobada por el banco (PAT-9/P-14): consultá al responsable técnico. Solo si el dato de Finnegans tiene un error de carga, corregilo en la liquidación.';

export const CATALOGO_PATAGONIA: Readonly<Record<CodigoPropioPatagonia, EntradaPatagonia>> = {
  NOMBRE_PATAGONIA_INVALIDO: {
    titulo:
      'El apellido y nombre de Finnegans de este empleado no cumple el formato de Banco Patagonia.',
    solucion: `${CORREGIR_NOMBRE_FINNEGANS} ${NOMBRE_TXT_ES_FINNEGANS}`,
    gravedad: 'BLOQUEA',
    forma: 'NOMBRE_FINNEGANS',
  },
  NOMBRE_PATAGONIA_NO_REPRESENTABLE: {
    titulo:
      'El apellido y nombre de Finnegans de este empleado no se puede representar en Banco Patagonia.',
    solucion: `${CORREGIR_NOMBRE_FINNEGANS} ${NOMBRE_TXT_ES_FINNEGANS}`,
    gravedad: 'BLOQUEA',
    forma: 'NOMBRE_FINNEGANS',
  },
  NOMBRE_PATAGONIA_SIN_REPRESENTACION: {
    titulo: 'El apellido y nombre de Finnegans supera las 20 posiciones de Banco Patagonia.',
    solucion: NOMBRE_LARGO,
    gravedad: 'BLOQUEA',
    forma: 'NOMBRE_LARGO',
  },
  NOMBRE_PATAGONIA_ALTERNATIVO_PROVISIONAL: {
    titulo:
      'El nombre bancario alternativo solo se usa en la vista previa: el TXT sigue usando el apellido y nombre de Finnegans.',
    solucion: NOMBRE_LARGO,
    gravedad: 'BLOQUEA',
    forma: 'NOMBRE_LARGO',
  },
  NOMBRE_PATAGONIA_ALTERNATIVO_PENDIENTE: {
    titulo:
      'El nombre bancario alternativo solo se usa en la vista previa: el TXT sigue usando el apellido y nombre de Finnegans.',
    solucion: NOMBRE_LARGO,
    gravedad: 'BLOQUEA',
    forma: 'NOMBRE_LARGO',
  },
  NOMBRE_PATAGONIA_PROPUESTA_PROVISIONAL: {
    titulo:
      'La abreviación propuesta solo se muestra en la vista previa: el TXT no la usa y el apellido y nombre de Finnegans supera las 20 posiciones.',
    solucion: NOMBRE_LARGO,
    gravedad: 'BLOQUEA',
    forma: 'NOMBRE_LARGO',
  },
  NOMBRE_PATAGONIA_PROPUESTA_PENDIENTE: {
    titulo:
      'La abreviación propuesta solo se muestra en la vista previa: el TXT no la usa y el apellido y nombre de Finnegans supera las 20 posiciones.',
    solucion: NOMBRE_LARGO,
    gravedad: 'BLOQUEA',
    forma: 'NOMBRE_LARGO',
  },
  NOMBRE_PATAGONIA_ALTERNATIVO_INVALIDO: {
    titulo: 'El nombre bancario alternativo del maestro no es válido para Banco Patagonia.',
    solucion: `Corregí o vaciá el nombre bancario alternativo en la ficha del empleado. ${NOMBRE_TXT_ES_FINNEGANS}`,
    gravedad: 'REVISAR',
    forma: 'EDITAR_NOMBRE',
  },
  DECISION_REQUERIDA: {
    titulo: 'La regla técnica para armar el nombre de Banco Patagonia no está disponible.',
    solucion:
      'No se corrige desde la aplicación ni desde los Excel: consultá al responsable técnico.',
    gravedad: 'BLOQUEA',
    forma: 'EXTERNA',
  },
  DECISION_INVALIDA: {
    titulo: 'La regla técnica para armar el nombre de Banco Patagonia no es válida.',
    solucion:
      'No se corrige desde la aplicación ni desde los Excel: consultá al responsable técnico.',
    gravedad: 'BLOQUEA',
    forma: 'EXTERNA',
  },
  NOMBRE_VACIO: {
    titulo: 'El apellido y nombre de Finnegans de este empleado está vacío.',
    solucion: `${CORREGIR_NOMBRE_FINNEGANS} ${NOMBRE_TXT_ES_FINNEGANS}`,
    gravedad: 'BLOQUEA',
    forma: 'NOMBRE_FINNEGANS',
  },
  NOMBRE_CARACTER_NO_RESPALDADO: {
    titulo:
      'El apellido y nombre de Finnegans de este empleado tiene caracteres que Banco Patagonia no admite.',
    solucion: `${CORREGIR_NOMBRE_FINNEGANS} ${NOMBRE_TXT_ES_FINNEGANS}`,
    gravedad: 'BLOQUEA',
    forma: 'NOMBRE_FINNEGANS',
  },
  NOMBRE_LONGITUD_EXCEDIDA: {
    titulo: 'El apellido y nombre de Finnegans supera las 20 posiciones de Banco Patagonia.',
    solucion: NOMBRE_LARGO,
    gravedad: 'BLOQUEA',
    forma: 'NOMBRE_LARGO',
  },
  CAMPO_PATAGONIA_FALTANTE: {
    titulo: 'Falta un dato de la cuenta Banco Patagonia.',
    solucion: 'Completá el dato en la ficha del empleado.',
    gravedad: 'BLOQUEA',
    forma: 'EDITAR_CAMPO',
  },
  CAMPO_PATAGONIA_INVALIDO: {
    titulo: 'Un dato de la cuenta Banco Patagonia no es válido.',
    solucion: 'Corregí el dato en la ficha del empleado.',
    gravedad: 'BLOQUEA',
    forma: 'EDITAR_CAMPO',
  },
  PROVINCIA_INCOMPATIBLE: {
    titulo: 'La provincia del documento no corresponde al tipo de documento.',
    solucion: 'Revisá el tipo de documento y la provincia en la ficha del empleado.',
    gravedad: 'BLOQUEA',
    forma: 'EDITAR_PROVINCIA',
  },
  INCIDENCIA_PATAGONIA_BLOQUEANTE: {
    titulo: 'Este pago está frenado por un problema de Banco Patagonia.',
    solucion: 'Resolvé el problema indicado para este empleado.',
    gravedad: 'BLOQUEA',
    forma: 'VER_INCIDENCIA',
  },
  INCIDENCIA_PATAGONIA_EN_REVISION: {
    titulo: 'Este pago espera una revisión pendiente.',
    solucion: 'Resolvé la revisión pendiente de este empleado.',
    gravedad: 'REVISAR',
    forma: 'VER_INCIDENCIA',
  },
  INCIDENCIA_GLOBAL_BLOQUEANTE: {
    titulo: 'Un problema general de la corrida frena este pago.',
    solucion: 'Resolvé primero los problemas generales de los archivos.',
    gravedad: 'BLOQUEA',
    forma: 'VER_INCIDENCIA',
  },
  INCIDENCIA_GLOBAL_EN_REVISION: {
    titulo: 'Una revisión general pendiente frena este pago.',
    solucion: 'Resolvé primero las revisiones generales pendientes.',
    gravedad: 'REVISAR',
    forma: 'VER_INCIDENCIA',
  },
  INCIDENCIA_RESOLUBLE: {
    titulo: 'Este empleado tiene una decisión pendiente.',
    solucion: 'Abrí el problema y tomá la decisión que corresponda.',
    gravedad: 'REVISAR',
    forma: 'VER_INCIDENCIA',
  },
  NETO_AUSENTE: {
    titulo: 'Falta el neto de este empleado.',
    solucion: 'Completá el neto en Finnegans y volvé a cargar la liquidación.',
    gravedad: 'BLOQUEA',
    forma: 'ARCHIVO_FINNEGANS',
  },
  TIPO_LIQUIDACION_SIN_SELECCION: {
    titulo: 'Falta definir el tipo de liquidación de Banco Patagonia.',
    solucion: 'Elegí el tipo de liquidación para cada descripción de Finnegans.',
    gravedad: 'REVISAR',
    forma: 'TIPO_HABERES',
  },
  LOTEO_PATAGONIA_SIN_RESOLUCION: {
    titulo: 'Los pagos de Banco Patagonia no se pueden agrupar en lotes con las reglas actuales.',
    solucion: 'No se corrige desde la aplicación: consultá al responsable técnico.',
    gravedad: 'BLOQUEA',
    forma: 'NINGUNA',
  },
};

/** Entrada mínima de un problema de la vista previa Patagonia (sin valores). */
export interface ProblemaPatagoniaEntrada {
  readonly codigo: CodigoPropioPatagonia;
  readonly refs: readonly SourceRef[];
  readonly campo?: CampoBancario;
  readonly incidenciaId?: string;
}

/** Campo de origen de los bloqueos de nombre: Apellido y Nombre de la liquidación. */
const CAMPO_NOMBRE_FINNEGANS = 'APELLIDO_NOMBRE_FINNEGANS';

export function mensajeProblemaPatagonia(
  problema: ProblemaPatagoniaEntrada,
  filas: readonly FilaConciliada[],
): MensajeIncidencia {
  const entrada = CATALOGO_PATAGONIA[problema.codigo];
  const { empleado, fila } = empleadoDeRefs(problema.refs, filas);
  const refFila = fila?.linea.ref ?? null;
  const conRegistro = fila !== null && fila.registro !== null;
  const campoEditar: CampoEditableMaestroAmpliado | null =
    entrada.forma === 'EDITAR_NOMBRE'
      ? 'PAT_NOMBRE_BANCARIO'
      : entrada.forma === 'EDITAR_PROVINCIA'
        ? 'PAT_PROVINCIA_DOCUMENTO'
        : entrada.forma === 'EDITAR_CAMPO' &&
            problema.campo !== undefined &&
            esCampoEditable(problema.campo)
          ? problema.campo
          : null;

  let correccion: DestinoCorreccion;
  if (campoEditar !== null) {
    correccion =
      refFila !== null && conRegistro
        ? { tipo: 'EDITAR_CAMPO', refFila, campo: campoEditar }
        : reemplazarArchivo('MAESTRO', problema.refs);
  } else if (entrada.forma === 'VER_INCIDENCIA') {
    correccion = { tipo: 'VER_INCIDENCIA', incidenciaId: problema.incidenciaId ?? null, refFila };
  } else if (entrada.forma === 'TIPO_HABERES') {
    correccion = { tipo: 'CONFIGURAR_TIPO_HABERES', banco: 'PATAGONIA_B2' };
  } else if (entrada.forma === 'EDITAR_CAMPO') {
    // Sin un campo editable identificado no se ofrece edición: el dato se corrige en el maestro.
    correccion = reemplazarArchivo('MAESTRO', problema.refs);
  } else if (entrada.forma === 'ARCHIVO_FINNEGANS' || entrada.forma === 'NOMBRE_FINNEGANS') {
    correccion = reemplazarArchivo('FINNEGANS', problema.refs);
  } else {
    correccion = { tipo: 'SIN_ACCION' };
  }

  const campoClave =
    entrada.forma === 'NOMBRE_FINNEGANS' || entrada.forma === 'NOMBRE_LARGO'
      ? CAMPO_NOMBRE_FINNEGANS
      : (campoEditar ?? problema.campo ?? null);
  const solucion =
    correccion.tipo === 'REEMPLAZAR_ARCHIVO' &&
    entrada.forma !== 'ARCHIVO_FINNEGANS' &&
    entrada.forma !== 'NOMBRE_FINNEGANS'
      ? correccion.instruccion
      : entrada.solucion;
  return {
    gravedad: entrada.gravedad,
    titulo: entrada.titulo,
    consecuencia: consecuenciaPatagonia(entrada.gravedad),
    solucion,
    banco: 'PATAGONIA_B2',
    etiquetaBanco: ETIQUETA_DESTINO.PATAGONIA_B2,
    alcance: 'PATAGONIA_B2',
    campo:
      campoClave === null
        ? null
        : { clave: campoClave, etiqueta: etiquetaCampoIncidencia(campoClave) },
    empleado,
    ubicacion: ubicacionRefs(problema.refs),
    correccion,
    etiquetaAccion: etiquetaAccionDe(correccion),
    tecnico: { codigo: problema.codigo, motivo: null, detalleMotor: null },
  };
}

function consecuenciaPatagonia(gravedad: Exclude<GravedadVisible, 'RESUELTA'>): string {
  // Los provisorios no afirman bloqueo ni habilitación: solo piden revisión.
  return gravedad === 'INFORMACION' ? REVISAR_PATAGONIA : consecuenciaDe(gravedad, 'PATAGONIA_B2');
}

/** Formas cuya corrección es por empleado (una ref = una fila de Finnegans). */
const CORRECCION_POR_FILA: ReadonlySet<FormaPatagonia> = new Set<FormaPatagonia>([
  'EDITAR_NOMBRE',
  'EDITAR_CAMPO',
  'EDITAR_PROVINCIA',
  'NOMBRE_FINNEGANS',
  'NOMBRE_LARGO',
  'ARCHIVO_FINNEGANS',
]);

/** Los que solo remiten a una incidencia de conciliación: ya se listan con ella. */
const REMITEN_A_CONCILIACION: ReadonlySet<CodigoPropioPatagonia> = new Set<CodigoPropioPatagonia>([
  'INCIDENCIA_PATAGONIA_BLOQUEANTE',
  'INCIDENCIA_PATAGONIA_EN_REVISION',
  'INCIDENCIA_GLOBAL_BLOQUEANTE',
  'INCIDENCIA_GLOBAL_EN_REVISION',
  'INCIDENCIA_RESOLUBLE',
]);

function esCodigoPropioPatagonia(codigo: string): codigo is CodigoPropioPatagonia {
  return Object.hasOwn(CATALOGO_PATAGONIA, codigo);
}

/**
 * F16-B: problemas de la vista previa Patagonia que NO están ya en la conciliación (nombre
 * bancario, loteo, tipo de liquidación…). Los que usan un código de conciliación o remiten a
 * una incidencia no se duplican: se informa cuántos quedaron en el detalle de la vista previa.
 */
export function problemasPropiosPatagonia(clasificacion: ClasificacionProblemasPatagonia): {
  readonly propios: readonly ProblemaPatagoniaEntrada[];
  readonly enDetalle: number;
} {
  const propios: ProblemaPatagoniaEntrada[] = [];
  let enDetalle = 0;
  const todos: readonly { codigo: string; refs: readonly SourceRef[]; campo?: CampoBancario }[] = [
    ...clasificacion.datosFaltantes,
    ...clasificacion.datosInvalidos,
    ...clasificacion.decisionesDeEmpresa,
  ];
  for (const problema of todos) {
    if (esCodigoPropioPatagonia(problema.codigo) && !REMITEN_A_CONCILIACION.has(problema.codigo)) {
      const codigo = problema.codigo;
      const campo = problema.campo === undefined ? {} : { campo: problema.campo };
      // R2 #3 P2-2: un problema que la vista previa agrupa para varias filas se presenta como
      // un caso por fila cuando se corrige por empleado (nombre, datos de cuenta). El
      // resultado bancario no cambia; los de toda la corrida (loteo, tipo de liquidación)
      // quedan como un único caso.
      if (CORRECCION_POR_FILA.has(CATALOGO_PATAGONIA[codigo].forma) && problema.refs.length > 1) {
        for (const ref of problema.refs) propios.push({ codigo, refs: [ref], ...campo });
      } else {
        propios.push({ codigo, refs: problema.refs, ...campo });
      }
    } else {
      enDetalle += 1;
    }
  }
  return { propios, enDetalle };
}
