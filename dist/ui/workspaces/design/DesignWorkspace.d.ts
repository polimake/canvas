import type { OpenPanelProps, WorkspaceAction, WorkspacePanelsProps } from '../types';
/**
 * La vista Canva: a la izquierda una barra de iconos con nombre y, a su lado,
 * el panel elegido. Pulsar el abierto lo cierra.
 */
export declare function DesignWorkspace({ panels, actions, openPanel, onOpenPanelChange, closeLabel, label }: WorkspacePanelsProps & OpenPanelProps & {
    actions?: WorkspaceAction[];
    closeLabel?: string;
    label?: string;
}): import("react").JSX.Element;
//# sourceMappingURL=DesignWorkspace.d.ts.map