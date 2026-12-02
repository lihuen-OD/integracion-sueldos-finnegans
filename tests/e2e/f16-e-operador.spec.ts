// F16-E (D-107) · recorrido integral del operador en el build de producción, con datos
// sintéticos generados en ejecución:
//   cargar configuración, liquidación y maestro → tipos de haberes → conciliar → problemas →
//   decisión de banco (concilia sola y pide reaplicar tipos) → corrección de dos empleados
//   seguidos sin «Conciliar» (misma ficha) → TXT preparado descartado al corregir → ambos TXT y
//   manifiestos (un solo uso) → guardar avance y maestro con cambios → reemplazo con trabajo
//   (cancelar conserva) → reiniciar (historial conservado) → avance editado rechazado →
//   recuperar el avance con los mismos Excel → nada de TXT ni datos de envío restaurados.
// Sin red ni almacenamiento del navegador. Validación técnica: no implica homologación.
import { readFile } from 'node:fs/promises';
import { expect, test, type Download, type Page } from '@playwright/test';
import { scanText } from '../../scripts/lib/sensitive.ts';
import { irAPaso } from './navegacion';
import {
  archivosEscenarioTecnico,
  escenarioTecnico,
  ESCENARIO_TECNICO_A,
} from '../fixtures/synthetic/escenarioGeneracionTecnica.ts';
import { finnegansXlsx, maestroXlsx, textoDeCelda } from '../fixtures/synthetic/escenarios.ts';

const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const OPCIONES = ESCENARIO_TECNICO_A;

function vigilar(page: Page) {
  const externas: string[] = [];
  const errores: string[] = [];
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
  page.on('pageerror', (error) => errores.push(error.message));
  page.on('console', (mensaje) => {
    if (mensaje.type() === 'error') errores.push(mensaje.text());
  });
  return { externas, errores };
}

/**
 * Escenario A con tres problemas reales: un empleado de Nación sin CBU, un empleado de
 * Patagonia sin número de cuenta y otro de Nación sin banco en Finnegans.
 */
function escenario() {
  const { filas, registros } = escenarioTecnico(OPCIONES);
  const nacionSinCbu = OPCIONES.patagonia;
  const nacionSinBanco = OPCIONES.patagonia + 1;
  const patagoniaSinCuenta = 0;
  const cbu = registros[nacionSinCbu]?.CBU;
  const cuenta = registros[patagoniaSinCuenta]?.PAT_NUMERO_CUENTA;
  if (typeof cbu !== 'string' || typeof cuenta !== 'string') throw new Error('datos esperados');
  return {
    finnegans: finnegansXlsx(
      filas.map((fila, i) => (i === nacionSinBanco ? { ...fila, Banco: null } : fila)),
    ),
    maestro: maestroXlsx(
      registros.map((registro, i) =>
        i === nacionSinCbu
          ? { ...registro, CBU: '' }
          : i === patagoniaSinCuenta
            ? { ...registro, PAT_NUMERO_CUENTA: '' }
            : registro,
      ),
    ),
    perfil: archivosEscenarioTecnico(OPCIONES).perfil,
    legajoNacion: textoDeCelda(filas[nacionSinCbu]?.Legajo),
    legajoPatagonia: textoDeCelda(filas[patagoniaSinCuenta]?.Legajo),
    cbu,
    cuenta,
  };
}

async function subir(page: Page, etiqueta: string, nombre: string, bytes: Uint8Array) {
  await page.getByLabel(etiqueta, { exact: true }).setInputFiles({
    name: nombre,
    mimeType: XLSX_MIME,
    buffer: Buffer.from(bytes),
  });
}

async function cargarTodo(page: Page, datos: ReturnType<typeof escenario>, maestro: Uint8Array) {
  await page.getByLabel('¿Ya tenés una configuración guardada?', { exact: true }).setInputFiles({
    name: 'configuracion.json',
    mimeType: 'application/json',
    buffer: Buffer.from(datos.perfil),
  });
  await subir(page, 'Archivo de la liquidación', 'liquidacion.xlsx', datos.finnegans);
  await subir(page, 'Archivo del maestro', 'maestro.xlsx', maestro);
  await expect(page.getByTestId('resumen-carga')).toContainText(
    'Finnegans: cargada · Maestro: cargado · Empresa: configurada',
  );
}

