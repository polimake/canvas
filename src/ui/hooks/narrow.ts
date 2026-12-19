'use client';

import { useEffect, useState, type RefObject } from 'react';
import { isExcalidrawMobile } from '../../core/mobile';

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
