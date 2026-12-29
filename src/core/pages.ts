import {
  convertToExcalidrawElements,
  type ExcalidrawImperativeAPI,
  type SceneElement,
  type SceneElements,
} from './excal';
import { asSceneElements, commitElements, patchElement, type CaptureMode } from './mutate';
import { buildPageBackground, isPageBackground } from './background';
import { elementsBounds, scaled } from './bounds';
import { cloneSceneElements } from './components';
import { PAGE_GAP } from './layout';
import { isExcalidrawMobile, isLyingPhone, MOBILE_CHROME_HEIGHT, MOBILE_TOOLBAR_HEIGHT } from './mobile';
import { renumberedPageName, resolvePageNames, type PageNames } from './pageNames';
import { framesInDocumentOrder, PAGE_MARKER, pageOrderOf } from './pageModel';

/**
 * "Pages" / artboards on top of Excalidraw's infinite canvas.
 *
 * A design is a fixed-size, multi-page document; Excalidraw is an infinite
 * plane. We emulate pages with native Excalidraw **frames** laid out left to
 * right: each frame is a fixed-size artboard, content placed inside it belongs
 * to that page, and a frame clips + exports to its own bounds. This is a *soft*
 * boundary — the canvas stays pannable.
 *
 * Every compound operation here commits EXACTLY ONE scene update (one undo
 * entry) via mutate.ts — building the final array with pure helpers
 * (packPagesInArray / renumberPagesInArray) instead of chaining updates.
 */

export interface PageSize {
  width: number;
  height: number;
}

export interface PageInfo {
  id: string;
  name: string;
  index: number;
  width: number;
  height: number;
  locked: boolean;
  /** Posición del marco en coordenadas de ESCENA (no de pantalla). La usa la
   *  barra de acciones flotante para anclarse junto al nombre de la página. */
  x: number;
  y: number;
}

/** Social-first default (IG feed 4:5) — new documents are made to publish. */
export const DEFAULT_PAGE_SIZE: PageSize = { width: 1080, height: 1350 };

/** Named artboard sizes offered by the size menu (social-first, like Canva). */
export interface PageSizePreset extends PageSize {
  key: string;
  label: string;
}

export const PAGE_SIZE_PRESETS: PageSizePreset[] = [
  { key: 'ig-post', label: 'Post 4:5', width: 1080, height: 1350 },
  { key: 'square', label: 'Cuadrado 1:1', width: 1080, height: 1080 },
  { key: 'story', label: 'Story / Reel 9:16', width: 1080, height: 1920 },
  { key: 'landscape', label: 'Horizontal 16:9', width: 1920, height: 1080 },
  { key: 'yt-thumb', label: 'Miniatura YouTube', width: 1280, height: 720 },
  { key: 'a4', label: 'A4', width: 794, height: 1123 },
  { key: 'default', label: 'Lienzo clásico', width: 1640, height: 924 },
];



/** Default paper color for a new page. */
const PAPER_COLOR = '#ffffff';

function createId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `pg_${Math.random().toString(36).slice(2)}${Math.random().toString(36).slice(2)}`;
}

type FrameElement = Extract<SceneElement, { type: 'frame' }>;

// El orden de las páginas y su lectura viven en pageModel.ts (puro: lo usan
// también los conversores headless).
const framesInArray = framesInDocumentOrder;
export { framesInDocumentOrder };

/** Lado mínimo de una página, en px de escena. */
const MIN_PAGE_SIDE = 16;

/**
 * Un tamaño de página utilizable.
 *
 * `addPage` aceptaba lo que le dieran, así que un `pageSize` mal calculado por
 * el host producía un marco de 0×0: no se puede seleccionar, no se exporta y no
 * aparece en la tira más que como una raya. Se recorta aquí, una sola vez, en
 * lugar de repetir la comprobación en cada sitio que crea páginas.
 */
function usableSize(size: PageSize | null | undefined): PageSize {
  const side = (v: number | undefined, fallback: number) =>
    typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.max(MIN_PAGE_SIDE, v) : fallback;
  return {
    width: side(size?.width, DEFAULT_PAGE_SIZE.width),
    height: side(size?.height, DEFAULT_PAGE_SIZE.height),
  };
}

function getFrames(api: ExcalidrawImperativeAPI): FrameElement[] {
  return framesInArray(api.getSceneElements());
}

/**
 * PURE: re-pack pages flush left → right, preserving `order` (default: current
 * document order) and anchoring the strip at the current leftmost x and at the
 * y de la PRIMERA página. Members travel with their frame. De paso graba en cada
 * marco su posición (ver `PAGE_MARKER`), que es lo que hace que el orden
 * sobreviva a un arrastre. Returns the SAME array reference when nothing moves.
 *
 * La `y` se alinea igual que la `x` porque si no la fila se desmigaja sin vuelta
 * atrás: nada la reponía, así que una página arrastrada hacia abajo se quedaba
 * ahí para siempre y `addPage` colocaba además la nueva en `y = 0` aunque la
 * fila entera viviera en otra altura.
 */
