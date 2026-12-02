// F14-A · e2e de la vista previa técnica Patagonia B.2 integrada al recorrido guiado.
// Sube XLSX sintéticos, importa una configuración de empresa v3, aplica el tipo de
// liquidación (R2) por descripción exacta y valida: métricas agregadas, separación de
// datos/decisiones/homologación/parámetros no evaluados, ausencia de descarga y
// actualización al editar el código de dependencia. Nunca genera ni descarga un TXT real.
import { expect, test, type Page } from '@playwright/test';
import { abrirDesplegable, irAPaso } from './navegacion';
import {
  filaFinnegans,
  finnegansXlsx,
  maestroXlsx,
  personas,
  registroPatagonia,
  type RegistroMaestro,
} from '../fixtures/synthetic/escenarios.ts';
import { BANCO_PATAGONIA } from '../fixtures/synthetic/finnegansLike.ts';
import { perfilV3Golden } from '../fixtures/synthetic/goldenPatagonia.ts';
import { createRandom } from '../fixtures/synthetic/identities.ts';

const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

function watch(page: Page) {
  const requests: string[] = [];
  const problems: string[] = [];
  page.on('request', (request) => requests.push(request.url()));
  page.on('pageerror', (error) => problems.push(`pageerror: ${error.name}`));
  page.on('console', (message) => {
    if (message.type() === 'error') {
      problems.push(`console: ${message.text().slice(0, 120)}`);
    }
  });
  return { requests, problems };
}

const external = (urls: readonly string[]) =>
  urls.filter(
    (url) =>
      !url.startsWith('http://127.0.0.1:4173/') &&
      !url.startsWith('blob:') &&
      !url.startsWith('data:'),
  );

interface CorridaPatagonia {
  readonly filas: ReturnType<typeof filaFinnegans>[];
  readonly registros: RegistroMaestro[];
}

function corridaPatagonia(cambios: readonly (Partial<RegistroMaestro> | undefined)[] = []) {
  const random = createRandom(20261116);
  const base = personas(2, 20261116);
  const filas = base.map((persona) => filaFinnegans(persona, { Banco: BANCO_PATAGONIA }));
  const registros = base.map((persona, indice) => ({
    ...registroPatagonia(persona, random),
    ...(cambios[indice] ?? {}),
  }));
  return { filas, registros } satisfies CorridaPatagonia;
}

function corridaConNombreLargo() {
  const random = createRandom(20261116);
  const base = personas(2, 20261116);
  const filas = base.map((persona, indice) =>
    filaFinnegans(persona, {
      Banco: BANCO_PATAGONIA,
      ...(indice === 0 ? { Apellido: 'Fernández Gómez', Nombre: 'María de los Ángeles' } : {}),
    }),
  );
  const registros = base.map((persona) => registroPatagonia(persona, random));
  return { filas, registros } satisfies CorridaPatagonia;
}

function corridaConNombreSinPropuesta() {
  const random = createRandom(20261116);
  const base = personas(2, 20261116);
  const filas = base.map((persona, indice) =>
    filaFinnegans(persona, {
      Banco: BANCO_PATAGONIA,
      ...(indice === 0 ? { Apellido: 'Constantinopla', Nombre: 'Maximiliano' } : {}),
    }),
  );
  const registros = base.map((persona) => registroPatagonia(persona, random));
  return { filas, registros } satisfies CorridaPatagonia;
}

async function importarConfiguracion(page: Page) {
  await page.getByLabel('¿Ya tenés una configuración guardada?', { exact: true }).setInputFiles({
    name: 'configuracion_v3_sintetica.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(perfilV3Golden())),
  });
  await expect(page.getByTestId('perfil-activo')).toContainText('EMPRESA SINTETICA');
}

async function subirCorrida(page: Page, corrida: CorridaPatagonia) {
  await page.goto('/');
  await importarConfiguracion(page);
  await page.getByLabel('Archivo de la liquidación', { exact: true }).setInputFiles({
    name: 'finnegans_patagonia_sintetica.xlsx',
    mimeType: XLSX_MIME,
    buffer: Buffer.from(finnegansXlsx(corrida.filas)),
  });
  await page.getByLabel('Archivo del maestro', { exact: true }).setInputFiles({
    name: 'maestro_patagonia_sintetico.xlsx',
    mimeType: XLSX_MIME,
    buffer: Buffer.from(maestroXlsx(corrida.registros)),
  });
  await expect(page.getByTestId('revision-maestro')).toHaveText('Versión del maestro: 0');
}

