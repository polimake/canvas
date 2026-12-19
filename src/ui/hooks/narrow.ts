'use client';

import { useEffect, useState, type RefObject } from 'react';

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
export const EXCALIDRAW_MOBILE = { width: 730, landscapeWidth: 1000, landscapeHeight: 500 } as const;

export const isExcalidrawMobile = (width: number, height: number): boolean =>
  width < EXCALIDRAW_MOBILE.width ||
  (height < EXCALIDRAW_MOBILE.landscapeHeight && width < EXCALIDRAW_MOBILE.landscapeWidth);

/**
 * ¿Está Excalidraw en su modo móvil? Se mide el contenedor con
 * `ResizeObserver`, como hace él, no la ventana: abrir o cerrar la barra lateral
 * de la app cambia el lienzo sin que cambie la ventana.
 */
export function useIsNarrow(ref: RefObject<HTMLElement | null>): boolean {
  const [narrow, setNarrow] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      const { width, height } = el.getBoundingClientRect();
      setNarrow(isExcalidrawMobile(width, height));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [ref]);

  return narrow;
}