export function packPagesInArray(
  elements: readonly SceneElement[],
  orderedFrameIds?: string[],
): readonly SceneElement[] {
  const known = framesInArray(elements);
  if (known.length === 0) return elements;
  const order = orderedFrameIds
    ? orderedFrameIds
        .map((id) => known.find((f) => f.id === id))
        .filter((f): f is FrameElement => Boolean(f))
    : known;
  if (order.length === 0) return elements;

  interface Move {
    dx: number;
    dy: number;
    index: number;
  }
  const moves = new Map<string, Move>();
  const anchorY = order[0].y;
  let cursor = Math.min(...order.map((f) => f.x));
  order.forEach((frame, index) => {
    const dx = cursor - frame.x;
    const dy = anchorY - frame.y;
    cursor += frame.width + PAGE_GAP;
    const stale = pageOrderOf(frame) !== index;
    if (Math.abs(dx) > 0.01 || Math.abs(dy) > 0.01 || stale) {
      moves.set(frame.id, { dx, dy, index });
    }
  });
  if (moves.size === 0) return elements;

  return elements.map((e) => {
    const isFrame = e.type === 'frame';
    const move = moves.get(isFrame ? e.id : (e.frameId ?? ''));
    if (!move) return e;
    const updates: Record<string, unknown> = {};
    if (Math.abs(move.dx) > 0.01) updates.x = e.x + move.dx;
    if (Math.abs(move.dy) > 0.01) updates.y = e.y + move.dy;
    if (isFrame && pageOrderOf(e) !== move.index) {
      updates.customData = {
        ...((e.customData as Record<string, unknown> | undefined) ?? {}),
        [PAGE_MARKER]: { index: move.index },
      };
    }
    return Object.keys(updates).length
      ? patchElement(e, updates as Partial<SceneElement>)
      : e;
  });
}

/**
 * PURE: da nombre de página a los marcos que han entrado por su cuenta.
 *
 * La herramienta de marco de Excalidraw sigue accesible (la tecla `F` no se
 * puede desactivar), y todo marco de la escena ES una página para este modelo:
 * salía en la tira, se exportaba y se llevaba su hueco en la fila, pero con el
 * nombre por defecto de Excalidraw, que `renumberPagesInArray` no reconoce y por
 * tanto nunca renumeraba.
 *
 * Solo actúa cuando el documento YA está marcado y aparece un marco sin marcar:
 * si no lo está NINGUNO estamos ante una escena antigua recién abierta, y
 * renombrarla en bloque borraría los nombres que haya puesto el usuario.
 *
 * `names` son los del host (ver `pageNames.ts`); sin ellos, los de serie.
 */
export function adoptStrayFramesInArray(
  elements: readonly SceneElement[],
  names?: PageNames,
): readonly SceneElement[] {
  const frames = elements.filter((e): e is FrameElement => e.type === 'frame');
  const strays = frames.filter((f) => pageOrderOf(f) === null);
  if (strays.length === 0 || strays.length === frames.length) return elements;

  const { defaultName } = resolvePageNames(names);
  const strayIds = new Set(strays.map((f) => f.id));
  let n = 0;
  return elements.map((e) =>
    strayIds.has(e.id)
      ? // El número da igual: al llevar el patrón por defecto, `renumberPagesInArray`
        // le pone el de su posición real en el mismo commit.
        patchElement(e, { name: defaultName(++n) } as Partial<SceneElement>)
      : e,
  );
}

/**
 * PURE: give default-named pages ("Página N") their positional number, in
 * `orderedFrameIds` order. Custom names (incl. "(copia)") are left alone.
 *
 * Qué es un nombre de serie lo dice `pageNames.ts`, y NO depende del idioma en
 * el que se esté trabajando: se reconocen los que ya hay guardados («Página N»,
 * «Page N») y cada uno conserva su palabra, solo cambia el número.
 *
 * Returns the SAME array reference when no page needs renaming — igual que
 * `packPagesInArray`. Sin eso, `.map` devolvía siempre un array nuevo y quien
 * encadena las dos primitivas no podía distinguir "no ha cambiado nada" de "ha
 * cambiado algo", y acababa escribiendo en la escena una entrada de deshacer
 * vacía.
 */
export function renumberPagesInArray(
  elements: readonly SceneElement[],
  orderedFrameIds: string[],
): readonly SceneElement[] {
  const positionById = new Map(orderedFrameIds.map((id, i) => [id, i + 1]));
  let changed = false;
  const next = elements.map((e) => {
    if (e.type !== 'frame') return e;
    const position = positionById.get(e.id);
    if (position === undefined) return e;
    const current = (e as FrameElement).name ?? '';
    const target = renumberedPageName(current, position);
    if (!target || target === current) return e;
    changed = true;
    return patchElement(e, { name: target } as Partial<SceneElement>);
  });
  return changed ? next : elements;
}

/**
 * CONVENCIÓN DEL ARRAY DE UNA PÁGINA: primero los miembros, el marco al FINAL.
 *
 * No es cosmético, y antes estaba al revés. Excalidraw inserta un elemento que
 * lleva `frameId` en el índice del PROPIO MARCO (`Scene.insertElement` hace
 * `getElementIndex(element.frameId)`), dando por hecho su convención, en la que
 * los hijos van antes que su marco: `[…hijo, hijo, marco]`. Bajo esa forma,
 * caer en el hueco del marco significa «encima de todo lo de esta página».
 *
 * canvas2 los construía `[marco, papel, contenido…]`, la forma inversa, así que
 * ese mismo cálculo metía el elemento nuevo DELANTE del papel —y el papel es un
 * rectángulo OPACO (ver `zorder.ts`)—. Resultado: un texto pegado, o creado con
 * la herramienta T, nacía invisible bajo el fondo de su propia página. Es el
 * issue #103, y afectaba igual a imágenes y formas, no sólo a textos.
 *
 * Aquí se centraliza para que los tres sitios que montan una página (nueva,
 * añadida y duplicada) no puedan volver a discrepar.
 */
export function pageElementsInOrder(
  frame: readonly SceneElement[],
  members: readonly SceneElement[],
): readonly SceneElement[] {
  return [...members, ...frame];
}

/**
 * Build a blank scene containing a single page frame. Feed the result to
 * `Canvas2Editor`'s `initialScene`.
 *
 * El nombre de esa página se guarda con el diseño: un host que no trabaje en
 * español pasa los suyos en `names` (sus `labels.pages` valen tal cual).
 */
