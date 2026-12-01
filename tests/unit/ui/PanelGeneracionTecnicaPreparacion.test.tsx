// @vitest-environment jsdom
// F16-B · R2 #5 P2-2: el panel de generación técnica REAL informa a la App si tiene un TXT
// preparado, vigente y pendiente de descarga (ambos bancos). La notificación es solo un
// booleano: no altera la vigencia, la entrega de un solo uso ni el contenido del TXT.
// Datos sintéticos generados en ejecución (D-042).
import { cleanup, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { EstadoCorrida } from '../../../src/run/corrida';
import { ESCENARIO_TECNICO_A } from '../../fixtures/synthetic/escenarioGeneracionTecnica';
import {
  corridaTecnicaLista,
  PARAMETROS_BNA_TECNICOS,
  PARAMETROS_PATAGONIA_TECNICOS,
} from '../../integration/helpersGeneracionTecnica';
import { renderConHistorial } from './arnesEntregasTecnicas';

const mocks = vi.hoisted(() => ({ downloadBlob: vi.fn() }));

vi.mock('../../../src/export/download', async (importOriginal) => {
  const original = await importOriginal<typeof import('../../../src/export/download')>();
  return { ...original, downloadBlob: mocks.downloadBlob };
});

import { PanelGeneracionTecnicaBna } from '../../../src/ui/PanelGeneracionTecnicaBna';
import { PanelGeneracionTecnicaPatagonia } from '../../../src/ui/PanelGeneracionTecnicaPatagonia';

let CORRIDA: EstadoCorrida;

beforeAll(async () => {
  CORRIDA = await corridaTecnicaLista(ESCENARIO_TECNICO_A);
});

afterEach(() => {
  cleanup();
  mocks.downloadBlob.mockReset();
  vi.restoreAllMocks();
});

type Banco = 'nacion' | 'patagonia';

function panel(
  banco: Banco,
  notificar: (preparada: boolean) => void,
  parametros: 'base' | 'otros' = 'base',
) {
  return banco === 'nacion' ? (
    <PanelGeneracionTecnicaBna
      estado={CORRIDA}
      parametros={
        parametros === 'base'
          ? PARAMETROS_BNA_TECNICOS
          : { ...PARAMETROS_BNA_TECNICOS, numeroEnvio: '3' }
      }
      notificarPreparacion={notificar}
    />
  ) : (
    <PanelGeneracionTecnicaPatagonia
      estado={CORRIDA}
      parametros={
        parametros === 'base'
          ? PARAMETROS_PATAGONIA_TECNICOS
          : { ...PARAMETROS_PATAGONIA_TECNICOS, numeroEnvio: '02' }
      }
      notificarPreparacion={notificar}
    />
  );
}

describe.each<Banco>(['nacion', 'patagonia'])('R2 #5 P2-2 · panel %s', (banco) => {
  it('informa preparado al preparar y no preparado tras la descarga (un solo uso)', async () => {
    const notificar = vi.fn();
    const usuario = userEvent.setup();
    renderConHistorial(panel(banco, notificar));
    expect(notificar).toHaveBeenLastCalledWith(false);
    await usuario.click(screen.getByTestId(`preparar-tecnico-${banco}`));
    await screen.findByTestId(`resumen-tecnico-${banco}`);
    expect(notificar).toHaveBeenLastCalledWith(true);

    await usuario.click(screen.getByTestId(`confirmar-revision-tecnico-${banco}`));
    await usuario.click(screen.getByTestId(`descargar-tecnico-${banco}`));
    await waitFor(() => {
      expect(mocks.downloadBlob).toHaveBeenCalledTimes(1);
    });
    expect(notificar).toHaveBeenLastCalledWith(false);
  });

  it('informa no preparado al cancelar, al cambiar los insumos y al desmontar', async () => {
    const notificar = vi.fn();
    const usuario = userEvent.setup();
    const vista = renderConHistorial(panel(banco, notificar));
    await usuario.click(screen.getByTestId(`preparar-tecnico-${banco}`));
    await screen.findByTestId(`resumen-tecnico-${banco}`);
    expect(notificar).toHaveBeenLastCalledWith(true);
    await usuario.click(screen.getByTestId(`cancelar-tecnico-${banco}`));
    expect(notificar).toHaveBeenLastCalledWith(false);

    await usuario.click(screen.getByTestId(`preparar-tecnico-${banco}`));
    await screen.findByTestId(`resumen-tecnico-${banco}`);
    expect(notificar).toHaveBeenLastCalledWith(true);
    vista.rerender(panel(banco, notificar, 'otros'));
    expect(notificar).toHaveBeenLastCalledWith(false);
    expect(screen.queryByTestId(`resumen-tecnico-${banco}`)).toBeNull();

    await usuario.click(screen.getByTestId(`preparar-tecnico-${banco}`));
    await screen.findByTestId(`resumen-tecnico-${banco}`);
    expect(notificar).toHaveBeenLastCalledWith(true);
    vista.unmount();
    expect(notificar).toHaveBeenLastCalledWith(false);
    expect(mocks.downloadBlob).not.toHaveBeenCalled();
  });
});
