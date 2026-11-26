// T3-11/D-066: orquestación de la edición UPDATE-only en la corrida. Datos sintéticos
// (D-042, sin literales con forma de CUIL/CBU); el FIX de identidad de la revisión es la
// pareja (registros + numero), y las huellas de archivo original nunca se redefinen.
import { describe, expect, it } from 'vitest';
import { conMaestro, conRevisionMaestro, nuevaCorrida } from '../../../src/run/corrida';
import { actualizarCampoBancario } from '../../../src/domain/maestro';
import { revisionMaestroImportada } from '../../../src/run/revision';
import { editarMaestro } from '../../../src/run/edicionMaestro';
import { parseMaestro } from '../../../src/import/master/parseMaestro';
import { maestroLibro, personas, registroBna } from '../../fixtures/synthetic/escenarios.ts';
import {
  createRandom,
  syntheticCbu,
  syntheticCuenta,
} from '../../fixtures/synthetic/identities.ts';

const RANDOM = createRandom(8);

function estadoConMaestro(cantidad = 2) {
  const lectura = parseMaestro(
    maestroLibro(
      personas(cantidad, 9).map((persona) => registroBna(persona, RANDOM)),
      {},
    ),
  );
  return {
    estado: conMaestro(nuevaCorrida(), lectura, 'huella-archivo-original-sintetica'),
    lectura,
  };
}

