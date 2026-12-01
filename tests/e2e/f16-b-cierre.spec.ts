// F16-B · cierre (revisión Codex R2 #5) en el build de producción con datos sintéticos:
// P2-2 · reemplazar el maestro o la liquidación con un TXT preparado y no descargado pide
// confirmación y lo advierte (ambos bancos); cancelar conserva el TXT y su descarga de un
// solo uso; confirmar lo descarta. P3 · navegar con el teclado lleva el foco a la pantalla
// visible. Validación técnica: no implica homologación bancaria.
import { expect, test, type Download, type Page } from '@playwright/test';
import { irAPaso } from './navegacion';
import {
  archivosEscenarioTecnico,
  escenarioTecnico,
  ESCENARIO_TECNICO_A,
} from '../fixtures/synthetic/escenarioGeneracionTecnica.ts';
import { finnegansXlsx, maestroXlsx } from '../fixtures/synthetic/escenarios.ts';

const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const OPCIONES = ESCENARIO_TECNICO_A;
const AVISO_NACION = 'El TXT de Banco Nación preparado y todavía no descargado';
const AVISO_PATAGONIA = 'El TXT de Banco Patagonia preparado y todavía no descargado';

function insumos() {
  const { filas, registros } = escenarioTecnico(OPCIONES);
  return {
    finnegans: Buffer.from(finnegansXlsx(filas)),
    maestro: Buffer.from(maestroXlsx(registros)),
  };
}

async function subir(page: Page, etiqueta: string, buffer: Buffer) {
  await page.getByLabel(etiqueta, { exact: true }).setInputFiles({
    name: 'archivo.xlsx',
    mimeType: XLSX_MIME,
    buffer,
  });
}

/** Corrida completa del escenario A, conciliada y con parámetros de ambos bancos. */
async function corridaLista(page: Page) {
  const datos = insumos();
  await page.goto('/');
  await page.getByLabel('¿Ya tenés una configuración guardada?', { exact: true }).setInputFiles({
    name: 'configuracion.json',
    mimeType: 'application/json',
    buffer: Buffer.from(archivosEscenarioTecnico(OPCIONES).perfil),
  });
  await subir(page, 'Archivo de la liquidación', datos.finnegans);
  await subir(page, 'Archivo del maestro', datos.maestro);
  await expect(page.getByTestId('revision-maestro')).toHaveText('Versión del maestro: 0');
  for (let indice = 0; indice < OPCIONES.descripcionesPatagonia.length; indice += 1) {
    await page
      .getByTestId(`descripcion-patagonia-${String(indice)}`)
      .getByRole('combobox')
      .selectOption('001');
  }
  await page.getByRole('button', { name: 'Aplicar tipos de liquidación Patagonia' }).click();
  for (let indice = 0; indice < OPCIONES.descripcionesNacion.length; indice += 1) {
    await page
      .getByTestId(`descripcion-bna-${String(indice)}`)
      .getByRole('combobox')
      .selectOption('0000');
  }
  await page.getByRole('button', { name: 'Aplicar identificadores de haberes BNA' }).click();
  await page.getByTestId('boton-conciliar').click();
  await expect(page.getByTestId('pantalla-revisar')).toBeVisible();
  await page.getByTestId('continuar-descargar').click();
  await page.getByLabel('Fecha de presentación').fill('20261201');
  await page.getByLabel('Fecha de acreditación').fill('20261204');
  await page.getByLabel('Número de envío').fill('01');
  await page.getByLabel('Concepto del R1').fill('HAB1126');
  await page.getByLabel('Fecha de compensación (Nación)').fill('20261203');
  await page.getByLabel('Nº de envío del día (Nación)').fill('1');
  await page.getByLabel('Información criterio empresa (Nación)').fill('PAGO DE HABERES');
  await page.getByLabel('Referencia unívoca (Nación)').fill('HABERES DIC2026');
  return datos;
}

