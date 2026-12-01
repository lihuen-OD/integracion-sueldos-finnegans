// Correspondencia registro ↔ pago BNA GT200 (F15-H1, D-106 punto 8).
//
// Control en tiempo de ejecución, posterior a serializar e inspeccionar: vuelve a leer los
// BYTES con el parser F4 y compara, campo por campo y en orden, el R1 con perfil/parámetros,
// cada R2 con su pago conciliado y el R3 con la cantidad y la suma calculadas desde los
// pagos. No usa el mapper, las entradas F4 ni los totales de generación. Un intercambio de
// importes, CBU o CUIL entre dos beneficiarios que conserve el total se detecta en el campo
// exacto. Además reconstruye el CBU completo desde los cuatro campos de cuenta del R2 y lo
// compara con el CBU del pago (BNA-2: siempre el del beneficiario).
//
// Los diagnósticos nunca incluyen valores: solo línea, registro, campo e índice del pago.
import type { Centavos } from '../../domain/money';
import type { Result } from '../../shared/result';
import {
  campoDeSpec,
  inspeccionarArchivo,
  representacionCruda,
  type FileSpec,
  type RegistroArchivo,
} from '../fixed-width';
import { ID_REGISTRO_BNA_1, ID_REGISTRO_BNA_2, ID_REGISTRO_BNA_3 } from './contrato';
import type { PagoBna, ParametrosEnvioBna, PerfilBna } from './modelo';
import type { PoliticaBna, ResolucionBna } from './politica';
import { crearSpecBna } from './spec';
import {
  validarConvenioBna,
  validarFechaCompensacionBna,
  validarMonedaBna,
  validarNumeroEnvioBna,
  validarTextoBna,
} from './validacion';

export type CodigoErrorCorrespondenciaBna =
  | 'ARCHIVO_ILEGIBLE'
  | 'POLITICA_NO_RESUELTA'
  | 'CANTIDAD_REGISTROS_DISTINTA'
  | 'CAMPO_NO_CORRESPONDE'
  | 'CUENTA_NO_CORRESPONDE';

export interface ErrorCorrespondenciaBna {
  readonly codigo: CodigoErrorCorrespondenciaBna;
  readonly linea?: number;
  readonly registroId?: string;
  readonly campoId?: string;
  /** Índice 0-based del pago en la lista conciliada. */
  readonly indicePago?: number;
}

/** Lo que se verificó. Sin valores de fila: solo cantidades e importe total en centavos. */
export interface CorrespondenciaBna {
  readonly registrosVerificados: number;
  readonly pagosVerificados: number;
  readonly camposComparados: number;
  readonly importeVerificado: Centavos;
}

export interface EntradaCorrespondenciaBna {
  readonly perfil: PerfilBna;
  readonly parametros: ParametrosEnvioBna;
  readonly pagos: readonly PagoBna[];
  readonly politica: PoliticaBna;
}

interface RegistroEsperado {
  readonly registroId: string;
  readonly valores: Readonly<Record<string, string>>;
  readonly indicePago?: number;
  /** CBU de 22 dígitos del beneficiario (solo R2). */
  readonly cbu?: string;
}

class PoliticaNoResuelta extends Error {
  readonly campoId: string;
  constructor(campoId: string) {
    super('POLITICA_NO_RESUELTA');
    this.campoId = campoId;
  }
}

function valorResuelto<T>(resolucion: ResolucionBna<T>, campoId: string): T {
  if (resolucion.estado !== 'RESUELTO') throw new PoliticaNoResuelta(campoId);
  return resolucion.valor;
}

function validado<T>(resultado: Result<T, unknown>, campoId: string): T {
  if (!resultado.ok) throw new PoliticaNoResuelta(campoId);
  return resultado.value;
}

