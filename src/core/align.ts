import { type ExcalidrawImperativeAPI, type FrameElement, type SceneElement } from './excal';
import { elementsBounds } from './bounds';
import { commitElements, patchElement } from './mutate';

/**
 * Align elements to their PAGE — the canvas2 analogue of the Canva clone's
 * single-selection alignment (Excalidraw's native align only works between 2+
 * selected elements; aligning to the artboard is our overlay's job).
 */

export type PageAlignment = 'left' | 'centerX' | 'right' | 'top' | 'centerY' | 'bottom';

/**
 * `label` es el rótulo de serie, en español. El panel de capas pinta el de las
 * etiquetas del host (`labels.align[key]`), que traen estos mismos de serie.
 */
export const PAGE_ALIGNMENTS: Array<{ key: PageAlignment; label: string; glyph: string }> = [
  { key: 'left', label: 'Alinear a la izquierda', glyph: '⇤' },
  { key: 'centerX', label: 'Centrar horizontalmente', glyph: '⇹' },
  { key: 'right', label: 'Alinear a la derecha', glyph: '⇥' },
  { key: 'top', label: 'Alinear arriba', glyph: '⤒' },
  { key: 'centerY', label: 'Centrar verticalmente', glyph: '⇳' },
  { key: 'bottom', label: 'Alinear abajo', glyph: '⤓' },
];

/** Lo que hay que mover la caja para que quede en su sitio de la página. */
function shift(frame: FrameElement, box: ReturnType<typeof elementsBounds>, alignment: PageAlignment) {
  const [x1, y1, x2, y2] = box;
  switch (alignment) {
    case 'left':
      return { dx: frame.x - x1, dy: 0 };
    case 'centerX':
      return { dx: frame.x + (frame.width - x1 - x2) / 2, dy: 0 };
    case 'right':
      return { dx: frame.x + frame.width - x2, dy: 0 };
    case 'top':
      return { dx: 0, dy: frame.y - y1 };
    case 'centerY':
      return { dx: 0, dy: frame.y + (frame.height - y1 - y2) / 2 };
    case 'bottom':
      return { dx: 0, dy: frame.y + frame.height - y2 };
  }
}

/**
 * Align the given elements (default: the current selection) to the page.
 * A selected group moves as one piece, and a shape takes its text along. Only
 * the page's own members move; locked elements are left alone.
 * Returns how many elements moved.
 */
export function alignToPage(
  api: ExcalidrawImperativeAPI,
  pageId: string,
  alignment: PageAlignment,
  elementIds?: string[],
): number {
  const elements = api.getSceneElements();
  const frame = elements.find(
    (e): e is FrameElement => e.id === pageId && e.type === 'frame',
  );
  if (!frame) return 0;

  const { selectedElementIds: selected, selectedGroupIds: groups } = api.getAppState();
  const targets = new Set(
    elementIds ?? Object.keys(selected).filter((id) => selected[id]),
  );

  const pieces = new Map<string, SceneElement[]>();
  for (const e of elements) {
    const container = (e as { containerId?: string | null }).containerId ?? e.id;
    if (!(targets.has(e.id) || targets.has(container)) || e.frameId !== pageId || e.locked) continue;
    const key = e.groupIds?.find((g) => groups?.[g]) ?? container;
    pieces.set(key, [...(pieces.get(key) ?? []), e]);
  }
  if (pieces.size === 0) return 0;

  const moved = new Map<string, SceneElement>();
  for (const piece of pieces.values()) {
    const { dx, dy } = shift(frame, elementsBounds(piece), alignment);
    for (const e of piece) moved.set(e.id, patchElement(e, { x: e.x + dx, y: e.y + dy }));
  }

  commitElements(api, elements.map((e) => moved.get(e.id) ?? e));
  return moved.size;
}
