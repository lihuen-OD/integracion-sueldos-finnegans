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
    await expect(panel).toContainText('Propuestas');
    await expect(page.getByTestId('vista-metrica-propuestas')).toHaveText('0');
    await expect(page.getByTestId('vista-propuestas-nombre')).toHaveCount(0);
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

  test('nombre de más de 20: propuesta automática provisional sin truncar', async ({ page }) => {
    const corrida = corridaConNombreLargo();
    await subirCorrida(page, corrida);
    await aplicarTipoLiquidacion(page);
    await page.getByTestId('boton-conciliar').click();

    await expect(page.getByTestId('estado-vista-previa-patagonia')).toHaveText(
      'Requiere decisiones',
    );
    await expect(page.getByTestId('vista-datos-invalidos')).toContainText('Sin datos inválidos');
    await expect(page.getByTestId('vista-decisiones')).toContainText('palabras completas');
    await expect(page.getByTestId('vista-decisiones')).toContainText('PAT-9/P-14');

    // F14-C.2: la fila larga se abrevia automáticamente, conservando el original.
    await expect(page.getByTestId('vista-metrica-propuestas')).toHaveText('1');
    const propuestas = page.getByTestId('vista-propuestas-nombre');
    await expect(propuestas).toContainText('Propuestas automáticas de abreviación (provisional)');
    await expect(propuestas).toContainText('No es una regla aprobada');
    await expect(page.getByTestId('vista-propuesta-original-0')).toHaveText(
      'Fernández Gómez María de los Ángeles',
    );
    await expect(page.getByTestId('vista-propuesta-valor-0')).toContainText('FERNANDEZ MARIA');
    await expect(page.getByTestId('vista-propuesta-valor-0')).toContainText('15 / 20');
    await expect(page.getByTestId('vista-propuesta-motivo-0')).toContainText(
      'No se truncó ninguna palabra',
    );

    // Con una propuesta segura, la simulación de nombre vacío queda vacía.
    await expect(page.getByTestId('vista-simulacion-filas')).toHaveText('0');
    await expect(page.getByTestId('vista-simulacion-nombre-vacio')).toContainText(
      'No hay filas para simular',
    );
    // La incidencia por fila no repite el nombre; el original solo se muestra en la
    // propuesta, para revisión explícita.
    await expect(page.getByTestId('vista-incidencias')).not.toContainText('Fernández');
    await expect(page.getByTestId('vista-incidencias')).not.toContainText('FERNANDEZ MARIA');
    await expect(
      page.getByTestId('vista-previa-patagonia').getByRole('button', { name: /descargar/i }),
    ).toHaveCount(0);
  });

  test('nombre sin propuesta segura: simulación de vacío y revisión manual', async ({ page }) => {
    const corrida = corridaConNombreSinPropuesta();
    await subirCorrida(page, corrida);
    await aplicarTipoLiquidacion(page);
    await page.getByTestId('boton-conciliar').click();

    await expect(page.getByTestId('estado-vista-previa-patagonia')).toHaveText(
      'Requiere decisiones',
    );
    await expect(page.getByTestId('vista-propuestas-nombre')).toHaveCount(0);
    await expect(page.getByTestId('vista-decisiones')).toContainText('20 posiciones');
    await expect(page.getByTestId('vista-decisiones')).toContainText('No se trunca');
    await expect(page.getByTestId('vista-incidencias')).toContainText(
      'Apellido y nombre supera las 20 posiciones de Patagonia',
    );
    const simulacion = page.getByTestId('vista-simulacion-nombre-vacio');
    await expect(simulacion).toContainText('Simulación: «Apellido y Nombre» vacío (hipótesis)');
    await expect(page.getByTestId('vista-simulacion-filas')).toHaveText('1');
    await expect(simulacion).toContainText('20 espacios en blanco');
    const campoSimulado = await page.getByTestId('vista-simulacion-campo').textContent();
    expect(campoSimulado).toBe(' '.repeat(20));
    await expect(simulacion).not.toContainText('Constantinopla');
    await expect(simulacion).not.toContainText('Maximiliano');
    await expect(
      page.getByTestId('vista-previa-patagonia').getByRole('button', { name: /descargar/i }),
    ).toHaveCount(0);
  });

  test('nombre alternativo del editor: representación provisional y PAT-9 pendiente', async ({
    page,
  }) => {
    const corrida = corridaConNombreLargo();
    await subirCorrida(page, corrida);
    await aplicarTipoLiquidacion(page);
    await page.getByTestId('boton-conciliar').click();
    await expect(page.getByTestId('estado-vista-previa-patagonia')).toHaveText(
      'Requiere decisiones',
    );
    // Antes de cargar la alternativa, la fila larga tiene una propuesta automática
    // provisional y no se simula el campo vacío.
    await expect(page.getByTestId('vista-metrica-propuestas')).toHaveText('1');
    await expect(page.getByTestId('vista-propuesta-valor-0')).toContainText('FERNANDEZ MARIA');
    await expect(page.getByTestId('vista-simulacion-filas')).toHaveText('0');
    await expect(page.getByTestId('vista-simulacion-nombre-vacio')).toContainText(
      'No hay filas para simular',
    );

    // El detalle muestra el nombre original de Finnegans, su longitud normalizada, el
    // límite de 20 y la advertencia de que la homologación sigue pendiente.
    await page.getByTestId('ver-fila-0').click();
    await expect(page.getByTestId('detalle-fila')).toBeVisible();
    const campo = page.getByTestId('campo-maestro-PAT_NOMBRE_BANCARIO');
    await expect(campo).toContainText('Fernández Gómez María de los Ángeles');
    await expect(campo).toContainText('36 / 20 posiciones');
    await expect(campo).toContainText('PAT-9/P-14 sigue pendiente de homologación');

    await page.getByTestId('boton-editar-PAT_NOMBRE_BANCARIO').click();
    await page.getByTestId('entrada-PAT_NOMBRE_BANCARIO').fill('FERNANDEZ GOMEZ M');
    await page.getByTestId('guardar-PAT_NOMBRE_BANCARIO').click();
    await expect(page.getByTestId('revision-maestro')).toHaveText('Versión del maestro: 1');

    await page.getByTestId('boton-conciliar').click();
    await expect(page.getByTestId('estado-vista-previa-patagonia')).toHaveText(
      'Requiere decisiones',
    );
    // La alternativa válida reemplaza la propuesta automática y la simulación.
    await expect(page.getByTestId('vista-metrica-propuestas')).toHaveText('0');
    await expect(page.getByTestId('vista-propuestas-nombre')).toHaveCount(0);
    await expect(page.getByTestId('vista-simulacion-filas')).toHaveText('0');
    await expect(page.getByTestId('vista-simulacion-nombre-vacio')).toContainText(
      'No hay filas para simular',
    );
    const panel = page.getByTestId('vista-previa-patagonia');
    await expect(panel).toContainText('Provisionales');
    await expect(page.getByTestId('vista-decisiones')).toContainText('PAT-9/P-14');
    await expect(page.getByTestId('vista-decisiones')).toContainText('provisionalmente');
    await expect(page.getByTestId('vista-datos-invalidos')).toContainText('Sin datos inválidos');
    // La representación alternativa no expone el nombre original ni habilita descarga.
    await expect(panel).not.toContainText('Fernández');
    await expect(panel).not.toContainText('FERNANDEZ GOMEZ M');
    await expect(panel.getByRole('button', { name: /descargar/i })).toHaveCount(0);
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

  test('editar la dependencia invalida la vista y exige re-conciliar', async ({ page }) => {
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

    // La conciliación anterior quedó obsoleta: el panel desaparece hasta volver a validar.
    await expect(page.getByTestId('vista-previa-patagonia')).toHaveCount(0);
    await expect(page.getByTestId('sin-conciliar')).toContainText(
      'Dato del maestro guardado. Volvé a conciliar',
    );

    await page.getByTestId('boton-conciliar').click();
    await expect(page.getByTestId('estado-vista-previa-patagonia')).toHaveText(
      'Datos completos · no apto para enviar',
    );
    await page.getByTestId('ver-fila-0').click();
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
