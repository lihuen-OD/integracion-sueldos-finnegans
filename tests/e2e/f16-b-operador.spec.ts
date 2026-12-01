// F16-B (D-107) · recorrido de un operador en el build de producción, con datos sintéticos
// generados en ejecución: cargar → encontrar el error → identificar al empleado → «Corregir»
// lleva al campo → guardar → conciliar → ambos bancos listos → TXT y manifiestos → historial
// conservado al navegar → aviso al intentar salir con trabajo. La conciliación sigue siendo
// explícita (la automática es F16-C). Validación técnica: no implica homologación bancaria.
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { expect, test, type Download, type Page } from '@playwright/test';
import { irAPaso } from './navegacion';
import {
  archivosEscenarioTecnico,
  escenarioTecnico,
  ESCENARIO_TECNICO_A,
} from '../fixtures/synthetic/escenarioGeneracionTecnica.ts';
import { finnegansXlsx, maestroXlsx, textoDeCelda } from '../fixtures/synthetic/escenarios.ts';

const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const OPCIONES = ESCENARIO_TECNICO_A;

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

/** Escenario A con el CBU del primer empleado de Nación vacío en el maestro. */
function escenarioConCbuFaltante() {
  const { filas, registros } = escenarioTecnico(OPCIONES);
  const indice = OPCIONES.patagonia;
  const original = registros[indice]?.CBU;
  if (typeof original !== 'string') throw new Error('CBU sintético esperado');
  return {
    filas,
    registros: registros.map((registro, i) => (i === indice ? { ...registro, CBU: '' } : registro)),
    legajo: textoDeCelda(filas[indice]?.Legajo),
    cbuCorrecto: original,
  };
}

interface OrigenEsperado {
  readonly liquidacion: string;
  readonly maestro: string;
}

async function entregar(
  page: Page,
  sufijo: 'nacion' | 'patagonia',
  entrega: number,
  origen: OrigenEsperado,
) {
  const descargas: Download[] = [];
  const escuchar = (descarga: Download) => {
    descargas.push(descarga);
  };
  page.on('download', escuchar);
  await page.getByTestId(`preparar-tecnico-${sufijo}`).click();
  await expect(page.getByTestId(`resumen-tecnico-${sufijo}`)).toBeVisible();
  // R2 #1 P2-4: el origen del archivo preparado se ve antes de confirmar, con los mismos
  // identificadores breves que muestra Cargar.
  const lineaOrigen = page.getByTestId(`tecnico-${sufijo}-origen`);
  await expect(lineaOrigen).toBeVisible();
  await expect(lineaOrigen).toContainText(`Liquidación ${origen.liquidacion}`);
  await expect(lineaOrigen).toContainText(`maestro ${origen.maestro} (versión 1)`);
  // Detalles técnicos plegados, pero disponibles (SHA-256, huellas, formato).
  await expect(page.getByTestId(`detalles-tecnicos-${sufijo}`)).not.toHaveAttribute('open');
  await expect(page.getByTestId(`tecnico-${sufijo}-sha256`)).not.toBeVisible();
  await page.getByTestId(`confirmar-revision-tecnico-${sufijo}`).check();
  await page.getByTestId(`descargar-tecnico-${sufijo}`).click();
  await expect.poll(() => descargas.length).toBe(1);
  await page.getByTestId(`descargar-manifiesto-${String(entrega)}`).click();
  await expect.poll(() => descargas.length).toBe(2);
  page.off('download', escuchar);
  const [txt, manifiesto] = descargas as [Download, Download];
  const bytes = new Uint8Array(await readFile(await txt.path()));
  const datos = JSON.parse(await readFile(await manifiesto.path(), 'utf8')) as {
    sha256: string;
    nombreArchivo: string;
    cantidadBytes: number;
    productivo: boolean;
    origen: {
      huellaArchivoFinnegans: string;
      huellaArchivoMaestro: string;
      numeroRevisionMaestro: number;
    };
  };
  // La entrega corresponde al origen mostrado en el resumen.
  expect(datos.origen.huellaArchivoFinnegans.startsWith(origen.liquidacion)).toBe(true);
  expect(datos.origen.huellaArchivoMaestro.startsWith(origen.maestro)).toBe(true);
  expect(datos.origen.numeroRevisionMaestro).toBe(1);
  expect(datos.nombreArchivo).toBe(txt.suggestedFilename());
  expect(datos.cantidadBytes).toBe(bytes.byteLength);
  expect(datos.sha256).toBe(sha256(bytes));
  expect(datos.productivo).toBe(false);
  return datos;
}