function registrosEsperados(entrada: EntradaCorrespondenciaBna): readonly RegistroEsperado[] {
  const { perfil, parametros, pagos, politica } = entrada;
  const cbuEmpresa = String(perfil.cbuEmpresa);
  const referencia = validado(
    validarTextoBna(parametros.referenciaUnivoca, 'r2_referencia'),
    'r2_referencia',
  );
  const r1: RegistroEsperado = {
    registroId: ID_REGISTRO_BNA_1,
    valores: {
      r1_identificacionEmpresa: String(perfil.cuitEmpresa),
      r1_sucursalEmpresa: valorResuelto(politica.sucursalEmpresa(perfil), 'r1_sucursalEmpresa'),
      r1_bloque2CbuEmpresa: cbuEmpresa.slice(8, 22),
      r1_moneda: validado(validarMonedaBna(perfil.moneda), 'r1_moneda'),
      r1_fechaCompensacion: validado(
        validarFechaCompensacionBna(parametros.fechaCompensacion),
        'r1_fechaCompensacion',
      ),
      r1_infoCriterioEmpresa: valorResuelto(
        politica.infoCriterio(perfil, parametros),
        'r1_infoCriterioEmpresa',
      ),
      r1_codigoConvenio: validado(validarConvenioBna(perfil.codigoConvenio), 'r1_codigoConvenio'),
      r1_numeroEnvio: validado(validarNumeroEnvioBna(parametros.numeroEnvio), 'r1_numeroEnvio'),
    },
  };
  const r2 = pagos.map((pago, indicePago): RegistroEsperado => {
    const cbu = String(valorResuelto(politica.cbuCuenta(pago), 'r2_bloque2Cuenta'));
    const entidadSucursal = valorResuelto(politica.entidadSucursal(perfil, pago), 'r2_entidad');
    const documento = valorResuelto(politica.documento(pago), 'r2_tipoDocumento');
    const beneficiario = valorResuelto(
      politica.camposBeneficiario(pago, parametros),
      'r2_identificacionBeneficiario',
    );
    return {
      registroId: ID_REGISTRO_BNA_2,
      indicePago,
      cbu: String(pago.cbu),
      valores: {
        r2_entidad: entidadSucursal.entidad,
        r2_sucursal: entidadSucursal.sucursal,
        r2_dvBloque1: cbu.slice(7, 8),
        r2_bloque2Cuenta: cbu.slice(8, 22),
        r2_importe: String(pago.neto),
        r2_referencia: referencia,
        r2_identificacionBeneficiario: beneficiario.identificacionBeneficiario,
        r2_claseDocumento: documento.claseDocumento,
        r2_tipoDocumento: documento.tipoDocumento,
        r2_numeroDocumento: String(pago.cuil),
        r2_datosEmpresa: beneficiario.datosEmpresa,
        r2_identificadorPrestamo: valorResuelto(
          politica.identificadorPrestamo(pago),
          'r2_identificadorPrestamo',
        ),
      },
    };
  });
  const r3: RegistroEsperado = {
    registroId: ID_REGISTRO_BNA_3,
    valores: {
      r3_totalImporte: String(pagos.reduce((total, pago) => total + pago.neto, 0n)),
      r3_totalCantidad: String(pagos.length),
    },
  };
  return [r1, ...r2, r3];
}

function compararRegistro(
  spec: FileSpec,
  observado: RegistroArchivo,
  esperado: RegistroEsperado,
  errores: ErrorCorrespondenciaBna[],
): number {
  const indice = esperado.indicePago === undefined ? {} : { indicePago: esperado.indicePago };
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
        ...indice,
      });
    }
  }
  if (esperado.cbu !== undefined) {
    // Reconstrucción independiente de la política: entidad sin el `0` inicial + sucursal +
    // DV del bloque 1 + bloque 2 deben ser exactamente el CBU del beneficiario.
    const cuenta = [
      observado.valores['r2_entidad'],
      observado.valores['r2_sucursal'],
      observado.valores['r2_dvBloque1'],
      observado.valores['r2_bloque2Cuenta'],
    ].join('');
    comparados += 1;
    if (!cuenta.startsWith('0') || cuenta.slice(1) !== esperado.cbu) {
      errores.push({
        codigo: 'CUENTA_NO_CORRESPONDE',
        linea: observado.linea,
        registroId: esperado.registroId,
        ...indice,
      });
    }
  }
  return comparados;
}

/**
 * Verifica que `bytes` contenga exactamente R1 + un R2 por pago (en orden) + R3, con cada
 * campo idéntico al esperado desde la corrida. Cualquier diferencia rechaza el archivo.
 */
export function verificarCorrespondenciaBna(
  bytes: Uint8Array,
  entrada: EntradaCorrespondenciaBna,
): Result<CorrespondenciaBna, readonly ErrorCorrespondenciaBna[]> {
  const spec = crearSpecBna(entrada.parametros);
  const parseado = inspeccionarArchivo(spec, bytes);
  if (!parseado.ok) {
    return { ok: false, error: [{ codigo: 'ARCHIVO_ILEGIBLE' }] };
  }

  let esperados: readonly RegistroEsperado[];
  try {
    esperados = registrosEsperados(entrada);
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

  const errores: ErrorCorrespondenciaBna[] = [];
  let camposComparados = 0;
  esperados.forEach((esperado, indice) => {
    const observado = observados[indice];
    if (observado === undefined) return; // inalcanzable: las longitudes ya coinciden
    // El parser F4 ya impone R1 + R2+ + R3; con la misma cantidad la secuencia coincide. Un
    // registro de otro tipo tampoco pasaría: sus campos no existen en `observado.valores`.
    camposComparados += compararRegistro(spec, observado, esperado, errores);
  });

  if (errores.length > 0) {
    return { ok: false, error: errores };
  }
  return {
    ok: true,
    value: {
      registrosVerificados: observados.length,
      pagosVerificados: entrada.pagos.length,
      camposComparados,
      importeVerificado: entrada.pagos.reduce((total, pago) => total + pago.neto, 0n) as Centavos,
    },
  };
}