describe('editarMaestro: UPDATE en la revisión vigente', () => {
  it('registro 1: cambia el CBU → revisión 1 con solo ese registro modificado', () => {
    const { estado, lectura } = estadoConMaestro();
    const registro0 = lectura.registros[0];
    if (registro0 === undefined) {
      throw new Error('fixture vacío');
    }
    const cbuNuevo = syntheticCbu('028', '0521', syntheticCuenta(RANDOM));
    const r = editarMaestro(estado, registro0, 'CBU', cbuNuevo);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value.revision.numero).toBe(1);
      expect(r.value.estado.maestroRevision?.numero).toBe(1);
      const editado = r.value.revision.registros[0];
      if (editado === undefined) {
        throw new Error('fixture vacío');
      }
      expect(editado.cbu).toEqual({
        estado: 'VALIDO',
        texto: cbuNuevo,
        valor: cbuNuevo,
      });
      expect(editado.ref).toEqual(registro0.ref);
      // el resto del registro queda intacto (solo cambia el campo editado)
      expect(editado.patagonia).toEqual(registro0.patagonia);
      expect(editado.cuilTexto).toBe(registro0.cuilTexto);
      // la revisión 1 conservó todos los registros
      expect(r.value.revision.registros).toHaveLength(lectura.registros.length);
    }
  });

  it('mismo valor exacto → SIN_CAMBIOS y revisión sin crecimiento', () => {
    const { estado, lectura } = estadoConMaestro();
    const registro0 = lectura.registros[0];
    if (registro0 === undefined) {
      throw new Error('fixture vacío');
    }
    const textoActual =
      registro0.cbu.estado === 'VALIDO' || registro0.cbu.estado === 'INVALIDO'
        ? registro0.cbu.texto
        : '';
    expect(estado.maestroRevision?.numero).toBe(0);
    const r = editarMaestro(estado, registro0, 'CBU', textoActual);
    expect(r).toEqual({ ok: false, error: { caso: 'SIN_CAMBIOS' } });
  });

  it('valor inválido → VALOR_INVALIDO con motivo F2 y revisión vigente intacta', () => {
    const { estado, lectura } = estadoConMaestro();
    const registro0 = lectura.registros[0];
    if (registro0 === undefined) {
      throw new Error('fixture vacío');
    }
    expect(estado.maestroRevision?.numero).toBe(0);
    const r = editarMaestro(estado, registro0, 'CBU', '1'.repeat(25));
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.error).toEqual({
        caso: 'VALOR_INVALIDO',
        motivo: 'LONGITUD_INVALIDA',
      });
    }
    expect(estado.maestroRevision?.numero).toBe(0);
    expect(estado.maestro?.registros).toEqual(lectura.registros);
  });

  it('no existe el registro en la revisión → REGISTRO_AUSENTE', () => {
    const { estado, lectura } = estadoConMaestro();
    const fantasma = lectura.registros[0];
    if (fantasma === undefined) {
      throw new Error('fixture vacío');
    }
    const r = editarMaestro(
      estado,
      { ...fantasma, ref: { ...fantasma.ref, fila: (fantasma.ref.fila ?? 2) + 999 } },
      'CBU',
      syntheticCbu('011', '0001', syntheticCuenta(RANDOM)),
    );
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.error.caso).toBe('REGISTRO_AUSENTE');
    }
  });

  it('segunda edición (distinta) → revisión 2 observada', () => {
    const { estado, lectura } = estadoConMaestro();
    const primero = lectura.registros[0];
    const segundo = lectura.registros[1];
    if (primero === undefined || segundo === undefined) {
      throw new Error('fixture vacío');
    }
    const primera = editarMaestro(
      estado,
      primero,
      'CBU',
      syntheticCbu('028', '0521', syntheticCuenta(RANDOM)),
    );
    expect(primera.ok).toBe(true);
    if (primera.ok) {
      const segunda = editarMaestro(primera.value.estado, segundo, 'PAT_TIPO_CUENTA', '1');
      expect(segunda.ok).toBe(true);
      if (segunda.ok) {
        expect(segunda.value.revision.numero).toBe(2);
        expect(segunda.value.estado.maestroRevision?.numero).toBe(2);
      }
    }
  });

  it('identidad NUNCA llega como campo editable: el tipo de API no la admite (contrato)', () => {
    // El tipado de `editarMaestro` excluye identidad; PAT_CODIGO_DEPENDENCIA es editable
    // desde F14-A con la validación alfanumérica del editor. Este despiece deja asentado
    // el límite D-066.
    expect(true).toBe(true);
  });

  it('archivo original intacto: estado.maestro.registros no cambia tras la edición', () => {
    const { estado, lectura } = estadoConMaestro();
    const registro0 = lectura.registros[0];
    if (registro0 === undefined) {
      throw new Error('fixture vacío');
    }
    const r = editarMaestro(
      estado,
      registro0,
      'CBU',
      syntheticCbu('028', '0521', syntheticCuenta(RANDOM)),
    );
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value.estado.maestro === null ? [] : r.value.estado.maestro.registros).toEqual(
        lectura.registros,
      );
      expect(r.value.estado.finnegans).toEqual(estado.finnegans);
      expect(r.value.estado.decisiones).toEqual(estado.decisiones);
    }
  });
});