test.describe('F16-B · recorrido del operador en tres pasos', () => {
  test('encontrar el error, corregirlo desde el problema y descargar ambos bancos', async ({
    page,
  }) => {
    const externas = vigilarRed(page);
    const escenario = escenarioConCbuFaltante();
    await page.goto('/');

    // --- Paso 1 · Cargar -----------------------------------------------------------------
    await expect(page.getByTestId('pantalla-cargar')).toBeVisible();
    await expect(page.getByTestId('pantalla-revisar')).toBeHidden();
    await expect(page.getByTestId('nav-cargar')).toContainText('Falta: liquidación de Finnegans');
    await page.getByLabel('¿Ya tenés una configuración guardada?', { exact: true }).setInputFiles({
      name: 'configuracion.json',
      mimeType: 'application/json',
      buffer: Buffer.from(archivosEscenarioTecnico(OPCIONES).perfil),
    });
    await page.getByLabel('Archivo de la liquidación', { exact: true }).setInputFiles({
      name: 'liquidacion.xlsx',
      mimeType: XLSX_MIME,
      buffer: Buffer.from(finnegansXlsx(escenario.filas)),
    });
    await page.getByLabel('Archivo del maestro', { exact: true }).setInputFiles({
      name: 'maestro.xlsx',
      mimeType: XLSX_MIME,
      buffer: Buffer.from(maestroXlsx(escenario.registros)),
    });
    await expect(page.getByTestId('revision-maestro')).toHaveText('Versión del maestro: 0');
    await expect(page.getByTestId('nav-cargar')).toContainText('tipo(s) de haberes sin elegir');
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
    await expect(page.getByTestId('nav-cargar')).toContainText('Todo cargado');

    // --- Paso 2 · Revisar: el error se entiende y se identifica al empleado ---------------
    await page.getByTestId('boton-conciliar').click();
    await expect(page.getByTestId('pantalla-revisar')).toBeVisible();
    await expect(page.getByTestId('problemas-conteo')).toContainText('1 bloquean');
    const grupo = page.getByTestId('grupo-problema').filter({ hasText: 'Falta el CBU' });
    await expect(grupo).toContainText('Impide preparar el archivo de Banco Nación.');
    await expect(grupo.getByTestId('caso-empleado')).toContainText(`Legajo ${escenario.legajo}`);
    await expect(grupo.getByTestId('grupo-problema-codigo')).toBeHidden();

    // Descargar refleja el estado de cada banco por separado.
    await irAPaso(page, 'descargar');
    await expect(page.getByTestId('estado-descarga-BNA_GT_HABERES')).toHaveText(
      'Necesita correcciones',
    );
    await expect(page.getByTestId('estado-descarga-PATAGONIA_B2')).toHaveText(
      'Faltan datos de envío',
    );
    await expect(page.getByTestId('pagos-descarga-PATAGONIA_B2')).toHaveText(
      String(OPCIONES.patagonia),
    );

    // --- «Corregir» lleva al campo exacto del empleado ------------------------------------
    await page.getByTestId('ir-a-revisar-BNA_GT_HABERES').click();
    await expect(page.getByTestId('pantalla-revisar')).toBeVisible();
    await grupo.getByTestId('accion-problema-EDITAR_CAMPO').click();
    const ficha = page.getByTestId('detalle-fila');
    await expect(ficha).toBeVisible();
    await expect(ficha).toContainText(escenario.legajo);
    await expect(ficha.getByTestId('entrada-CBU')).toBeFocused();
    // R2 #4 P3: al terminar la navegación, el campo queda dentro de la vista.
    await expect(ficha.getByTestId('entrada-CBU')).toBeInViewport();
    await ficha.getByTestId('entrada-CBU').fill(escenario.cbuCorrecto);
    await ficha.getByTestId('guardar-CBU').click();
    // Guardado, no «corregido»: lo confirma la conciliación.
    await expect(page.getByTestId('sin-conciliar')).toContainText(
      'Dato del maestro guardado. Volvé a conciliar',
    );
    await expect(page.getByTestId('panel-problemas')).toHaveCount(0);
    await page.getByTestId('boton-conciliar').click();
    await expect(page.getByTestId('problemas-conteo')).toContainText('0 bloquean');
    await expect(page.getByTestId('detalle-fila')).toContainText(escenario.legajo);

    // --- Paso 3 · Descargar ambos bancos ---------------------------------------------------
    await page.getByTestId('continuar-descargar').click();
    await page.getByLabel('Fecha de presentación').fill('20261201');
    await page.getByLabel('Fecha de acreditación').fill('20261204');
    await page.getByLabel('Número de envío').fill('01');
    await page.getByLabel('Concepto del R1').fill('HAB1126');
    await page.getByLabel('Fecha de compensación (Nación)').fill('20261203');
    await page.getByLabel('Nº de envío del día (Nación)').fill('1');
    await page.getByLabel('Información criterio empresa (Nación)').fill('PAGO DE HABERES');
    await page.getByLabel('Referencia unívoca (Nación)').fill('HABERES DIC2026');
    await expect(page.getByTestId('estado-descarga-BNA_GT_HABERES')).toHaveText(
      'Listo para preparar',
    );
    await expect(page.getByTestId('estado-descarga-PATAGONIA_B2')).toHaveText(
      'Listo para preparar',
    );
    // Identificadores breves de los archivos cargados, tal como los muestra Cargar.
    const identificador = async (testid: string) =>
      ((await page.getByTestId(testid).textContent()) ?? '').replace(
        'Identificador del archivo: ',
        '',
      );
    const origen = {
      liquidacion: await identificador('id-archivo-finnegans'),
      maestro: await identificador('id-archivo-maestro'),
    };
    expect(origen.liquidacion).toMatch(/^[0-9a-f]{8}$/);
    expect(origen.maestro).toMatch(/^[0-9a-f]{8}$/);
    const nacion = await entregar(page, 'nacion', 1, origen);
    const patagonia = await entregar(page, 'patagonia', 2, origen);

    // Navegar entre pasos no pierde el historial de manifiestos.
    await irAPaso(page, 'cargar');
    await irAPaso(page, 'revisar');
    await irAPaso(page, 'descargar');
    await expect(page.getByTestId('entrega-tecnica-1-sha256')).toHaveText(nacion.sha256);
    await expect(page.getByTestId('entrega-tecnica-2-sha256')).toHaveText(patagonia.sha256);
    // Un único aviso de homologación visible en toda la página.
    await expect(page.getByRole('note')).toHaveCount(1);
    await expect(page.getByRole('note')).toContainText('No apto para pagos');

    // --- Reiniciar descarta la corrida pero conserva el historial de la sesión -----------
    page.once('dialog', (dialogo) => void dialogo.accept());
    await page.getByTestId('boton-reiniciar').click();
    await expect(page.getByTestId('resumen-carga')).toContainText('Finnegans: pendiente');
    await irAPaso(page, 'descargar');
    await expect(page.getByTestId('entrega-tecnica-1-sha256')).toHaveText(nacion.sha256);
    await expect(page.getByTestId('entrega-tecnica-2-sha256')).toHaveText(patagonia.sha256);

    // --- Intentar salir con trabajo: el navegador pide confirmación -----------------------
    const dialogo = page.waitForEvent('dialog');
    await page.close({ runBeforeUnload: true });
    const aviso = await dialogo;
    expect(aviso.type()).toBe('beforeunload');
    await aviso.dismiss();
    // Se canceló la salida: la sesión y el historial siguen en memoria.
    await expect(page.getByTestId('entrega-tecnica-2')).toBeVisible();
    expect(externas).toEqual([]);
  });

  test('sin trabajo cargado, salir no pide confirmación', async ({ page }) => {
    let dialogos = 0;
    page.on('dialog', (dialogo) => {
      dialogos += 1;
      void dialogo.dismiss();
    });
    await page.goto('/');
    await page.getByTestId('nav-descargar').click();
    const cerrada = page.waitForEvent('close');
    await page.close({ runBeforeUnload: true });
    await cerrada;
    expect(dialogos).toBe(0);
  });
});