export function createBlankScene(
  pageSize: PageSize = DEFAULT_PAGE_SIZE,
  names?: PageNames,
): { elements: SceneElements } {
  const size = usableSize(pageSize);
  const id = createId();
  const skeleton: Parameters<typeof convertToExcalidrawElements>[0] = [
    {
      type: 'frame',
      id,
      name: resolvePageNames(names).defaultName(1),
      x: 0,
      y: 0,
      width: size.width,
      height: size.height,
      children: [],
      customData: { [PAGE_MARKER]: { index: 0 } },
    },
  ];
  // Excalidraw coloca un marco sin hijos con su margen de 10 px: en (−10, −10)
  // en vez de en (0, 0), y el papel, que sí va en (0, 0), sobresalía de la
  // página por la derecha y por abajo (Studio lo marca «recortado», 04/10).
  // La página es la que se pide.
  const frame = convertToExcalidrawElements(skeleton, { regenerateIds: false }).map((el) =>
    el.type === 'frame' ? { ...el, x: 0, y: 0, width: size.width, height: size.height } : el,
  );
  const paper = buildPageBackground(
    id,
    { x: 0, y: 0, width: size.width, height: size.height },
    PAPER_COLOR,
  );
  return {
    elements: asSceneElements([
      ...pageElementsInOrder(frame as readonly SceneElement[], paper),
    ]),
  };
}

/**
 * Snapshot of the current pages, ordered left → right.
 *
 * Una página sin nombre sale con el de serie de su posición; quien vaya a
 * enseñar ese nombre pasa los del host en `names`.
 */
export function listPages(api: ExcalidrawImperativeAPI, names?: PageNames): PageInfo[] {
  const { defaultName } = resolvePageNames(names);
  return getFrames(api).map((f, index) => ({
    id: f.id,
    name: f.name ?? defaultName(index + 1),
    index,
    width: Math.round(f.width),
    height: Math.round(f.height),
    locked: Boolean(f.locked),
    x: f.x,
    y: f.y,
  }));
}

/** Current size of one page (frame), or null if it doesn't exist. */
export function getPageSize(api: ExcalidrawImperativeAPI, pageId: string): PageSize | null {
  const frame = getFrames(api).find((f) => f.id === pageId);
  return frame ? { width: Math.round(frame.width), height: Math.round(frame.height) } : null;
}

/**
 * Add a blank page. With `afterPageId` the page is inserted right after that
 * page and with `beforePageId` right before it (pages to the right shift over);
 * with neither, it is appended at the end. One undo entry; returns the new
 * frame id.
 *
 * `beforePageId` existe para el insertador de la tira, que ofrece una juntura
 * ANTES de cada página —incluida la primera—. Sin él, insertar en cabeza había
 * que hacerlo en dos pasos (crear al final + mover), o sea dos entradas de
 * deshacer para un solo gesto.
 *
 * `names` da el nombre de la página nueva (ver `pageNames.ts`).
 */
export function addPage(
  api: ExcalidrawImperativeAPI,
  pageSize: PageSize = DEFAULT_PAGE_SIZE,
  opts: {
    afterPageId?: string;
    beforePageId?: string;
    capture?: CaptureMode;
    names?: PageNames;
  } = {},
): string {
  const size = usableSize(pageSize);
  const elements = api.getSceneElements();
  const frames = framesInArray(elements);
  const anchorId = opts.afterPageId ?? opts.beforePageId;
  const source = anchorId ? frames.find((f) => f.id === anchorId) : undefined;
  const before = source ? !opts.afterPageId : false;

  const id = createId();
  // La x solo tiene que ser plausible: `packPagesInArray` reempaqueta la fila
  // entera según el orden explícito de abajo.
  const x = source
    ? before
      ? source.x
      : source.x + source.width
    : frames.length
      ? Math.max(...frames.map((f) => f.x + f.width)) + PAGE_GAP
      : 0;
  // La y se hereda de la fila, no es 0: un documento cuyas páginas viven a otra
  // altura recibía la nueva descolgada del resto.
  const y = source ? source.y : (frames[0]?.y ?? 0);

  const order = frames.map((f) => f.id);
  const insertAt = source
    ? order.indexOf(source.id) + (before ? 0 : 1)
    : order.length;
  order.splice(insertAt, 0, id);

  const skeleton: Parameters<typeof convertToExcalidrawElements>[0] = [
    {
      type: 'frame',
      id,
      name: resolvePageNames(opts.names).defaultName(insertAt + 1),
      x,
      y,
      width: size.width,
      height: size.height,
      children: [],
    },
  ];
  // Como en `createBlankScene`: Excalidraw coloca un marco sin hijos con su
  // margen de 10 px, en (x − 10, y − 10). Al empaquetar la fila el marco volvía
  // a su altura y arrastraba consigo al papel, que sí estaba en su sitio: toda
  // página añadida quedaba con el papel 10 px por debajo (11/10). La página es
  // la que se pide.
  const created = convertToExcalidrawElements(skeleton, { regenerateIds: false }).map((el) =>
    el.type === 'frame' ? { ...el, x, y, width: size.width, height: size.height } : el,
  );
  const paper = buildPageBackground(id, { x, y, width: size.width, height: size.height }, PAPER_COLOR);

  const page = pageElementsInOrder(created as readonly SceneElement[], paper);
  // La primera de un dibujo sin páginas (uno de excalidraw.com) va debajo: encima, su papel lo taparía.
  let combined: readonly SceneElement[] = frames.length ? [...elements, ...page] : [...page, ...elements];
  combined = packPagesInArray(combined, order);
  combined = renumberPagesInArray(combined, order);
  commitElements(api, combined, opts.capture ?? 'undoable');
  return id;
}

