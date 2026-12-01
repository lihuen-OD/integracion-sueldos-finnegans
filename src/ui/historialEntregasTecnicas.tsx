// F15-H3, corrección R2 #5 P2 (D-106): historial EN MEMORIA de las entregas técnicas de la
// sesión. Antes, el manifiesto de un TXT ya solicitado al navegador vivía en el estado del panel
// de generación, que se desmonta cuando la conciliación deja de estar vigente (otra liquidación,
// otro maestro, otra decisión) y que, además, se reemplazaba con la entrega siguiente: el
// manifiesto del TXT descargado podía perderse sin forma de recuperarlo.
//
// Ahora cada entrega se registra en un proveedor montado en la raíz de la aplicación (estable
// durante toda la sesión) en el mismo turno en que `entregar` solicitó el TXT. Garantías:
// - identificación inequívoca: `id` secuencial que nunca se reutiliza en la sesión (ni siquiera
//   tras limpiar), más el banco; dos TXT con el mismo nombre son entradas distintas;
// - cada entrada conserva solo el `Blob` del manifiesto recibido en esa misma entrega y los datos
//   que lo identifican (banco, nombre del TXT, SHA-256, tamaño, nombre del manifiesto); NUNCA el
//   TXT ni sus bytes: el historial no puede volver a descargar un TXT ni reutilizar una
//   autorización consumida;
// - solo memoria: sin localStorage, IndexedDB, cookies ni red (AGENTS.md regla 7); el manifiesto
//   ya excluye datos personales, bancarios y textos libres (H1);
// - se descarta por entrada o se limpia completo solo por acción explícita del operador; la
//   limpieza exige la `version` exacta del historial que el operador vio al pedirla (R2 #6 P2):
//   cualquier alta, descarte o limpieza posterior la invalida y no se borra nada. El resultado
//   de cada solicitud (limpiado o rechazado) queda en el propio estado (R2 #7 P3), de modo que
//   la interfaz informa lo que efectivamente ocurrió y no lo deduce de haber pedido limpiar.
import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type { BancoGeneracionTecnica } from './orquestacion';

/** Lo que el panel de generación registra tras una entrega efectiva del TXT. */
export interface DatosEntregaTecnica {
  readonly banco: BancoGeneracionTecnica;
  readonly nombreTxt: string;
  readonly sha256: string;
  readonly cantidadBytes: number;
  readonly manifiesto: Blob;
  readonly nombreManifiesto: string;
}

export interface EntregaTecnicaRegistrada extends DatosEntregaTecnica {
  /** Secuencial de la sesión; nunca se reutiliza. */
  readonly id: number;
}

export interface HistorialEntregasTecnicas {
  readonly siguienteId: number;
  /** Cambia con cada alta, descarte o limpieza; nunca vuelve a un valor anterior. */
  readonly version: number;
  /** Más reciente primero. */
  readonly entregas: readonly EntregaTecnicaRegistrada[];
  /** Resultado efectivo de la última solicitud de limpieza aplicada al estado. */
  readonly ultimaLimpieza: ResultadoLimpiezaHistorial | null;
}

export interface ResultadoLimpiezaHistorial {
  /** Identificador de la solicitud (lo devuelve `limpiar`). */
  readonly solicitud: number;
  /** `RECHAZADA`: el historial cambió después de pedir la limpieza; no se borró nada. */
  readonly resultado: 'LIMPIADO' | 'RECHAZADA';
}

export const HISTORIAL_ENTREGAS_VACIO: HistorialEntregasTecnicas = Object.freeze({
  siguienteId: 1,
  version: 0,
  entregas: Object.freeze([]),
  ultimaLimpieza: null,
});

/** Agrega una entrega copiando campo por campo (sin propiedades extra, sin TXT). */
export function agregarEntregaTecnica(
  historial: HistorialEntregasTecnicas,
  datos: DatosEntregaTecnica,
): HistorialEntregasTecnicas {
  const entrega: EntregaTecnicaRegistrada = Object.freeze({
    id: historial.siguienteId,
    banco: datos.banco,
    nombreTxt: datos.nombreTxt,
    sha256: datos.sha256,
    cantidadBytes: datos.cantidadBytes,
    manifiesto: datos.manifiesto,
    nombreManifiesto: datos.nombreManifiesto,
  });
  return Object.freeze({
    siguienteId: historial.siguienteId + 1,
    version: historial.version + 1,
    entregas: Object.freeze([entrega, ...historial.entregas]),
    ultimaLimpieza: historial.ultimaLimpieza,
  });
}

