import {
  convertToExcalidrawElements,
  type ExcalidrawImperativeAPI,
  type FrameElement,
  type SceneElement,
} from './excal';
import { commitElements, patchElement, type CaptureMode } from './mutate';
import { reorderMembersInArray } from './zorder';
import { BG_MARKER, isPageBackground } from './pageModel';

/**
 * Per-page background color — Canva-clone parity. Excalidraw frames have no
 * fill of their own, so the background is a locked, full-bleed rectangle sent
 * to the back of the page. It is tagged through the PUBLIC `customData` field
 * (round-tripped verbatim by Excalidraw), so re-applying a color PATCHES the
 * existing background in place (stable element id) instead of rebuilding it.
 */

// El marcador y su lectura, en pageModel.ts (puro: también los conversores).
export { isPageBackground };

/**
 * La mesa: lo que se ve alrededor de las páginas. En claro, el papel cálido del
 * escenario del Studio; en oscuro, el gris cálido de las islas del cromo oscuro.
 * La escena con páginas se pinta siempre en claro (ver `sceneTheme` en
 * Canvas2), así que sin esto la mesa salía crema con todo el cromo en oscuro.
 * Es un color de la VISTA: lo guardado y lo exportado llevan siempre la clara
 * (`mesaGuardada`), para que cambiar el tema no toque el diseño.
 */
export const MESA = { light: '#efece6', dark: '#1c1a17' } as const;

/** La mesa de ese tema. */
export function mesaDelTema(theme: 'light' | 'dark' | undefined): string {
  return theme === 'dark' ? MESA.dark : MESA.light;
}

/** El fondo tal como se guarda o se exporta: la mesa oscura vuelve a la clara. */
export function mesaGuardada<T extends string | undefined>(color: T): T | typeof MESA.light {
  return color === MESA.dark ? MESA.light : color;
}

/**
 * Build the background "paper" element for a page: a locked, full-bleed,
 * SHARP-CORNERED rectangle (roughness 0, no roundness) with a hairline border.
 * Pages read as straight-edged sheets — Excalidraw's own frame outline (which
 * is drawn with rounded corners and no public radius knob) is disabled by the
 * editor (`frameRendering.outline: false`), so this rect IS the page's visual.
 */
export function buildPageBackground(
  pageId: string,
  bounds: { x: number; y: number; width: number; height: number },
  color: string,
): SceneElement[] {
  const skeleton = [
    {
      type: 'rectangle',
      x: bounds.x,
      y: bounds.y,
      width: bounds.width,
      height: bounds.height,
      backgroundColor: color,
      fillStyle: 'solid',
      strokeColor: '#d4d4d8',
      strokeWidth: 1,
      roughness: 0,
      roundness: null,
    },
  ] as Parameters<typeof convertToExcalidrawElements>[0];

  return convertToExcalidrawElements(skeleton, { regenerateIds: false }).map((el) => ({
    ...el,
    frameId: pageId,
    locked: true,
    customData: { c2: BG_MARKER },
  })) as SceneElement[];
}

/**
 * Holgura, en px de escena, dentro de la cual papel y marco «coinciden». Es la
 * misma con la que `packPagesInArray` decide si una página se ha movido: por
 * debajo de eso es ruido de coma flotante, no un papel descolocado.
 */
const PAPER_TOLERANCE = 0.01;

/** ¿Ocupan los dos elementos el mismo rectángulo? */
function sameBounds(a: SceneElement, b: SceneElement): boolean {
  // Escrito en positivo a propósito: con un `NaN` en el papel ninguna
  // comparación se cumple, así que cuenta como descolocado y se repone.
  return (
    Math.abs(a.x - b.x) <= PAPER_TOLERANCE &&
    Math.abs(a.y - b.y) <= PAPER_TOLERANCE &&
    Math.abs(a.width - b.width) <= PAPER_TOLERANCE &&
    Math.abs(a.height - b.height) <= PAPER_TOLERANCE
  );
}

