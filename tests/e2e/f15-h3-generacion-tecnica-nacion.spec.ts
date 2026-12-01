// F15-H3 (D-106) · e2e del circuito completo de Banco Nación GT200 en el build de producción
// con Excel sintéticos NO registrados en ninguna lista de huellas: configuración → Finnegans y
// maestro → selección → conciliación → parámetros Nación → preparación → resumen → confirmación
// → descarga del TXT → manifiesto con clic separado. Valida los bytes con un decodificador
// independiente (docs/04 §2.2) contra las filas de origen (cuenta, importe y CUIL) y la
// coincidencia de SHA y tamaño con el manifiesto. También verifica la convivencia con Patagonia.
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { expect, test, type Download, type Page } from '@playwright/test';
import { irAPaso } from './navegacion';
import {
  archivosEscenarioTecnico,
  escenarioTecnico,
  ESCENARIO_TECNICO_A,
  ESCENARIO_TECNICO_B,
  type OpcionesEscenarioTecnico,
} from '../fixtures/synthetic/escenarioGeneracionTecnica.ts';
import { textoDeCelda } from '../fixtures/synthetic/escenarios.ts';
import {
  centavosBna,
  decodificarBnaIndependiente,
} from '../integration/decodificadorBnaIndependiente.ts';

const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const INFO_CRITERIO = 'PAGO DE HABERES';
const REFERENCIA = 'HABERES DIC2026';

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

async function cargarCorrida(page: Page, opciones: OpcionesEscenarioTecnico): Promise<void> {
  const archivos = archivosEscenarioTecnico(opciones);
  await page.goto('/');
  await page.getByLabel('¿Ya tenés una configuración guardada?', { exact: true }).setInputFiles({
    name: 'configuracion.json',
    mimeType: 'application/json',
    buffer: Buffer.from(archivos.perfil),
  });
  await expect(page.getByTestId('perfil-activo')).toContainText(
    'EMPRESA SINTETICA GENERACION TECNICA',
  );
  await page.getByLabel('Archivo de la liquidación', { exact: true }).setInputFiles({
    name: 'liquidacion.xlsx',
    mimeType: XLSX_MIME,
    buffer: Buffer.from(archivos.finnegans),
  });
  await page.getByLabel('Archivo del maestro', { exact: true }).setInputFiles({
    name: 'maestro.xlsx',
    mimeType: XLSX_MIME,
    buffer: Buffer.from(archivos.maestro),
  });
  await expect(page.getByTestId('revision-maestro')).toHaveText('Versión del maestro: 0');

  for (let indice = 0; indice < opciones.descripcionesPatagonia.length; indice += 1) {
    await page
      .getByTestId(`descripcion-patagonia-${String(indice)}`)
      .getByRole('combobox')
      .selectOption('001');
  }
  await page.getByRole('button', { name: 'Aplicar tipos de liquidación Patagonia' }).click();
  for (let indice = 0; indice < opciones.descripcionesNacion.length; indice += 1) {
    await page
      .getByTestId(`descripcion-bna-${String(indice)}`)
      .getByRole('combobox')
      .selectOption('0000');
  }
  await page.getByRole('button', { name: 'Aplicar identificadores de haberes BNA' }).click();

  await page.getByTestId('boton-conciliar').click();
  await expect(page.getByTestId('estado-global')).toHaveText('Conciliación cerrada');

  // F16-B: parámetros y preparación de cada banco están en el paso Descargar.
  await irAPaso(page, 'descargar');
  await page.getByLabel('Fecha de compensación (Nación)').fill('20261203');
  await page.getByLabel('Nº de envío del día (Nación)').fill('1');
  await page.getByLabel('Información criterio empresa (Nación)').fill(INFO_CRITERIO);
  await page.getByLabel('Referencia unívoca (Nación)').fill(REFERENCIA);
}

/** Prepara, confirma y descarga el TXT; luego el manifiesto con un clic separado. */
async function descargarTecnico(
  page: Page,
  sufijo: 'nacion' | 'patagonia',
  entrega = 1,
): Promise<{ txt: Download; manifiesto: Download }> {
  const descargas: Download[] = [];
  const escuchar = (descarga: Download) => {
    descargas.push(descarga);
  };
  page.on('download', escuchar);
  await page.getByTestId(`preparar-tecnico-${sufijo}`).click();
  await expect(page.getByTestId(`resumen-tecnico-${sufijo}`)).toBeVisible();
  await expect(page.getByTestId(`descargar-tecnico-${sufijo}`)).toBeDisabled();
  await page.getByTestId(`confirmar-revision-tecnico-${sufijo}`).check();
  await page.getByTestId(`descargar-tecnico-${sufijo}`).click();
  await expect.poll(() => descargas.length).toBe(1);
  await expect(page.getByTestId(`entrega-tecnica-${String(entrega)}`)).toBeVisible();
  // Ninguna segunda descarga automática.
  await page.waitForTimeout(300);
  expect(descargas).toHaveLength(1);
  await page.getByTestId(`descargar-manifiesto-${String(entrega)}`).click();
  await expect.poll(() => descargas.length).toBe(2);
  page.off('download', escuchar);
  const [txt, manifiesto] = descargas as [Download, Download];
  return { txt, manifiesto };
}

