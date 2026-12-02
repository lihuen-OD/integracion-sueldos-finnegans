// F16-B · R2 #2 P2-1 (D-107) actualizado por D-108: contrato real del nombre Patagonia en el
// build de producción. El TXT técnico usa SOLO Apellido + Nombre de Finnegans; si supera 20
// posiciones se abrevia automáticamente (propuesta pendiente de homologación) y ya no
// bloquea. El nombre bancario alternativo del maestro no participa del TXT. Un dato inválido
// (caracteres no admitidos) sigue bloqueando y se corrige en Finnegans. El resumen previo a la
// descarga muestra el nombre original y el del TXT, que coincide con los bytes descargados.
// Datos sintéticos generados en ejecución.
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

async function aplicarSelecciones(page: Page) {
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
}

async function subirLiquidacion(page: Page, bytes: Uint8Array, nombre: string) {
  await page.getByLabel('Archivo de la liquidación', { exact: true }).setInputFiles({
    name: nombre,
    mimeType: XLSX_MIME,
    buffer: Buffer.from(bytes),
  });
}

async function prepararPatagonia(page: Page) {
  await irAPaso(page, 'descargar');
  await page.getByTestId('preparar-tecnico-patagonia').click();
}

function identificador(bytes: Uint8Array): string {
  return createHash('sha256').update(bytes).digest('hex').slice(0, 8);
}

