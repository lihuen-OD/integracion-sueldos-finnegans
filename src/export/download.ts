// Descarga local de bytes generados en memoria. No hay red ni persistencia:
// el navegador guarda el archivo donde el usuario elija.

export const XLSX_MIME_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

export function downloadBytes(bytes: Uint8Array, fileName: string, mimeType: string): void {
  // Copia respaldada por ArrayBuffer propio (requisito de Blob).
  const blob = new Blob([bytes.slice()], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.rel = 'noopener';
  document.body.append(link);
  link.click();
  link.remove();
  // Se libera la URL temporal una vez iniciada la descarga.
  window.setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 1000);
}

/**
 * Descarga local de un `Blob` ya construido (F15-H2). Sincrónica: la generación técnica la
 * invoca dentro de `entregar(descargar)`, en el mismo turno de la verificación final de
 * vigencia, sin copiar ni reconstruir el contenido verificado.
 */
export function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.rel = 'noopener';
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 1000);
}