/**
 * La página que se está mirando, para el seguimiento del encuadre: la que más
 * se ve dentro de `bounds` (`[x1, y1, x2, y2]` de escena, lo de
 * `getVisibleSceneBounds`), salvo que la activa ya se vea entera o tanto como
 * la que más. Devuelve `null` si no se ve ninguna.
 *
 * Antes ganaba siempre la de más área a la vista, y en un empate la primera de
 * la escena. Con la ventana ancha `goToPage` deja enteras también las vecinas
 * (al 72 % del alto, una 4:5 ocupa poco más de un tercio del ancho), así que
 * 150 ms después de saltar a la página 2 la activa volvía a ser la 1: la barra
 * de la página se iba de esquina y el «¿Eliminar?» recién armado se desarmaba
 * (`PageActions` lo desarma al cambiar de página) antes de poder pulsarlo.
 */
export function pageInView(
  elements: readonly { id: string; type: string; x: number; y: number; width: number; height: number; isDeleted?: boolean }[],
  bounds: readonly [number, number, number, number],
  currentId: string | null | undefined,
): string | null {
  const [x1, y1, x2, y2] = bounds;
  let best: { id: string; area: number } | null = null;
  let current: { area: number; whole: boolean } | null = null;
  for (const e of elements) {
    if (e.type !== 'frame' || e.isDeleted) continue;
    const w = Math.min(e.x + e.width, x2) - Math.max(e.x, x1);
    const h = Math.min(e.y + e.height, y2) - Math.max(e.y, y1);
    if (w <= 0 || h <= 0) continue;
    const area = w * h;
    // Un pelo de tolerancia: el encuadre animado no siempre cae en el píxel.
    if (e.id === currentId) current = { area, whole: area >= e.width * e.height * 0.995 };
    if (!best || area > best.area) best = { id: e.id, area };
  }
  if (!best) return null;
  if (currentId && current && (current.whole || current.area >= best.area * 0.995)) return currentId;
  return best.id;
}

/** Center + zoom the viewport onto a page. */
/**
 * Cuánto de la pantalla ocupa la página al saltar a ella (0,1–1).
 *
 * `fitToContent` la pegaba a los bordes del viewport: se veía la página y nada
 * más, sin margen para arrastrar algo desde fuera ni para entender dónde estás
 * dentro del documento. Con 0,72 queda aire alrededor.
 */
const PAGE_VIEWPORT_COVERAGE = 0.72;

/** Lo que tapa el cromo por cada lado del lienzo, en px de pantalla (con su aire). */
export interface PageInsets { top: number; right: number; bottom: number; left: number }

/** Con el hueco medido, la página lo llena entero: el aire ya va en los márgenes. */
const INSET_COVERAGE = 1;

const pageInsets = new WeakMap<object, PageInsets>();

/**
 * Dice qué parte del lienzo tapan los paneles y las barras de la vista. Desde
 * ahí, saltar a una página, a una capa o verlas todas encuadra en lo que queda
 * libre y no detrás de un panel. Sin márgenes (`null`), se centra en el lienzo.
 */
export function setPageInsets(api: ExcalidrawImperativeAPI, insets: PageInsets | null): void {
  if (insets) pageInsets.set(api, insets);
  else pageInsets.delete(api);
}

export const getPageInsets = (api: ExcalidrawImperativeAPI): PageInsets | null => pageInsets.get(api) ?? null;

/** El encuadre dentro de los márgenes de la vista, o `null` si no los hay. */
function insetViewport(api: ExcalidrawImperativeAPI, coverage?: number) {
  const insets = pageInsets.get(api);
  return insets ? { viewportZoomFactor: coverage ?? INSET_COVERAGE, canvasOffsets: insets } : null;
}

/** En un teléfono bajo, qué parte de la hoja puede quedar bajo la tira de páginas… */
const PHONE_COVERED = 0.25;
/** …para no bajar de esta parte del ancho libre. */
const PHONE_MIN_WIDTH = 0.5;

/**
 * Dónde y a qué tamaño queda una página en el teléfono. Ajusta el zoom de 1 en 1 %:
 * los saltos de 10 en 10 de Excalidraw dejaban la hoja en la mitad de lo que cabía.
 * Si entera se vería diminuta, crece y su pie pasa por debajo de la tira de páginas;
 * su rótulo y sus botones quedan siempre a la vista.
 */
function phoneFit(screen: { width: number; height: number }, page: { width: number; height: number }, insets: PageInsets, coverage = 1) {
  const wide = screen.width - insets.left - insets.right;
  const tall = screen.height - insets.top - insets.bottom;
  const whole = tall / page.height;
  const readable = Math.min(whole / (1 - PHONE_COVERED), (wide / page.width) * PHONE_MIN_WIDTH);
  const fit = Math.min(wide / page.width, Math.max(whole, readable)) * coverage;
  // Excalidraw no baja del 10 %.
  const zoom = Math.max(0.1, Math.floor(fit * 100 + 1e-6) / 100);
  const height = page.height * zoom;
  return {
    zoom,
    left: insets.left + (wide - page.width * zoom) / 2,
    top: insets.top + Math.max(0, (tall - height) / 2),
    // Más alta que el hueco, va pegada arriba.
    canvasOffsets: { ...insets, bottom: height > tall ? screen.height - insets.top - height : insets.bottom },
  };
}

/** Lo que ocupa el rótulo de la página sobre su marco. */
const PAGE_LABEL_HEIGHT = 34;
/** Lo que ocupa la tira de páginas, abajo. */
const PAGE_STRIP_HEIGHT = 60;

/**
 * En un teléfono, tumbado o con una página muy alta, el 72 % centrado deja el
 * rótulo y los botones de la página debajo de la barra de herramientas. Cuando
 * pasa, la página se encuadra en lo que queda por debajo de los dos.
 */
