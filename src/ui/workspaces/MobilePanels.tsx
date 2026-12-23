import { useId } from 'react';
import type { OpenPanelProps, WorkspaceAction, WorkspacePanelsProps } from './types';
import { CloseButton } from './PanelFrame';

/** En móvil, en las cuatro vistas: una hoja desde abajo con los paneles en
 *  pestañas con nombre. La abre el botón «Paneles» de la barra (Canvas2.tsx). */
export function MobilePanels({ panels, actions = [], openPanel, onOpenPanelChange, closeLabel = 'Cerrar' }: WorkspacePanelsProps & OpenPanelProps & {
  actions?: WorkspaceAction[]; closeLabel?: string;
}) {
  const id = useId();
  const active = panels.find(panel => panel.id === openPanel);
  if (!active) return null;
  return <section className="canvas2-mobile-sheet" role="region" aria-label={active.title}>
    <header>
      <div className="canvas2-mobile-tabs">
        {panels.map(panel => <button key={panel.id} type="button" aria-pressed={panel.id === active.id}
          aria-controls={id} ref={el => { if (el && panel.id === active.id) el.scrollIntoView?.({ inline: 'nearest', block: 'nearest' }); }}
          onClick={() => onOpenPanelChange(panel.id)}>{panel.title}</button>)}
        {actions.map(action => <button key={action.id} type="button" onClick={() => { onOpenPanelChange(null); action.onSelect(); }}>{action.label}</button>)}
      </div>
      <CloseButton label={closeLabel} onClick={() => onOpenPanelChange(null)} />
    </header>
    <div id={id} className="canvas2-workspace-panel" data-bleed={active.bleed ? '' : undefined}>{active.content}</div>
  </section>;
}
