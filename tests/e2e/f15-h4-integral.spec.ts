// F15-H4 (D-106) · prueba integral de punta a punta en el build de producción, con datos
// exclusivamente sintéticos generados en ejecución (D-042) y Excel no registrados: importación de
// Finnegans y maestro → selecciones → conciliación → parámetros de ambos bancos → TXT técnicos de
// Banco Nación GT200 y Banco Patagonia B.2 desde la MISMA corrida → manifiestos desde el historial
// → cambio de liquidación. Las variantes (netos cero, CBU inválido) se arman en memoria con los
// constructores sintéticos existentes; no se modifican fixtures.
//
// Cada archivo se valida con decodificadores independientes (posiciones transcriptas de docs/04
// §2.2 y §3) contra las filas de origen: cuenta/CBU, importe, CUIL o documento, cantidades,
// totales, longitud de registro y separadores. Es validación TÉCNICA: no prueba aceptación
// bancaria (homologación pendiente).
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { expect, test, type Download, type Page } from '@playwright/test';
import { irAPaso } from './navegacion';
import {
  archivosEscenarioTecnico,
  escenarioTecnico,
  ESCENARIO_TECNICO_A,
  ESCENARIO_TECNICO_B,
  type EscenarioTecnico,
} from '../fixtures/synthetic/escenarioGeneracionTecnica.ts';
import { finnegansXlsx, maestroXlsx, textoDeCelda } from '../fixtures/synthetic/escenarios.ts';
import {
  centavosBna,
  decodificarBnaIndependiente,
} from '../integration/decodificadorBnaIndependiente.ts';
import {
  centavosDeCampo,
  decodificarPatagoniaIndependiente,
} from '../integration/decodificadorPatagoniaIndependiente.ts';

const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const OPCIONES = ESCENARIO_TECNICO_A;
const CRLF = '\r\n';

interface ManifiestoLeido {
  readonly banco: string;
  readonly sha256: string;
  readonly cantidadBytes: number;
  readonly nombreArchivo: string;
  readonly cantidadPagos: number;
  readonly importeTotalCentavos: string;
  readonly registros: { readonly total: number; readonly porTipo: Record<string, number> };
  readonly exclusiones: { readonly netoCero: number };
  readonly formato: { readonly longitudRegistro: number; readonly separador: string };
  readonly productivo: boolean;
  readonly aptoParaPresentacionBancaria: boolean;
  readonly homologacion: { readonly estado: string };
}

function sha256(bytes: Uint8Array): string {
  return createHash('sha256').update(bytes).digest('hex');
}

