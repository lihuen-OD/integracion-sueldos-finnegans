// F14-D.1 · e2e de la captura de parámetros de envío Patagonia B.2 en el paso 5.
// Cubre: presencia de la sección sin resultados, propuesta de fecha de hoy en Argentina,
// validación local de los cuatro campos (forma, calendario, rango 01–97, longitud del
// concepto), conservación de lo capturado durante la sesión y ausencia de descargas,
// generación o llamadas externas. Nunca genera ni descarga un TXT real.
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

/** Fecha de hoy en Argentina, calculada en la prueba con el mismo criterio de zona horaria. */
function hoyArgentina(): string {
  const partes = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Argentina/Buenos_Aires',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const obtener = (tipo: string) => partes.find((parte) => parte.type === tipo)?.value ?? '';
  return `${obtener('year')}${obtener('month')}${obtener('day')}`;
}

async function importarConfiguracion(page: Page) {
  await page.getByLabel('¿Ya tenés una configuración guardada?', { exact: true }).setInputFiles({
    name: 'configuracion_v3_sintetica.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(perfilV3Golden())),
  });
  await expect(page.getByTestId('perfil-activo')).toContainText('EMPRESA SINTETICA');
}

async function subirCorridaPatagonia(page: Page) {
  const random = createRandom(20261127);
  const base = personas(2, 20261127);
  const filas = base.map((persona) => filaFinnegans(persona, { Banco: BANCO_PATAGONIA }));
  const registros: RegistroMaestro[] = base.map((persona) => registroPatagonia(persona, random));
  await page.goto('/');
  await importarConfiguracion(page);
  await page.getByLabel('Archivo de la liquidación', { exact: true }).setInputFiles({
    name: 'finnegans_parametros_sintetico.xlsx',
    mimeType: XLSX_MIME,
    buffer: Buffer.from(finnegansXlsx(filas)),
  });
  await page.getByLabel('Archivo del maestro', { exact: true }).setInputFiles({
    name: 'maestro_parametros_sintetico.xlsx',
    mimeType: XLSX_MIME,
    buffer: Buffer.from(maestroXlsx(registros)),
  });
  await expect(page.getByTestId('revision-maestro')).toHaveText('Versión del maestro: 0');
}

async function conciliar(page: Page) {
  await page.getByTestId('descripcion-patagonia-0').getByRole('combobox').selectOption('001');
  await page.getByRole('button', { name: 'Aplicar tipos de liquidación Patagonia' }).click();
  await expect(page.getByTestId('resultado-tipo-liquidacion-patagonia')).toContainText(
    '2 filas Patagonia',
  );
  await page.getByTestId('boton-conciliar').click();
  await expect(page.getByTestId('estado-global')).toHaveText('Conciliación cerrada');
}