function pageViewport(
  api: ExcalidrawImperativeAPI,
  page: { width: number; height: number },
  coverage?: number,
) {
  const { width, height, viewModeEnabled } = api.getAppState();
  const insets = pageInsets.get(api);
  if (insets && isExcalidrawMobile(width, height)) {
    const { zoom, canvasOffsets } = phoneFit({ width, height }, page, insets, coverage);
    return { viewportZoomFactor: 1, minZoom: zoom, maxZoom: zoom, canvasOffsets };
  }
  const inset = insetViewport(api, coverage);
  if (inset) return inset;
  const centered = { viewportZoomFactor: Math.min(1, Math.max(0.1, coverage ?? PAGE_VIEWPORT_COVERAGE)) };
  // Al mirar no hay barra ni rótulo.
  if (viewModeEnabled || !isExcalidrawMobile(width, height)) return centered;
  const top = (isLyingPhone(width, height) ? MOBILE_TOOLBAR_HEIGHT : MOBILE_CHROME_HEIGHT) + PAGE_LABEL_HEIGHT;
  // Excalidraw encuadra de 10 en 10 % hacia abajo, y nunca por debajo del 10 %.
  const zoom = (free: number, factor = 1) =>
    Math.max(1, Math.floor(Math.min(width / page.width, free / page.height) * factor * 10));
  const centeredTop = (height - (page.height * zoom(height, centered.viewportZoomFactor)) / 10) / 2;
  if (centeredTop >= top) return centered;
  // Si dejar libre también la tira de páginas no encoge la hoja, se deja; si la
  // encoge a la mitad, mejor verla.
  const bottom = zoom(height - top - PAGE_STRIP_HEIGHT) === zoom(height - top) ? PAGE_STRIP_HEIGHT : 0;
  return { viewportZoomFactor: 1, canvasOffsets: { top, bottom } };
}

/** Cuándo se pidió el último salto: durante su animación el zoom aún no es el final. */
const lastJump = new WeakMap<object, number>();
const JUMP_MS = 400;

/** ¿La página está tal y como la deja `goToPage`, o yendo hacia ahí? */
export function isPageFitted(api: ExcalidrawImperativeAPI, pageId: string): boolean {
  if (Date.now() - (lastJump.get(api) ?? 0) < JUMP_MS) return true;
  const insets = pageInsets.get(api);
  const page = api.getSceneElements().find((e) => e.id === pageId);
  if (!insets || !page) return false;
  const { width, height, zoom, scrollX, scrollY } = api.getAppState();
  if (isExcalidrawMobile(width, height)) {
    const fit = phoneFit({ width, height }, page, insets);
    return Math.abs(fit.zoom - zoom.value) < 0.005
      && Math.abs((page.x + scrollX) * zoom.value - fit.left) < 2 && Math.abs((page.y + scrollY) * zoom.value - fit.top) < 2;
  }
  if (!pageIsClear(api, pageId, insets)) return false;
  const fit = Math.min((width - insets.left - insets.right) / page.width, (height - insets.top - insets.bottom) / page.height) * INSET_COVERAGE;
  // Excalidraw encaja de 10 en 10 % hacia abajo.
  return Math.abs(Math.max(1, Math.floor(fit * 10)) / 10 - zoom.value) < 0.005;
}

/** ¿Se ve la página entera, sin nada que la tape a los lados? */
export function pageIsClear(api: ExcalidrawImperativeAPI, pageId: string, insets: PageInsets): boolean {
  const page = api.getSceneElements().find((e) => e.id === pageId);
  if (!page) return false;
  const { scrollX, scrollY, zoom, width, height } = api.getAppState();
  const left = (page.x + scrollX) * zoom.value;
  const top = (page.y + scrollY) * zoom.value;
  return left >= insets.left - 1 && left + page.width * zoom.value <= width - insets.right + 1
    && top >= insets.top - 1 && top + page.height * zoom.value <= height - insets.bottom + 1;
}

const pageChoosers = new WeakMap<object, (pageId: string) => void>();

/**
 * Quién deja elegida la página a la que se salta: el editor, que sabe cuál es la
 * activa. Sin esto, quien monta el lienzo llevaba la vista a otra página y borrar o
 * duplicar seguían yendo a la de antes. Devuelve cómo dejar de hacerlo.
 */
export function onPageJump(api: ExcalidrawImperativeAPI, choose: (pageId: string) => void): () => void {
  pageChoosers.set(api, choose);
  return () => {
    if (pageChoosers.get(api) === choose) pageChoosers.delete(api);
  };
}

/** El salto que espera a que el lienzo se vea (`goToPage`): cómo dejar de esperarlo. */
const waitingJump = new WeakMap<object, () => void>();

/**
 * Lleva la vista a una página y, si hay un editor montado, la deja elegida.
 *
 * Con el lienzo escondido (mide 0) no hay hueco donde encajarla: salía al 10 % y
 * en la esquina, y así se quedaba al enseñarlo. Se encaja en cuanto tiene tamaño,
 * salvo que entretanto algo haya llevado la vista a otro sitio.
 */
export function goToPage(
  api: ExcalidrawImperativeAPI,
  pageId: string,
  opts?: { coverage?: number },
): void {
  waitingJump.get(api)?.();
  const frame = api.getSceneElements().find((e) => e.id === pageId);
  if (!frame) return;
  if (frame.type === 'frame') pageChoosers.get(api)?.(pageId);
  const before = api.getAppState();
  if (before.width === 0 || before.height === 0) {
    const off = api.onChange(() => {
      const now = api.getAppState();
      if (now.width === 0 || now.height === 0) return;
      stop();
      if (now.scrollX === before.scrollX && now.scrollY === before.scrollY && now.zoom.value === before.zoom.value) goToPage(api, pageId, opts);
    });
    const stop = () => {
      off();
      waitingJump.delete(api);
    };
    waitingJump.set(api, stop);
    return;
  }
  lastJump.set(api, Date.now());
  api.scrollToContent(frame, {
    fitToViewport: true,
    ...pageViewport(api, frame, opts?.coverage),
    animate: true,
    duration: 300,
  });
}

