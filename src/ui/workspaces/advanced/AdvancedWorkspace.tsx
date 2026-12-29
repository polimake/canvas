import { useEffect, useState } from 'react';
import { readFolded, saveFolded } from '../preference';
import type { WorkspaceAction, WorkspacePanel, WorkspacePanelsProps } from '../types';

/** Tres grupos de pestañas, como en Photoshop: ajustes, material y capas. El
 *  último crece y recoge también lo del host (Comentarios, IA…). */
const GROUPS = [['design', 'brand', 'text'], ['components', 'library', 'elements']];

/** La vista Experta: el dock de la derecha, siempre abierto y con grupos que se pliegan. */
export function AdvancedWorkspace({ panels, actions = [], openPanel, onOpenPanelChange, collapseLabel = 'Plegar', expandLabel = 'Desplegar' }: WorkspacePanelsProps & {
  actions?: WorkspaceAction[];
  /** Panel que pide el editor o el host: se pone delante en su grupo. */
  openPanel?: string | null; onOpenPanelChange?: (id: string | null) => void;
  collapseLabel?: string; expandLabel?: string;
}) {
  const [chosen, setChosen] = useState<Record<number, string>>({});
  const [shut, setShut] = useState(readFolded);
  useEffect(() => saveFolded(shut), [shut]);
  const known = GROUPS.flat();
  const groups: WorkspacePanel[][] = [
    ...GROUPS.map(ids => ids.map(id => panels.find(panel => panel.id === id)).filter((p): p is WorkspacePanel => Boolean(p))),
    [...panels.filter(panel => panel.id === 'layers'), ...panels.filter(panel => panel.id !== 'layers' && !known.includes(panel.id))],
  ];
  const wanted = openPanel ? groups.findIndex(group => group.some(panel => panel.id === openPanel)) : -1;
  useEffect(() => {
    if (wanted < 0 || !openPanel) return;
    setChosen(prev => (prev[wanted] === openPanel ? prev : { ...prev, [wanted]: openPanel }));
    setShut(prev => (prev[wanted] ? { ...prev, [wanted]: false } : prev));
  }, [wanted, openPanel]);
  return <div className="canvas2-advanced-panels">
    {groups.map((group, index) => {
      const extra = index === 1 ? actions : [];
      if (!group.length && !extra.length) return null;
      const active = group.find(panel => panel.id === chosen[index]) ?? group[0];
      const closed = Boolean(shut[index]);
      return <section key={index} className="canvas2-dock-group" data-grow={index === 2 ? '' : undefined} data-shut={closed ? '' : undefined}>
        <div className="canvas2-dock-tabs">
          <div>
            {group.map(panel => <button key={panel.id} type="button" aria-pressed={!closed && active?.id === panel.id}
              onClick={() => {
                setChosen(prev => ({ ...prev, [index]: panel.id }));
                setShut(prev => ({ ...prev, [index]: false }));
                onOpenPanelChange?.(panel.id);
              }}>{panel.title}</button>)}
            {extra.map(action => <button key={action.id} type="button" aria-pressed={action.pressed ?? undefined}
              onClick={action.onSelect}>{action.label}</button>)}
          </div>
          {active && <button type="button" className="canvas2-dock-fold" aria-expanded={!closed}
            aria-label={`${closed ? expandLabel : collapseLabel}: ${active.title}`} title={closed ? expandLabel : collapseLabel}
            onClick={() => setShut(prev => ({ ...prev, [index]: !closed }))}>
            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>
          </button>}
        </div>
        {active && !closed && <div className="canvas2-workspace-panel" role="region" aria-label={active.title}
          data-bleed={active.bleed ? '' : undefined}>{active.content}</div>}
      </section>;
    })}
  </div>;
}
