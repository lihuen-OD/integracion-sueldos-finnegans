// F15-H2 (D-106) · e2e del circuito completo en el build de producción con Excel sintéticos NO
// registrados en ninguna lista de huellas: configuración → Finnegans y maestro → selección →
// conciliación → parámetros → preparación → resumen → confirmación → descarga de TXT y
// manifiesto. Valida los bytes descargados con un decodificador independiente contra los
// datos de origen (cuentas e importes) y la coincidencia de SHA y tamaño con el manifiesto.
// También verifica la compatibilidad con F14-E (mismo TXT para el escenario autorizado).
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { expect, test, type Download, type Page } from '@playwright/test';
import { abrirDesplegable, irAPaso } from './navegacion';
import {
  archivosEscenarioTecnico,
  escenarioTecnico,
  ESCENARIO_TECNICO_B,
} from '../fixtures/synthetic/escenarioGeneracionTecnica.ts';
import { textoDeCelda } from '../fixtures/synthetic/escenarios.ts';
import {
  finnegansTxtPatagoniaXlsx,
  maestroTxtPatagoniaXlsx,
  perfilTxtPatagoniaJson,
} from '../fixtures/synthetic/escenarioTxtPatagonia.ts';
import {
  centavosDeCampo,
  decodificarPatagoniaIndependiente,
} from '../integration/decodificadorPatagoniaIndependiente.ts';

const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const SHA_F14E = '9e91052905c1b8b419dd7992e03c2d615a36419cd1d17aaa2c62500b0c923884';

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

interface Insumos {
  readonly perfil: string;
  readonly empresa: string;
  readonly finnegans: Uint8Array;
  readonly maestro: Uint8Array;
  readonly descripcionesPatagonia: number;
  readonly descripcionesBna: number;
}

async function cargarCorrida(page: Page, insumos: Insumos): Promise<void> {
  await page.goto('/');
  await page.getByLabel('¿Ya tenés una configuración guardada?', { exact: true }).setInputFiles({
    name: 'configuracion.json',
    mimeType: 'application/json',
    buffer: Buffer.from(insumos.perfil),
  });
  await expect(page.getByTestId('perfil-activo')).toContainText(insumos.empresa);
  await page.getByLabel('Archivo de la liquidación', { exact: true }).setInputFiles({
    name: 'liquidacion.xlsx',
    mimeType: XLSX_MIME,
    buffer: Buffer.from(insumos.finnegans),
  });
  await page.getByLabel('Archivo del maestro', { exact: true }).setInputFiles({
    name: 'maestro.xlsx',
    mimeType: XLSX_MIME,
    buffer: Buffer.from(insumos.maestro),
  });
  await expect(page.getByTestId('revision-maestro')).toHaveText('Versión del maestro: 0');

  for (let indice = 0; indice < insumos.descripcionesPatagonia; indice += 1) {
    await page
      .getByTestId(`descripcion-patagonia-${String(indice)}`)
      .getByRole('combobox')
      .selectOption('001');
  }
  await page.getByRole('button', { name: 'Aplicar tipos de liquidación Patagonia' }).click();
  for (let indice = 0; indice < insumos.descripcionesBna; indice += 1) {
    await page
      .getByTestId(`descripcion-bna-${String(indice)}`)
      .getByRole('combobox')
      .selectOption('0000');
  }
  await page.getByRole('button', { name: 'Aplicar identificadores de haberes BNA' }).click();

  await page.getByTestId('boton-conciliar').click();
  await expect(page.getByTestId('estado-global')).toHaveText('Conciliación cerrada');

  // F16-B: la preparación y los parámetros están en el paso Descargar; el TXT de prueba F14-E,
  // en «Pruebas de formato».
  await irAPaso(page, 'descargar');
  await abrirDesplegable(page, 'pruebas-formato');
  await page.getByLabel('Fecha de presentación').fill('20261201');
  await page.getByLabel('Fecha de acreditación').fill('20261204');
  await page.getByLabel('Número de envío').fill('01');
  await page.getByLabel('Concepto del R1').fill('HAB1126');
}

function insumosEscenarioB(): Insumos {
  const archivos = archivosEscenarioTecnico(ESCENARIO_TECNICO_B);
  return {
    perfil: archivos.perfil,
    empresa: 'EMPRESA SINTETICA GENERACION TECNICA',
    finnegans: archivos.finnegans,
    maestro: archivos.maestro,
    descripcionesPatagonia: ESCENARIO_TECNICO_B.descripcionesPatagonia.length,
    descripcionesBna: ESCENARIO_TECNICO_B.descripcionesNacion.length,
  };
}

/**
 * Prepara, confirma y descarga: el TXT con la confirmación (una sola descarga por clic) y el
 * manifiesto con un clic explícito separado desde el historial de la sesión (R2 #4 y R2 #5 P2).
 * Devuelve ambas descargas.
 */
async function descargarTecnico(page: Page): Promise<{ txt: Download; manifiesto: Download }> {
  const descargas: Download[] = [];
  page.on('download', (descarga) => {
    descargas.push(descarga);
  });
  await page.getByTestId('preparar-tecnico-patagonia').click();
  await expect(page.getByTestId('resumen-tecnico-patagonia')).toBeVisible();
  await expect(page.getByTestId('descargar-tecnico-patagonia')).toBeDisabled();
  await page.getByTestId('confirmar-revision-tecnico-patagonia').check();
  await page.getByTestId('descargar-tecnico-patagonia').click();
  await expect.poll(() => descargas.length).toBe(1);
  await expect(page.getByTestId('entrega-tecnica-1')).toBeVisible();
  // Ninguna segunda descarga automática.
  await page.waitForTimeout(300);
  expect(descargas).toHaveLength(1);
  await page.getByTestId('descargar-manifiesto-1').click();
  await expect.poll(() => descargas.length).toBe(2);
  const [txt, manifiesto] = descargas as [Download, Download];
  return { txt, manifiesto };
}