export function descartarEntregaTecnica(
  historial: HistorialEntregasTecnicas,
  id: number,
): HistorialEntregasTecnicas {
  if (!historial.entregas.some((entrega) => entrega.id === id)) return historial;
  return Object.freeze({
    siguienteId: historial.siguienteId,
    version: historial.version + 1,
    entregas: Object.freeze(historial.entregas.filter((entrega) => entrega.id !== id)),
    ultimaLimpieza: historial.ultimaLimpieza,
  });
}

/**
 * Vacía la lista solo si `versionConfirmada` es la versión actual (la que el operador vio al
 * pedir la limpieza); si el historial cambió, conserva entregas y versión intactas. En ambos
 * casos registra el resultado de la `solicitud`. Función pura: sin efectos, apta para que React
 * la ejecute más de una vez. No reinicia el contador de ids.
 */
export function limpiarHistorialEntregasTecnicas(
  historial: HistorialEntregasTecnicas,
  versionConfirmada: number,
  solicitud: number,
): HistorialEntregasTecnicas {
  if (versionConfirmada !== historial.version) {
    return Object.freeze({
      siguienteId: historial.siguienteId,
      version: historial.version,
      entregas: historial.entregas,
      ultimaLimpieza: Object.freeze({ solicitud, resultado: 'RECHAZADA' as const }),
    });
  }
  return Object.freeze({
    siguienteId: historial.siguienteId,
    version: historial.version + 1,
    entregas: Object.freeze([]),
    ultimaLimpieza: Object.freeze({ solicitud, resultado: 'LIMPIADO' as const }),
  });
}

interface ContextoEntregas {
  readonly historial: HistorialEntregasTecnicas;
  readonly registrar: (datos: DatosEntregaTecnica) => void;
  readonly descartar: (id: number) => void;
  /**
   * Pide limpiar si `versionConfirmada` sigue siendo la versión actual. Devuelve el número de
   * solicitud; el resultado efectivo aparece en `historial.ultimaLimpieza` con ese número.
   */
  readonly limpiar: (versionConfirmada: number) => number;
}

const Contexto = createContext<ContextoEntregas | null>(null);

/** Proveedor de sesión: montarlo en un componente que viva toda la sesión (raíz de la app). */
export function ProveedorEntregasTecnicas({ children }: { readonly children: ReactNode }) {
  const [historial, setHistorial] = useState(HISTORIAL_ENTREGAS_VACIO);
  const registrar = useCallback((datos: DatosEntregaTecnica) => {
    setHistorial((actual) => agregarEntregaTecnica(actual, datos));
  }, []);
  const descartar = useCallback((id: number) => {
    setHistorial((actual) => descartarEntregaTecnica(actual, id));
  }, []);
  // La comparación de versión ocurre dentro del actualizador, sobre el estado vigente en el
  // momento de aplicar la acción: no depende de un efecto posterior al render.
  // El número de solicitud se asigna en el manejador (fuera del actualizador); el actualizador es
  // puro y deja el resultado en el estado.
  const solicitudes = useRef(0);
  const limpiar = useCallback((versionConfirmada: number) => {
    solicitudes.current += 1;
    const solicitud = solicitudes.current;
    setHistorial((actual) =>
      limpiarHistorialEntregasTecnicas(actual, versionConfirmada, solicitud),
    );
    return solicitud;
  }, []);
  const valor = useMemo(
    () => ({ historial, registrar, descartar, limpiar }),
    [historial, registrar, descartar, limpiar],
  );
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

/**
 * Acceso al historial. Sin proveedor falla en lugar de descartar en silencio: un panel de
 * generación no debe poder entregar un TXT sin un lugar estable donde conservar su manifiesto.
 */
export function useEntregasTecnicas(): ContextoEntregas {
  const contexto = useContext(Contexto);
  if (contexto === null) {
    throw new Error('Falta ProveedorEntregasTecnicas en la raíz de la aplicación.');
  }
  return contexto;
}
