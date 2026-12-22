import type { ReactNode } from 'react';
import type { WorkspacePanel } from './types';
export declare function CloseButton({ label, onClick }: {
    label: string;
    onClick: () => void;
}): import("react").JSX.Element;
/** Un panel abierto: su cabecera (título o pestañas), la ✕ y el contenido. */
export declare function PanelFrame({ id, panel, heading, closeLabel, onClose }: {
    id: string;
    panel: WorkspacePanel;
    heading?: ReactNode;
    closeLabel: string;
    onClose: () => void;
}): import("react").JSX.Element;
//# sourceMappingURL=PanelFrame.d.ts.map