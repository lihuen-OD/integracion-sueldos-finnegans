// D-104 (F14-E) · e2e del circuito completo en el build de producción: configuración, Excel
// Finnegans y maestro del escenario sintético AUTORIZADO → selección → conciliación →
// parámetros → TXT de prueba Patagonia → manifiesto → descarga. Verifica que el archivo
// descargado coincide con su manifiesto (bytes, SHA, registros, importes) con un decodificador
// independiente, y que una nómina distinta no ofrece la acción.
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { abrirDesplegable, irAPaso } from './navegacion';
import { finnegansXlsx } from '../fixtures/synthetic/escenarios.ts';
import {
  escenarioTxtPatagonia,
  finnegansTxtPatagoniaXlsx,
  maestroTxtPatagoniaXlsx,
  perfilTxtPatagoniaJson,
} from '../fixtures/synthetic/escenarioTxtPatagonia.ts';
import {
  centavosDeCampo,
  decodificarPatagoniaIndependiente,
} from '../integration/decodificadorPatagoniaIndependiente.ts';

const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const SHA_TXT = '9e91052905c1b8b419dd7992e03c2d615a36419cd1d17aaa2c62500b0c923884';
const NOMBRE_TXT = 'PRUEBA_SINTETICA_PATAGONIA_TXT_PATAGONIA_01.TXT';

function sha256(bytes: Uint8Array): string {
  return createHash('sha256').update(bytes).digest('hex');
}

function vigilarRed(page: Page): string[] {
  const externas: string[] = [];
  page.on('request', (request) => {
    const url = request.url();
    if (
      !url.startsWith('http://127.0.0.1:4173/') &&
      !url.startsWith('blob:') &&
      !url.startsWith('data:')
    ) {
      externas.push(url);
    }
  });
  return externas;
}

async function cargarCorrida(page: Page, finnegans: Uint8Array): Promise<void> {
  await page.goto('/');
  await page.getByLabel('¿Ya tenés una configuración guardada?', { exact: true }).setInputFiles({
    name: 'configuracion_txt_patagonia.json',
    mimeType: 'application/json',
    buffer: Buffer.from(perfilTxtPatagoniaJson()),
  });
  await expect(page.getByTestId('perfil-activo')).toContainText('EMPRESA SINTETICA TXT PATAGONIA');
  await page.getByLabel('Archivo de la liquidación', { exact: true }).setInputFiles({
    name: 'finnegans_txt_patagonia.xlsx',
    mimeType: XLSX_MIME,
    buffer: Buffer.from(finnegans),
  });
  await page.getByLabel('Archivo del maestro', { exact: true }).setInputFiles({
    name: 'maestro_txt_patagonia.xlsx',
    mimeType: XLSX_MIME,
    buffer: Buffer.from(maestroTxtPatagoniaXlsx()),
  });
  await expect(page.getByTestId('revision-maestro')).toHaveText('Versión del maestro: 0');

  // Selección explícita por descripción exacta: Patagonia (R2) y Nación.
  await page.getByTestId('descripcion-patagonia-0').getByRole('combobox').selectOption('001');
  await page.getByTestId('descripcion-patagonia-1').getByRole('combobox').selectOption('001');
  await page.getByRole('button', { name: 'Aplicar tipos de liquidación Patagonia' }).click();
  await expect(page.getByTestId('resultado-tipo-liquidacion-patagonia')).toContainText(
    '7 filas Patagonia',
  );
  await page.getByTestId('descripcion-bna-0').getByRole('combobox').selectOption('0000');
  await page.getByRole('button', { name: 'Aplicar identificadores de haberes BNA' }).click();

  await page.getByTestId('boton-conciliar').click();
  await expect(page.getByTestId('estado-global')).toHaveText('Conciliación cerrada');

  // F16-B: parámetros en Descargar; el TXT de prueba en «Pruebas de formato» (plegado).
  await irAPaso(page, 'descargar');
  await abrirDesplegable(page, 'pruebas-formato');
  await page.getByLabel('Fecha de presentación').fill('20261201');
  await page.getByLabel('Fecha de acreditación').fill('20261204');
  await page.getByLabel('Número de envío').fill('01');
  await page.getByLabel('Concepto del R1').fill('HAB1126');
}

