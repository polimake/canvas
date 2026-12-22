'use client';

import { useEffect, useState } from 'react';
import type { ExcalidrawImperativeAPI } from '../../core/excal';
import type { Canvas2Labels } from '../shared/labels';

function useActiveTool(api: ExcalidrawImperativeAPI): string {
  const [tool, setTool] = useState(() => api.getAppState().activeTool?.type ?? 'selection');
  useEffect(() => api.onChange(() => setTool(api.getAppState().activeTool?.type ?? 'selection')), [api]);
  return tool;
}

/** La mano, junto al zoom: en la vista Canva no hay barra de herramientas. */
export function HandButton({ api, labels }: { api: ExcalidrawImperativeAPI; labels: Canvas2Labels }) {
  const on = useActiveTool(api) === 'hand';
  const label = labels.workspace.hand;
  return <button type="button" className="canvas2-hand-button" aria-label={label} title={label} aria-pressed={on}
    onClick={() => api.setActiveTool({ type: on ? 'selection' : 'hand' })}>
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M8 12.5V6.2a1.5 1.5 0 013 0V11M11 11V4.8a1.5 1.5 0 013 0V11M14 11V6.2a1.5 1.5 0 013 0v7.3M17 9.5a1.5 1.5 0 013 0V15a6 6 0 01-6 6h-1.6a6 6 0 01-4.9-2.6L4.6 14a1.5 1.5 0 012.4-1.8l1 1.3" />
    </svg>
  </button>;
}

/** Con una herramienta de dibujo puesta, la salida: «Listo» vuelve a seleccionar. */
export function DrawingDone({ api, labels }: { api: ExcalidrawImperativeAPI; labels: Canvas2Labels }) {
  const tool = useActiveTool(api);
  if (tool === 'selection' || tool === 'hand') return null;
  return <button type="button" className="canvas2-drawing-done" onClick={() => api.setActiveTool({ type: 'selection' })}>
    {labels.workspace.done}
  </button>;
}
