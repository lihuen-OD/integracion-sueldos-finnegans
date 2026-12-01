// F15-H3 (R2 #5 P2): arnés de pruebas que monta, como en la app, el proveedor del historial de
// entregas técnicas y su panel. Usado como `wrapper` de Testing Library, se conserva entre
// `rerender` y permite desmontar el panel de generación sin desmontar el historial.
import { render, type RenderOptions } from '@testing-library/react';
import type { ReactElement, ReactNode } from 'react';
import { ProveedorEntregasTecnicas } from '../../../src/ui/historialEntregasTecnicas';
import { PanelEntregasTecnicas } from '../../../src/ui/PanelEntregasTecnicas';

export function ArnesEntregasTecnicas({ children }: { readonly children: ReactNode }) {
  return (
    <ProveedorEntregasTecnicas>
      {children}
      <PanelEntregasTecnicas />
    </ProveedorEntregasTecnicas>
  );
}

export function renderConHistorial(
  ui: ReactElement,
  opciones: Omit<RenderOptions, 'wrapper'> = {},
) {
  return render(ui, { ...opciones, wrapper: ArnesEntregasTecnicas });
}