/**
 * PURA: devuelve cada papel a los límites exactos de su marco.
 *
 * El papel ES la página a la vista —el marco no pinta nada, ver
 * `buildPageBackground`— y el marco es lo que recorta y lo que se exporta, así
 * que los dos tienen que ocupar el mismo rectángulo. Todo lo que crea o cambia
 * una página lo cumple: el papel nace con los límites del marco, `resizePage`
 * lo estira a los nuevos y mover una página se lleva a sus miembros con ella.
 * Pero nadie lo REPONÍA: hasta el 11/10 `addPage` y la paginación dejaban el
 * papel 10 px por debajo de su marco (el margen que Excalidraw pone a un marco
 * sin hijos), y un diseño guardado así se quedaba así para siempre. Lo mismo un
 * marco estirado a mano en el lienzo, que Excalidraw redimensiona sin tocar a
 * sus miembros.
 *
 * Y fijo: desbloquear una página soltaba también el suyo, y se quedaba suelto.
 *
 * Solo toca papeles, y solo los que tienen marco: uno suelto, o de un marco que
 * ya no existe, se queda como está, y a una página sin papel no se le inventa
 * aquí (eso es cosa de `ensurePagePapers`).
 *
 * Devuelve la MISMA referencia cuando no hay nada que mover —como
 * `packPagesInArray`—, que es lo que permite llamarla en cada pasada del
 * normalizador sin escribir en la escena.
 */
export function fitPagePapersInArray(
  elements: readonly SceneElement[],
): readonly SceneElement[] {
  const frames = new Map<string, SceneElement>();
  for (const e of elements) {
    if (e.type === 'frame' && !e.isDeleted) frames.set(e.id, e);
  }
  if (frames.size === 0) return elements;

  let next: SceneElement[] | null = null;
  for (let i = 0; i < elements.length; i += 1) {
    const e = elements[i];
    if (!e.frameId || e.isDeleted || !isPageBackground(e)) continue;
    const frame = frames.get(e.frameId);
    if (!frame || (e.locked && sameBounds(e, frame))) continue;
    // Un marco con medidas rotas no es referencia de nada: copiarlas al papel
    // extendería el daño en vez de arreglarlo.
    if (![frame.x, frame.y, frame.width, frame.height].every(Number.isFinite)) continue;
    if (!next) next = elements.slice();
    next[i] = patchElement(e, {
      x: frame.x,
      y: frame.y,
      width: frame.width,
      height: frame.height,
      locked: true,
    });
  }
  return next ?? elements;
}

/**
 * ¿Hay alguna página cuyo papel no es su miembro más bajo? Es la comprobación
 * barata que el lienzo hace en cada `onChange` para no esperar al normalizador
 * con retardo: al soltar un elemento en otra página, Excalidraw le cambia el
 * `frameId` pero no su sitio en el orden, y si estaba por debajo del papel de
 * la nueva página se queda tapado por él hasta que alguien lo hunde.
 */
export function hasRaisedPaper(elements: readonly SceneElement[]): boolean {
  const firstOf = new Map<string, SceneElement>();
  for (const e of elements) {
    if (e.isDeleted || !e.frameId || firstOf.has(e.frameId)) continue;
    firstOf.set(e.frameId, e);
  }
  for (const [frameId, first] of firstOf) {
    if (isPageBackground(first)) continue;
    if (elements.some((e) => !e.isDeleted && e.frameId === frameId && isPageBackground(e))) return true;
  }
  return false;
}

/**
 * Baja el papel de `frameId` hasta justo antes del primero de sus miembros, sin
 * mover a nadie más: el orden de lo demás —y por tanto el índice de lo que se
 * acaba de soltar en la página— queda tal cual. Si hay más de un papel, baja
 * el primero.
 */
export function lowerPaperInArray(
  elements: readonly SceneElement[],
  frameId: string,
): readonly SceneElement[] {
  const first = elements.findIndex((e) => !e.isDeleted && e.frameId === frameId);
  const at = elements.findIndex((e) => !e.isDeleted && e.frameId === frameId && isPageBackground(e));
  if (first < 0 || at <= first) return elements;
  const paper = elements[at];
  const rest = elements.filter((_, i) => i !== at);
  return [...rest.slice(0, first), paper, ...rest.slice(first)];
}

const isWhite = (paper: SceneElement) => paper.backgroundColor.toLowerCase() === '#ffffff';

