// F15-H2 (D-106): generación técnica general del TXT de Banco Patagonia B.2 desde la corrida
// cargada. Desde F15-H3 la máquina de estados, el control de vigencia y la entrega viven en el
// panel común `PanelGeneracionTecnica` (compartido con Banco Nación); este envoltorio fija el
// banco y conserva la interfaz pública de H2 (props y `data-testid`).
import type { EstadoCorrida } from '../run/corrida';
import type { ParametrosEnvioCapturadosPatagonia } from '../run/parametrosEnvioPatagonia';
import { PanelGeneracionTecnica } from './PanelGeneracionTecnica';

export interface PropsPanelGeneracionTecnicaPatagonia {
  readonly estado: EstadoCorrida;
  readonly parametros: ParametrosEnvioCapturadosPatagonia;
}

export function PanelGeneracionTecnicaPatagonia({
  estado,
  parametros,
}: PropsPanelGeneracionTecnicaPatagonia) {
  return <PanelGeneracionTecnica banco="PATAGONIA_B2" estado={estado} parametros={parametros} />;
}