test('nombre Patagonia: el largo se abrevia y no bloquea; un dato inválido se corrige en Finnegans', async ({
  page,
}) => {
  const { filas, registros } = escenarioTecnico(OPCIONES);
  // Empleado 0: nombre válido de más de 20 posiciones (se abrevia, D-108).
  // Empleado 1: apellido con un carácter no admitido (error de carga en Finnegans).
  const conLargo = filas.map((fila, indice) =>
    indice === 0 ? { ...fila, Apellido: 'Fernández Gómez', Nombre: 'María de los Ángeles' } : fila,
  );
  const conProblemas = conLargo.map((fila, indice) =>
    indice === 1 ? { ...fila, Apellido: `${textoDeCelda(fila.Apellido)}3` } : fila,
  );
  const legajoLargo = textoDeCelda(filas[0]?.Legajo);
  const legajoInvalido = textoDeCelda(filas[1]?.Legajo);
  // La corrección solo arregla el dato inválido: el nombre largo se mantiene.
  const corregida = finnegansXlsx(conLargo);

  await page.goto('/');
  await page.getByLabel('¿Ya tenés una configuración guardada?', { exact: true }).setInputFiles({
    name: 'configuracion.json',
    mimeType: 'application/json',
    buffer: Buffer.from(archivosEscenarioTecnico(OPCIONES).perfil),
  });
  await subirLiquidacion(page, finnegansXlsx(conProblemas), 'liquidacion-con-nombres.xlsx');
  await page.getByLabel('Archivo del maestro', { exact: true }).setInputFiles({
    name: 'maestro.xlsx',
    mimeType: XLSX_MIME,
    buffer: Buffer.from(maestroXlsx(registros)),
  });
  await expect(page.getByTestId('revision-maestro')).toHaveText('Versión del maestro: 0');
  await aplicarSelecciones(page);
  await page.getByTestId('boton-conciliar').click();
  await expect(page.getByTestId('pantalla-revisar')).toBeVisible();

  // --- Solo el dato inválido es un problema; el nombre largo no ---------------------------
  const grupoDe = (legajo: string) =>
    page.getByTestId('grupo-problema').filter({
      has: page.getByTestId('caso-empleado').filter({ hasText: `Legajo ${legajo}` }),
    });
  const invalido = grupoDe(legajoInvalido);
  await expect(invalido).toContainText(
    'El apellido y nombre de Finnegans de este empleado no cumple el formato de Banco Patagonia.',
  );
  await expect(invalido).toContainText('Dato: Apellido y Nombre (Finnegans)');
  await expect(invalido.getByTestId('accion-problema-REEMPLAZAR_ARCHIVO')).toHaveCount(1);
  await expect(invalido.getByTestId('accion-problema-EDITAR_CAMPO')).toHaveCount(0);
  await expect(grupoDe(legajoLargo)).toHaveCount(0);

  // --- Primer intento: el TXT se rechaza solo por el dato inválido ------------------------
  await irAPaso(page, 'descargar');
  await page.getByLabel('Fecha de presentación').fill('20261201');
  await page.getByLabel('Fecha de acreditación').fill('20261204');
  await page.getByLabel('Número de envío').fill('01');
  await page.getByLabel('Concepto del R1').fill('HAB1126');
  await expect(page.getByTestId('estado-descarga-PATAGONIA_B2')).toHaveText(
    'Necesita correcciones',
  );
  await prepararPatagonia(page);
  const diagnostico = page.getByTestId('diagnostico-tecnico-patagonia');
  await expect(diagnostico).toContainText(
    '1 empleado(s) tienen el apellido y nombre de Finnegans vacío o con caracteres no admitidos',
  );
  await expect(diagnostico).not.toContainText('más de 20 posiciones');
  await expect(page.getByTestId('resumen-tecnico-patagonia')).toHaveCount(0);

  // --- Editar el alternativo no cambia lo que va al TXT -----------------------------------
  await irAPaso(page, 'revisar');
  await page.getByTestId('busqueda-empleados').fill(legajoLargo);
  await page.getByTestId('ver-fila-0').click();
  await expect(page.getByTestId('campo-maestro-PAT_NOMBRE_BANCARIO')).toContainText(
    'abreviación automática «FERNANDEZ GOMEZ M A»',
  );
  await page.getByTestId('boton-editar-PAT_NOMBRE_BANCARIO').click();
  await page.getByTestId('entrada-PAT_NOMBRE_BANCARIO').fill('FERNANDEZ GOMEZ M');
  await page.getByTestId('guardar-PAT_NOMBRE_BANCARIO').click();
  await expect(page.getByTestId('revision-maestro')).toHaveText('Versión del maestro: 1');
  await page.getByTestId('boton-conciliar').click();
  await expect(page.getByTestId('conciliacion-vigente')).toBeVisible();

  // --- El dato inválido lleva a Cargar; el reemplazo se identifica y advierte -------------
  await irAPaso(page, 'revisar');
  await grupoDe(legajoInvalido).getByTestId('accion-problema-REEMPLAZAR_ARCHIVO').click();
  await expect(page.getByTestId('pantalla-cargar')).toBeVisible();
  await subirLiquidacion(page, corregida, 'liquidacion-corregida.xlsx');
  await expect(page.getByTestId('reemplazo-archivo')).toContainText(
    `identificador ${identificador(corregida)}`,
  );
  await expect(page.getByTestId('reemplazo-archivo')).not.toContainText('liquidacion-corregida');
  await expect(page.getByTestId('perdidas-reemplazo')).toContainText(
    'Las selecciones aplicadas de tipo de liquidación de Banco Patagonia.',
  );
  await page.getByTestId('confirmar-reemplazo').click();
  await aplicarSelecciones(page);
  await page.getByTestId('boton-conciliar').click();
  await expect(page.getByTestId('conciliacion-vigente')).toBeVisible();

  // --- Vista previa: el nombre largo cuenta como abreviado, sin bloquear ------------------
  await irAPaso(page, 'descargar');
  await expect(page.getByTestId('estado-descarga-PATAGONIA_B2')).not.toHaveText(
    'Necesita correcciones',
  );

  // --- Resumen antes de descargar: original, nombre del TXT y conteo ----------------------
  await prepararPatagonia(page);
  await expect(page.getByTestId('resumen-tecnico-patagonia')).toBeVisible();
  await expect(page.getByTestId('tecnico-patagonia-pagos')).toContainText(
    `${String(OPCIONES.patagonia)} pagos`,
  );
  await expect(page.getByTestId('tecnico-patagonia-abreviados')).toContainText(
    `1 de ${String(OPCIONES.patagonia)} empleado(s)`,
  );
  await expect(page.getByTestId('tecnico-patagonia-abreviados')).toContainText(
    'pendiente de homologación',
  );
  const tabla = page.getByTestId('tecnico-patagonia-nombres-abreviados');
  await expect(tabla).toContainText(legajoLargo);
  await expect(page.getByTestId('tecnico-patagonia-nombres-abreviados-original-0')).toHaveText(
    'Fernández Gómez María de los Ángeles',
  );
  await expect(page.getByTestId('tecnico-patagonia-nombres-abreviados-bancario-0')).toContainText(
    'FERNANDEZ GOMEZ M A',
  );
  await expect(page.getByTestId('tecnico-patagonia-nombres-abreviados-regla-0')).toContainText(
    'Abreviado',
  );

  // --- El TXT descargado tiene exactamente el nombre mostrado ------------------------------
  const descargas: Download[] = [];
  page.on('download', (descarga) => {
    descargas.push(descarga);
  });
  await page.getByTestId('confirmar-revision-tecnico-patagonia').check();
  await page.getByTestId('descargar-tecnico-patagonia').click();
  await expect.poll(() => descargas.length).toBe(1);
  const [txt] = descargas as [Download];
  const texto = new TextDecoder('ascii').decode(new Uint8Array(await readFile(await txt.path())));
  const nombresR2 = texto
    .split('\r\n')
    .filter((linea) => linea.startsWith('2'))
    .map((linea) => linea.slice(34, 54));
  expect(nombresR2).toContain('FERNANDEZ GOMEZ M A'.padEnd(20, ' '));
  // El alternativo del maestro no se escribe en el TXT.
  expect(nombresR2).not.toContain('FERNANDEZ GOMEZ M'.padEnd(20, ' '));
  expect(nombresR2.every((campo) => /^[A-Z]+(?: [A-Z]+)* *$/.test(campo))).toBe(true);
});
