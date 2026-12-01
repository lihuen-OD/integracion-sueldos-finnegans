// Guardrail F15-H1 (D-106): la generación técnica tiene un control PROPIO, separado de las
// compuertas productivas. Se verifica sobre el código fuente:
// 1. `src/run/generacionTecnica.ts` no importa ni menciona `produccion*Habilitada` ni
//    `autorizacion`.
// 2. Las funciones técnicas de las fachadas (`evaluarGeneracionTecnica*`, `generarTecnico*`
//    y el núcleo `materializar*`) no consultan las compuertas.
// 3. Las fachadas productivas (`evaluarGeneracionPatagonia`, `evaluarGeneracionBna`) siguen
//    consultándolas.
// 4. Las compuertas siguen sin parámetros y devolviendo literalmente `false`.
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { ScriptTarget, createSourceFile, isFunctionDeclaration } from 'typescript';
import * as generacionTecnica from '../../src/run/generacionTecnica';

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const leer = (ruta: string) => readFileSync(join(RAIZ, ruta), 'utf8');

function cuerpoDeFuncion(ruta: string, nombre: string): string {
  const fuente = createSourceFile(ruta, leer(ruta), ScriptTarget.Latest, true);
  const funcion = fuente.statements.find(
    (sentencia) => isFunctionDeclaration(sentencia) && sentencia.name?.text === nombre,
  );
  if (funcion === undefined) throw new Error(`función ${nombre} no encontrada en ${ruta}`);
  return funcion.getText(fuente);
}

const COMPUERTA = /produccion(Patagonia|Bna)Habilitada/;

describe('F15-H1 · guardrail de separación entre generación técnica y compuertas', () => {
  it('generacionTecnica.ts no referencia las compuertas ni su módulo', () => {
    const texto = leer('src/run/generacionTecnica.ts');
    const codigo = texto
      .split('\n')
      .filter((linea) => !linea.trimStart().startsWith('//'))
      .join('\n');
    expect(codigo).not.toMatch(COMPUERTA);
    expect(codigo).not.toMatch(/autorizacion/);
  });

  it.each([
    ['src/run/generacionPatagonia.ts', 'evaluarGeneracionTecnicaPatagonia'],
    ['src/run/generacionPatagonia.ts', 'generarTecnicoPatagonia'],
    ['src/run/generacionPatagonia.ts', 'materializarPatagonia'],
    ['src/run/generacionBna.ts', 'evaluarGeneracionTecnicaBna'],
    ['src/run/generacionBna.ts', 'generarTecnicoBna'],
    ['src/run/generacionBna.ts', 'materializarBna'],
  ])('%s · %s no consulta la compuerta productiva', (ruta, nombre) => {
    const cuerpo = cuerpoDeFuncion(ruta, nombre)
      .split('\n')
      .filter((linea) => !linea.trimStart().startsWith('//') && !linea.trimStart().startsWith('*'))
      .join('\n');
    expect(cuerpo).not.toMatch(COMPUERTA);
  });

  it.each([
    [
      'src/run/generacionPatagonia.ts',
      'evaluarGeneracionPatagonia',
      'produccionPatagoniaHabilitada()',
    ],
    ['src/run/generacionBna.ts', 'evaluarGeneracionBna', 'produccionBnaHabilitada()'],
  ])('%s · %s sigue detrás de su compuerta', (ruta, nombre, llamada) => {
    expect(cuerpoDeFuncion(ruta, nombre)).toContain(llamada);
  });

  it.each([
    ['src/banks/patagonia-b2/autorizacion.ts', 'produccionPatagoniaHabilitada'],
    ['src/banks/bna/autorizacion.ts', 'produccionBnaHabilitada'],
  ])('%s · %s no recibe parámetros y devuelve false', (ruta, nombre) => {
    const cuerpo = cuerpoDeFuncion(ruta, nombre);
    expect(cuerpo).toMatch(
      new RegExp(`function ${nombre}\\(\\): boolean \\{\\s*return false;\\s*\\}`),
    );
  });

  // R2 P2 de F15-H1: el único camino al contenido descargable exige vigencia.
  it('generacionTecnica no exporta ninguna vía al Blob que evite la revalidación de vigencia', () => {
    const exportados = Object.keys(generacionTecnica);
    expect(exportados).toContain('autorizarDescargaTecnica');
    for (const prohibido of [
      'prepararBlobVerificado',
      'prepararDescargaTecnica',
      'bytesCoincidenConManifiesto',
    ]) {
      expect(exportados).not.toContain(prohibido);
    }
  });

  it('la interfaz no descarga desde copias de bytes del archivo técnico', () => {
    const archivosUi = (directorio: string): string[] =>
      readdirSync(join(RAIZ, directorio), { withFileTypes: true }).flatMap((entrada) =>
        entrada.isDirectory()
          ? archivosUi(join(directorio, entrada.name))
          : /\.(ts|tsx)$/.test(entrada.name)
            ? [join(directorio, entrada.name)]
            : [],
      );
    for (const ruta of archivosUi('src/ui')) {
      expect(leer(ruta), ruta).not.toMatch(/copiaBytesArchivoTecnico/);
    }
  });
});

