import { type RefObject } from 'react';
/**
 * ¿Está Excalidraw en su modo móvil? Se mide el contenedor con
 * `ResizeObserver`, como hace él, no la ventana: abrir o cerrar la barra lateral
 * de la app cambia el lienzo sin que cambie la ventana.
 *
 * `test` es otra pregunta sobre el mismo tamaño; una función fija, no en línea.
 */
export declare function useIsNarrow(ref: RefObject<HTMLElement | null>, test?: (width: number, height: number) => boolean): boolean;
//# sourceMappingURL=narrow.d.ts.map