// F16-B · R2 #2 P2-1 (D-107): contrato real del nombre Patagonia en el build de producción.
// El TXT técnico usa SOLO Apellido + Nombre de Finnegans (sin truncar); el nombre bancario
// alternativo del maestro solo existe en la vista previa. Caso real: editar solo el
// alternativo NO habilita el TXT; un dato inválido se corrige en Finnegans; un nombre válido
// pero largo requiere una representación aprobada (R2 #3 P3) y no se ofrece alterarlo.
// Datos sintéticos generados en ejecución; no se modifican reglas ni serializadores.
import { createHash } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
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

test('nombre Patagonia: el alternativo no habilita el TXT; un dato inválido se corrige en Finnegans', async ({
  page,
}) => {
  const { filas, registros } = escenarioTecnico(OPCIONES);
  // Empleado 0: nombre válido pero de más de 20 posiciones (requiere representación aprobada).
  // Empleado 1: apellido con un carácter no admitido (error de carga en Finnegans).
  const conProblemas = filas.map((fila, indice) =>
    indice === 0
      ? { ...fila, Apellido: 'Fernández Gómez', Nombre: 'María de los Ángeles' }
      : indice === 1
        ? { ...fila, Apellido: `${textoDeCelda(fila.Apellido)}3` }
        : fila,
  );
  const legajoLargo = textoDeCelda(filas[0]?.Legajo);
  const legajoInvalido = textoDeCelda(filas[1]?.Legajo);
  const corregida = finnegansXlsx(filas);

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

  // --- Cada problema se atribuye a su causa real ---------------------------------------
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
  const largo = grupoDe(legajoLargo);
  await expect(largo).toContainText('supera las 20 posiciones');
  await expect(largo).toContainText('No modifiques el nombre real para que entre');
  await expect(largo).toContainText('representación del nombre aprobada por el banco');
  // Sin acción engañosa: ni editar el alternativo ni «corregir» el nombre real.
  await expect(largo.getByTestId('accion-problema-EDITAR_CAMPO')).toHaveCount(0);
  await expect(largo.getByTestId('accion-problema-REEMPLAZAR_ARCHIVO')).toHaveCount(0);

  // --- Primer intento: el TXT Patagonia se rechaza con el detalle por causa --------------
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
  await expect(diagnostico).toContainText(
    '1 empleado(s) tienen un apellido y nombre de Finnegans válido pero de más de 20 posiciones',
  );
  await expect(diagnostico).toContainText(
    'el nombre bancario alternativo del maestro no lo reemplaza',
  );
  await expect(page.getByTestId('resumen-tecnico-patagonia')).toHaveCount(0);

  // --- Caso real: editar SOLO el nombre alternativo no habilita el TXT --------------------
  await irAPaso(page, 'revisar');
  await page.getByTestId('busqueda-empleados').fill(legajoLargo);
  await page.getByTestId('ver-fila-0').click();
  await page.getByTestId('boton-editar-PAT_NOMBRE_BANCARIO').click();
  await page.getByTestId('entrada-PAT_NOMBRE_BANCARIO').fill('FERNANDEZ GOMEZ M');
  await page.getByTestId('guardar-PAT_NOMBRE_BANCARIO').click();
  await expect(page.getByTestId('revision-maestro')).toHaveText('Versión del maestro: 1');
  await page.getByTestId('boton-conciliar').click();
  await expect(page.getByTestId('conciliacion-vigente')).toBeVisible();
  await prepararPatagonia(page);
  await expect(page.getByTestId('diagnostico-tecnico-patagonia')).toContainText(
    'válido pero de más de 20 posiciones',
  );
  await expect(page.getByTestId('resumen-tecnico-patagonia')).toHaveCount(0);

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

  // --- Con los datos de origen en regla, el TXT Patagonia se prepara ----------------------
  await prepararPatagonia(page);
  await expect(page.getByTestId('resumen-tecnico-patagonia')).toBeVisible();
  await expect(page.getByTestId('tecnico-patagonia-pagos')).toContainText(
    `${String(OPCIONES.patagonia)} pagos`,
  );
});
