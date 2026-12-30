import { useEffect, useId, useRef } from 'react';
import type { OpenPanelProps, WorkspaceAction, WorkspacePanelsProps } from './types';
import { CloseButton } from './PanelFrame';
import { isTypingTarget } from '../editor/keyRouting';

/** En móvil, en las cuatro vistas: una hoja desde abajo con los paneles en
 *  pestañas con nombre. La abre el botón «Paneles» de la barra (Canvas2.tsx). */
export function MobilePanels({ panels, actions = [], openPanel, onOpenPanelChange, closeLabel = 'Cerrar' }: WorkspacePanelsProps & OpenPanelProps & {
  actions?: WorkspaceAction[]; closeLabel?: string;
}) {
  const id = useId();
  const active = panels.find(panel => panel.id === openPanel);
  const sheet = useRef<HTMLElement>(null);
  const close = useRef(onOpenPanelChange);
  close.current = onOpenPanelChange;
  // Tapa el botón que la abre: la cierran también Escape y pulsar fuera, en el
  // propio lienzo (lo que tenga el host alrededor no es cosa suya).
  const open = Boolean(active);
  useEffect(() => {
    const el = sheet.current;
    const canvas = el?.closest('.canvas2-workspace');
    if (!open || !el || !canvas) return;
    // El menú ☰ y los tamaños de página la esconden mientras están abiertos: Escape es suyo.
    const hidden = () => getComputedStyle(el).visibility === 'hidden';
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as Node;
      // Al escribir, Escape es del campo: cerrarla tiraría lo que hay a medias.
      if (e.key !== 'Escape' || isTypingTarget(e.target) || hidden()) return;
      if (target !== document.body && !canvas.contains(target)) return;
      e.preventDefault();
      e.stopPropagation();
      close.current(null);
    };
    let outside = false;
    const onDown = (e: PointerEvent) => {
      const target = e.target as Element;
      outside = canvas.contains(target) && !el.contains(target) && !target.closest('.canvas2-panels-button') && !hidden();
    };
    // Al soltar, no al pulsar: al cerrarse, la página se recoloca, y se movería a
    // mitad de lo que se esté arrastrando.
    const onUp = () => { if (outside) close.current(null); };
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('pointerdown', onDown, true);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('pointerup', onUp);
    };
  }, [open]);
  if (!active) return null;
  return <section ref={sheet} className="canvas2-mobile-sheet" role="region" aria-label={active.title}>
    <header>
      <div className="canvas2-mobile-tabs">
        {panels.map(panel => <button key={panel.id} type="button" aria-pressed={panel.id === active.id}
          aria-controls={id} ref={el => { if (el && panel.id === active.id) el.scrollIntoView?.({ inline: 'nearest', block: 'nearest' }); }}
          onClick={() => onOpenPanelChange(panel.id)}>{panel.title}</button>)}
      </div>
      <CloseButton label={closeLabel} onClick={() => onOpenPanelChange(null)} />
    </header>
    <div id={id} className="canvas2-workspace-panel" data-bleed={active.bleed ? '' : undefined}>
      {/* Lo que abre algo del host, encima del panel: entre las pestañas quedaba fuera de la vista.
          No en Comentarios ni en la IA, que ocupan la hoja entera. */}
      {active.bleed ? null : actions.map(action => <button key={action.id} type="button" className="canvas2-mobile-action"
        onClick={() => { onOpenPanelChange(null); action.onSelect(); }}>{action.icon}{action.label}</button>)}
      {active.content}
    </div>
  </section>;
}
