import { type RefObject } from 'react';
/**
 * ¿Está Excalidraw en su modo móvil? Se mide el contenedor con
 * `ResizeObserver`, como hace él, no la ventana: abrir o cerrar la barra lateral
 * de la app cambia el lienzo sin que cambie la ventana.
 */
export declare function useIsNarrow(ref: RefObject<HTMLElement | null>): boolean;
//# sourceMappingURL=narrow.d.ts.map