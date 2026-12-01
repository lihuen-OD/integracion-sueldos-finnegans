// F15-H3 (D-106): generación técnica general del TXT de Banco Nación (Pagos GT Haberes,
// GT200) desde la corrida cargada, con cualquier par de Excel compatibles. Usa el panel común
// `PanelGeneracionTecnica` (mismo control de vigencia, entrega de un solo uso y manifiesto con
// clic separado que Patagonia). Pendiente de homologación; la app no envía archivos ni paga.
import type { EstadoCorrida } from '../run/corrida';
import type { ParametrosTecnicosBna } from './orquestacion';
import { PanelGeneracionTecnica } from './PanelGeneracionTecnica';

export interface PropsPanelGeneracionTecnicaBna {
  readonly estado: EstadoCorrida;
  readonly parametros: ParametrosTecnicosBna;
  /** F16-B (R2 #5 P2-2): hay un TXT preparado vigente y pendiente de descarga. */
  readonly notificarPreparacion?: (preparada: boolean) => void;
}

export function PanelGeneracionTecnicaBna(props: PropsPanelGeneracionTecnicaBna) {
  return <PanelGeneracionTecnica banco="BNA_GT_HABERES" {...props} />;
}