interface ManifiestoLeido {
  readonly sha256: string;
  readonly cantidadBytes: number;
  readonly nombreArchivo: string;
  readonly cantidadPagos: number;
  readonly importeTotalCentavos: string;
  readonly productivo: boolean;
  readonly aptoParaPresentacionBancaria: boolean;
  readonly homologacion: { readonly estado: string };
}

test.describe('F15-H3 · generación técnica Banco Nación desde Excel compatibles', () => {
  for (const [nombre, opciones] of [
    ['A', ESCENARIO_TECNICO_A],
    ['B', ESCENARIO_TECNICO_B],
  ] as const) {
    test(`circuito completo con Excel no registrados (${nombre}): TXT y manifiesto coinciden con la corrida`, async ({
      page,
    }) => {
      const externas = vigilarRed(page);
      await cargarCorrida(page, opciones);

      const panel = page.getByTestId('panel-generacion-tecnica-nacion');
      await expect(panel).toContainText('pendiente de homologación');
      await expect(panel).toContainText('no hay garantía de aceptación');

      const { txt, manifiesto } = await descargarTecnico(page, 'nacion');
      const bytes = new Uint8Array(await readFile(await txt.path()));
      const texto = await readFile(await manifiesto.path(), 'utf8');
      const datos = JSON.parse(texto) as ManifiestoLeido;
      expect(txt.suggestedFilename()).toMatch(
        /^PRUEBA_TECNICA_NO_HOMOLOGADA_BNA_GT200_[0-9A-F]{12}\.TXT$/,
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
      // Privacidad: los campos libres no salen en el manifiesto.
      expect(texto).not.toContain(INFO_CRITERIO);
      expect(texto).not.toContain(REFERENCIA);

      // Validación independiente: cada R2 lleva la cuenta, el importe y el CUIL de su fila.
      const { filas, registros } = escenarioTecnico(opciones);
      const desde = opciones.patagonia;
      const esperado = filas.slice(desde).map((fila, indice) => {
        const centavos = BigInt(textoDeCelda(fila.Neto).replace('.', ''));
        const cbu = textoDeCelda(registros[desde + indice]?.CBU);
        const cuil = textoDeCelda(fila.Cuil).replace(/[^0-9]/g, '');
        return `${cbu}|${centavos.toString()}|${cuil}`;
      });
      const archivo = decodificarBnaIndependiente(bytes);
      const obtenido = archivo.r2.map(
        (registro) =>
          `${registro.cbu}|${centavosBna(registro.importe).toString()}|${registro.identificacion.trimEnd()}`,
      );
      expect(archivo.r2).toHaveLength(opciones.nacion);
      expect([...obtenido].sort()).toEqual([...esperado].sort());
      expect(archivo.r2.every((registro) => registro.referencia === REFERENCIA)).toBe(true);
      const total = archivo.r2.reduce((suma, registro) => suma + centavosBna(registro.importe), 0n);
      expect(total.toString()).toBe(datos.importeTotalCentavos);
      expect(centavosBna(archivo.r3.totalImporte)).toBe(total);
      expect(Number(archivo.r3.cantidadR2)).toBe(opciones.nacion);
      expect(datos.cantidadPagos).toBe(opciones.nacion);
      expect(archivo.r1).toMatchObject({
        fechaCompensacion: '20261203',
        infoCriterioEmpresa: INFO_CRITERIO.padEnd(20, ' '),
        tipoPagos: 'SUE',
        clasePagos: '1',
      });

      // Descarga única: no se reactiva; la producción sigue bloqueada; sin red externa.
      await expect(page.getByTestId('descargar-tecnico-nacion')).toHaveCount(0);
      await expect(page.getByTestId('produccion-bloqueada-BNA_GT_HABERES')).toContainText(
        'Bloqueado',
      );
      expect(externas).toEqual([]);
    });
  }

  test('Nación y Patagonia en la misma corrida: cada banco entrega su propio TXT y manifiesto', async ({
    page,
  }) => {
    await cargarCorrida(page, ESCENARIO_TECNICO_A);
    await page.getByLabel('Fecha de presentación').fill('20261201');
    await page.getByLabel('Fecha de acreditación').fill('20261204');
    await page.getByLabel('Número de envío').fill('01');
    await page.getByLabel('Concepto del R1').fill('HAB1126');

    const nacion = await descargarTecnico(page, 'nacion');
    const patagonia = await descargarTecnico(page, 'patagonia', 2);
    for (const [{ txt, manifiesto }, prefijo] of [
      [nacion, 'BNA_GT200'],
      [patagonia, 'PATAGONIA_B2'],
    ] as const) {
      expect(txt.suggestedFilename()).toContain(prefijo);
      const bytes = new Uint8Array(await readFile(await txt.path()));
      const datos = JSON.parse(await readFile(await manifiesto.path(), 'utf8')) as ManifiestoLeido;
      expect(sha256(bytes)).toBe(datos.sha256);
      expect(datos.nombreArchivo).toBe(txt.suggestedFilename());
    }
    // La entrega Nación no se sobrescribe con la entrega posterior de Patagonia.
    await expect(page.getByTestId('entrega-tecnica-1-nombre')).toHaveText(
      nacion.txt.suggestedFilename(),
    );
  });

  test('R2 #5 P2: cargar otra liquidación después de descargar conserva el manifiesto', async ({
    page,
  }) => {
    await cargarCorrida(page, ESCENARIO_TECNICO_B);
    const descargas: Download[] = [];
    page.on('download', (descarga) => {
      descargas.push(descarga);
    });
    await page.getByTestId('preparar-tecnico-nacion').click();
    await page.getByTestId('confirmar-revision-tecnico-nacion').check();
    await page.getByTestId('descargar-tecnico-nacion').click();
    await expect.poll(() => descargas.length).toBe(1);
    const [txt] = descargas as [Download];

    // Otra liquidación: la conciliación deja de estar vigente y el panel de generación se
    // desmonta, pero el historial de la sesión conserva el manifiesto del TXT ya solicitado.
    // F16-B: el reemplazo se hace en Cargar y, con selecciones aplicadas, pide confirmación.
    await irAPaso(page, 'cargar');
    await page.getByLabel('Archivo de la liquidación', { exact: true }).setInputFiles({
      name: 'otra-liquidacion.xlsx',
      mimeType: XLSX_MIME,
      buffer: Buffer.from(archivosEscenarioTecnico(ESCENARIO_TECNICO_A).finnegans),
    });
    await expect(page.getByTestId('perdidas-reemplazo')).toContainText(
      'Las selecciones aplicadas de identificador de haberes de Banco Nación.',
    );
    // Mientras la confirmación está pendiente nada cambia: el panel sigue montado.
    await expect(page.getByTestId('panel-generacion-tecnica-nacion')).toHaveCount(1);
    await page.getByTestId('confirmar-reemplazo').click();
    await expect(page.getByTestId('panel-generacion-tecnica-nacion')).toHaveCount(0);
    await irAPaso(page, 'descargar');
    await expect(page.getByTestId('entrega-tecnica-1-nombre')).toHaveText(txt.suggestedFilename());
    await page.getByTestId('descargar-manifiesto-1').click();
    await expect.poll(() => descargas.length).toBe(2);
    const [, manifiesto] = descargas as [Download, Download];
    const bytes = new Uint8Array(await readFile(await txt.path()));
    const datos = JSON.parse(await readFile(await manifiesto.path(), 'utf8')) as ManifiestoLeido;
    expect(datos.nombreArchivo).toBe(txt.suggestedFilename());
    expect(datos.cantidadBytes).toBe(bytes.byteLength);
    expect(datos.sha256).toBe(sha256(bytes));
    // El historial no ofrece volver a descargar el TXT.
    await expect(page.getByTestId('historial-entregas-tecnicas').getByRole('button')).toHaveText([
      'Descargar manifiesto',
      'Descartar',
      'Limpiar historial',
    ]);
  });

  test('cambiar un parámetro Nación después de preparar retira el resumen', async ({ page }) => {
    await cargarCorrida(page, ESCENARIO_TECNICO_B);
    await page.getByTestId('preparar-tecnico-nacion').click();
    await expect(page.getByTestId('resumen-tecnico-nacion')).toBeVisible();
    await page.getByLabel('Referencia unívoca (Nación)').fill('OTRA REFERENCIA');
    await expect(page.getByTestId('resumen-tecnico-nacion')).toHaveCount(0);
  });

  test('parámetros Nación inválidos: no genera e informa', async ({ page }) => {
    await cargarCorrida(page, ESCENARIO_TECNICO_B);
    await page.getByLabel('Información criterio empresa (Nación)').fill('haberes');
    await expect(page.getByTestId('param-bna-infoCriterioEmpresa-mensaje')).toContainText('BNA-8');
    await page.getByTestId('preparar-tecnico-nacion').click();
    await expect(page.getByTestId('diagnostico-tecnico-nacion')).toContainText(
      'parámetros de envío de Banco Nación',
    );
    await expect(page.getByTestId('resumen-tecnico-nacion')).toHaveCount(0);
  });
});