/** F16-B: la vista previa está en Descargar › Banco Patagonia › Detalles técnicos. */
async function verVistaPrevia(page: Page) {
  await irAPaso(page, 'descargar');
  await abrirDesplegable(page, 'detalles-banco-PATAGONIA_B2');
}

async function aplicarTipoLiquidacion(page: Page) {
  await page.getByTestId('descripcion-patagonia-0').getByRole('combobox').selectOption('001');
  await page.getByRole('button', { name: 'Aplicar tipos de liquidación Patagonia' }).click();
  await expect(page.getByTestId('resultado-tipo-liquidacion-patagonia')).toContainText(
    '2 filas Patagonia',
  );
}

test.describe('F14-A · vista previa técnica Patagonia B.2', () => {
  test('datos completos: métricas, separación de pendientes y ninguna descarga', async ({
    page,
  }) => {
    const { requests, problems } = watch(page);
    const corrida = corridaPatagonia();
    await subirCorrida(page, corrida);
    await aplicarTipoLiquidacion(page);
    await page.getByTestId('boton-conciliar').click();

    await expect(page.getByTestId('estado-global')).toHaveText('Conciliación cerrada');
    await verVistaPrevia(page);
    const panel = page.getByTestId('vista-previa-patagonia');
    await expect(panel).toBeVisible();
    await expect(page.getByTestId('estado-vista-previa-patagonia')).toHaveText(
      'Datos completos · no apto para enviar',
    );
    await expect(page.getByTestId('vista-previa-sin-descarga')).toContainText(
      'no declara aptitud técnica',
    );
    await expect(panel).toContainText('Asignados');
    await expect(panel).toContainText('Completos');
    await expect(panel).toContainText('Abreviados');
    await expect(page.getByTestId('vista-metrica-abreviados')).toHaveText('0');
    await expect(page.getByTestId('vista-nombres-patagonia-abreviados')).toHaveCount(0);
    await expect(panel).toContainText('Pendientes');
    await expect(panel).toContainText('Importe total');
    await expect(panel).toContainText('Importe asignado');
    await expect(panel).toContainText('Importe representado');
    await expect(panel).toContainText('Importe pendiente');

    await expect(page.getByTestId('vista-datos-faltantes')).toContainText('Sin datos faltantes');
    await expect(page.getByTestId('vista-datos-invalidos')).toContainText('Sin datos inválidos');
    await expect(page.getByTestId('vista-decisiones')).toContainText('Sin decisiones pendientes');
    await expect(page.getByTestId('vista-campos')).toContainText('Sin campos a corregir');
    await expect(page.getByTestId('vista-homologacion')).toContainText('HOMOLOGACION_BANCARIA');
    await expect(page.getByTestId('vista-homologacion')).toContainText('PAT-14');
    // F14-D.2: con la captura del paso 5, los cuatro parámetros se evalúan aparte y lo
    // único que sigue sin evaluar es PAT-14.
    await expect(page.getByTestId('vista-parametros')).toContainText('PAT_14');
    await expect(page.getByTestId('vista-parametros')).not.toContainText('FECHA_PRESENTACION');
    await expect(page.getByTestId('vista-parametros-evaluados')).toContainText(
      'Fecha de presentación',
    );
    await expect(page.getByTestId('vista-parametros-evaluados')).toContainText('Concepto del R1');

    // F14-D.4: simulación del formato físico (2 pagos, 1 lote) y PAT-14 pendiente.
    await expect(page.getByTestId('vista-formato-estructura')).toContainText('simulación');
    await expect(page.getByTestId('vista-formato-encoding')).toHaveText('ASCII sin BOM');
    await expect(page.getByTestId('vista-formato-separador')).toContainText('CRLF');
    await expect(page.getByTestId('vista-formato-final')).toHaveText(
      'CRLF después del último registro',
    );
    await expect(page.getByTestId('vista-formato-registros')).toHaveText(
      'R0: 1 · R1: 1 · R2: 2 · Total: 4',
    );
    await expect(page.getByTestId('vista-formato-bytes')).toHaveText('808 bytes');
    await expect(page.getByTestId('vista-formato-homologacion')).toContainText('PAT-14 pendiente');
    await expect(page.getByTestId('vista-formato-homologacion')).toContainText(
      'no declara el archivo apto para pagos reales',
    );
    await expect(page.getByTestId('vista-formato-fisico').getByRole('button')).toHaveCount(0);
    await expect(page.getByTestId('vista-formato-fisico').getByRole('link')).toHaveCount(0);

    // Nunca hay una acción de descarga dentro de la vista previa.
    await expect(panel.getByRole('button', { name: /descargar/i })).toHaveCount(0);
    await expect(panel.getByRole('link', { name: /descargar/i })).toHaveCount(0);

    expect(problems).toEqual([]);
    expect(external(requests)).toEqual([]);
  });

  test('D-108 · nombre de más de 20: se abrevia automáticamente y no bloquea', async ({ page }) => {
    const corrida = corridaConNombreLargo();
    await subirCorrida(page, corrida);
    await aplicarTipoLiquidacion(page);
    await page.getByTestId('boton-conciliar').click();
    await verVistaPrevia(page);

    await expect(page.getByTestId('estado-vista-previa-patagonia')).toHaveText(
      'Datos completos · no apto para enviar',
    );
    await expect(page.getByTestId('vista-datos-invalidos')).toContainText('Sin datos inválidos');
    await expect(page.getByTestId('vista-decisiones')).toContainText('Sin decisiones pendientes');
    await expect(page.getByTestId('vista-metrica-abreviados')).toHaveText('1');

    const nombres = page.getByTestId('vista-nombres-patagonia');
    await expect(nombres).toContainText('Abreviación pendiente de homologación');
    await expect(page.getByTestId('vista-nombres-patagonia-conteo')).toHaveText(
      '1 de 2 empleado(s) con nombre abreviado automáticamente.',
    );
    await expect(page.getByTestId('vista-nombres-patagonia-abreviados-original-0')).toHaveText(
      'Fernández Gómez María de los Ángeles',
    );
    await expect(page.getByTestId('vista-nombres-patagonia-abreviados-bancario-0')).toContainText(
      'FERNANDEZ GOMEZ M A',
    );
    await expect(page.getByTestId('vista-nombres-patagonia-abreviados-bancario-0')).toContainText(
      '(19/20)',
    );
    // La incidencia por fila no existe: el nombre largo ya no es un problema.
    await expect(page.getByTestId('vista-incidencias')).toContainText(
      'Sin incidencias en filas asignadas',
    );
    await expect(
      page.getByTestId('vista-previa-patagonia').getByRole('button', { name: /descargar/i }),
    ).toHaveCount(0);
  });

  test('D-108 · el caso sin combinación de palabras completas también se representa', async ({
    page,
  }) => {
    const corrida = corridaConNombreSinPropuesta();
    await subirCorrida(page, corrida);
    await aplicarTipoLiquidacion(page);
    await page.getByTestId('boton-conciliar').click();
    await verVistaPrevia(page);

    await expect(page.getByTestId('estado-vista-previa-patagonia')).toHaveText(
      'Datos completos · no apto para enviar',
    );
    await expect(page.getByTestId('vista-nombres-patagonia-abreviados-bancario-0')).toContainText(
      'CONSTANTINOPLA M',
    );
  });

  test('D-108 · el nombre alternativo del editor no reemplaza el nombre del TXT', async ({
    page,
  }) => {
    const corrida = corridaConNombreLargo();
    await subirCorrida(page, corrida);
    await aplicarTipoLiquidacion(page);
    await page.getByTestId('boton-conciliar').click();

    // La ficha muestra el original, su longitud normalizada y el nombre que irá al TXT.
    await page.getByTestId('ver-fila-0').click();
    await expect(page.getByTestId('detalle-fila')).toBeVisible();
    const campo = page.getByTestId('campo-maestro-PAT_NOMBRE_BANCARIO');
    await expect(campo).toContainText('Fernández Gómez María de los Ángeles');
    await expect(campo).toContainText('36 / 20 posiciones');
    await expect(campo).toContainText('abreviación automática «FERNANDEZ GOMEZ M A»');
    await expect(campo).toContainText('PAT-9/P-14 sigue pendiente de homologación');

    await page.getByTestId('boton-editar-PAT_NOMBRE_BANCARIO').click();
    await page.getByTestId('entrada-PAT_NOMBRE_BANCARIO').fill('FERNANDEZ GOMEZ M');
    await page.getByTestId('guardar-PAT_NOMBRE_BANCARIO').click();
    await expect(page.getByTestId('revision-maestro')).toHaveText('Versión del maestro: 1');

    await page.getByTestId('boton-conciliar').click();
    await verVistaPrevia(page);
    await expect(page.getByTestId('estado-vista-previa-patagonia')).toHaveText(
      'Datos completos · no apto para enviar',
    );
    await expect(page.getByTestId('vista-nombres-patagonia-abreviados-bancario-0')).toContainText(
      'FERNANDEZ GOMEZ M A',
    );
    await expect(page.getByTestId('vista-alternativos-no-usados')).toContainText(
      'ese dato no se usa en el TXT',
    );
  });

  test('dependencia faltante: se informa como corrección y no se convierte en pago', async ({
    page,
  }) => {
    const corrida = corridaPatagonia([{ PAT_CODIGO_DEPENDENCIA: null }, undefined]);
    await subirCorrida(page, corrida);
    await aplicarTipoLiquidacion(page);
    await page.getByTestId('boton-conciliar').click();

    await expect(page.getByTestId('estado-vista-previa-patagonia')).toHaveText(
      'Requiere correcciones',
    );
    await expect(page.getByTestId('vista-datos-faltantes')).toContainText('Código de dependencia');
    await expect(page.getByTestId('vista-campos')).toContainText(
      'Código de dependencia · faltante',
    );
    await expect(page.getByTestId('vista-incidencias')).toContainText('Dato de cuenta Patagonia');
    // F16-B: el problema se explica en el paso Revisar con su acción de corrección.
    await expect(page.getByTestId('panel-problemas')).toContainText(
      'Falta el dato «Código de dependencia» de la cuenta Banco Patagonia.',
    );
    // La vista previa sigue sin ofrecer descarga ni declararse apta.
    await verVistaPrevia(page);
    await expect(page.getByTestId('vista-previa-patagonia')).toBeVisible();
    await expect(page.getByTestId('estado-descarga-PATAGONIA_B2')).toHaveText(
      'Necesita correcciones',
    );
    await expect(
      page.getByTestId('vista-previa-patagonia').getByRole('button', { name: /descargar/i }),
    ).toHaveCount(0);
  });

  test('editar la dependencia actualiza la vista sola y conserva la ficha', async ({ page }) => {
    const corrida = corridaPatagonia();
    await subirCorrida(page, corrida);
    await aplicarTipoLiquidacion(page);
    await page.getByTestId('boton-conciliar').click();
    await expect(page.getByTestId('estado-vista-previa-patagonia')).toHaveText(
      'Datos completos · no apto para enviar',
    );

    await page.getByTestId('ver-fila-0').click();
    await expect(page.getByTestId('detalle-fila')).toBeVisible();
    await page.getByTestId('boton-editar-PAT_CODIGO_DEPENDENCIA').click();
    await page.getByTestId('entrada-PAT_CODIGO_DEPENDENCIA').fill('DEP01A');
    await page.getByTestId('guardar-PAT_CODIGO_DEPENDENCIA').click();
    await expect(page.getByTestId('revision-maestro')).toHaveText('Versión del maestro: 1');

    // F16-C: la vista se recalcula con el resultado nuevo, sin «Conciliar», y la ficha sigue.
    await expect(page.getByTestId('aviso-edicion')).toContainText('resultados actualizados');
    await expect(page.getByTestId('conciliacion-vigente')).toBeVisible();
    await expect(page.getByTestId('estado-vista-previa-patagonia')).toHaveText(
      'Datos completos · no apto para enviar',
    );
    await expect(page.getByTestId('datos-maestro')).toContainText('DEP01A');
  });

  test('dependencia inválida en el editor: se rechaza sin invalidar la conciliación', async ({
    page,
  }) => {
    const corrida = corridaPatagonia();
    await subirCorrida(page, corrida);
    await aplicarTipoLiquidacion(page);
    await page.getByTestId('boton-conciliar').click();
    await expect(page.getByTestId('estado-vista-previa-patagonia')).toHaveText(
      'Datos completos · no apto para enviar',
    );

    await page.getByTestId('ver-fila-0').click();
    await page.getByTestId('boton-editar-PAT_CODIGO_DEPENDENCIA').click();
    await page.getByTestId('entrada-PAT_CODIGO_DEPENDENCIA').fill('DEP-01');
    await page.getByTestId('guardar-PAT_CODIGO_DEPENDENCIA').click();

    await expect(page.getByTestId('error-edicion-PAT_CODIGO_DEPENDENCIA')).toContainText(
      'caracteres no permitidos',
    );
    await expect(page.getByTestId('revision-maestro')).toHaveText('Versión del maestro: 0');
    // Un rechazo no invalida la conciliación vigente ni oculta la vista previa.
    await expect(page.getByTestId('conciliacion-vigente')).toBeVisible();
    await verVistaPrevia(page);
    await expect(page.getByTestId('vista-previa-patagonia')).toBeVisible();
  });
});
