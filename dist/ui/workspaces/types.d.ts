import type { ReactNode } from 'react';
/** A UI preference, never part of the serialized document. */
export type CanvasWorkspace = 'excalidraw' | 'design' | 'advanced' | 'slides';
/** Todos, en el orden en que se ofrecen (menú ☰ y Ver › Espacio de trabajo). */
export declare const CANVAS_WORKSPACES: readonly CanvasWorkspace[];
export interface WorkspacePanel {
    id: string;
    title: string;
    content: ReactNode;
    icon?: ReactNode;
    /** Sin el relleno del panel: el contenido trae el suyo (Comentarios, IA). */
    bleed?: boolean;
    /** Al mirar: el panel se ve en la tira, apagado, para que la interfaz sea la
     *  misma que al editar. No tiene contenido que abrir. */
    locked?: boolean;
}
export interface WorkspacePanelsProps {
    panels: WorkspacePanel[];
}
/** Botón del host junto a los paneles: abre algo suyo (la mediateca). */
export interface WorkspaceAction {
    id: string;
    label: string;
    pressed?: boolean;
    onSelect: () => void;
    icon?: ReactNode;
}
/** El panel abierto; lo lleva el editor para que sea el mismo en todas las vistas. */
export interface OpenPanelProps {
    openPanel: string | null;
    onOpenPanelChange: (id: string | null) => void;
}
//# sourceMappingURL=types.d.ts.map