import type { OpenPanelProps, WorkspaceAction, WorkspacePanelsProps } from './types';
/** En móvil, en las cuatro vistas: una hoja desde abajo con los paneles en
 *  pestañas con nombre. La abre el botón «Paneles» de la barra (Canvas2.tsx). */
export declare function MobilePanels({ panels, actions, openPanel, onOpenPanelChange, closeLabel }: WorkspacePanelsProps & OpenPanelProps & {
    actions?: WorkspaceAction[];
    closeLabel?: string;
}): import("react").JSX.Element | null;
//# sourceMappingURL=MobilePanels.d.ts.map