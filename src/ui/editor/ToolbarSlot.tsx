'use client';

import { useEffect, useState, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';

/**
 * Pinta `children` dentro de una pieza de la interfaz de Excalidraw.
 *
 * Excalidraw no ofrece hueco (túnel) en su pie ni en su barra de móvil, así que
 * se busca la pieza por su clase (`selector`, fijo) y se monta un portal. Puede
 * desmontarse y volver (modo lectura, cambio a móvil), por eso se vigila el
 * árbol y se vuelve a buscar: sin pieza, no se pinta nada.
 */
export function ToolbarSlot({ root, selector, children }: { root: RefObject<HTMLElement | null>; selector: string; children: ReactNode }) {
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  useEffect(() => {
    const host = root.current;
    if (!host) return;
    const find = () => setSlot(host.querySelector<HTMLElement>(selector));
    find();
    const observer = new MutationObserver(find);
    observer.observe(host, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [root, selector]);
  return slot ? createPortal(children, slot) : null;
}
