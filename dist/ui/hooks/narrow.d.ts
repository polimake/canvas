import { type RefObject } from 'react';
/**
 * Cuándo pasa EXCALIDRAW a su distribución de móvil: barra de herramientas
 * arriba y una isla de botones pegada abajo (`.App-bottom-bar`), más la columna
 * de utilidades en el borde derecho (`mobile-misc-tools-container`).
 *
 * Es su `isMobileBreakpoint` (`MQ_MAX_*` de su `constants.ts`): un lienzo
 * estrecho, o uno apaisado y bajo (un teléfono tumbado). Nuestro cromo tiene que
 * cambiar a la vez que él: si uno va en móvil y el otro no, se pisan.
 * `__tests__/narrow.test.ts` comprueba que los números siguen siendo los suyos.
 */
export declare const EXCALIDRAW_MOBILE: {
    readonly width: 730;
    readonly landscapeWidth: 1000;
    readonly landscapeHeight: 500;
};
export declare const isExcalidrawMobile: (width: number, height: number) => boolean;
/**
 * ¿Está Excalidraw en su modo móvil? Se mide el contenedor con
 * `ResizeObserver`, como hace él, no la ventana: abrir o cerrar la barra lateral
 * de la app cambia el lienzo sin que cambie la ventana.
 */
export declare function useIsNarrow(ref: RefObject<HTMLElement | null>): boolean;
//# sourceMappingURL=narrow.d.ts.map