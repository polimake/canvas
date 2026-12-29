import {
  convertToExcalidrawElements,
  type ExcalidrawImperativeAPI,
  type FrameElement,
  type SceneElement,
} from './excal';
import { commitElements, patchElement } from './mutate';
import { getPageBackground } from './background';
import { elementsBounds } from './bounds';
import { clamp, resolveInsertPageId } from './media';
import { fontFamilyId } from './fontRegistry';

/**
 * Text presets — the canvas2 analogue of the Canva clone's sidebar "Agregar un
 * título / subtítulo / cuerpo". Pure overlay: inserts a normal Excalidraw text
 * element (public skeleton API), so nothing here depends on editor internals.
 *
 * Presets are page-aware: each anchors at its own vertical position (no
 * overlapping stack when inserting Título then Subtítulo), font size scales
 * with the page width (64px on a 1080-wide page), and the text color is chosen
 * by the page background's luminance so presets are never invisible on dark
 * papers.
 */

export type TextPresetKey = 'heading' | 'subheading' | 'body';

export interface TextPreset {
  key: TextPresetKey;
  /** Rótulo de serie. El editor pinta el de las etiquetas (`labels.text[key]`). */
  label: string;
  /** Texto de serie que se inserta; el del host llega por `insertTextPreset`. */
  text: string;
  /** Font size on a 1080px-wide page; scales linearly with page width. */
  fontSize: number;
  /** Vertical anchor as a fraction of the page height. */
  anchorY: number;
}

export const TEXT_PRESETS: TextPreset[] = [
  { key: 'heading', label: 'Título', text: 'Título', fontSize: 64, anchorY: 0.24 },
  { key: 'subheading', label: 'Subtítulo', text: 'Subtítulo', fontSize: 40, anchorY: 0.38 },
  { key: 'body', label: 'Cuerpo de texto', text: 'Escribe algo…', fontSize: 24, anchorY: 0.52 },
];

function frames(api: ExcalidrawImperativeAPI): FrameElement[] {
  return api
    .getSceneElements()
    .filter((e): e is FrameElement => e.type === 'frame')
    .slice()
    .sort((a, b) => a.x - b.x);
}

/** Relative luminance (0..1) of a #rrggbb color; null/invalid → treated light. */
function luminance(hex: string | null): number {
  const match = /^#?([0-9a-f]{6})$/i.exec(hex ?? '');
  if (!match) return 1;
  const n = parseInt(match[1], 16);
  const r = (n >> 16) & 0xff;
  const g = (n >> 8) & 0xff;
  const b = n & 0xff;
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
}

/** Dark text on light backgrounds, white text on dark ones. */
export function contrastTextColor(background: string | null): string {
  return luminance(background) > 0.5 ? '#1e1e1e' : '#ffffff';
}

/**
 * Insert a preset text element onto a page (defaults to the first page), at
 * the preset's own anchor, sized for the page, colored against the page
 * background, and selected so the user can retype immediately.
 * Returns the new element id, or null without a target page.
 */
export function insertTextPreset(
  api: ExcalidrawImperativeAPI,
  preset: TextPresetKey,
  opts?: {
    pageId?: string;
    /**
     * Nombre de la familia de marca para este preset (titular o cuerpo). Ya
     * registrada por `Canvas2Editor`; si no lo estuviera, se cae a la de serie
     * en vez de estampar un id que no resuelve a nada.
     */
    fontFamily?: string | null;
    /**
     * Lo que se escribe en el elemento. Es DATO —se guarda con el diseño—, así
     * que lo da quien tiene las etiquetas del host; sin él, el del preset.
     */
    text?: string;
  },
): string | null {
  const def = TEXT_PRESETS.find((p) => p.key === preset) ?? TEXT_PRESETS[0];
  const pages = frames(api);
  const target = (opts?.pageId && pages.find((f) => f.id === opts.pageId)) || pages[0] || null;

  const scale = target ? target.width / 1080 : 1;
  const fontSize = Math.max(8, def.fontSize * scale);
  const anchorX = target ? target.x + target.width / 2 : 0;
  const anchorY = target ? target.y + target.height * def.anchorY : 0;
  const strokeColor = contrastTextColor(
    target ? getPageBackground(api, target.id) ?? '#ffffff' : '#ffffff',
  );

  const skeleton = [
    {
      type: 'text',
      text: opts?.text || def.text,
      fontSize,
      // 2 = Excalidraw's built-in "normal" (non hand-drawn) family; the brand
      // font wins when the project has one with a real file.
      fontFamily: (opts?.fontFamily ? fontFamilyId(opts.fontFamily) : null) ?? 2,
      strokeColor,
      x: anchorX,
      y: anchorY,
    },
  ] as Parameters<typeof convertToExcalidrawElements>[0];

  const created = convertToExcalidrawElements(skeleton, { regenerateIds: false }).map((el) => ({
    ...el,
    // Center on the anchor now that the converter measured the text box.
    x: anchorX - el.width / 2,
    y: anchorY - el.height / 2,
    ...(target ? { frameId: target.id } : {}),
  }));
  const id = created[0]?.id;
  if (!id) return null;

  commitElements(
    api,
    [...api.getSceneElements(), ...(created as unknown as readonly SceneElement[])],
    'undoable',
    { selectedElementIds: { [id]: true } },
  );
  return id;
}

/**
 * El texto que Excalidraw va a pegar, dentro de la página. Lo centra en el ratón
 * sin mirarla: junto a un borde quedaba cortado, y en la mesa, fuera de todas.
 * Se llama justo antes de que lo ponga (su `onPaste`), y es el mismo paso de
 * deshacer.
 */
export function keepPastedTextInPage(api: ExcalidrawImperativeAPI, pageId: string | null): void {
  const before = new Set(api.getSceneElements().map((e) => e.id));
  setTimeout(() => {
    const elements = api.getSceneElements();
    const pasted = elements.filter((e) => e.type === 'text' && !before.has(e.id));
    if (!pasted.length) return;
    const [x1, y1, x2, y2] = elementsBounds(pasted);
    const at = { x: (x1 + x2) / 2, y: y1 + pasted[0].height / 2 };
    const target = resolveInsertPageId(api, { at, pageId: pageId ?? undefined });
    const page = elements.find((e) => e.id === target);
    if (!page) return;
    const dx = clamp(x1, page.x, page.x + page.width - (x2 - x1)) - x1;
    const dy = clamp(y1, page.y, page.y + page.height - (y2 - y1)) - y1;
    const moved = new Set(pasted);
    commitElements(
      api,
      elements.map((e) => (moved.has(e) ? patchElement(e, { x: e.x + dx, y: e.y + dy, frameId: page.id }) : e)),
      'never',
    );
  });
}