test.describe('F16-B · cierre R2 #5', () => {
  test('P2-2 · un TXT preparado y no descargado se advierte antes de reemplazar (ambos bancos)', async ({
    page,
  }) => {
    const datos = await corridaLista(page);
    const descargas: Download[] = [];
    page.on('download', (descarga) => descargas.push(descarga));

    // --- Banco Nación: reemplazar el maestro (sin otros cambios) pide confirmación ---------
    await page.getByTestId('preparar-tecnico-nacion').click();
    await expect(page.getByTestId('resumen-tecnico-nacion')).toBeVisible();
    await irAPaso(page, 'cargar');
    await subir(page, 'Archivo del maestro', datos.maestro);
    const avisoMaestro = page.getByTestId('confirmacion-reemplazo-maestro');
    await expect(avisoMaestro.getByTestId('perdidas-reemplazo')).toContainText(AVISO_NACION);
    await avisoMaestro.getByTestId('cancelar-reemplazo').click();
    await expect(avisoMaestro).toHaveCount(0);

    // Cancelar conserva el TXT preparado y su descarga (una sola vez).
    await irAPaso(page, 'descargar');
    await expect(page.getByTestId('resumen-tecnico-nacion')).toBeVisible();
    await page.getByTestId('confirmar-revision-tecnico-nacion').check();
    await page.getByTestId('descargar-tecnico-nacion').click();
    await expect.poll(() => descargas.length).toBe(1);
    await expect(page.getByTestId('descargar-tecnico-nacion')).toHaveCount(0);

    // --- Banco Patagonia: reemplazar la liquidación lo advierte y confirmar lo descarta ----
    await page.getByTestId('preparar-tecnico-patagonia').click();
    await expect(page.getByTestId('resumen-tecnico-patagonia')).toBeVisible();
    await irAPaso(page, 'cargar');
    await subir(page, 'Archivo de la liquidación', datos.finnegans);
    const avisoLiquidacion = page.getByTestId('confirmacion-reemplazo-finnegans');
    const perdidas = avisoLiquidacion.getByTestId('perdidas-reemplazo');
    await expect(perdidas).toContainText(AVISO_PATAGONIA);
    // El de Nación ya se descargó: no se advierte.
    await expect(perdidas).not.toContainText(AVISO_NACION);
    await avisoLiquidacion.getByTestId('confirmar-reemplazo').click();
    await expect(page.getByTestId('sin-conciliar')).toContainText('Cambió la liquidación');

    // El TXT obsoleto no queda disponible: hay que conciliar y preparar de nuevo.
    await irAPaso(page, 'descargar');
    await expect(page.getByTestId('descargar-sin-resultado')).toBeVisible();
    await expect(page.getByTestId('resumen-tecnico-patagonia')).toHaveCount(0);
    await expect(page.getByTestId('descargar-tecnico-patagonia')).toHaveCount(0);
    expect(descargas).toHaveLength(1);
  });

  test('P3 · con el teclado, el foco pasa a la pantalla visible y Tab sigue desde ahí', async ({
    page,
  }) => {
    await corridaLista(page);
    // «Ir a Revisar» desde la barra de pasos, con el teclado.
    await page.getByTestId('nav-revisar').focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('#revisar-titulo')).toBeFocused();

    // «Continuar a Descargar» queda oculto al cambiar de pantalla: el foco no se pierde.
    await page.getByTestId('continuar-descargar').focus();
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('pantalla-revisar')).toBeHidden();
    await expect(page.locator('#resultados-titulo')).toBeFocused();
    await page.keyboard.press('Tab');
    const dentro = await page.evaluate(() => {
      const activo = document.activeElement;
      const pantalla = document.querySelector('[data-testid="pantalla-descargar"]');
      return activo !== null && activo !== document.body && pantalla?.contains(activo) === true;
    });
    expect(dentro).toBe(true);
  });
});