test.describe('D-104 · TXT de prueba Patagonia desde Excel sintéticos autorizados', () => {
  test('circuito completo: el TXT descargado coincide con su manifiesto y con la corrida', async ({
    page,
  }) => {
    const externas = vigilarRed(page);
    await cargarCorrida(page, finnegansTxtPatagoniaXlsx());

    const panel = page.getByTestId('panel-txt-sintetico-corrida');
    await expect(page.getByTestId('txt-corrida-escenario')).toHaveText('TXT_PATAGONIA_01');
    await page.getByTestId('preparar-txt-corrida').click();
    await expect(page.getByTestId('manifiesto-txt-corrida')).toBeVisible();
    await expect(page.getByTestId('txt-corrida-nombre')).toHaveText(NOMBRE_TXT);
    await expect(page.getByTestId('txt-corrida-registros')).toHaveText('9 (R0 1 · R1 1 · R2 7)');
    await expect(page.getByTestId('txt-corrida-pagos')).toHaveText('7 pagos · 1 lote(s)');
    await expect(page.getByTestId('txt-corrida-bytes')).toHaveText('1818');
    await expect(page.getByTestId('txt-corrida-sha256')).toHaveText(SHA_TXT);
    await expect(panel).toContainText('NO PRODUCTIVO');

    const descargaPendiente = page.waitForEvent('download');
    await page.getByTestId('confirmar-txt-corrida').click();
    const descarga = await descargaPendiente;
    const bytes = new Uint8Array(await readFile(await descarga.path()));
    expect(descarga.suggestedFilename()).toBe(NOMBRE_TXT);
    expect(bytes.byteLength).toBe(1818);
    expect(sha256(bytes)).toBe(SHA_TXT);
    await expect(page.getByTestId('diagnostico-txt-corrida')).toContainText(NOMBRE_TXT);

    // Hallazgo P3: tras descargar el TXT, el manifiesto sigue disponible y describe ese mismo
    // archivo; la descarga del TXT no se reactiva.
    await expect(page.getByTestId('confirmar-txt-corrida')).toHaveCount(0);
    await expect(page.getByTestId('manifiesto-txt-corrida')).toBeVisible();
    const manifiestoPendiente = page.waitForEvent('download');
    await page.getByTestId('descargar-manifiesto-txt-corrida').click();
    const descargaManifiesto = await manifiestoPendiente;
    expect(descargaManifiesto.suggestedFilename()).toBe(
      'PRUEBA_SINTETICA_PATAGONIA_TXT_PATAGONIA_01_MANIFIESTO.json',
    );
    const manifiesto = JSON.parse(await readFile(await descargaManifiesto.path(), 'utf8')) as {
      sha256: string;
      cantidadBytes: number;
      nombreArchivo: string;
      productivo: boolean;
    };
    expect(manifiesto).toMatchObject({
      sha256: SHA_TXT,
      cantidadBytes: 1818,
      nombreArchivo: NOMBRE_TXT,
      productivo: false,
    });
    await expect(page.getByTestId('confirmar-txt-corrida')).toHaveCount(0);

    // Validación independiente de los bytes descargados contra la corrida importada.
    const archivo = decodificarPatagoniaIndependiente(bytes);
    const r2 = archivo.lotes.flatMap((lote) => lote.r2);
    const suma = r2.reduce((total, registro) => total + centavosDeCampo(registro.importe), 0n);
    const esperado = escenarioTxtPatagonia().netosPatagoniaCentavos.reduce((a, b) => a + b, 0n);
    expect(r2).toHaveLength(7);
    expect(suma).toBe(esperado);
    expect(centavosDeCampo(archivo.r0.importeLotes)).toBe(esperado);
    expect(archivo.separadorFinal).toBe(true);

    // Las salidas productivas siguen bloqueadas y no hubo tráfico externo.
    await expect(page.getByTestId('produccion-bloqueada-PATAGONIA_B2')).toContainText('Bloqueado');
    expect(externas).toEqual([]);
  });

  test('cambiar un parámetro invalida el manifiesto preparado', async ({ page }) => {
    await cargarCorrida(page, finnegansTxtPatagoniaXlsx());
    await page.getByTestId('preparar-txt-corrida').click();
    await expect(page.getByTestId('manifiesto-txt-corrida')).toBeVisible();
    await page.getByLabel('Concepto del R1').fill('HAB1127');
    await expect(page.getByTestId('manifiesto-txt-corrida')).toHaveCount(0);
  });

  test('una nómina distinta del escenario autorizado no ofrece la acción', async ({ page }) => {
    const { filas } = escenarioTxtPatagonia();
    // Misma estructura y datos coherentes, pero otro archivo (otro importe): otra huella.
    const distinta = finnegansXlsx(
      filas.map((fila, indice) =>
        indice === 0
          ? {
              ...fila,
              Remunerativo: '1000.00',
              'No remunerativo': '0.00',
              Descuento: '0.00',
              Neto: '1000.00',
            }
          : fila,
      ),
    );
    await cargarCorrida(page, distinta);
    await expect(page.getByTestId('txt-corrida-no-autorizada')).toBeVisible();
    await expect(page.getByTestId('preparar-txt-corrida')).toHaveCount(0);
    await expect(page.getByTestId('manifiesto-txt-corrida')).toHaveCount(0);
  });
});
