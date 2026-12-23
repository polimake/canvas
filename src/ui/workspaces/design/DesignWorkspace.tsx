import { useId } from 'react';
import type { OpenPanelProps, WorkspaceAction, WorkspacePanel, WorkspacePanelsProps } from '../types';
import { PanelFrame } from '../PanelFrame';

/** Los nuestros, en este orden; los del host y el agente van abajo, aparte. */
const ORDER = ['design', 'elements', 'text', 'brand', 'components', 'library', 'layers'];

/**
 * La vista Canva: a la izquierda una barra de iconos con nombre y, a su lado,
 * el panel elegido. Pulsar el abierto lo cierra.
 */
export function DesignWorkspace({ panels, actions = [], openPanel, onOpenPanelChange, closeLabel = 'Cerrar', label }: WorkspacePanelsProps & OpenPanelProps & {
  actions?: WorkspaceAction[]; closeLabel?: string; label?: string;
}) {
  const id = useId();
  const active = panels.find(panel => panel.id === openPanel);
  const main = ORDER.map(key => panels.find(panel => panel.id === key)).filter((p): p is WorkspacePanel => Boolean(p));
  const rest = panels.filter(panel => !ORDER.includes(panel.id));
  const button = (panel: WorkspacePanel) => <button key={panel.id} type="button"
    aria-pressed={panel.id === active?.id} aria-controls={panel.id === active?.id ? id : undefined}
    onClick={() => onOpenPanelChange(panel.id === active?.id ? null : panel.id)}>
    {panel.icon}<span>{panel.title}</span></button>;
  return <>
    <div className="canvas2-workspace-tabs" role="toolbar" aria-orientation="vertical" aria-label={label}>
      {main.map(button)}
      {actions.map(action => <button key={action.id} type="button" aria-pressed={action.pressed ?? undefined} onClick={action.onSelect}>
        {action.icon}<span>{action.label}</span></button>)}
      {main.length > 0 && rest.length > 0 && <i className="canvas2-rail-space" aria-hidden="true" />}
      {rest.map(button)}
    </div>
    {active && <PanelFrame id={id} panel={active} closeLabel={closeLabel} onClose={() => onOpenPanelChange(null)} />}
  </>;
}
