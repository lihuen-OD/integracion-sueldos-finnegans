// D-108: abreviación automática del nombre Patagonia (R2 35–54) de punta a punta, desde Excel
// sintéticos importados como en la UI. Comprueba que 19 nombres largos representables ya no
// bloquean, que la vista previa muestra exactamente el nombre escrito en el TXT, que solo
// cambia el campo de nombre del B.2, que Banco Nación no cambia y que las compuertas
// productivas siguen cerradas. Todos los nombres son ficticios.
import { describe, expect, it } from 'vitest';
import { produccionBnaHabilitada } from '../../src/banks/bna';
import { produccionPatagoniaHabilitada } from '../../src/banks/patagonia-b2';
import { conciliarCorrida } from '../../src/run/conciliacionCorrida';
import type { EstadoCorrida } from '../../src/run/corrida';
import {
  copiaBytesArchivoTecnico,
  generarArchivoTecnico,
  serializarManifiestoGeneracionTecnica,
  type ArchivoTecnicoGenerado,
  type EntradaGeneracionTecnica,
  type ResultadoGeneracionTecnica,
} from '../../src/run/generacionTecnica';
import { vistaPreviaPatagonia } from '../../src/run/vistaPreviaPatagonia';
import { finnegansXlsx, maestroXlsx, type FilaFinnegans } from '../fixtures/synthetic/escenarios';
import {
  archivosEscenarioTecnico,
  escenarioTecnico,
  type OpcionesEscenarioTecnico,
} from '../fixtures/synthetic/escenarioGeneracionTecnica';
import { decodificarPatagoniaIndependiente } from './decodificadorPatagoniaIndependiente';
import {
  conSeleccionBna,
  conSeleccionPatagonia,
  PARAMETROS_BNA_TECNICOS,
  PARAMETROS_PATAGONIA_TECNICOS,
} from './helpersGeneracionTecnica';
import { corridaImportada } from './helpersTxtSinteticoPatagonia';

const ESCENARIO: OpcionesEscenarioTecnico = Object.freeze({
  semilla: 20261208,
  patagonia: 19,
  nacion: 2,
  descripcionesPatagonia: Object.freeze(['DICIEMBRE Comercio']),
  descripcionesNacion: Object.freeze(['DICIEMBRE Comercio']),
  numeroEmpresa: '0042',
  codigoConvenio: '7788',
});

/** 19 nombres ficticios de más de 20 posiciones normalizadas, con el resultado esperado. */
const LARGOS: readonly {
  readonly apellido: string;
  readonly nombre: string;
  readonly esperado: string;
}[] = [
  { apellido: 'Fernández Gómez', nombre: 'María de los Ángeles', esperado: 'FERNANDEZ GOMEZ M A' },
  { apellido: 'Rodríguez Villanueva', nombre: 'Ana', esperado: 'RODRIGUEZ V ANA' },
  { apellido: 'Wolfeschlegelsteinhausen', nombre: 'Juan Carlos', esperado: 'WOLFESCHLEGELSTEIN J' },
  { apellido: 'Constantinopla', nombre: 'Maximiliano', esperado: 'CONSTANTINOPLA M' },
  { apellido: 'Pérez', nombre: 'Juan Carlos Alberto', esperado: 'PEREZ JUAN CARLOS A' },
  { apellido: 'Muñoz Ibáñez', nombre: 'José Ignacio', esperado: 'MUNOZ IBANEZ JOSE I' },
  { apellido: 'De la Fuente', nombre: 'Martín Alejandro', esperado: 'DE LA FUENTE M A' },
  { apellido: 'González', nombre: 'Juan de Dios Esteban', esperado: 'GONZALEZ JUAN D E' },
  { apellido: 'Echeverría Larrañaga', nombre: 'Íñigo', esperado: 'ECHEVERRIA L INIGO' },
  { apellido: 'Sánchez del Río', nombre: 'Agustina Belén', esperado: 'SANCHEZ DEL RIO A B' },
  { apellido: 'Martínez', nombre: 'Florencia Valentina', esperado: 'MARTINEZ FLORENCIA V' },
  { apellido: 'Gutiérrez Pacheco', nombre: 'Lucía Inés', esperado: 'GUTIERREZ PACHECO L' },
  { apellido: 'Bermúdez', nombre: 'Sebastián Nicolás', esperado: 'BERMUDEZ SEBASTIAN N' },
  { apellido: 'Villarreal Zúñiga', nombre: 'Tomás', esperado: 'VILLARREAL ZUNIGA T' },
  { apellido: 'Castro', nombre: 'Rocío del Carmen Paz', esperado: 'CASTRO ROCIO C P' },
  { apellido: 'Ñañez Quiroga', nombre: 'Matías Ezequiel', esperado: 'NANEZ QUIROGA M E' },
  { apellido: 'Montenegro Saavedra', nombre: 'Julián', esperado: 'MONTENEGRO S JULIAN' },
  {
    apellido: '  Aguirre   Bustos ',
    nombre: '  Camila   Andrea  ',
    esperado: 'AGUIRRE BUSTOS C A',
  },
  { apellido: 'Fernández Gómez', nombre: 'Marta Alicia', esperado: 'FERNANDEZ GOMEZ M A' },
];