test.describe('F15-H2 · generación técnica Patagonia desde Excel compatibles', () => {
  test('circuito completo con Excel no registrados: TXT y manifiesto coinciden con la corrida', async ({
    page,
  }) => {
    const externas = vigilarRed(page);
    await cargarCorrida(page, insumosEscenarioB());

    // La ruta F14-E sigue restringida a escenarios autorizados; la general no.
    await expect(page.getByTestId('txt-corrida-no-autorizada')).toBeVisible();
    const panel = page.getByTestId('panel-generacion-tecnica-patagonia');
    await expect(panel).toContainText('pendiente de homologación');
    await expect(panel).toContainText('no hay garantía de aceptación');

    const { txt, manifiesto } = await descargarTecnico(page);
    const bytes = new Uint8Array(await readFile(await txt.path()));
    const datos = JSON.parse(await readFile(await manifiesto.path(), 'utf8')) as {
      sha256: string;
      cantidadBytes: number;
      nombreArchivo: string;
      cantidadPagos: number;
      importeTotalCentavos: string;
      productivo: boolean;
      aptoParaPresentacionBancaria: boolean;
      homologacion: { estado: string };
    };
    expect(txt.suggestedFilename()).toMatch(
      /^PRUEBA_TECNICA_NO_HOMOLOGADA_PATAGONIA_B2_[0-9A-F]{12}\.TXT$/,
    );
    expect(manifiesto.suggestedFilename()).toBe(
      txt.suggestedFilename().replace(/\.TXT$/, '.MANIFIESTO.json'),
    );
    expect(datos.nombreArchivo).toBe(txt.suggestedFilename());
    expect(bytes.byteLength).toBe(datos.cantidadBytes);
    expect(sha256(bytes)).toBe(datos.sha256);
    await expect(page.getByTestId('entrega-tecnica-1-sha256')).toHaveText(datos.sha256);
    expect(datos).toMatchObject({
      productivo: false,
      aptoParaPresentacionBancaria: false,
      homologacion: { estado: 'PENDIENTE_DE_HOMOLOGACION' },
    });

    // Validación independiente: cada R2 lleva la cuenta y el importe de su fila de origen.
    const { filas, registros } = escenarioTecnico(ESCENARIO_TECNICO_B);
    const cantidad = ESCENARIO_TECNICO_B.patagonia;
    const esperado = filas.slice(0, cantidad).map((fila, indice) => {
      const centavos = BigInt(textoDeCelda(fila.Neto).replace('.', ''));
      return `${textoDeCelda(registros[indice]?.PAT_NUMERO_CUENTA)}|${centavos.toString()}`;
    });
    const archivo = decodificarPatagoniaIndependiente(bytes);
    const r2 = archivo.lotes.flatMap((lote) => lote.r2);
    const obtenido = r2.map(
      (registro) => `${registro.numeroCuenta}|${centavosDeCampo(registro.importe).toString()}`,
    );
    expect(r2).toHaveLength(cantidad);
    expect([...obtenido].sort()).toEqual([...esperado].sort());
    const total = r2.reduce((suma, registro) => suma + centavosDeCampo(registro.importe), 0n);
    expect(total.toString()).toBe(datos.importeTotalCentavos);
    expect(centavosDeCampo(archivo.r0.importeLotes)).toBe(total);
    expect(datos.cantidadPagos).toBe(cantidad);

    // Descarga única: no se reactiva.
    await expect(page.getByTestId('descargar-tecnico-patagonia')).toHaveCount(0);
    await expect(page.getByTestId('produccion-bloqueada-PATAGONIA_B2')).toContainText('Bloqueado');
    expect(externas).toEqual([]);
  });

  test('cambiar un parámetro después de preparar retira el resumen', async ({ page }) => {
    await cargarCorrida(page, insumosEscenarioB());
    await page.getByTestId('preparar-tecnico-patagonia').click();
    await expect(page.getByTestId('resumen-tecnico-patagonia')).toBeVisible();
    await page.getByLabel('Concepto del R1').fill('HAB1127');
    await expect(page.getByTestId('resumen-tecnico-patagonia')).toHaveCount(0);
  });

  test('parámetros incompletos: no genera e informa', async ({ page }) => {
    await cargarCorrida(page, insumosEscenarioB());
    await page.getByLabel('Fecha de acreditación').fill('');
    await page.getByTestId('preparar-tecnico-patagonia').click();
    await expect(page.getByTestId('diagnostico-tecnico-patagonia')).toContainText(
      'parámetros de envío',
    );
    await expect(page.getByTestId('resumen-tecnico-patagonia')).toHaveCount(0);
  });

  test('compatibilidad F14-E: el escenario autorizado produce el mismo TXT por ambas rutas', async ({
    page,
  }) => {
    await cargarCorrida(page, {
      perfil: perfilTxtPatagoniaJson(),
      empresa: 'EMPRESA SINTETICA TXT PATAGONIA',
      finnegans: finnegansTxtPatagoniaXlsx(),
      maestro: maestroTxtPatagoniaXlsx(),
      descripcionesPatagonia: 2,
      descripcionesBna: 1,
    });
    await expect(page.getByTestId('txt-corrida-escenario')).toHaveText('TXT_PATAGONIA_01');
    const { txt } = await descargarTecnico(page);
    const bytes = new Uint8Array(await readFile(await txt.path()));
    expect(sha256(bytes)).toBe(SHA_F14E);
    expect(bytes.byteLength).toBe(1818);
  });
});
