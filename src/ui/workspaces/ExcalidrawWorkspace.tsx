import { useId, useLayoutEffect, useRef } from 'react';
import type { OpenPanelProps, WorkspaceAction, WorkspacePanel, WorkspacePanelsProps } from './types';
import { PanelFrame } from './PanelFrame';

const INSERT = ['components', 'library'];
const DESIGN = ['design', 'brand', 'layers'];

interface Group { id: string; title: string; panels: WorkspacePanel[]; actions: WorkspaceAction[] }

/**
 * La vista Libre: arriba a la derecha, una píldora de palabras (Insertar ·
 * Diseño · Comentarios · IA) que abre UNA tarjeta. Insertar y Diseño reúnen
 * varios paneles, que se cambian dentro de la tarjeta; lo que pone el host va
 * con su nombre. Pulsar la palabra abierta la cierra, y volver a abrirla
 * enseña lo último que se miró.
 */
export function ExcalidrawWorkspace({ panels, actions = [], openPanel, onOpenPanelChange, onWidth, closeLabel = 'Cerrar', label, insertLabel = 'Insertar', designLabel = 'Diseño' }: WorkspacePanelsProps & OpenPanelProps & {
  actions?: WorkspaceAction[];
  /** Ancho de la píldora: las opciones de lo seleccionado acaban antes de ella. */
  onWidth?: (width: number) => void;
  closeLabel?: string; label?: string; insertLabel?: string; designLabel?: string;
}) {
  const id = useId();
  const pillRef = useRef<HTMLDivElement>(null);
  const last = useRef<Record<string, string>>({});
  const pick = (ids: string[]) => ids.map(key => panels.find(panel => panel.id === key)).filter((p): p is WorkspacePanel => Boolean(p));
  const insert = pick(INSERT);
  const design = pick(DESIGN);
  const known = [...INSERT, ...DESIGN];
  const groups: Group[] = [
    ...(insert.length ? [{ id: 'insert', title: insert.length + actions.length > 1 ? insertLabel : insert[0].title, panels: insert, actions }] : []),
    ...(design.length ? [{ id: 'design', title: design.length > 1 ? designLabel : design[0].title, panels: design, actions: [] }] : []),
    ...panels.filter(panel => !known.includes(panel.id)).map(panel => ({ id: panel.id, title: panel.title, panels: [panel], actions: [] })),
  ];
  const active = panels.find(panel => panel.id === openPanel);
  const group = active && groups.find(g => g.panels.includes(active));
  if (active && group) last.current[group.id] = active.id;

  useLayoutEffect(() => {
    const el = pillRef.current;
    if (!el || !onWidth) return;
    const report = () => onWidth(el.offsetWidth);
    report();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(report);
    observer.observe(el);
    return () => observer.disconnect();
  }, [onWidth]);

  const open = (g: Group) => {
    if (g === group) { onOpenPanelChange(null); return; }
    onOpenPanelChange((g.panels.find(panel => panel.id === last.current[g.id]) ?? g.panels[0]).id);
  };
  return <>
    <div ref={pillRef} className="canvas2-panel-pill" role="toolbar" aria-label={label}>
      {groups.map(g => <button key={g.id} type="button" aria-pressed={g === group}
        aria-controls={g === group ? id : undefined} onClick={() => open(g)}>{g.title}</button>)}
      {!insert.length && actions.map(action => <button key={action.id} type="button"
        aria-pressed={action.pressed ?? undefined} onClick={action.onSelect}>{action.label}</button>)}
    </div>
    {active && group && <PanelFrame id={id} panel={active} closeLabel={closeLabel} onClose={() => onOpenPanelChange(null)}
      heading={group.panels.length + group.actions.length > 1
        ? <div className="canvas2-resource-tabs">
            {group.panels.map(panel => <button key={panel.id} type="button" aria-pressed={panel.id === active.id}
              onClick={() => onOpenPanelChange(panel.id)}>{panel.title}</button>)}
            {group.actions.map(action => <button key={action.id} type="button" aria-pressed={action.pressed ?? undefined}
              onClick={action.onSelect}>{action.label}</button>)}
          </div>
        : undefined} />}
  </>;
}