/**
 * Seleccionar una capa y traerla a pantalla.
 *
 * Es el equivalente de `goToPage` para un elemento suelto: lo usa la capa de
 * revisión para saltar desde un comentario a la capa que señala. Devuelve
 * `false` si el id ya no está en la escena —el elemento se borró desde que se
 * escribió el comentario—, para que quien llama pueda no ofrecer el salto en
 * vez de dejar un control que no hace nada.
 *
 * Seleccionar es NAVEGAR, no editar: va con `capture: 'never'` para no dejar
 * entrada en el historial. Deshacer justo después debe deshacer el último
 * cambio real del usuario, no este salto de vista.
 */
export function focusLayer(
  api: ExcalidrawImperativeAPI,
  layerId: string,
  opts?: { coverage?: number },
): boolean {
  const elements = api.getSceneElements();
  const el = elements.find((e) => e.id === layerId && !e.isDeleted);
  if (!el) return false;
  // `commitElements` con los MISMOS elementos: no toca nada del contenido, solo
  // adjunta el appState por el embudo de escritura del paquete.
  commitElements(api, elements, 'never', { selectedElementIds: { [layerId]: true } });
  api.scrollToContent(el, {
    fitToViewport: true,
    ...(insetViewport(api, opts?.coverage ?? PAGE_VIEWPORT_COVERAGE)
      ?? { viewportZoomFactor: Math.min(1, Math.max(0.1, opts?.coverage ?? PAGE_VIEWPORT_COVERAGE)) }),
    animate: true,
    duration: 300,
  });
  return true;
}

/** Rename a page (its frame). */
export function renamePage(
  api: ExcalidrawImperativeAPI,
  pageId: string,
  name: string,
): void {
  const next = api
    .getSceneElements()
    .map((e) =>
      e.id === pageId && e.type === 'frame'
        ? patchElement(e, { name } as Partial<SceneElement>)
        : e,
    );
  commitElements(api, next);
}

/**
 * Delete a page and everything inside it, re-packing and renumbering the
 * survivors in the same (single) undo entry. Refuses to delete the last page.
 */
/**
 * Encuadra TODAS las páginas a la vez.
 *
 * El editor legacy apilaba las páginas en vertical y verlas todas era el estado
 * por defecto; aquí van en fila y `goToPage` encuadra solo una, así que sin esto
 * la única forma de ver el conjunto era alejar el zoom a mano. `scrollToContent`
 * sin elemento concreto ajusta a la escena entera.
 */
export function fitAllPages(api: ExcalidrawImperativeAPI, opts?: { coverage?: number }): void {
  const marcos = framesInArray(api.getSceneElements());
  if (!marcos.length) return;
  api.scrollToContent(marcos, {
    fitToViewport: true,
    ...(insetViewport(api, opts?.coverage)
      ?? { viewportZoomFactor: Math.min(1, Math.max(0.1, opts?.coverage ?? 0.9)) }),
    animate: true,
    duration: 300,
  });
}

/**
 * Borra una página y todo lo que contiene.
 *
 * Devuelve `false` sin tocar nada cuando es la última: un diseño sin ninguna
 * página no es representable (ni se exporta, ni tiene miniatura, ni sabe a qué
 * tamaño volver). Quien llama DEBE decir por qué no ha pasado nada — que el
 * botón se quedara mudo era la razón de que pareciera roto.
 */
export function deletePage(api: ExcalidrawImperativeAPI, pageId: string): boolean {
  const elements = api.getSceneElements();
  if (framesInArray(elements).length <= 1) return false;
  let remaining: readonly SceneElement[] = elements.filter(
    (e) => e.id !== pageId && e.frameId !== pageId,
  );
  const order = framesInArray(remaining).map((f) => f.id);
  remaining = packPagesInArray(remaining, order);
  remaining = renumberPagesInArray(remaining, order);
  commitElements(api, remaining);
  return true;
}

/**
 * PURA: borra una selección que incluye páginas, como «Eliminar página» con
 * cada una. Devuelve `null` si en la selección no hay ninguna página: entonces
 * el borrado es cosa de Excalidraw.
 *
 * El borrado de Excalidraw trata un marco como un simple contenedor: borra el
 * marco y DEJA lo que lleva dentro, suelto y seleccionado. En Studio una página
 * es su marco más un papel bloqueado, así que seleccionar con el recuadro desde
 * fuera y pulsar Supr dejaba los papeles como hojas blancas que no se pueden
 * coger, las formas apuntando a una página que ya no existe (fuera de Capas y
 * de toda exportación) y la tira de páginas vacía. Un segundo Supr dejaba el
 * diseño SIN páginas, que es justo lo que `deletePage` no permite.
 *
 * Aquí cada página seleccionada se va con todo lo suyo (papel incluido), lo
 * demás que estuviera seleccionado también se borra, y lo que queda se
 * reempaqueta y renumera como al borrar una página. Si se seleccionan TODAS, se
 * van todas, la primera también: decidido así el 18-12 (dejarla vacía, o en
 * blanco, parecía que no se había borrado). Para seguir se añade una con
 * «Añadir»; es el único camino que deja un diseño sin páginas, a diferencia de
 * `deletePage`, que se niega con la última.
 */
