import type { WorkspaceAction, WorkspacePanelsProps } from '../types';
/** La vista Experta: el dock de la derecha, siempre abierto y con grupos que se pliegan. */
export declare function AdvancedWorkspace({ panels, actions, openPanel, onOpenPanelChange, collapseLabel, expandLabel }: WorkspacePanelsProps & {
    actions?: WorkspaceAction[];
    /** Panel que pide el editor o el host: se pone delante en su grupo. */
    openPanel?: string | null;
    onOpenPanelChange?: (id: string | null) => void;
    collapseLabel?: string;
    expandLabel?: string;
}): import("react").JSX.Element;
//# sourceMappingURL=AdvancedWorkspace.d.ts.map