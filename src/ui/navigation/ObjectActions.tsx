'use client';

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import type { ExcalidrawImperativeAPI, SceneElement } from '../../core/excal';
import { getPageInsets } from '../../core/pages';
import { elementsBounds } from '../../core/bounds';
import { runCanvasKey, type CanvasKey } from '../workspaces/slides/slideCommands';
import type { Canvas2Labels } from '../shared/labels';
import { DuplicateIcon, TrashIcon, GroupIcon } from '../shared/icons';

interface Box { left: number; top: number; bottom: number; many: boolean; grouped: boolean; low: number; min: number; max: number; ceil: number }

const stroke = (d: string) => <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor"
  strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>;
const HEIGHT = 40;

/** Dónde está la selección en pantalla, o `null` si ahora no toca enseñar nada. */
function measure(api: ExcalidrawImperativeAPI): Box | null {
  const state = api.getAppState();
  if (state.viewModeEnabled || state.cursorButton === 'down' || state.editingTextElement
    || state.activeTool?.type !== 'selection' || state.openDialog || state.contextMenu) return null;
  const ids = state.selectedElementIds;
  const chosen = api.getSceneElements().filter((e: SceneElement) => ids[e.id]);
  // Una página elegida tiene sus propias acciones en la cabecera (PageActions).
  if (!chosen.length || chosen.some((e) => e.type === 'frame')) return null;
  const z = state.zoom?.value ?? 1;
  const [x1, y1, x2, y2] = elementsBounds(chosen);
  const inset = getPageInsets(api);
  const top = (y1 + state.scrollY) * z;
  const bottom = (y2 + state.scrollY) * z;
  const center = ((x1 + x2) / 2 + state.scrollX) * z;
  if (bottom < 0 || top > state.height || center < 0 || center > state.width) return null;
  const groups = chosen[0].groupIds ?? [];
  return {
    left: Math.round(center), top: Math.round(top), bottom: Math.round(bottom),
    many: chosen.length > 1,
    grouped: groups.length > 0 && chosen.every((e) => (e.groupIds ?? []).includes(groups[groups.length - 1])),
    low: state.height - (inset?.bottom ?? 16), ceil: inset?.top ?? 60,
    min: inset?.left ?? 8, max: state.width - (inset?.right ?? 8),
  };
}

/**
 * Orden, duplicar y borrar, flotando junto a lo seleccionado. Hacen lo mismo que
 * el atajo de Excalidraw (`runCanvasKey`), con su mismo deshacer. Se apartan
 * mientras se arrastra o se escribe.
 */
export function ObjectActions({ api, root, labels }: { api: ExcalidrawImperativeAPI; root: RefObject<HTMLElement | null>; labels: Canvas2Labels }) {
  const L = labels.slides;
  const [box, setBox] = useState<Box | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(240);
  useEffect(() => {
    const read = () => {
      const next = measure(api);
      setBox((prev) => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next));
    };
    read();
    return api.onChange(read);
  }, [api]);
  useLayoutEffect(() => { if (ref.current) setWidth(ref.current.offsetWidth); }, [box?.many, box?.grouped]);
  if (!box) return null;

  // Debajo del objeto; si no cabe, encima (libre del tirador de girar); y si
  // tampoco, dentro de la vista.
  const below = box.bottom + 14;
  const above = box.top - 34 - HEIGHT;
  const top = below + HEIGHT <= box.low ? below : above >= box.ceil ? above : Math.max(box.ceil, box.low - HEIGHT);
  const left = Math.max(box.min, Math.min(box.left - width / 2, box.max - width));
  const button = (key: CanvasKey, label: string, icon: ReactNode, danger = false) => (
    <button type="button" aria-label={label} title={label} data-danger={danger ? '' : undefined}
      onClick={() => runCanvasKey(root.current, key)}>{icon}</button>
  );
  return <div ref={ref} className="canvas2-object-actions" role="toolbar" aria-label={L.arrange} style={{ left, top }}>
    {button('sendToBack', L.sendToBack, stroke('M12 4v11M7 10l5 5 5-5M5 20h14'))}
    {button('sendBackward', L.sendBackward, stroke('M12 5v14M6 13l6 6 6-6'))}
    {button('bringForward', L.bringForward, stroke('M12 19V5M6 11l6-6 6 6'))}
    {button('bringToFront', L.bringToFront, stroke('M12 20V9M7 14l5-5 5 5M5 4h14'))}
    <i aria-hidden="true" />
    {box.many && !box.grouped && button('group', L.group, <GroupIcon />)}
    {box.grouped && button('ungroup', L.ungroup, <GroupIcon />)}
    {button('duplicate', L.duplicate, <DuplicateIcon />)}
    {button('delete', L.delete, <TrashIcon />, true)}
  </div>;
}