function conNombres(filas: readonly FilaFinnegans[]): FilaFinnegans[] {
  return filas.map((fila, indice) => {
    const largo = LARGOS[indice];
    return largo === undefined ? fila : { ...fila, Apellido: largo.apellido, Nombre: largo.nombre };
  });
}

async function corrida(nombresLargos: boolean): Promise<EstadoCorrida> {
  const { filas, registros } = escenarioTecnico(ESCENARIO);
  const { perfil } = archivosEscenarioTecnico(ESCENARIO);
  let estado = await corridaImportada({
    finnegans: finnegansXlsx(nombresLargos ? conNombres(filas) : filas),
    maestro: maestroXlsx(registros),
    perfil,
  });
  estado = conSeleccionPatagonia(estado, ESCENARIO.descripcionesPatagonia);
  return conSeleccionBna(estado, ESCENARIO.descripcionesNacion);
}

function generado(resultado: ResultadoGeneracionTecnica): ArchivoTecnicoGenerado {
  if (resultado.estado !== 'GENERADO_TECNICO') {
    throw new Error(`${resultado.codigo} ${String(resultado.detalle)}`);
  }
  return resultado;
}

function bytesDe(archivo: ArchivoTecnicoGenerado): Uint8Array {
  const bytes = copiaBytesArchivoTecnico(archivo);
  if (bytes === null) throw new Error('archivo sin contenido');
  return bytes;
}

function patagonia(estado: EstadoCorrida): EntradaGeneracionTecnica {
  return { banco: 'PATAGONIA_B2', corrida: estado, parametros: PARAMETROS_PATAGONIA_TECNICOS };
}

async function vistaDe(estado: EstadoCorrida) {
  const conciliacion = await conciliarCorrida(estado);
  if (!conciliacion.ok) throw new Error('conciliación sintética inválida');
  return vistaPreviaPatagonia({
    perfil: estado.perfil,
    conciliacion: conciliacion.value,
    seleccionLiquidacionPatagonia: estado.seleccionLiquidacionPatagonia,
    huellaFinnegans: estado.huellaFinnegans ?? '',
  });
}