test.describe('F14-D.1 · parámetros de envío Patagonia B.2 en el paso 5', () => {
  test('captura visible sin resultados, con propuesta de fecha y validación local', async ({
    page,
  }) => {
    const { requests, problems } = watch(page);
    await page.goto('/');
    // F16-B: los parámetros de envío están en la tarjeta del banco, en el paso Descargar.
    await irAPaso(page, 'descargar');

    const panel = page.getByTestId('panel-parametros-envio-patagonia');
    await panel.scrollIntoViewIfNeeded();
    await expect(panel).toBeVisible();

    // La sección se consulta aunque no haya conciliación ni resultados.
    await expect(page.getByTestId('paso-resultados')).toContainText(
      'Todavía no hay un resultado vigente',
    );
    await expect(page.getByTestId('param-envio-propuesta-fecha')).toHaveText(
      `Hoy en Argentina: ${hoyArgentina()} · propuesta`,
    );
    await expect(page.getByLabel('Fecha de presentación')).toHaveValue(hoyArgentina());
    await expect(page.getByLabel('Fecha de acreditación')).toHaveValue('');
    await expect(page.getByLabel('Número de envío')).toHaveValue('');
    await expect(page.getByLabel('Concepto del R1')).toHaveValue('');
    await expect(page.getByTestId('param-envio-fechaAcreditacion-mensaje')).toHaveText(
      'Falta completar.',
    );

    // Formato AAAAMMDD distinto de fecha existente en el calendario.
    await page.getByLabel('Fecha de presentación').fill('2026111');
    await expect(page.getByTestId('param-envio-fechaPresentacion-mensaje')).toContainText(
      'se esperan 8 dígitos AAAAMMDD',
    );
    await page.getByLabel('Fecha de presentación').fill('20260230');
    await expect(page.getByTestId('param-envio-fechaPresentacion-mensaje')).toContainText(
      'no existe en el calendario',
    );
    await page.getByLabel('Fecha de presentación').fill('20261201');
    await expect(page.getByTestId('param-envio-fechaPresentacion-mensaje')).toContainText(
      'Formato válido',
    );

    // Número de envío: rango técnico provisional 01–97 (PAT-5).
    await page.getByLabel('Número de envío').fill('00');
    await expect(page.getByTestId('param-envio-numeroEnvio-mensaje')).toContainText(
      'Ingresá un número de envío entre 01 y 97. Debe coincidir con el informado en la plataforma de Banco Patagonia.',
    );
    await page.getByLabel('Número de envío').fill('97');
    await expect(page.getByTestId('param-envio-numeroEnvio-mensaje')).toContainText(
      'Formato válido',
    );

    // Concepto del R1: hasta 10 posiciones, distinto del tipo de liquidación (R2).
    await expect(panel).toContainText('NO es el tipo de liquidación (R2)');
    await page.getByLabel('Concepto del R1').fill('HAB0500XXXX');
    await expect(page.getByTestId('param-envio-concepto-mensaje')).toContainText(
      'Supera las 10 posiciones',
    );
    // F14-D.3 (PC-12 parcial): signos y minúsculas se rechazan sin corregirse solos.
    await page.getByLabel('Concepto del R1').fill('HAB.05/00');
    await expect(page.getByTestId('param-envio-concepto-mensaje')).toContainText(
      'Solo se admiten letras mayúsculas A–Z, números 0–9 y espacios',
    );
    await expect(page.getByLabel('Concepto del R1')).toHaveValue('HAB.05/00');
    await page.getByLabel('Concepto del R1').fill('HAB  05');
    await expect(page.getByTestId('param-envio-concepto-mensaje')).toContainText('ni consecutivos');
    await page.getByLabel('Concepto del R1').fill('HAB0500');
    await page.getByLabel('Fecha de acreditación').fill('20261230');

    // Completar los cuatro campos no declara el envío listo.
    await expect(page.getByTestId('parametros-envio-resumen')).toContainText(
      'no significa que el envío esté listo',
    );
    await expect(page.getByTestId('parametros-envio-resumen')).toContainText(
      'PAT-5, PAT-12 y PAT-14',
    );

    // Sin acciones de descarga, generación ni presentación dentro de la captura.
    await expect(panel.getByRole('button')).toHaveCount(0);
    await expect(panel.getByRole('link')).toHaveCount(0);

    expect(problems).toEqual([]);
    expect(external(requests)).toEqual([]);
  });

  test('los parámetros se conservan durante la sesión y no invalidan los resultados', async ({
    page,
  }) => {
    const { requests, problems } = watch(page);
    await subirCorridaPatagonia(page);
    await conciliar(page);
    await expect(page.getByTestId('panel-resumen')).toBeVisible();

    // F16-B: la vista previa está en Descargar › Banco Patagonia › Detalles técnicos.
    await irAPaso(page, 'descargar');
    await abrirDesplegable(page, 'detalles-banco-PATAGONIA_B2');
    const vistaPrevia = page.getByTestId('vista-previa-patagonia');
    await expect(vistaPrevia).toBeVisible();

    await page.getByLabel('Fecha de acreditación').fill('20261230');
    await page.getByLabel('Número de envío').fill('01');
    await page.getByLabel('Concepto del R1').fill('HAB0500');
    await expect(page.getByTestId('parametros-envio-resumen')).toContainText(
      'Los cuatro campos tienen formato válido',
    );

    // Navegar entre pasos y volver no pierde lo capturado.
    await irAPaso(page, 'cargar');
    await irAPaso(page, 'descargar');
    await expect(page.getByLabel('Fecha de acreditación')).toHaveValue('20261230');
    await expect(page.getByLabel('Número de envío')).toHaveValue('01');
    await expect(page.getByLabel('Concepto del R1')).toHaveValue('HAB0500');

    // Los resultados y la vista previa siguen vigentes: la captura no los invalidó.
    await expect(vistaPrevia).toBeVisible();
    await expect(page.getByTestId('vista-previa-patagonia')).toContainText('Asignados');
    await expect(page.getByTestId('conciliacion-vigente')).toBeVisible();
    await irAPaso(page, 'revisar');
    await expect(page.getByTestId('panel-resumen')).toBeVisible();

    expect(problems).toEqual([]);
    expect(external(requests)).toEqual([]);
  });
});

