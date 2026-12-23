'use client';

import { useEffect, useRef, useState, type RefObject } from 'react';
import type { ExcalidrawImperativeAPI } from '../../../core/excal';
import { addPage, fitAllPages, goToPage, listPages, renamePage, type PageInfo, type PageSize } from '../../../core/pages';
import { displayPageName } from '../../../core/pageNames';
import type { Canvas2Labels } from '../../shared/labels';
import { FitAllIcon, LockIcon, PlusIcon } from '../../shared/icons';
import { isComposing } from '../../shared/composing';
import { runCanvasKey } from '../slides/slideCommands';

const icon = (d: string) => <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor"
  strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>;

interface Snapshot { pages: PageInfo[]; zoom: number }

/**
 * El marco acoplado de la vista Experta: barra de opciones arriba, columna de
 * herramientas, páginas en pestañas y barra de estado. Va entre el lienzo y la
 * interfaz de Excalidraw (como en Presentación): sus herramientas y las
 * opciones de lo seleccionado se colocan encima con canvas2.css.
 */
export function AdvancedChrome({ api, root, labels, pages: withPages, pageSize, activePageId, onActiveChange, viewMode }: {
  api: ExcalidrawImperativeAPI; root: RefObject<HTMLElement | null>; labels: Canvas2Labels; pages: boolean;
  pageSize?: PageSize; activePageId: string | null; onActiveChange: (id: string) => void; viewMode: boolean;
}) {
  const L = labels;
  const names = useRef(L.pages);
  names.current = L.pages;
  const [{ pages, zoom }, setSnapshot] = useState<Snapshot>(() => ({ pages: withPages ? listPages(api, L.pages) : [], zoom: api.getAppState().zoom?.value ?? 1 }));
  const [renaming, setRenaming] = useState<{ id: string; value: string } | null>(null);
  const tabsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let last: unknown = null;
    const read = () => {
      const elements = api.getSceneElements();
      const nextZoom = api.getAppState().zoom?.value ?? 1;
      const changed = elements !== last;
      last = elements;
      setSnapshot((prev) => {
        const next = changed && withPages ? listPages(api, names.current) : prev.pages;
        const same = next === prev.pages || JSON.stringify(next) === JSON.stringify(prev.pages);
        return same && nextZoom === prev.zoom ? prev : { pages: same ? prev.pages : next, zoom: nextZoom };
      });
    };
    read();
    return api.onChange(read);
  }, [api, withPages]);

  useEffect(() => {
    tabsRef.current?.querySelector('[aria-pressed="true"]')?.scrollIntoView?.({ inline: 'nearest', block: 'nearest' });
  }, [activePageId, pages.length]);

  const select = (id: string) => { onActiveChange(id); goToPage(api, id); };
  const commit = () => {
    if (renaming?.value.trim()) renamePage(api, renaming.id, renaming.value.trim());
    setRenaming(null);
  };
  const index = pages.findIndex((page) => page.id === activePageId);
  const active = index < 0 ? null : pages[index];
  const last = pages[pages.length - 1];
  const button = (label: string, path: string, onClick: () => void) =>
    <button type="button" aria-label={label} title={label} onClick={onClick}>{icon(path)}</button>;

  return <div className="canvas2-adv" data-readonly={viewMode ? '' : undefined}>
    <div className="canvas2-adv-bar">
      {!viewMode && <>
        <span className="canvas2-adv-idle">{L.workspace.nothingSelected}</span>
        <span className="canvas2-adv-undo">
          {button(L.slides.undo, 'M9 14L4 9l5-5M4 9h10a6 6 0 010 12h-3', () => runCanvasKey(root.current, 'undo'))}
          {button(L.slides.redo, 'M15 14l5-5-5-5M20 9H10a6 6 0 000 12h3', () => runCanvasKey(root.current, 'redo'))}
        </span>
      </>}
    </div>
    {!viewMode && <div className="canvas2-adv-tools" />}
    {withPages && <div className="canvas2-adv-tabs">
      <div ref={tabsRef} role="toolbar" aria-label={L.slides.panels}>
        {pages.map((page) => renaming?.id === page.id
          ? <input key={page.id} autoFocus aria-label={L.pages.rename} value={renaming.value}
              onFocus={(e) => e.currentTarget.select()}
              onChange={(e) => setRenaming({ id: page.id, value: e.target.value })}
              onKeyDown={(e) => {
                e.stopPropagation();
                if (e.key === 'Enter' && !isComposing(e)) commit();
                if (e.key === 'Escape') setRenaming(null);
              }}
              onBlur={commit} />
          : <button key={page.id} type="button" aria-pressed={page.id === activePageId}
              title={viewMode || page.locked ? undefined : L.layers.renameHint}
              onClick={() => select(page.id)}
              onDoubleClick={() => { if (!viewMode && !page.locked) setRenaming({ id: page.id, value: displayPageName(page.name, L.pages) }); }}>
              {displayPageName(page.name, L.pages)}{page.locked && <LockIcon />}
            </button>)}
      </div>
      {!viewMode && <button type="button" className="canvas2-adv-add" aria-label={L.pages.addAtEnd} title={L.pages.addAtEnd}
        onClick={() => select(addPage(api, last ? { width: last.width, height: last.height } : pageSize, { names: L.pages }))}>
        <PlusIcon />
      </button>}
    </div>}
    <div className="canvas2-adv-status">
      {button(L.slides.zoomOut, 'M6 12h12', () => runCanvasKey(root.current, 'zoomOut'))}
      <button type="button" className="canvas2-adv-zoom" title={L.slides.zoomFit}
        onClick={() => { if (activePageId) goToPage(api, activePageId); }}>{Math.round(zoom * 100)} %</button>
      {button(L.slides.zoomIn, 'M12 6v12M6 12h12', () => runCanvasKey(root.current, 'zoomIn'))}
      {active && <>
        <span>{Math.round(active.width)} × {Math.round(active.height)} px</span>
        <span>{L.workspace.pageOf(index + 1, pages.length)}</span>
      </>}
      {pages.length > 1 && <button type="button" className="canvas2-adv-all" onClick={() => fitAllPages(api)}>
        <FitAllIcon />{L.pages.fitAll}
      </button>}
    </div>
  </div>;
}