async function aplicarTipos(page: Page, banco: 'bna' | 'patagonia', codigo: string) {
  const cantidad =
    banco === 'bna' ? OPCIONES.descripcionesNacion.length : OPCIONES.descripcionesPatagonia.length;
  for (let indice = 0; indice < cantidad; indice += 1) {
    await page
      .getByTestId(`descripcion-${banco}-${String(indice)}`)
      .getByRole('combobox')
      .selectOption(codigo);
  }
  await page
    .getByRole('button', {
      name:
        banco === 'bna'
          ? 'Aplicar identificadores de haberes BNA'
          : 'Aplicar tipos de liquidación Patagonia',
    })
    .click();
}

/** «Corregir» del caso del legajo indicado y escribir el valor en el campo enfocado. */
async function corregir(page: Page, legajo: string, valor: string) {
  const caso = page
    .getByTestId('grupo-problema')
    .locator('li')
    .filter({ has: page.getByTestId('caso-empleado').filter({ hasText: `Legajo ${legajo}` }) })
    .filter({ has: page.getByTestId('accion-problema-EDITAR_CAMPO') })
    .first();
  await caso.getByTestId('accion-problema-EDITAR_CAMPO').first().click();
  const ficha = page.getByTestId('detalle-fila');
  await expect(ficha).toContainText(legajo);
  const campo = ficha.locator('input[data-testid^="entrada-"]');
  await expect(campo).toBeFocused();
  await campo.fill(valor);
  await campo.press('Enter');
  // Concilia solo: la misma ficha confirma la corrección con el resultado nuevo.
  await expect(ficha.getByTestId('aviso-edicion')).toHaveAttribute('data-situacion', 'CORREGIDO');
  await expect(page.getByTestId('conciliacion-vigente')).toBeVisible();
  await expect(ficha).toContainText(legajo);
}

async function completarEnvio(page: Page) {
  await page.getByLabel('Fecha de presentación').fill('20261201');
  await page.getByLabel('Fecha de acreditación').fill('20261204');
  await page.getByLabel('Número de envío').fill('01');
  await page.getByLabel('Concepto del R1').fill('HAB1126');
  await page.getByLabel('Fecha de compensación (Nación)').fill('20261203');
  await page.getByLabel('Nº de envío del día (Nación)').fill('1');
  await page.getByLabel('Información criterio empresa (Nación)').fill('PAGO DE HABERES');
  await page.getByLabel('Referencia unívoca (Nación)').fill('HABERES DIC2026');
}

async function descargar(page: Page, accion: () => Promise<void>): Promise<Download> {
  const descarga = page.waitForEvent('download');
  await accion();
  return descarga;
}

async function bytesDe(descarga: Download): Promise<Uint8Array> {
  return new Uint8Array(await readFile(await descarga.path()));
}

async function entregar(page: Page, sufijo: 'nacion' | 'patagonia', entrega: number) {
  await page.getByTestId(`preparar-tecnico-${sufijo}`).click();
  await expect(page.getByTestId(`resumen-tecnico-${sufijo}`)).toBeVisible();
  await page.getByTestId(`confirmar-revision-tecnico-${sufijo}`).check();
  const txt = await descargar(page, () => page.getByTestId(`descargar-tecnico-${sufijo}`).click());
  // Un solo uso: tras la descarga, el TXT ya no se ofrece de nuevo.
  await expect(page.getByTestId(`descargar-tecnico-${sufijo}`)).toHaveCount(0);
  const manifiesto = await descargar(page, () =>
    page.getByTestId(`descargar-manifiesto-${String(entrega)}`).click(),
  );
  const datos = JSON.parse(await readFile(await manifiesto.path(), 'utf8')) as {
    nombreArchivo: string;
    productivo: boolean;
    origen: { numeroRevisionMaestro: number };
  };
  expect(datos.nombreArchivo).toBe(txt.suggestedFilename());
  expect(datos.productivo).toBe(false);
  return datos;
}

async function sinAlmacenamiento(page: Page) {
  const usado = await page.evaluate(async () => {
    const bases = typeof indexedDB.databases === 'function' ? await indexedDB.databases() : [];
    return localStorage.length + sessionStorage.length + bases.length + document.cookie.length;
  });
  expect(usado).toBe(0);
}