describe('D-108 · abreviación automática Patagonia de punta a punta', () => {
  it('los 19 nombres largos representables ya no bloquean y el TXT técnico se genera', async () => {
    const estado = await corrida(true);
    const vista = await vistaDe(estado);
    expect(vista.estado).toBe('DATOS_COMPLETOS');
    expect(vista.metricas).toMatchObject({ asignados: 19, completos: 19, abreviados: 19 });
    expect(vista.problemas.datosInvalidos).toEqual([]);
    expect(vista.problemas.decisionesDeEmpresa).toEqual([]);

    const archivo = generado(await generarArchivoTecnico(patagonia(estado)));
    expect(archivo.manifiesto.cantidadPagos).toBe(19);
    expect(archivo.homologacion).toBe('PENDIENTE_DE_HOMOLOGACION');
    expect(archivo.productivo).toBe(false);
    expect(archivo.aptoParaPresentacionBancaria).toBe(false);
    expect(produccionPatagoniaHabilitada()).toBe(false);
    expect(produccionBnaHabilitada()).toBe(false);
  });

  it('vista previa = resumen antes de descargar = R2 35–54 de los bytes, en el mismo orden', async () => {
    const estado = await corrida(true);
    const vista = await vistaDe(estado);
    const archivo = generado(await generarArchivoTecnico(patagonia(estado)));
    const decodificado = decodificarPatagoniaIndependiente(bytesDe(archivo));
    const enBytes = decodificado.lotes.flatMap((lote) => lote.r2.map((r2) => r2.apellidoNombre));

    expect(enBytes).toEqual(LARGOS.map((largo) => largo.esperado.padEnd(20, ' ')));
    expect(vista.nombres.filas.map((fila) => fila.bancario)).toEqual(
      enBytes.map((campo) => campo.trimEnd()),
    );
    expect(archivo.nombresPatagonia?.filas.map((fila) => fila.bancario)).toEqual(
      vista.nombres.filas.map((fila) => fila.bancario),
    );
    expect(archivo.nombresPatagonia?.filas.map((fila) => fila.legajo)).toEqual(
      vista.nombres.filas.map((fila) => fila.legajo),
    );
    expect(archivo.nombresPatagonia?.abreviados).toBe(19);
    // Cada valor: 1–20 posiciones, solo A–Z y un espacio entre palabras.
    for (const campo of enBytes) {
      expect(campo).toMatch(/^[A-Z]+(?: [A-Z]+)* *$/);
      expect(campo).toHaveLength(20);
    }
  });

  it('la colisión creada por la abreviación se señala, sin bloquear', async () => {
    const vista = await vistaDe(await corrida(true));
    expect(vista.nombres.colisiones).toHaveLength(1);
    expect(vista.nombres.colisiones[0]?.bancario).toBe('FERNANDEZ GOMEZ M A');
    expect(vista.nombres.colisiones[0]?.refs).toHaveLength(2);
    expect(vista.estado).toBe('DATOS_COMPLETOS');
  });

  it('frente a la misma corrida con nombres cortos, solo cambia R2 35–54 (resto de bytes idéntico)', async () => {
    const corto = decodificarPatagoniaIndependiente(
      bytesDe(generado(await generarArchivoTecnico(patagonia(await corrida(false))))),
    );
    const largo = decodificarPatagoniaIndependiente(
      bytesDe(generado(await generarArchivoTecnico(patagonia(await corrida(true))))),
    );
    expect(largo.lineas).toHaveLength(corto.lineas.length);
    largo.lineas.forEach((linea, indice) => {
      const base = corto.lineas[indice] ?? '';
      if (linea.startsWith('2')) {
        expect(linea.slice(0, 34)).toBe(base.slice(0, 34));
        expect(linea.slice(54)).toBe(base.slice(54));
      } else {
        expect(linea).toBe(base);
      }
    });
  });

  it('Banco Nación genera exactamente los mismos bytes con o sin nombres largos en Patagonia', async () => {
    const nacion = async (largos: boolean) =>
      bytesDe(
        generado(
          await generarArchivoTecnico({
            banco: 'BNA_GT_HABERES',
            corrida: await corrida(largos),
            parametros: PARAMETROS_BNA_TECNICOS,
          }),
        ),
      );
    expect(await nacion(true)).toEqual(await nacion(false));
  });

  it('el manifiesto descargable no contiene nombres originales ni abreviados', async () => {
    const archivo = generado(await generarArchivoTecnico(patagonia(await corrida(true))));
    const manifiesto = serializarManifiestoGeneracionTecnica(archivo.manifiesto);
    for (const largo of LARGOS) {
      expect(manifiesto).not.toContain(largo.esperado);
      expect(manifiesto).not.toContain(largo.apellido.trim());
    }
    expect(manifiesto).not.toContain('nombresPatagonia');
  });
});
