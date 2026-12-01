// Correspondencia registro ↔ pago Patagonia B.2 (F15-H1, D-106 punto 8).
//
// Control en tiempo de ejecución, posterior a serializar e inspeccionar: vuelve a leer los
// BYTES con el parser F4 y compara, campo por campo y en orden, cada registro con el dato
// que le corresponde según la corrida (pago conciliado, perfil, parámetros y política
// efectiva). No usa el mapper, las entradas F4 ni los totales de generación, y no se limita
// a sumas: un intercambio de importes, cuentas, documentos o registros entre dos empleados
// que conserve el total general se detecta en el campo exacto que difiere.
//
// Los diagnósticos nunca incluyen valores (ni esperados ni observados): solo línea, registro,
// campo e índice del pago.
import type { Centavos } from '../../domain/money';
import { TIPO_DOCUMENTO_CON_PROVINCIA } from '../../domain/maestro';
import type { Result } from '../../shared/result';
import {
  campoDeSpec,
  inspeccionarArchivo,
  representacionCruda,
  type FileSpec,
  type RegistroArchivo,
} from '../fixed-width';
import { ID_REGISTRO_PAT_0, ID_REGISTRO_PAT_1, ID_REGISTRO_PAT_2 } from './contrato';
import type { LotePropuestoPatagonia } from './loteo';
import type { PagoPatagonia, ParametrosEnvioPatagonia, PerfilPatagonia } from './modelo';
import type { PoliticaPatagonia, ResolucionPatagonia } from './politica';
import { crearSpecPatagoniaB2 } from './spec';
import {
  validarComprobantePatagonia,
  validarProvinciaNoAplicaPatagonia,
  validarVersionPatagonia,
} from './validacion';

export type CodigoErrorCorrespondenciaPatagonia =
  | 'ARCHIVO_ILEGIBLE'
  | 'POLITICA_NO_RESUELTA'
  | 'CANTIDAD_REGISTROS_DISTINTA'
  | 'SECUENCIA_DISTINTA'
  | 'CAMPO_NO_CORRESPONDE';

export interface ErrorCorrespondenciaPatagonia {
  readonly codigo: CodigoErrorCorrespondenciaPatagonia;
  readonly linea?: number;
  readonly registroId?: string;
  readonly campoId?: string;
  /** Índice 0-based del pago en la lista conciliada. */
  readonly indicePago?: number;
}

/** Lo que se verificó. Sin valores de fila: solo cantidades e importe total en centavos. */
export interface CorrespondenciaPatagonia {
  readonly registrosVerificados: number;
  readonly lotesVerificados: number;
  readonly pagosVerificados: number;
  readonly camposComparados: number;
  readonly importeVerificado: Centavos;
}

export interface EntradaCorrespondenciaPatagonia {
  readonly perfil: PerfilPatagonia;
  readonly parametros: ParametrosEnvioPatagonia;
  readonly pagos: readonly PagoPatagonia[];
  readonly politica: PoliticaPatagonia;
}

interface RegistroEsperado {
  readonly registroId: string;
  readonly valores: Readonly<Record<string, string>>;
  readonly indicePago?: number;
}

class PoliticaNoResuelta extends Error {
  readonly campoId: string;
  constructor(campoId: string) {
    super('POLITICA_NO_RESUELTA');
    this.campoId = campoId;
  }
}

function valorResuelto<T>(resolucion: ResolucionPatagonia<T>, campoId: string): T {
  if (resolucion.estado !== 'RESUELTO') throw new PoliticaNoResuelta(campoId);
  return resolucion.valor;
}

function validado(resultado: Result<string, unknown>, campoId: string): string {
  if (!resultado.ok) throw new PoliticaNoResuelta(campoId);
  return resultado.value;
}

function comprobante(pago: PagoPatagonia, politica: PoliticaPatagonia): string {
  // PAT-16: legajo presente → se conserva tal cual; ausente → política de comprobante.
  const fuente =
    pago.legajo ?? valorResuelto(politica.comprobanteNoInformado(pago), 'r2_numeroComprobante');
  return validado(validarComprobantePatagonia(fuente), 'r2_numeroComprobante');
}

function provincia(pago: PagoPatagonia, politica: PoliticaPatagonia): string {
  if (pago.tipoDocumento === TIPO_DOCUMENTO_CON_PROVINCIA) {
    if (pago.provinciaDocumento === null) throw new PoliticaNoResuelta('r2_provinciaDocumento');
    return pago.provinciaDocumento;
  }
  return validado(
    validarProvinciaNoAplicaPatagonia(
      valorResuelto(politica.provinciaNoAplica(pago), 'r2_provinciaDocumento'),
    ),
    'r2_provinciaDocumento',
  );
}

function sumar(pagos: readonly PagoPatagonia[]): bigint {
  return pagos.reduce((total, pago) => total + pago.neto, 0n);
}

