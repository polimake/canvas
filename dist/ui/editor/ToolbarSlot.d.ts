import { type ReactNode, type RefObject } from 'react';
/**
 * Pinta `children` dentro de una pieza de la interfaz de Excalidraw.
 *
 * Excalidraw no ofrece hueco (túnel) en su pie ni en su barra de móvil, así que
 * se busca la pieza por su clase (`selector`, fijo) y se monta un portal. Puede
 * desmontarse y volver (modo lectura, cambio a móvil), por eso se vigila el
 * árbol y se vuelve a buscar: sin pieza, no se pinta nada.
 */
export declare function ToolbarSlot({ root, selector, children }: {
    root: RefObject<HTMLElement | null>;
    selector: string;
    children: ReactNode;
}): import("react").ReactPortal | null;
//# sourceMappingURL=ToolbarSlot.d.ts.map