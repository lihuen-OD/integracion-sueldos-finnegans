// Transformaciones aprobadas de nombres para bancos (PAT-9/P-14): mayúsculas, sin
// acentos/diéresis y Ñ→N (la descomposición NFD separa el diacrítico de la Ñ). Módulo
// neutral para que lo compartan el constructor de nombre Patagonia y la validación del
// campo opcional PAT_NOMBRE_BANCARIO del maestro, sin duplicar la regla ni crear un
// ciclo domain → banks.
export interface NombreNormalizado {
  readonly valor: string;
  readonly transformado: boolean;
}

export function normalizarNombreBancario(texto: string): NombreNormalizado {
  const valor = texto.normalize('NFD').replace(/\p{M}/gu, '').toUpperCase();
  return { valor, transformado: valor !== texto };
}
