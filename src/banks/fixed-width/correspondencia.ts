// Correspondencia de campos (F15-H1, D-106). Utilidades genéricas y puras para comparar el
// valor RAW de un campo leído de los bytes con el valor que la capa bancaria espera a partir
// de sus propios datos (pago, perfil, parámetros). No serializa ni reutiliza el serializer:
// solo aplica la regla de relleno declarada en la spec (`ZERO_LEFT` / `SPACE_RIGHT`) para
// obtener la representación de ancho completo y compararla carácter por carácter.
//
// Sin semántica bancaria: qué campo se compara con qué dato lo decide cada banco.

import type { FieldSpec, FileSpec } from './tipos';

/** Campo `campoId` del registro `recordId` en la spec; `undefined` si no existe. */
export function campoDeSpec(
  spec: FileSpec,
  recordId: string,
  campoId: string,
): FieldSpec | undefined {
  return spec.records
    .find((registro) => registro.id === recordId)
    ?.fields.find((campo) => campo.id === campoId);
}

/**
 * Representación RAW de ancho completo que tendría `valor` en `campo`, según su relleno.
 * `null` si el valor no entra en el campo (nunca se trunca).
 */
export function representacionCruda(campo: FieldSpec, valor: string): string | null {
  const longitud = campo.declaredLength;
  if (valor.length > longitud) {
    return null;
  }
  return campo.padding.kind === 'ZERO_LEFT'
    ? valor.padStart(longitud, '0')
    : valor.padEnd(longitud, ' ');
}
