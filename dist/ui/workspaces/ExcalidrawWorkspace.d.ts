import type { OpenPanelProps, WorkspaceAction, WorkspacePanelsProps } from './types';
/**
 * La vista Libre: arriba a la derecha, una píldora de palabras (Insertar ·
 * Diseño · Comentarios · IA) que abre UNA tarjeta. Insertar y Diseño reúnen
 * varios paneles, que se cambian dentro de la tarjeta; lo que pone el host va
 * con su nombre. Pulsar la palabra abierta la cierra, y volver a abrirla
 * enseña lo último que se miró.
 */
export declare function ExcalidrawWorkspace({ panels, actions, openPanel, onOpenPanelChange, onWidth, closeLabel, label, insertLabel, designLabel }: WorkspacePanelsProps & OpenPanelProps & {
    actions?: WorkspaceAction[];
    /** Ancho de la píldora: las opciones de lo seleccionado acaban antes de ella. */
    onWidth?: (width: number) => void;
    closeLabel?: string;
    label?: string;
    insertLabel?: string;
    designLabel?: string;
}): import("react").JSX.Element;
//# sourceMappingURL=ExcalidrawWorkspace.d.ts.map