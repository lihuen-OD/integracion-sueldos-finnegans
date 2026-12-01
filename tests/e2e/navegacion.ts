// F16-B: el operador ve un paso por vez (Cargar → Revisar y corregir → Descargar). Las pruebas
// navegan como el operador: con la barra de pasos y abriendo las secciones plegadas.
import { expect, type Page } from '@playwright/test';

export type PasoOperativo = 'cargar' | 'revisar' | 'descargar';

/** Muestra el paso indicado con la barra de pasos. */
export async function irAPaso(page: Page, paso: PasoOperativo): Promise<void> {
  await page.getByTestId(`nav-${paso}`).click();
  await expect(page.getByTestId(`pantalla-${paso}`)).toBeVisible();
}

/** Abre un desplegable (`<details>`) si está cerrado. */
export async function abrirDesplegable(page: Page, testid: string): Promise<void> {
  const desplegable = page.getByTestId(testid);
  if ((await desplegable.getAttribute('open')) === null) {
    await page.getByTestId(`${testid}-abrir`).click();
  }
  await expect(desplegable).toHaveAttribute('open', '');
}