export function deleteSelectionWithPagesInArray(
  elements: readonly SceneElement[],
  selectedIds: Readonly<Record<string, unknown>>,
): readonly SceneElement[] | null {
  const live = elements.filter((e) => !e.isDeleted);
  const pages = framesInArray(live);
  const doomed = pages.filter((f) => selectedIds[f.id]);
  if (doomed.length === 0) return null;
  const pageIds = new Set(doomed.map((f) => f.id));

  const gone = new Set<string>();
  for (const e of live) {
    if (pageIds.has(e.id) || (e.frameId && pageIds.has(e.frameId))) gone.add(e.id);
    // Lo demás seleccionado (en otra página o suelto), menos el papel de una página que se queda.
    else if (selectedIds[e.id] && !isPageBackground(e)) gone.add(e.id);
  }
  // El texto que va dentro de una forma se va con ella.
  for (const e of live) {
    const container = (e as { containerId?: string | null }).containerId;
    if (container && gone.has(container)) gone.add(e.id);
  }

  let remaining: readonly SceneElement[] = live.filter((e) => !gone.has(e.id));
  const order = framesInArray(remaining).map((f) => f.id);
  remaining = packPagesInArray(remaining, order);
  remaining = renumberPagesInArray(remaining, order);
  return remaining;
}

/**
 * Supr con páginas en la selección: borra con `deleteSelectionWithPagesInArray`
 * en UN paso de deshacer y deja la selección vacía. Devuelve `false` sin tocar
 * nada si no hay páginas seleccionadas (que borre Excalidraw).
 */
export function deleteSelectedPages(api: ExcalidrawImperativeAPI): boolean {
  const selected = (api.getAppState() as { selectedElementIds?: Record<string, unknown> }).selectedElementIds ?? {};
  const next = deleteSelectionWithPagesInArray(api.getSceneElements(), selected);
  if (!next) return false;
  commitElements(api, next, 'undoable', {
    selectedElementIds: {},
    selectedGroupIds: {},
    editingGroupId: null,
    contextMenu: null,
  });
  return true;
}

/**
 * Deja la escena en su forma canónica: adopta los marcos que hayan entrado por
 * fuera, reempaqueta la fila (x, y y marca de orden) y renumera. Un solo commit,
 * y NINGUNO cuando ya estaba bien —de ahí que las tres primitivas devuelvan la
 * misma referencia si no tocan nada—, que es lo que permite llamarla desde cada
 * cambio de escena sin llenar el historial de entradas vacías.
 *
 * `capture` por defecto es undoable; las migraciones de carga y la normalización
 * continua pasan 'never'. `names` solo cuenta para los marcos que se adoptan.
 */
export function relayoutPages(
  api: ExcalidrawImperativeAPI,
  capture: CaptureMode = 'undoable',
  names?: PageNames,
): void {
  const elements = api.getSceneElements();
  let next = adoptStrayFramesInArray(elements, names);
  next = packPagesInArray(next);
  next = renumberPagesInArray(next, framesInArray(next).map((f) => f.id));
  if (next === elements) return;
  commitElements(api, next, capture);
}

/** Whether a page (its frame) is locked. */
export function isPageLocked(api: ExcalidrawImperativeAPI, pageId: string): boolean {
  const frame = getFrames(api).find((f) => f.id === pageId);
  return Boolean(frame?.locked);
}

/** Lo que ya estaba bloqueado por su cuenta al bloquear su página. */
const OWN_LOCK = 'c2locked';

/**
 * Lock or unlock a page — the canvas2 analogue of the clone's lockPage: the
 * frame AND every member element get the flag, so nothing on the page can be
 * moved/edited until unlocked.
 *
 * Al desbloquear, cada cosa vuelve a como estaba: sigue fijo lo que ya lo era
 * (`OWN_LOCK`), y el papel lo es siempre.
 */
export function setPageLocked(
  api: ExcalidrawImperativeAPI,
  pageId: string,
  locked: boolean,
): void {
  if (isPageLocked(api, pageId) === locked) return;
  const next = api.getSceneElements().map((e) => {
    if ((e.id !== pageId && e.frameId !== pageId) || isPageBackground(e)) return e;
    const mark = Boolean(e.customData?.[OWN_LOCK]);
    // Lo que se ha soltado en Capas mientras tanto se queda suelto.
    const own = e.locked && (locked || mark);
    const keep = locked && own;
    return patchElement(e, {
      locked: locked || own,
      ...(mark === keep ? {} : { customData: { ...e.customData, [OWN_LOCK]: keep || undefined } }),
    });
  });
  commitElements(api, next);
}

/**
 * Move a page one slot left (-1) or right (+1) in the strip — one undo entry.
 */
/**
 * Lleva una página a una posición concreta (arrastrar y soltar en la tira).
 *
 * `movePage` solo intercambia con la vecina, que sirve para los botones ◀ ▶
 * pero no para soltar una página cinco puestos más allá. Se apoya en las mismas
 * dos primitivas —reempaquetar y renumerar— así que el resultado es idéntico al
 * de mover de una en una, sin duplicar la lógica de layout.
 */
export function movePageTo(
  api: ExcalidrawImperativeAPI,
  pageId: string,
  targetIndex: number,
): void {
  const elements = api.getSceneElements();
  const frames = framesInArray(elements);
  const from = frames.findIndex((f) => f.id === pageId);
  if (from < 0) return;

  const to = Math.max(0, Math.min(frames.length - 1, Math.trunc(targetIndex)));
  if (to === from) return;

  const order = frames.map((f) => f.id);
  order.splice(to, 0, ...order.splice(from, 1));

  let next = packPagesInArray(elements, order);
  next = renumberPagesInArray(next, order);
  commitElements(api, next);
}

export function movePage(
  api: ExcalidrawImperativeAPI,
  pageId: string,
  direction: -1 | 1,
): void {
  const elements = api.getSceneElements();
  const frames = framesInArray(elements);
  const idx = frames.findIndex((f) => f.id === pageId);
  if (idx < 0 || !frames[idx + direction]) return;

  const order = frames.map((f) => f.id);
  [order[idx], order[idx + direction]] = [order[idx + direction], order[idx]];

  let next = packPagesInArray(elements, order);
  next = renumberPagesInArray(next, order);
  commitElements(api, next);
}