// F15-H3: la lógica de descarga de ambos bancos vive en el panel común; los envoltorios por
// banco solo fijan el banco y no tocan descarga, bytes, núcleo ni compuertas.
describe('F15-H2/H3 · el panel común descarga solo por el contrato de H1', () => {
  const RUTA = 'src/ui/PanelGeneracionTecnica.tsx';

  it('usa autorizarDescargaTecnica y no bytes, serializadores, fachadas ni compuertas', () => {
    const texto = leer(RUTA);
    expect(texto).toMatch(/autorizarDescargaTecnica\(/);
    expect(texto).toMatch(/\.entregar\(/);
    for (const prohibido of [
      /downloadBytes/,
      /copiaBytesArchivoTecnico/,
      /serializar(Patagonia|Bna|ManifiestoGeneracionTecnica)/,
      /generar(Patagonia|Bna)\b/,
      /generarTecnico/,
      COMPUERTA,
      /prepararTxtSinteticoCorridaPatagonia/,
    ]) {
      expect(texto).not.toMatch(prohibido);
    }
  });

  it('el TXT se descarga solo dentro de entregar(descargar), sin await en el callback', () => {
    const texto = leer(RUTA);
    const inicio = texto.indexOf('.entregar(');
    const fin = texto.indexOf('});', inicio);
    const callback = texto.slice(inicio, fin);
    expect(callback).toMatch(/downloadBlob\(contenido\.txt/);
    expect(callback).not.toMatch(/\bawait\b|\.then\(|setTimeout/);
    // R2 #4 P2: una sola descarga programática por entrega; el manifiesto se descarga con un
    // clic separado usando el MISMO Blob recibido en la entrega (sin regenerarlo).
    expect(callback).not.toMatch(/downloadBlob\(contenido\.manifiesto/);
    // R2 #5 P2: el manifiesto se descarga desde el historial de sesión, no desde este panel.
    const llamadas = texto.match(/downloadBlob\([^)]*\)/g) ?? [];
    expect(llamadas).toEqual(['downloadBlob(contenido.txt, contenido.nombreTxt)']);
    expect(texto).toMatch(/registrar\(\{/);
    expect(texto).not.toMatch(/new Blob\(/);
  });

  it.each([
    ['src/ui/PanelGeneracionTecnicaPatagonia.tsx', 'PATAGONIA_B2'],
    ['src/ui/PanelGeneracionTecnicaBna.tsx', 'BNA_GT_HABERES'],
  ])('%s solo delega en el panel común con banco %s', (ruta, banco) => {
    const texto = leer(ruta);
    expect(texto).toContain(`<PanelGeneracionTecnica banco="${banco}"`);
    for (const prohibido of [
      /downloadBlob|downloadBytes/,
      /autorizarDescargaTecnica|generarArchivoTecnico|\.entregar\(/,
      /copiaBytesArchivoTecnico|new Blob\(/,
      COMPUERTA,
    ]) {
      expect(texto).not.toMatch(prohibido);
    }
  });

  it('R2 #5 P3: el panel de parámetros Nación no declara posiciones del layout', () => {
    const texto = leer('src/ui/PanelParametrosTecnicosBna.tsx');
    expect(texto).not.toMatch(/posici[oó]n/i);
    expect(texto).not.toMatch(/\b\d{2,3}\s*[–-]\s*\d{2,3}\b/);
    expect(texto).not.toMatch(/FieldSpec|RecordSpec|REGISTRO_BNA|longitudCampoBna/);
  });

  it('R2 #5 P2: el historial de entregas guarda y descarga solo manifiestos, sin persistencia', () => {
    for (const ruta of [
      'src/ui/historialEntregasTecnicas.tsx',
      'src/ui/PanelEntregasTecnicas.tsx',
    ]) {
      const texto = leer(ruta)
        .split('\n')
        .filter((linea) => !linea.trimStart().startsWith('//'))
        .join('\n');
      expect(texto, ruta).not.toMatch(
        /localStorage|sessionStorage|indexedDB|document\.cookie|fetch\(|XMLHttpRequest/,
      );
      expect(texto, ruta).not.toMatch(/\btxt\b|Uint8Array|autorizarDescargaTecnica|entregar\(/);
    }
    const llamadas = leer('src/ui/PanelEntregasTecnicas.tsx').match(/downloadBlob\([^)]*\)/g) ?? [];
    expect(llamadas).toEqual(['downloadBlob(entrega.manifiesto, entrega.nombreManifiesto)']);
  });

  it('los parámetros Nación se evalúan solo con los validadores públicos vigentes de BNA', () => {
    const texto = leer('src/run/parametrosTecnicosBna.ts')
      .split('\n')
      .filter((linea) => !linea.trimStart().startsWith('//'))
      .join('\n');
    expect(texto).toMatch(/from '\.\.\/banks\/bna';/);
    expect(texto).not.toMatch(COMPUERTA);
    expect(texto).not.toMatch(/toUpperCase|normalize\(|padStart|padEnd/);
  });
});