test.describe('F16-E · recorrido integral del operador', () => {
  test('corregir sin conciliar a mano, descargar, guardar y recuperar el avance', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const { externas, errores } = vigilar(page);
    const datos = escenario();
    await page.goto('/');

    // --- 1–4 · Cargar archivos, configuración y tipos de haberes --------------------------
    await cargarTodo(page, datos, datos.maestro);
    await aplicarTipos(page, 'patagonia', '001');
    await aplicarTipos(page, 'bna', '0000');
    await expect(page.getByTestId('nav-cargar')).toContainText('Todo cargado');

    // --- 5–6 · Conciliar e identificar los errores -----------------------------------------
    await page.getByTestId('boton-conciliar').click();
    await expect(page.getByTestId('pantalla-revisar')).toBeVisible();
    await expect(
      page.getByTestId('grupo-problema').filter({ hasText: 'Falta el CBU' }),
    ).toContainText(`Legajo ${datos.legajoNacion}`);
    await expect(page.getByTestId('asignar-bna')).toBeVisible();

    // --- 9 · Decisión de banco: concilia sola y pide reaplicar los tipos --------------------
    await page.getByTestId('asignar-bna').click();
    const nota = page.getByTestId('nota-actualizacion');
    await expect(nota).toContainText('Decisión aplicada y resultados actualizados.');
    await expect(nota).toContainText('volvé a aplicar los tipos de haberes');
    await page.getByTestId('nota-ir-tipos-haberes').click();
    await expect(page.getByTestId('pantalla-cargar')).toBeVisible();
    await aplicarTipos(page, 'bna', '0000');
    await page.getByTestId('boton-conciliar').click();
    await expect(page.getByTestId('conciliacion-vigente')).toBeVisible();

    // --- 7–8 · Corregir Nación sin «Conciliar»; Nación queda lista ---------------------------
    await irAPaso(page, 'revisar');
    await corregir(page, datos.legajoNacion, datos.cbu);
    await page.getByTestId('continuar-descargar').click();
    await completarEnvio(page);
    await expect(page.getByTestId('estado-descarga-BNA_GT_HABERES')).toHaveText(
      'Listo para preparar',
    );
    await expect(page.getByTestId('estado-descarga-PATAGONIA_B2')).not.toHaveText(
      'Listo para preparar',
    );

    // --- TXT preparado de Nación se descarta al corregir otro empleado ---------------------
    await page.getByTestId('preparar-tecnico-nacion').click();
    await expect(page.getByTestId('resumen-tecnico-nacion')).toBeVisible();
    await page.getByTestId('ir-a-revisar-PATAGONIA_B2').click();
    await corregir(page, datos.legajoPatagonia, datos.cuenta);
    await expect(page.getByTestId('nota-actualizacion')).toContainText(
      'Se descartó el TXT de Banco Nación preparado',
    );
    await expect(page.getByTestId('problemas-conteo')).toContainText('0 bloquean');
    await expect(page.getByTestId('revision-maestro')).toHaveText('Versión del maestro: 2');

    // --- 10–13 · Ambos bancos listos; TXT y manifiestos de un solo uso ----------------------
    await irAPaso(page, 'descargar');
    await expect(page.getByTestId('resumen-tecnico-nacion')).toHaveCount(0);
    await expect(page.getByTestId('estado-descarga-BNA_GT_HABERES')).toHaveText(
      'Listo para preparar',
    );
    await expect(page.getByTestId('estado-descarga-PATAGONIA_B2')).toHaveText(
      'Listo para preparar',
    );
    const nacion = await entregar(page, 'nacion', 1);
    const patagonia = await entregar(page, 'patagonia', 2);
    expect(nacion.origen.numeroRevisionMaestro).toBe(2);
    expect(patagonia.origen.numeroRevisionMaestro).toBe(2);

    // --- Guardar avance y maestro con cambios ------------------------------------------------
    await page.getByTestId('boton-ir-avance').click();
    await expect(page.getByTestId('aviso-avance-maestro')).toContainText('2 cambio(s)');
    const avance = await descargar(page, () => page.getByTestId('boton-guardar-avance').click());
    const textoAvance = new TextDecoder().decode(await bytesDe(avance));
    expect(scanText('avance.json', textoAvance)).toEqual([]);
    expect(textoAvance).not.toContain('Comercio');
    const maestroEditado = await bytesDe(
      await descargar(page, () => page.getByTestId('boton-avance-exportar-maestro').click()),
    );

    // --- 14 · Reemplazar con trabajo pendiente: cancelar conserva ---------------------------
    await subir(page, 'Archivo del maestro', 'maestro.xlsx', datos.maestro);
    const confirmacion = page.getByTestId('confirmacion-reemplazo-maestro');
    await expect(confirmacion.getByTestId('perdidas-reemplazo')).toContainText(
      'Los 2 cambio(s) hechos en el maestro',
    );
    await confirmacion.getByTestId('cancelar-reemplazo').click();
    await expect(page.getByTestId('revision-maestro')).toHaveText('Versión del maestro: 2');

    // --- 15 · Reiniciar: se descarta la corrida, el historial de la sesión sigue ------------
    page.once('dialog', (dialogo) => void dialogo.accept());
    await page.getByTestId('boton-reiniciar').click();
    await expect(page.getByTestId('resumen-carga')).toContainText('Finnegans: pendiente');
    await irAPaso(page, 'descargar');
    await expect(page.getByTestId('entrega-tecnica-2')).toBeVisible();

    // --- 16 · Recuperar: archivo editado rechazado; el válido, con vista previa -------------
    await irAPaso(page, 'cargar');
    await cargarTodo(page, datos, maestroEditado);
    const elegir = (texto: string) =>
      page.getByTestId('entrada-avance').setInputFiles({
        name: 'avance.json',
        mimeType: 'application/json',
        buffer: Buffer.from(texto),
      });
    await elegir(textoAvance.replace('"0000"', '"0003"'));
    await expect(page.getByTestId('error-avance')).toContainText('está dañado o fue modificado');
    await expect(page.getByTestId('estado-tipos-haberes')).not.toHaveText('Completo');

    await elegir(textoAvance);
    const previa = page.getByTestId('previa-avance');
    await expect(previa.getByTestId('avance-se-recupera')).toContainText(
      'Tipos de haberes de Banco Nación (1).',
    );
    await expect(previa.getByTestId('avance-se-recupera')).toContainText(
      'Tipos de haberes de Banco Patagonia (2).',
    );
    await expect(previa.getByTestId('avance-se-recupera')).toContainText('Decisiones tomadas (1).');
    await expect(previa.getByTestId('avance-se-recupera')).toContainText(
      'Empleados sin banco en Finnegans asignados a Banco Nación (1).',
    );
    await expect(previa.getByTestId('avance-se-recupera')).toContainText(
      'Los 2 cambio(s) del maestro',
    );
    await previa.getByTestId('aplicar-avance').click();
    await expect(page.getByTestId('avance-recuperado')).toContainText(
      'Recuperar no prepara ni habilita pagos',
    );
    await expect(page.getByTestId('estado-tipos-haberes')).toHaveText('Completo');
    await expect(page.getByTestId('conciliacion-vigente')).toBeVisible();
    await irAPaso(page, 'revisar');
    await expect(page.getByTestId('problemas-conteo')).toContainText('0 bloquean');
    await expect(page.getByTestId('asignar-bna')).toHaveCount(0);

    // Los datos de envío y los TXT no se recuperan: hay que completarlos y prepararlos.
    await irAPaso(page, 'descargar');
    await expect(page.getByTestId('estado-descarga-PATAGONIA_B2')).toHaveText(
      'Faltan datos de envío',
    );
    await expect(page.getByTestId('resumen-tecnico-nacion')).toHaveCount(0);
    await expect(page.getByTestId('resumen-tecnico-patagonia')).toHaveCount(0);
    await completarEnvio(page);
    await expect(page.getByTestId('estado-descarga-BNA_GT_HABERES')).toHaveText(
      'Listo para preparar',
    );
    await expect(page.getByTestId('estado-descarga-PATAGONIA_B2')).toHaveText(
      'Listo para preparar',
    );

    await sinAlmacenamiento(page);
    expect(externas).toEqual([]);
    expect(errores).toEqual([]);
  });
});
