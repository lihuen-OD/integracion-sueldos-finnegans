// F14-A: integración de la vista previa Patagonia con la orquestación real de la corrida.
// Recorre parser Finnegans → parser maestro → selección explícita del tipo de liquidación
// (R2) → `conciliarCorrida` → vista previa. No serializa bytes, no descarga y no consulta
// la compuerta productiva. Datos 100 % sintéticos.
import { describe, expect, it } from 'vitest';
import { parseFinnegans } from '../../src/import/finnegans/parseFinnegans';
import { parseMaestro } from '../../src/import/master/parseMaestro';
import { conFinnegans, conMaestro, conPerfil, nuevaCorrida } from '../../src/run/corrida';
import {
  aplicarSeleccionesLiquidacionPatagoniaCorrida,
  invalidarSeleccionLiquidacionPatagoniaCorrida,
} from '../../src/run/seleccionLiquidacionPatagonia';
import { vistaPreviaPatagonia } from '../../src/run/vistaPreviaPatagonia';
import { conciliarCorrida } from '../../src/ui/orquestacion';
import {
  filaFinnegans,
  finnegansLibro,
  maestroLibro,
  personas,
  registroPatagonia,
  type FilaFinnegans,
  type RegistroMaestro,
} from '../fixtures/synthetic/escenarios';
import { BANCO_PATAGONIA } from '../fixtures/synthetic/finnegansLike';
import { perfilV3Golden } from '../fixtures/synthetic/goldenPatagonia';
import { createRandom } from '../fixtures/synthetic/identities';

const HUELLA = 'huella-integracion-vista-previa';
const HUELLA_MAESTRO = 'huella-maestro-integracion-vista-previa';

function filasYRegistros(): {
  readonly filas: readonly FilaFinnegans[];
  readonly registros: readonly RegistroMaestro[];
} {
  const random = createRandom(20261116);
  const lista = personas(2, 20261116);
  return {
    filas: lista.map((persona) => filaFinnegans(persona, { Banco: BANCO_PATAGONIA })),
    registros: lista.map((persona) => registroPatagonia(persona, random)),
  };
}

async function estadoConciliado(
  cambios: readonly (Partial<RegistroMaestro> | undefined)[] = [],
  conSeleccion = true,
) {
  const { filas, registros } = filasYRegistros();
  const conCambios = registros.map((registro, indice) => ({
    ...registro,
    ...(cambios[indice] ?? {}),
  }));
  let estado = conPerfil(
    conMaestro(
      conFinnegans(nuevaCorrida(), parseFinnegans(finnegansLibro(filas)), HUELLA),
      parseMaestro(maestroLibro(conCambios)),
      HUELLA_MAESTRO,
    ),
    perfilV3Golden(),
  );
  if (conSeleccion) {
    const aplicado = aplicarSeleccionesLiquidacionPatagoniaCorrida(estado, [
      {
        huellaFinnegans: HUELLA,
        descripcionOriginal: 'JULIO Agrario',
        destino: 'PATAGONIA_B2',
        codigoTipoLiquidacion: '001',
      },
    ]);
    if (!aplicado.ok) throw new Error('la selección sintética debe ser válida');
    estado = aplicado.value.estado;
  }
  const conciliado = await conciliarCorrida(estado);
  if (!conciliado.ok) throw new Error(`la conciliación sintética debe cerrar: ${conciliado.error}`);
  return { estado, conciliacion: conciliado.value };
}

function vista(
  estado: Awaited<ReturnType<typeof estadoConciliado>>['estado'],
  conciliacion: Awaited<ReturnType<typeof estadoConciliado>>['conciliacion'] | null,
) {
  return vistaPreviaPatagonia({
    perfil: estado.perfil,
    conciliacion,
    seleccionLiquidacionPatagonia: estado.seleccionLiquidacionPatagonia,
    huellaFinnegans: estado.huellaFinnegans ?? '',
  });
}

describe('vista previa Patagonia · integración con conciliarCorrida', () => {
  it('con selección aplicada, la corrida real llega a datos completos sin descarga', async () => {
    const { estado, conciliacion } = await estadoConciliado();
    const resultado = vista(estado, conciliacion);

    expect(resultado.estado).toBe('DATOS_COMPLETOS');
    expect(resultado.metricas).toMatchObject({
      asignados: 2,
      completos: 2,
      pendientes: 0,
      importePendiente: 0n,
    });
    expect(resultado.readiness?.estado).toBe('LISTO_PARA_GENERAR');
    expect(resultado.problemas.decisionesDeEmpresa).toEqual([]);
    expect(resultado.permiteDescarga).toBe(false);
    expect(resultado.parametrosEnvioEvaluados).toBe(false);
  });

  it('sin selección del R2, los datos están completos pero falta una decisión de empresa', async () => {
    const { estado, conciliacion } = await estadoConciliado([], false);
    const resultado = vista(estado, conciliacion);

    expect(resultado.estado).toBe('REQUIERE_DECISIONES');
    expect(resultado.problemas.datosFaltantes).toEqual([]);
    expect(resultado.problemas.datosInvalidos).toEqual([]);
    expect(resultado.problemas.decisionesDeEmpresa[0]?.codigo).toBe(
      'TIPO_LIQUIDACION_SIN_SELECCION',
    );
  });

  it('invalidar la selección exige re-conciliar: la vista no reutiliza el R2 anterior', async () => {
    const { estado, conciliacion } = await estadoConciliado();
    const sinSeleccion = invalidarSeleccionLiquidacionPatagoniaCorrida(estado);

    // La conciliación vigente todavía tiene estampada la revisión anterior: la vista debe
    // rechazarla y volver a pedir la decisión, nunca conservar un resultado obsoleto.
    const obsoleta = vista(sinSeleccion, conciliacion);
    expect(obsoleta.estado).toBe('REQUIERE_DECISIONES');
    expect(obsoleta.problemas.decisionesDeEmpresa[0]?.codigo).toBe(
      'TIPO_LIQUIDACION_SIN_SELECCION',
    );

    // Sin conciliación vigente, el panel no muestra métricas.
    const sinConciliacion = vista(sinSeleccion, null);
    expect(sinConciliacion.estado).toBe('SIN_CONCILIACION');
    expect(sinConciliacion.metricas.asignados).toBe(0);
    expect(sinConciliacion.cobertura).toBeNull();
  });

  it('un campo faltante en el maestro llega como corrección con su SourceRef', async () => {
    const { estado, conciliacion } = await estadoConciliado([
      { PAT_CODIGO_DEPENDENCIA: null },
      undefined,
    ]);
    const resultado = vista(estado, conciliacion);

    expect(resultado.estado).toBe('REQUIERE_CORRECCIONES');
    expect(resultado.metricas).toMatchObject({ asignados: 2, completos: 1, pendientes: 1 });
    expect(resultado.problemas.datosFaltantes[0]?.campo).toBe('PAT_CODIGO_DEPENDENCIA');
    expect(resultado.camposACorregir[0]?.campo).toBe('PAT_CODIGO_DEPENDENCIA');
    expect(resultado.camposACorregir[0]?.refs).toHaveLength(1);
    expect(resultado.incidencias).toHaveLength(1);
  });
});