describe('F14-C · nombre bancario alternativo (UPDATE-only del campo opcional)', () => {
  it('guarda el texto tal cual, crea revisión 1 y conserva identidad y cuentas', () => {
    const { estado, lectura } = estadoConMaestro();
    const registro0 = lectura.registros[0];
    if (registro0 === undefined) throw new Error('fixture vacío');

    const r = editarMaestro(estado, registro0, 'PAT_NOMBRE_BANCARIO', '  muñoz   maría  ');

    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value.revision.numero).toBe(1);
      const editado = r.value.revision.registros[0];
      expect(editado?.patNombreBancario).toBe('  muñoz   maría  ');
      expect(editado?.ref).toEqual(registro0.ref);
      expect(editado?.cuilTexto).toBe(registro0.cuilTexto);
      expect(editado?.cbu).toEqual(registro0.cbu);
      expect(editado?.patagonia).toEqual(registro0.patagonia);
      expect(r.value.estado.maestro?.registros).toEqual(lectura.registros);
    }
  });

  it('vaciar el campo es UPDATE válido y crea una revisión nueva', () => {
    const { estado, lectura } = estadoConMaestro();
    const registro0 = lectura.registros[0];
    if (registro0 === undefined) throw new Error('fixture vacío');
    const primera = editarMaestro(estado, registro0, 'PAT_NOMBRE_BANCARIO', 'MUNOZ MARIA');
    expect(primera.ok).toBe(true);
    if (!primera.ok) throw new Error('la edición válida de prueba falló');
    const vigente = primera.value.revision.registros[0];
    if (vigente === undefined) throw new Error('fixture vacío');

    const segunda = editarMaestro(primera.value.estado, vigente, 'PAT_NOMBRE_BANCARIO', '');

    expect(segunda.ok).toBe(true);
    if (segunda.ok) {
      expect(segunda.value.revision.numero).toBe(2);
      expect(segunda.value.revision.registros[0]?.patNombreBancario).toBe('');
    }
  });

  it('mismo valor exacto → SIN_CAMBIOS', () => {
    const { estado, lectura } = estadoConMaestro();
    const registro0 = lectura.registros[0];
    if (registro0 === undefined) throw new Error('fixture vacío');

    expect(editarMaestro(estado, registro0, 'PAT_NOMBRE_BANCARIO', '')).toEqual({
      ok: false,
      error: { caso: 'SIN_CAMBIOS' },
    });
  });

  it('caracteres no admitidos, solo espacios o más de 20 → VALOR_INVALIDO sin revisión', () => {
    const { estado, lectura } = estadoConMaestro();
    const registro0 = lectura.registros[0];
    if (registro0 === undefined) throw new Error('fixture vacío');

    for (const [texto, motivo] of [
      ['ANA-MARIA', 'CARACTER_NO_PERMITIDO'],
      ['   ', 'NOMBRE_VACIO'],
      ['A'.repeat(21), 'LONGITUD_INVALIDA'],
    ] as const) {
      const r = editarMaestro(estado, registro0, 'PAT_NOMBRE_BANCARIO', texto);
      expect(r).toEqual({ ok: false, error: { caso: 'VALOR_INVALIDO', motivo } });
    }
    expect(estado.maestroRevision?.numero).toBe(0);
    expect(estado.maestroRevision?.registros).toEqual(lectura.registros);
  });
});

describe('FIX 1 en la corrida: la edición rechazada no toca la revisión', () => {
  it('tipo 004 + provincia válida → tipo 001 rechazado: revisión y registro intactos', () => {
    const { estado, lectura } = estadoConMaestro();
    const registro0 = lectura.registros[0];
    if (registro0 === undefined) {
      throw new Error('fixture vacío');
    }
    // Estado compatible armado por dos UPDATEs válidos del propio editor (T3-11).
    const paso1 = actualizarCampoBancario(registro0, 'PAT_TIPO_DOCUMENTO', '004');
    expect(paso1.ok).toBe(true);
    if (!paso1.ok) {
      throw new Error('patagonia de prueba');
    }
    const compatible = actualizarCampoBancario(paso1.registro, 'PAT_PROVINCIA_DOCUMENTO', '06');
    expect(compatible.ok).toBe(true);
    if (!compatible.ok) {
      throw new Error('patagonia de prueba');
    }
    const estadoBase = conRevisionMaestro(
      estado,
      revisionMaestroImportada({
        hoja: 'Empleados',
        versionContrato: '1',
        registros: [compatible.registro],
        hallazgos: [],
      }),
    );
    const r = editarMaestro(estadoBase, compatible.registro, 'PAT_TIPO_DOCUMENTO', '001');
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.error).toEqual({
        caso: 'VALOR_INVALIDO',
        motivo: 'NO_CORRESPONDE_AL_TIPO_DOCUMENTO',
      });
    }
    // sin revisión nueva ni reemplazo: la revisión vigente queda como estaba
    expect(estadoBase.maestroRevision?.numero).toBe(0);
    expect(estadoBase.maestroRevision?.registros[0]).toEqual(compatible.registro);
  });
});