test.describe('F14-D.2 · evaluación de los parámetros en la vista previa Patagonia', () => {
  test('la vista previa clasifica, sigue los cambios y nunca habilita descarga', async ({
    page,
  }) => {
    const { requests, problems } = watch(page);
    const descargas: string[] = [];
    page.on('download', (descarga) => descargas.push(descarga.suggestedFilename()));
    await subirCorridaPatagonia(page);
    await conciliar(page);
    await irAPaso(page, 'descargar');
    await abrirDesplegable(page, 'detalles-banco-PATAGONIA_B2');

    const vistaPrevia = page.getByTestId('vista-previa-patagonia');
    const evaluados = page.getByTestId('vista-parametros-evaluados');
    const estado = (codigo: string) => page.getByTestId(`vista-parametro-${codigo}-estado`);
    await expect(evaluados).toBeVisible();
    const estadoVista = await page.getByTestId('estado-vista-previa-patagonia').textContent();
    const propuestas = await page.getByTestId('vista-metrica-propuestas').textContent();

    // Inicio de la corrida: fecha propuesta evaluada; el resto faltante, sin defaults.
    await expect(estado('FECHA_PRESENTACION')).toHaveText('Válido técnico');
    await expect(estado('FECHA_ACREDITACION')).toHaveText('Faltante');
    await expect(estado('NUMERO_ENVIO')).toHaveText('Faltante');
    await expect(estado('CONCEPTO_R1')).toHaveText('Faltante');
    await expect(page.getByTestId('vista-parametros')).toContainText('PAT_14');

    // Inválidos: fecha inexistente, número fuera de rango y concepto con caracteres no ASCII.
    await page.getByLabel('Fecha de presentación').fill('20261131');
    await page.getByLabel('Fecha de acreditación').fill('20260230');
    await page.getByLabel('Número de envío').fill('99');
    await page.getByLabel('Concepto del R1').fill('AÑO 2026');
    await expect(estado('FECHA_PRESENTACION')).toHaveText('Inválido');
    await expect(estado('FECHA_ACREDITACION')).toHaveText('Inválido');
    await expect(estado('NUMERO_ENVIO')).toHaveText('Inválido');
    await expect(estado('CONCEPTO_R1')).toHaveText('Inválido');
    await expect(page.getByTestId('vista-parametros-conteo')).toHaveText(
      '0 válidos técnicos · 0 faltantes · 4 inválidos',
    );

    // Corregidos: válidos técnicos, con homologación aparte y PAT-14 visible.
    await page.getByLabel('Fecha de presentación').fill('20261130');
    await page.getByLabel('Fecha de acreditación').fill('20261201');
    await page.getByLabel('Número de envío').fill('01');
    await page.getByLabel('Concepto del R1').fill('HABERES');
    await expect(page.getByTestId('vista-parametros-conteo')).toHaveText(
      '4 válidos técnicos · 0 faltantes · 0 inválidos',
    );
    await expect(page.getByTestId('vista-parametro-NUMERO_ENVIO')).toContainText(
      'plataforma del banco',
    );
    await expect(page.getByTestId('vista-parametro-CONCEPTO_R1')).toContainText('R2');
    const homologacion = page.getByTestId('vista-parametros-homologacion');
    await expect(homologacion).toContainText('PAT-5');
    await expect(homologacion).toContainText('PAT-12');
    await expect(homologacion).toContainText('PAT-14');
    await expect(page.getByTestId('vista-parametros')).toContainText('PAT_14');
    await expect(page.getByTestId('vista-parametros-alcance')).toContainText(
      'no significa que el envío esté listo',
    );

    // El estado y las métricas de la vista previa no cambian por los parámetros.
    await expect(page.getByTestId('estado-vista-previa-patagonia')).toHaveText(estadoVista ?? '');
    await expect(page.getByTestId('vista-metrica-propuestas')).toHaveText(propuestas ?? '');
    await expect(page.getByTestId('estado-global')).toHaveText('Conciliación cerrada');
    await expect(page.getByTestId('conciliacion-vigente')).toBeVisible();

    // Nunca hay una acción de descarga ni una descarga efectiva desde la vista previa.
    await expect(vistaPrevia.getByRole('button', { name: /descargar/i })).toHaveCount(0);
    await expect(vistaPrevia.getByRole('link', { name: /descargar/i })).toHaveCount(0);
    expect(descargas).toEqual([]);

    expect(problems).toEqual([]);
    expect(external(requests)).toEqual([]);
  });
});
