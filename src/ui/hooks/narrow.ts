'use client';

import { useEffect, useState, type RefObject } from 'react';
import { isExcalidrawMobile } from '../../core/mobile';

/**
 * ¿Está Excalidraw en su modo móvil? Se mide el contenedor con
 * `ResizeObserver`, como hace él, no la ventana: abrir o cerrar la barra lateral
 * de la app cambia el lienzo sin que cambie la ventana.
 *
 * `test` es otra pregunta sobre el mismo tamaño; una función fija, no en línea.
 */
export function useIsNarrow(
  ref: RefObject<HTMLElement | null>,
  test: (width: number, height: number) => boolean = isExcalidrawMobile,
): boolean {
  const [narrow, setNarrow] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      const { width, height } = el.getBoundingClientRect();
      setNarrow(test(width, height));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [ref, test]);

  return narrow;
}