/**
 * Change a page's size — the canvas2 analogue of the Canva clone's resize.
 *
 * With `scaleContent` (default), members keep their RELATIVE layout: each
 * element's center is remapped proportionally into the new bounds and its size
 * (and font size) scales uniformly by min(sx, sy) — proportional reflow without
 * distorting images or text. With `scaleContent: false` content stays anchored
 * to the page's top-left corner (overflow just clips at the frame edge).
 * Pages to the right are re-packed in the SAME single undo entry.
 */
export function resizePage(
  api: ExcalidrawImperativeAPI,
  pageId: string,
  size: PageSize,
  opts: { scaleContent?: boolean } = {},
): void {
  resizePages(api, [pageId], size, opts);
}

/**
 * Cambia el tamaño de VARIAS páginas en UNA entrada de deshacer: el tamaño de
 * una presentación es de todas sus diapositivas (Archivo › Tamaño), y deshacer
 * el cambio no puede pedir un Ctrl+Z por diapositiva.
 */
export function resizePages(
  api: ExcalidrawImperativeAPI,
  pageIds: readonly string[],
  size: PageSize,
  opts: { scaleContent?: boolean } = {},
): void {
  const before = api.getSceneElements();
  let next: readonly SceneElement[] = before;
  for (const id of pageIds) next = resizePageInArray(next, id, size, opts);
  if (next === before) return;
  commitElements(api, packPagesInArray(next));
}

/**
 * Copia del array con la página `pageId` a `size`. Puro; devuelve el MISMO
 * array si no hay nada que hacer (página que no existe o tamaño imposible).
 */
export function resizePageInArray(
  elements: readonly SceneElement[],
  pageId: string,
  size: PageSize,
  opts: { scaleContent?: boolean } = {},
): readonly SceneElement[] {
  const scaleContent = opts.scaleContent ?? true;
  const frame = elements.find(
    (e): e is FrameElement => e.id === pageId && e.type === 'frame',
  );
  if (!frame) return elements;
  // Un 0 o un NaN aquí NO se recorta como en `addPage`: pedir un tamaño
  // imposible es un error de quien llama, y encoger la página a 16 px sería
  // menos recuperable que no hacer nada.
  if (!Number.isFinite(size.width) || !Number.isFinite(size.height)) return elements;
  if (size.width <= 0 || size.height <= 0) return elements;

  const sx = size.width / frame.width;
  const sy = size.height / frame.height;
  const k = Math.min(sx, sy);

  return elements.map((e) => {
    if (e.id === pageId && e.type === 'frame') {
      return patchElement(e, { width: size.width, height: size.height });
    }
    if (e.frameId !== pageId) return e;
    // The paper sheet always stretches to the exact new bounds (a uniform
    // scale would leave uncovered strips when the aspect ratio changes).
    if (isPageBackground(e)) {
      return patchElement(e, {
        x: frame.x,
        y: frame.y,
        width: size.width,
        height: size.height,
      });
    }
    if (!scaleContent) return e;

    // Una flecha se estira con el hueco entre las formas que une; lo demás no se deforma.
    const [kx, ky] = e.type === 'arrow' ? [sx, sy] : [k, k];
    const [x1, y1, x2, y2] = elementsBounds([e]);
    const [cx, cy] = [(x1 + x2) / 2, (y1 + y2) / 2];
    return patchElement(e, {
      ...scaled(e, kx, ky),
      x: frame.x + (cx - frame.x) * sx + (e.x - cx) * kx,
      y: frame.y + (cy - frame.y) * sy + (e.y - cy) * ky,
    });
  });
}

/**
 * Duplicate a page and its contents, inserting the copy right AFTER the
 * source (pages to the right shift over) — one undo entry.
 *
 * Clones the frame + its member elements with fresh ids, remapping intra-page
 * references (frameId, container/binding ids, groupIds). Cross-page bindings
 * are an accepted v1 limitation.
 *
 * `names` da el nombre de la copia (ver `pageNames.ts`).
 */
export function duplicatePage(
  api: ExcalidrawImperativeAPI,
  pageId: string,
  names?: PageNames,
): string | null {
  const elements = api.getSceneElements();
  const source = elements.find(
    (e): e is FrameElement => e.id === pageId && e.type === 'frame',
  );
  if (!source) return null;

  const members = elements.filter((e) => e.frameId === pageId);
  // La mecánica de clonado (ids frescos, remapeo de referencias internas) es
  // compartida con la instanciación de componentes — vive en components.ts.
  // Miembros primero y el marco al final, como manda `pageElementsInOrder`: el
  // clon tiene que nacer con la misma forma que una página nueva o la copia
  // heredaría el fallo del issue #103 que el original ya no tiene.
  const { clones, idMap } = cloneSceneElements(
    [...pageElementsInOrder([source], members)],
    { dx: source.width + PAGE_GAP },
  );

  // Sin el marco clonado no hay página que insertar: seguir metía un `undefined`
  // en el orden y el reempaquetado se degradaba en silencio.
  const cloneId = idMap.get(pageId);
  if (!cloneId) return null;
  const { copyName, untitled } = resolvePageNames(names);
  for (const clone of clones) {
    if (clone.id === cloneId) {
      (clone as Record<string, unknown>).name = copyName(source.name ?? untitled);
    }
  }
  const order = framesInArray(elements).map((f) => f.id);
  order.splice(order.indexOf(pageId) + 1, 0, cloneId);

  let combined: readonly SceneElement[] = [...elements, ...clones];
  combined = packPagesInArray(combined, order);
  combined = renumberPagesInArray(combined, order);
  commitElements(api, combined);
  return cloneId;
}