/** Secuencia R0 + (R1 + R2*)+ esperada, construida desde los datos de la corrida. */
function registrosEsperados(
  entrada: EntradaCorrespondenciaPatagonia,
  lotes: readonly LotePropuestoPatagonia[],
): readonly RegistroEsperado[] {
  const { perfil, parametros, pagos, politica } = entrada;
  const empresa = perfil.numeroEmpresa;
  const version = validado(
    validarVersionPatagonia(valorResuelto(politica.versionLote(perfil, parametros), 'r1_version')),
    'r1_version',
  );
  const esperados: RegistroEsperado[] = [
    {
      registroId: ID_REGISTRO_PAT_0,
      valores: {
        r0_numeroEmpresa: empresa,
        r0_fechaPresentacion: parametros.fechaPresentacion,
        r0_numeroEnvio: parametros.numeroEnvio,
        r0_cantidadLotes: String(lotes.length),
        r0_importeLotes: String(sumar(pagos)),
        r0_numeroEmpresaFinal: empresa,
      },
    },
  ];
  // El índice del pago se recorre sobre la lista conciliada, no sobre los lotes: el loteo
  // aprobado conserva identidad y orden (`validarLotesPatagonia`), y esto se verifica abajo.
  let indicePago = 0;
  for (const lote of lotes) {
    esperados.push({
      registroId: ID_REGISTRO_PAT_1,
      valores: {
        r1_numeroLote: lote.numeroLote,
        r1_concepto: parametros.concepto,
        r1_cantidadLote: String(lote.pagos.length),
        r1_importeLote: String(sumar(lote.pagos)),
        r1_fechaAcreditacion: parametros.fechaAcreditacion,
        r1_numeroEnvio: parametros.numeroEnvio,
        r1_version: version,
        r1_numeroEmpresa: empresa,
      },
    });
    for (const pagoLote of lote.pagos) {
      const pago = pagos[indicePago];
      if (pago !== pagoLote) {
        // El loteo no recorre la lista conciliada en orden: no hay correspondencia posible.
        throw new PoliticaNoResuelta('r1_numeroLote');
      }
      esperados.push({
        registroId: ID_REGISTRO_PAT_2,
        indicePago,
        valores: {
          r2_numeroLote: lote.numeroLote,
          r2_tipoCuenta: pago.tipoCuenta,
          r2_numeroCuenta: pago.numeroCuenta,
          r2_importeNeto: String(pago.neto),
          r2_numeroComprobante: comprobante(pago, politica),
          r2_apellidoNombre: valorResuelto(politica.nombre(pago), 'r2_apellidoNombre').generado,
          r2_codigoBanco: pago.codigoBanco,
          r2_codigoSucursal: pago.codigoSucursal,
          r2_tipoDocumento: pago.tipoDocumento,
          r2_numeroDocumento: pago.numeroDocumento,
          r2_provinciaDocumento: provincia(pago, politica),
          r2_codigoDependencia: pago.codigoDependencia,
          r2_tipoLiquidacion: valorResuelto(politica.tipoLiquidacion(pago), 'r2_tipoLiquidacion'),
          r2_numeroEmpresa: empresa,
        },
      });
      indicePago += 1;
    }
  }
  if (indicePago !== pagos.length) throw new PoliticaNoResuelta('r1_numeroLote');
  return esperados;
}

function compararRegistro(
  spec: FileSpec,
  observado: RegistroArchivo,
  esperado: RegistroEsperado,
  errores: ErrorCorrespondenciaPatagonia[],
): number {
  let comparados = 0;
  for (const [campoId, valor] of Object.entries(esperado.valores)) {
    const campo = campoDeSpec(spec, esperado.registroId, campoId);
    const crudo = campo === undefined ? null : representacionCruda(campo, valor);
    comparados += 1;
    if (crudo === null || observado.valores[campoId] !== crudo) {
      errores.push({
        codigo: 'CAMPO_NO_CORRESPONDE',
        linea: observado.linea,
        registroId: esperado.registroId,
        campoId,
        ...(esperado.indicePago === undefined ? {} : { indicePago: esperado.indicePago }),
      });
    }
  }
  return comparados;
}

/**
 * Verifica que `bytes` contenga exactamente un registro por cada dato esperado de la corrida,
 * en el mismo orden y con cada campo idéntico. Cualquier diferencia rechaza el archivo.
 */
export function verificarCorrespondenciaPatagonia(
  bytes: Uint8Array,
  entrada: EntradaCorrespondenciaPatagonia,
): Result<CorrespondenciaPatagonia, readonly ErrorCorrespondenciaPatagonia[]> {
  const spec = crearSpecPatagoniaB2(entrada.parametros);
  const parseado = inspeccionarArchivo(spec, bytes);
  if (!parseado.ok) {
    return { ok: false, error: [{ codigo: 'ARCHIVO_ILEGIBLE' }] };
  }

  let esperados: readonly RegistroEsperado[];
  let lotes: readonly LotePropuestoPatagonia[];
  try {
    lotes = valorResuelto(entrada.politica.loteo(entrada.pagos), 'r1_numeroLote');
    esperados = registrosEsperados(entrada, lotes);
  } catch (error) {
    if (error instanceof PoliticaNoResuelta) {
      return { ok: false, error: [{ codigo: 'POLITICA_NO_RESUELTA', campoId: error.campoId }] };
    }
    throw error;
  }

  const observados = parseado.value.registros;
  if (observados.length !== esperados.length) {
    return { ok: false, error: [{ codigo: 'CANTIDAD_REGISTROS_DISTINTA' }] };
  }

  const errores: ErrorCorrespondenciaPatagonia[] = [];
  let camposComparados = 0;
  esperados.forEach((esperado, indice) => {
    const observado = observados[indice];
    if (observado === undefined) return; // inalcanzable: las longitudes ya coinciden
    if (observado.registroId !== esperado.registroId) {
      errores.push({
        codigo: 'SECUENCIA_DISTINTA',
        linea: observado.linea,
        registroId: esperado.registroId,
      });
      return;
    }
    camposComparados += compararRegistro(spec, observado, esperado, errores);
  });

  if (errores.length > 0) {
    return { ok: false, error: errores };
  }
  return {
    ok: true,
    value: {
      registrosVerificados: observados.length,
      lotesVerificados: lotes.length,
      pagosVerificados: entrada.pagos.length,
      camposComparados,
      importeVerificado: sumar(entrada.pagos) as Centavos,
    },
  };
}