/**
 * Garantiza el suelo de cada página: que TENGA papel, que el papel esté ABAJO y
 * que ocupe su marco.
 *
 * Nació como migración de una sola pasada para escenas anteriores al papel, y
 * por eso volvía al primer `return` en cuanto todas las páginas tenían uno. El
 * efecto era que el papel se colocaba bien el día que se creaba y nunca más se
 * revisaba: bastaba que algo lo levantara UNA vez (un deshacer, un reordenado
 * con la lista incompleta) para que la página se quedara tapada por su propio
 * fondo para siempre, porque nadie volvía a bajarlo.
 *
 * Ahora corre en cada pasada del normalizador y hace las cuatro cosas —crear el
 * que falte, quitar el que sobre, hundir el que se haya levantado y devolver a su
 * marco el que esté descolocado (ver `fitPagePapersInArray`)— en un SOLO commit invisible al
 * historial (`capture: 'never'`): es la forma canónica de la escena, no una
 * edición del usuario, y el primer Ctrl+Z tras abrir no debe borrar un papel.
 * Si no hay nada que corregir no commitea nada, que es lo que la hace apta para
 * un `onChange`.
 */
export function ensurePagePapers(
  api: ExcalidrawImperativeAPI,
  capture: CaptureMode = 'never',
): void {
  const all = api.getSceneElements();
  const frames = all.filter((e): e is FrameElement => e.type === 'frame');

  // El papel de cada página, y fuera los que sobran: los que nacen aquí no están
  // en el historial, así que deshacer un marco dibujado dejaba el suyo de hoja en
  // blanco sin página, y deshacer un «Quitar fondo», dos en la misma. Se queda el
  // que lleva color.
  const papers = new Map<string, SceneElement | null>(frames.map((f) => [f.id, null]));
  for (const e of all) {
    if (!isPageBackground(e) || !e.frameId || !papers.has(e.frameId)) continue;
    const other = papers.get(e.frameId);
    if (!other || (isWhite(other) && !isWhite(e))) papers.set(e.frameId, e);
  }
  // Al abrir, Excalidraw suelta (`frameId: null`) lo de un marco que ya no está:
  // de esos se va la hoja en blanco, y una de color se queda.
  const elements = all.filter((e) => !isPageBackground(e)
    || (e.frameId ? papers.get(e.frameId) === e : !(e.locked && isWhite(e))));
  const missing = frames.filter((f) => !papers.get(f.id));

  // Páginas cuyo papel ya no es su miembro más bajo: el fallo silencioso que
  // esta función dejaba pasar cuando solo miraba si el papel EXISTÍA.
  const sunk = frames.filter((f) => {
    const members = elements.filter((e) => e.frameId === f.id);
    return members.length > 1 && !isPageBackground(members[0]);
  });

  // Papeles que no están donde su marco. Va antes de crear los que faltan: esos
  // nacen ya con los límites del suyo.
  const fitted = fitPagePapersInArray(elements);

  /**
   * Páginas guardadas con la convención VIEJA: el marco delante de sus
   * miembros. Excalidraw inserta lo que lleva `frameId` en el hueco del marco
   * (`Scene.insertElement`), así que en esas escenas un texto pegado —o creado
   * con la T— caía DELANTE del papel opaco y nacía invisible (issue #103).
   *
   * Los 1.271 diseños ya guardados tienen esa forma, y el arreglo de
   * `pageElementsInOrder` solo cubre las páginas nuevas. Aquí se migran al
   * abrirlas: mover el marco detrás de los suyos no cambia nada de lo que se
   * ve —el marco no pinta— pero devuelve su sentido al hueco de inserción.
   */
  const frameBeforeMembers = frames.filter((f) => {
    const frameAt = elements.indexOf(f);
    if (frameAt < 0) return false;
    return elements.some((e, i) => e.frameId === f.id && i > frameAt);
  });

  if (
    missing.length === 0 &&
    sunk.length === 0 &&
    frameBeforeMembers.length === 0 &&
    fitted.length === all.length &&
    fitted === elements
  ) {
    return;
  }

  let combined: readonly SceneElement[] = [...fitted];
  // El papel nace ya en su sitio: debajo del primero de los suyos o, si la
  // página está vacía, justo antes de su marco. Puesto al final hacía falta otra
  // pasada para ordenarlo, y esa llegaba tarde: ver un diseño contaba como
  // cambiarlo, y quien guarda solo lo reescribía (polimake/desktop#819).
  // Si se quitó uno suyo en blanco, vuelve ese: el historial puede llevar un
  // color para él, y rehacerlo con otro papel lo perdía.
  const known = api.getSceneElementsIncludingDeleted?.() ?? all;
  for (const frame of missing) {
    const old = known.find((e) => e.isDeleted && e.frameId === frame.id && isPageBackground(e) && isWhite(e));
    const { x, y, width, height } = frame;
    const paper = old
      ? [patchElement(old, { isDeleted: false, x, y, width, height })]
      : buildPageBackground(frame.id, frame, '#ffffff');
    const first = combined.findIndex((e) => e.frameId === frame.id);
    const at = first < 0 ? combined.findIndex((e) => e.id === frame.id) : first;
    combined = [...combined.slice(0, at), ...paper, ...combined.slice(at)];
  }
  // Recolocar cada marco tras sus miembros, sin tocar el orden relativo de
  // nadie más: se saca el marco de su hueco y se reinserta justo después del
  // último de los suyos.
  for (const frame of frameBeforeMembers) {
    const rest = combined.filter((e) => e.id !== frame.id);
    let lastMember = -1;
    rest.forEach((e, i) => {
      if (e.frameId === frame.id) lastMember = i;
    });
    const self = combined.find((e) => e.id === frame.id);
    if (!self || lastMember < 0) continue;
    combined = [...rest.slice(0, lastMember + 1), self, ...rest.slice(lastMember + 1)];
  }
  // Un papel levantado BAJA hasta justo antes del primero de los suyos, y nadie
  // más se mueve. Antes se reordenaba la página entera (`reorderMembersInArray`
  // mete el papel en el hueco más bajo y corre a los demás), y lo que se acababa
  // de soltar en la página saltaba al hueco del papel: ese cambio de orden no
  // entra en el historial (`capture: 'never'`), así que un Ctrl+Z del gesto lo
  // devolvía a su página pero encima de todo lo de ella, y no donde estaba.
  for (const frame of sunk) combined = lowerPaperInArray(combined, frame.id);
  // Borrados, y no fuera de la lista, para poder recuperarlos (ver arriba).
  const kept = new Set(elements);
  const gone = all.filter((e) => !kept.has(e)).map((e) => patchElement(e, { isDeleted: true }));
  commitElements(api, [...combined, ...gone], capture);
}