function centavos(texto: string): bigint {
  return BigInt(texto.replace('.', ''));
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

/** Escenario A con la primera fila de cada banco en neto cero (componentes coherentes). */
function escenarioConNetosCero(): EscenarioTecnico {
  const { filas, registros } = escenarioTecnico(OPCIONES);
  const ceros = new Set([0, OPCIONES.patagonia]);
  return {
    registros,
    filas: filas.map((fila, indice) =>
      ceros.has(indice)
        ? {
            ...fila,
            Remunerativo: fila.Descuento,
            'No remunerativo': '0.00',
            Neto: '0.00',
          }
        : fila,
    ),
  };
}

/** Escenario A con un CBU inválido (longitud) en el primer empleado de Nación. */
function escenarioConCbuInvalido(): EscenarioTecnico {
  const { filas, registros } = escenarioTecnico(OPCIONES);
  return {
    filas,
    registros: registros.map((registro, indice) =>
      indice === OPCIONES.patagonia ? { ...registro, CBU: '123' } : registro,
    ),
  };
}

async function subirLiquidacion(page: Page, finnegans: Uint8Array, nombre: string) {
  await page.getByLabel('Archivo de la liquidación', { exact: true }).setInputFiles({
    name: nombre,
    mimeType: XLSX_MIME,
    buffer: Buffer.from(finnegans),
  });
}

async function cargarCorrida(page: Page, escenario: EscenarioTecnico): Promise<void> {
  await page.goto('/');
  await page.getByLabel('¿Ya tenés una configuración guardada?', { exact: true }).setInputFiles({
    name: 'configuracion.json',
    mimeType: 'application/json',
    buffer: Buffer.from(archivosEscenarioTecnico(OPCIONES).perfil),
  });
  await expect(page.getByTestId('perfil-activo')).toContainText(
    'EMPRESA SINTETICA GENERACION TECNICA',
  );
  await subirLiquidacion(page, finnegansXlsx(escenario.filas), 'liquidacion.xlsx');
  await page.getByLabel('Archivo del maestro', { exact: true }).setInputFiles({
    name: 'maestro.xlsx',
    mimeType: XLSX_MIME,
    buffer: Buffer.from(maestroXlsx(escenario.registros)),
  });
  await expect(page.getByTestId('revision-maestro')).toHaveText('Versión del maestro: 0');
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
  await page.getByTestId('boton-conciliar').click();
  await expect(page.getByTestId('estado-global')).toBeVisible();

  // F16-B: parámetros y preparación de ambos bancos están en el paso Descargar.
  await irAPaso(page, 'descargar');
  await page.getByLabel('Fecha de presentación').fill('20261201');
  await page.getByLabel('Fecha de acreditación').fill('20261204');
  await page.getByLabel('Número de envío').fill('01');
  await page.getByLabel('Concepto del R1').fill('HAB1126');
  await page.getByLabel('Fecha de compensación (Nación)').fill('20261203');
  await page.getByLabel('Nº de envío del día (Nación)').fill('1');
  await page.getByLabel('Información criterio empresa (Nación)').fill('PAGO DE HABERES');
  await page.getByLabel('Referencia unívoca (Nación)').fill('HABERES DIC2026');
}

/** Prepara, confirma y descarga el TXT; el manifiesto se descarga desde el historial. */
async function entregar(
  page: Page,
  sufijo: 'nacion' | 'patagonia',
  entrega: number,
): Promise<{ txt: Download; manifiesto: Download; bytes: Uint8Array; datos: ManifiestoLeido }> {
  const descargas: Download[] = [];
  const escuchar = (descarga: Download) => {
    descargas.push(descarga);
  };
  page.on('download', escuchar);
  await page.getByTestId(`preparar-tecnico-${sufijo}`).click();
  await expect(page.getByTestId(`resumen-tecnico-${sufijo}`)).toBeVisible();
  await page.getByTestId(`confirmar-revision-tecnico-${sufijo}`).check();
  await page.getByTestId(`descargar-tecnico-${sufijo}`).click();
  await expect.poll(() => descargas.length).toBe(1);
  await page.getByTestId(`descargar-manifiesto-${String(entrega)}`).click();
  await expect.poll(() => descargas.length).toBe(2);
  page.off('download', escuchar);
  const [txt, manifiesto] = descargas as [Download, Download];
  const bytes = new Uint8Array(await readFile(await txt.path()));
  const datos = JSON.parse(await readFile(await manifiesto.path(), 'utf8')) as ManifiestoLeido;
  return { txt, manifiesto, bytes, datos };
}

/** Comprobaciones físicas comunes: ASCII, 200 posiciones por registro, CRLF y CRLF final. */
function verificarFormatoFisico(bytes: Uint8Array, datos: ManifiestoLeido): string[] {
  expect(bytes.every((byte) => byte < 0x80)).toBe(true);
  const texto = new TextDecoder('ascii').decode(bytes);
  expect(texto.endsWith(CRLF)).toBe(true);
  const lineas = texto.slice(0, -CRLF.length).split(CRLF);
  expect(lineas.every((linea) => linea.length === 200)).toBe(true);
  expect(lineas.join('').includes('\n')).toBe(false);
  expect(lineas).toHaveLength(datos.registros.total);
  expect(bytes.byteLength).toBe(lineas.length * 202);
  expect(datos.formato).toMatchObject({ longitudRegistro: 200, separador: 'CRLF' });
  return lineas;
}

/** Manifiesto: identifica exactamente el TXT y declara su estado técnico. */
function verificarManifiesto(txt: Download, bytes: Uint8Array, datos: ManifiestoLeido) {
  expect(datos.nombreArchivo).toBe(txt.suggestedFilename());
  expect(datos.cantidadBytes).toBe(bytes.byteLength);
  expect(datos.sha256).toBe(sha256(bytes));
  expect(datos).toMatchObject({
    productivo: false,
    aptoParaPresentacionBancaria: false,
    homologacion: { estado: 'PENDIENTE_DE_HOMOLOGACION' },
  });
}

/** El manifiesto no contiene CUIL, CBU, cuentas, documentos ni nombres de la corrida. */
async function verificarPrivacidad(manifiesto: Download, escenario: EscenarioTecnico) {
  const texto = await readFile(await manifiesto.path(), 'utf8');
  const sensibles = [
    ...escenario.filas.flatMap((fila) => [
      textoDeCelda(fila.Cuil).replace(/[^0-9]/g, ''),
      textoDeCelda(fila.Apellido),
    ]),
    ...escenario.registros.flatMap((registro) =>
      [registro.CBU, registro.PAT_NUMERO_CUENTA].filter(
        (valor): valor is string => typeof valor === 'string' && valor !== '',
      ),
    ),
  ];
  for (const valor of sensibles) {
    expect(texto.includes(valor)).toBe(false);
  }
}

test.describe('F15-H4 · prueba integral Nación GT200 + Patagonia B.2 desde Excel', () => {
  test('ambos TXT desde la misma corrida, netos cero excluidos, manifiestos recuperables tras cambiar la liquidación', async ({
    page,
  }) => {
    const externas = vigilarRed(page);
    const escenario = escenarioConNetosCero();
    await cargarCorrida(page, escenario);
    await expect(page.getByTestId('estado-global')).toHaveText('Conciliación cerrada');

    const desde = OPCIONES.patagonia;
    const filasPatagonia = escenario.filas.slice(0, desde);
    const filasNacion = escenario.filas.slice(desde);
    const pagadas = <T extends { readonly Neto: unknown }>(filas: readonly T[]) =>
      filas.filter((fila) => textoDeCelda(fila.Neto as string) !== '0.00');

    // --- Banco Nación GT200 ---
    // Las exclusiones por neto cero son de toda la corrida (las filas excluidas no tienen
    // banco asignado): 2 filas, una de cada banco en el origen.
    await page.getByTestId('preparar-tecnico-nacion').click();
    await expect(page.getByTestId('resumen-tecnico-nacion')).toContainText(
      'Excluidas de la corrida (neto cero)',
    );
    await expect(page.getByTestId('tecnico-nacion-exclusiones')).toHaveText('2');
    const nacion = await entregar(page, 'nacion', 1);
    verificarManifiesto(nacion.txt, nacion.bytes, nacion.datos);
    const lineasBna = verificarFormatoFisico(nacion.bytes, nacion.datos);
    const bna = decodificarBnaIndependiente(nacion.bytes);
    const esperadoBna = filasNacion.flatMap((fila, indice) =>
      textoDeCelda(fila.Neto) === '0.00'
        ? []
        : [
            `${textoDeCelda(escenario.registros[desde + indice]?.CBU)}|${centavos(textoDeCelda(fila.Neto)).toString()}|${textoDeCelda(fila.Cuil).replace(/[^0-9]/g, '')}`,
          ],
    );
    const obtenidoBna = bna.r2.map(
      (r) => `${r.cbu}|${centavosBna(r.importe).toString()}|${r.identificacion.trimEnd()}`,
    );
    expect([...obtenidoBna].sort()).toEqual([...esperadoBna].sort());
    expect(bna.r2).toHaveLength(OPCIONES.nacion - 1);
    const totalBna = bna.r2.reduce((suma, r) => suma + centavosBna(r.importe), 0n);
    expect(centavosBna(bna.r3.totalImporte)).toBe(totalBna);
    expect(Number(bna.r3.cantidadR2)).toBe(bna.r2.length);
    expect(lineasBna).toHaveLength(bna.r2.length + 2);
    expect(nacion.datos).toMatchObject({
      banco: 'BNA_GT_HABERES',
      cantidadPagos: OPCIONES.nacion - 1,
      importeTotalCentavos: totalBna.toString(),
      exclusiones: { netoCero: 2 },
      registros: { porTipo: { BNA_R1: 1, BNA_R2: OPCIONES.nacion - 1, BNA_R3: 1 } },
    });
    expect(bna.r1).toMatchObject({ tipoPagos: 'SUE', clasePagos: '1' });
    await verificarPrivacidad(nacion.manifiesto, escenario);

    // --- Banco Patagonia B.2 (misma corrida) ---
    await expect(page.getByTestId('tecnico-patagonia-exclusiones')).toHaveCount(0);
    const patagonia = await entregar(page, 'patagonia', 2);
    verificarManifiesto(patagonia.txt, patagonia.bytes, patagonia.datos);
    verificarFormatoFisico(patagonia.bytes, patagonia.datos);
    const pat = decodificarPatagoniaIndependiente(patagonia.bytes);
    const r2 = pat.lotes.flatMap((lote) => lote.r2);
    const esperadoPat = filasPatagonia.flatMap((fila, indice) =>
      textoDeCelda(fila.Neto) === '0.00'
        ? []
        : [
            `${textoDeCelda(escenario.registros[indice]?.PAT_NUMERO_CUENTA)}|${centavos(textoDeCelda(fila.Neto)).toString()}`,
          ],
    );
    const obtenidoPat = r2.map((r) => `${r.numeroCuenta}|${centavosDeCampo(r.importe).toString()}`);
    expect([...obtenidoPat].sort()).toEqual([...esperadoPat].sort());
    expect(r2.every((r) => r.tipoLiquidacion === '001')).toBe(true);
    const totalPat = r2.reduce((suma, r) => suma + centavosDeCampo(r.importe), 0n);
    expect(centavosDeCampo(pat.r0.importeLotes)).toBe(totalPat);
    expect(patagonia.datos).toMatchObject({
      banco: 'PATAGONIA_B2',
      cantidadPagos: OPCIONES.patagonia - 1,
      importeTotalCentavos: totalPat.toString(),
      exclusiones: { netoCero: 2 },
    });
    await verificarPrivacidad(patagonia.manifiesto, escenario);

    // Ambos bancos suman exactamente las filas pagadas (sin netos cero) de la liquidación.
    const totalOrigen = pagadas(escenario.filas).reduce(
      (suma, fila) => suma + centavos(textoDeCelda(fila.Neto)),
      0n,
    );
    expect(totalBna + totalPat).toBe(totalOrigen);

    // Compuertas productivas cerradas con el resultado vigente.
    await expect(page.getByTestId('produccion-bloqueada-BNA_GT_HABERES')).toContainText(
      'Bloqueado',
    );
    await expect(page.getByTestId('produccion-bloqueada-PATAGONIA_B2')).toContainText('Bloqueado');

    // --- Otra liquidación: los paneles se retiran, el historial conserva ambos manifiestos ---
    // F16-B: el reemplazo se hace en Cargar y pide confirmación (hay selecciones aplicadas).
    await irAPaso(page, 'cargar');
    await subirLiquidacion(
      page,
      archivosEscenarioTecnico(ESCENARIO_TECNICO_B).finnegans,
      'otra-liquidacion.xlsx',
    );
    await expect(page.getByTestId('perdidas-reemplazo')).toContainText(
      'Las selecciones aplicadas de tipo de liquidación de Banco Patagonia.',
    );
    await page.getByTestId('confirmar-reemplazo').click();
    await expect(page.getByTestId('panel-generacion-tecnica-nacion')).toHaveCount(0);
    await expect(page.getByTestId('panel-generacion-tecnica-patagonia')).toHaveCount(0);
    await irAPaso(page, 'descargar');
    await expect(page.getByTestId('entrega-tecnica-1')).toHaveAttribute(
      'data-banco',
      'BNA_GT_HABERES',
    );
    await expect(page.getByTestId('entrega-tecnica-2')).toHaveAttribute(
      'data-banco',
      'PATAGONIA_B2',
    );
    for (const [id, previa] of [
      [1, nacion],
      [2, patagonia],
    ] as const) {
      await expect(page.getByTestId(`entrega-tecnica-${String(id)}-sha256`)).toHaveText(
        previa.datos.sha256,
      );
      const [recuperado] = await Promise.all([
        page.waitForEvent('download'),
        page.getByTestId(`descargar-manifiesto-${String(id)}`).click(),
      ]);
      expect(await readFile(await recuperado.path(), 'utf8')).toBe(
        await readFile(await previa.manifiesto.path(), 'utf8'),
      );
    }
    await expect(page.getByTestId('historial-entregas-tecnicas').getByRole('button')).toHaveText([
      'Descargar manifiesto',
      'Descartar',
      'Descargar manifiesto',
      'Descartar',
      'Limpiar historial',
    ]);

    // Sin tráfico externo en todo el circuito.
    expect(externas).toEqual([]);
  });

  test('un CBU inválido de Nación bloquea solo Nación: Patagonia genera desde la misma corrida', async ({
    page,
  }) => {
    await cargarCorrida(page, escenarioConCbuInvalido());
    await page.getByTestId('preparar-tecnico-nacion').click();
    await expect(page.getByTestId('diagnostico-tecnico-nacion')).toContainText(
      'errores bloqueantes',
    );
    await expect(page.getByTestId('resumen-tecnico-nacion')).toHaveCount(0);

    const patagonia = await entregar(page, 'patagonia', 1);
    verificarManifiesto(patagonia.txt, patagonia.bytes, patagonia.datos);
    expect(patagonia.datos.cantidadPagos).toBe(OPCIONES.patagonia);
    await expect(page.getByTestId('historial-entregas-tecnicas').locator('li')).toHaveCount(1);
  });

  test('cancelación y cambio de parámetros antes de confirmar: ninguna descarga ni entrega', async ({
    page,
  }) => {
    await cargarCorrida(page, escenarioTecnico(OPCIONES));
    const descargas: Download[] = [];
    page.on('download', (descarga) => {
      descargas.push(descarga);
    });
    await page.getByTestId('preparar-tecnico-nacion').click();
    await expect(page.getByTestId('resumen-tecnico-nacion')).toBeVisible();
    await page.getByTestId('cancelar-tecnico-nacion').click();
    await expect(page.getByTestId('diagnostico-tecnico-nacion')).toContainText('cancelada');

    await page.getByTestId('preparar-tecnico-patagonia').click();
    await expect(page.getByTestId('resumen-tecnico-patagonia')).toBeVisible();
    await page.getByTestId('confirmar-revision-tecnico-patagonia').check();
    await page.getByLabel('Concepto del R1').fill('HAB1127');
    // La preparación obsoleta se retira: no queda botón para descargarla.
    await expect(page.getByTestId('descargar-tecnico-patagonia')).toHaveCount(0);

    await page.waitForTimeout(300);
    expect(descargas).toEqual([]);
    await expect(page.getByTestId('historial-entregas-tecnicas')).toHaveCount(0);
  });

  test('una falla de Web Crypto en el navegador libera el panel y el reintento manual genera', async ({
    page,
  }) => {
    await cargarCorrida(page, escenarioTecnico(OPCIONES));
    await page.evaluate(() => {
      const subtle = globalThis.crypto.subtle;
      const original = subtle.digest.bind(subtle);
      let fallar = true;
      subtle.digest = (algoritmo, datos) => {
        if (fallar) {
          fallar = false;
          return Promise.reject(new Error('falla simulada'));
        }
        return original(algoritmo, datos);
      };
    });
    await page.getByTestId('preparar-tecnico-nacion').click();
    await expect(page.getByTestId('diagnostico-tecnico-nacion')).toContainText('error interno');
    await expect(page.getByTestId('preparar-tecnico-nacion')).toBeEnabled();
    await expect(page.getByTestId('historial-entregas-tecnicas')).toHaveCount(0);

    const nacion = await entregar(page, 'nacion', 1);
    verificarManifiesto(nacion.txt, nacion.bytes, nacion.datos);
  });
});
