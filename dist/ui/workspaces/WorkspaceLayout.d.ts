import { type ReactNode } from 'react';
import { type PartialLabels } from '../shared/labels';
import type { Chrome } from './chrome';
import type { CanvasWorkspace, OpenPanelProps, WorkspaceAction, WorkspacePanel } from './types';
import './workspaces.css';
export interface WorkspaceLayoutProps extends OpenPanelProps {
    children: ReactNode;
    className?: string;
    workspace: CanvasWorkspace;
    panels: WorkspacePanel[];
    theme?: 'light' | 'dark';
    labels?: PartialLabels;
    /** Excalidraw está en su distribución de móvil (ver `narrow.ts`): en las
     *  cuatro vistas los paneles van en una hoja desde abajo. */
    narrow?: boolean;
    /** Botones del host que abren algo suyo (Recursos), junto a los paneles. */
    actions?: WorkspaceAction[];
    /** Lo que ocupan los paneles (`chrome.ts`), para que lo flotante los esquive. */
    chrome?: Pick<Chrome, 'panel' | 'left' | 'right'>;
}
/** The surface stays in the same React slot across every layout change. */
export declare function WorkspaceLayout({ children, className, workspace, panels, theme, labels, narrow, actions, chrome, openPanel, onOpenPanelChange }: WorkspaceLayoutProps): import("react").JSX.Element;
//# sourceMappingURL=WorkspaceLayout.d.ts.map