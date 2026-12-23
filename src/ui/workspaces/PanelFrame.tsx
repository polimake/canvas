import type { ReactNode } from 'react';
import type { WorkspacePanel } from './types';

export function CloseButton({ label, onClick }: { label: string; onClick: () => void }) {
  return <button type="button" className="canvas2-resource-close" aria-label={label} title={label} onClick={onClick}>
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
  </button>;
}

/** Un panel abierto: su cabecera (título o pestañas), la ✕ y el contenido. */
export function PanelFrame({ id, panel, heading, closeLabel, onClose }: {
  id: string; panel: WorkspacePanel; heading?: ReactNode; closeLabel: string; onClose: () => void;
}) {
  return <section id={id} className="canvas2-resource-panel" role="region" aria-label={panel.title}>
    <header className="canvas2-resource-heading">
      {heading ?? <span>{panel.title}</span>}
      <CloseButton label={closeLabel} onClick={onClose} />
    </header>
    <div className="canvas2-workspace-panel" data-bleed={panel.bleed ? '' : undefined}>{panel.content}</div>
  </section>;
}
