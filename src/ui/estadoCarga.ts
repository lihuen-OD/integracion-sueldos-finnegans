// F16-B (R2 #2 P3): única fuente del estado del paso «Cargar». Decide a la vez si está
// completo, qué falta y qué muestra la barra de pasos, para que nunca se contradigan (p. ej.
// «Completado» con la configuración de la empresa faltante). Solo presentación.

export interface EntradaEstadoCarga {
  readonly finnegans: boolean;
  readonly maestro: boolean;
  readonly configuracionEmpresa: boolean;
  /** Descripciones sin tipo de haberes aplicado (ambos bancos). */
  readonly tiposHaberesPendientes: number;
}

export interface EstadoCarga {
  readonly completo: boolean;
  readonly faltantes: readonly string[];
  /** Texto de la barra de pasos. */
  readonly detalle: string;
}

export function estadoPasoCargar(entrada: EntradaEstadoCarga): EstadoCarga {
  const faltantes = [
    entrada.finnegans ? null : 'liquidación de Finnegans',
    entrada.maestro ? null : 'maestro de empleados',
    entrada.configuracionEmpresa ? null : 'configuración de la empresa',
    entrada.tiposHaberesPendientes > 0
      ? `${String(entrada.tiposHaberesPendientes)} tipo(s) de haberes sin elegir`
      : null,
  ].filter((faltante): faltante is string => faltante !== null);
  return {
    completo: faltantes.length === 0,
    faltantes,
    detalle: faltantes.length === 0 ? 'Todo cargado' : `Falta: ${faltantes.join(', ')}`,
  };
}