/** Current background color of a page, or null if it has none. */
export function getPageBackground(
  api: ExcalidrawImperativeAPI,
  pageId: string,
): string | null {
  const bg = api
    .getSceneElements()
    .find((e) => e.frameId === pageId && isPageBackground(e));
  return bg ? ((bg as { backgroundColor?: string }).backgroundColor ?? null) : null;
}

/**
 * Set (or replace) a page's background color. Pass `null` to remove it.
 * Re-coloring PATCHES the existing paper in place — same element id, one
 * history-visible change. The color-input drag previews with `capture: 'never'`
 * and the final pick commits 'undoable' (see `DesignPanel`).
 * Returns the background element id, or null when removing.
 */
export function setPageBackgroundColor(
  api: ExcalidrawImperativeAPI,
  pageId: string,
  color: string | null,
  opts: { capture?: CaptureMode } = {},
): string | null {
  const capture = opts.capture ?? 'undoable';
  const elements = api.getSceneElements();
  const frame = elements.find(
    (e): e is FrameElement => e.id === pageId && e.type === 'frame',
  );
  if (!frame) return null;

  const existing = elements.find((e) => e.frameId === pageId && isPageBackground(e));

  if (!color) {
    if (!existing) return null;
    commitElements(api, elements.filter((e) => e !== existing), capture);
    return null;
  }

  if (existing) {
    if ((existing as { backgroundColor?: string }).backgroundColor === color) {
      return existing.id;
    }
    const next = elements.map((e) =>
      e === existing
        ? patchElement(e, { backgroundColor: color } as Partial<SceneElement>)
        : e,
    );
    commitElements(api, next, capture);
    return existing.id;
  }

  const created = buildPageBackground(pageId, frame, color);
  const id = created[0]?.id ?? null;
  const appended: readonly SceneElement[] = [...elements, ...created];
  const reordered = id
    ? reorderMembersInArray(appended, pageId, [id])
    : appended;
  commitElements(api, reordered, capture);
  return id;
}
