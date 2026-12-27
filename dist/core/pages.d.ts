import { type ExcalidrawImperativeAPI, type SceneElement, type SceneElements } from './excal';
import { type CaptureMode } from './mutate';
import { type PageNames } from './pageNames';
import { framesInDocumentOrder } from './pageModel';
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
export declare const DEFAULT_PAGE_SIZE: PageSize;
/** Named artboard sizes offered by the size menu (social-first, like Canva). */
export interface PageSizePreset extends PageSize {
    key: string;
    label: string;
}
export declare const PAGE_SIZE_PRESETS: PageSizePreset[];
export { framesInDocumentOrder };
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
export declare function packPagesInArray(elements: readonly SceneElement[], orderedFrameIds?: string[]): readonly SceneElement[];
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
export declare function adoptStrayFramesInArray(elements: readonly SceneElement[], names?: PageNames): readonly SceneElement[];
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
export declare function renumberPagesInArray(elements: readonly SceneElement[], orderedFrameIds: string[]): readonly SceneElement[];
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
export declare function pageElementsInOrder(frame: readonly SceneElement[], members: readonly SceneElement[]): readonly SceneElement[];
/**
 * Build a blank scene containing a single page frame. Feed the result to
 * `Canvas2Editor`'s `initialScene`.
 *
 * El nombre de esa página se guarda con el diseño: un host que no trabaje en
 * español pasa los suyos en `names` (sus `labels.pages` valen tal cual).
 */
export declare function createBlankScene(pageSize?: PageSize, names?: PageNames): {
    elements: SceneElements;
};
/**
 * Snapshot of the current pages, ordered left → right.
 *
 * Una página sin nombre sale con el de serie de su posición; quien vaya a
 * enseñar ese nombre pasa los del host en `names`.
 */
export declare function listPages(api: ExcalidrawImperativeAPI, names?: PageNames): PageInfo[];
/** Current size of one page (frame), or null if it doesn't exist. */
export declare function getPageSize(api: ExcalidrawImperativeAPI, pageId: string): PageSize | null;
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
export declare function addPage(api: ExcalidrawImperativeAPI, pageSize?: PageSize, opts?: {
    afterPageId?: string;
    beforePageId?: string;
    capture?: CaptureMode;
    names?: PageNames;
}): string;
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
export declare function pageInView(elements: readonly {
    id: string;
    type: string;
    x: number;
    y: number;
    width: number;
    height: number;
    isDeleted?: boolean;
}[], bounds: readonly [number, number, number, number], currentId: string | null | undefined): string | null;
/** Lo que tapa el cromo por cada lado del lienzo, en px de pantalla (con su aire). */
export interface PageInsets {
    top: number;
    right: number;
    bottom: number;
    left: number;
}
/**
 * Dice qué parte del lienzo tapan los paneles y las barras de la vista. Desde
 * ahí, saltar a una página, a una capa o verlas todas encuadra en lo que queda
 * libre y no detrás de un panel. Sin márgenes (`null`), se centra en el lienzo.
 */
export declare function setPageInsets(api: ExcalidrawImperativeAPI, insets: PageInsets | null): void;
export declare const getPageInsets: (api: ExcalidrawImperativeAPI) => PageInsets | null;
/** ¿La página está tal y como la deja `goToPage`, o yendo hacia ahí? */
export declare function isPageFitted(api: ExcalidrawImperativeAPI, pageId: string): boolean;
/** ¿Se ve la página entera, sin nada que la tape a los lados? */
export declare function pageIsClear(api: ExcalidrawImperativeAPI, pageId: string, insets: PageInsets): boolean;
/**
 * Quién deja elegida la página a la que se salta: el editor, que sabe cuál es la
 * activa. Sin esto, quien monta el lienzo llevaba la vista a otra página y borrar o
 * duplicar seguían yendo a la de antes. Devuelve cómo dejar de hacerlo.
 */
export declare function onPageJump(api: ExcalidrawImperativeAPI, choose: (pageId: string) => void): () => void;
/**
 * Lleva la vista a una página y, si hay un editor montado, la deja elegida.
 *
 * Con el lienzo escondido (mide 0) no hay hueco donde encajarla: salía al 10 % y
 * en la esquina, y así se quedaba al enseñarlo. Se encaja en cuanto tiene tamaño,
 * salvo que entretanto algo haya llevado la vista a otro sitio.
 */
export declare function goToPage(api: ExcalidrawImperativeAPI, pageId: string, opts?: {
    coverage?: number;
}): void;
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
export declare function focusLayer(api: ExcalidrawImperativeAPI, layerId: string, opts?: {
    coverage?: number;
}): boolean;
/** Rename a page (its frame). */
export declare function renamePage(api: ExcalidrawImperativeAPI, pageId: string, name: string): void;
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
export declare function fitAllPages(api: ExcalidrawImperativeAPI, opts?: {
    coverage?: number;
}): void;
/**
 * Borra una página y todo lo que contiene.
 *
 * Devuelve `false` sin tocar nada cuando es la última: un diseño sin ninguna
 * página no es representable (ni se exporta, ni tiene miniatura, ni sabe a qué
 * tamaño volver). Quien llama DEBE decir por qué no ha pasado nada — que el
 * botón se quedara mudo era la razón de que pareciera roto.
 */
export declare function deletePage(api: ExcalidrawImperativeAPI, pageId: string): boolean;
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
export declare function deleteSelectionWithPagesInArray(elements: readonly SceneElement[], selectedIds: Readonly<Record<string, unknown>>): readonly SceneElement[] | null;
/**
 * Supr con páginas en la selección: borra con `deleteSelectionWithPagesInArray`
 * en UN paso de deshacer y deja la selección vacía. Devuelve `false` sin tocar
 * nada si no hay páginas seleccionadas (que borre Excalidraw).
 */
export declare function deleteSelectedPages(api: ExcalidrawImperativeAPI): boolean;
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
export declare function relayoutPages(api: ExcalidrawImperativeAPI, capture?: CaptureMode, names?: PageNames): void;
/** Whether a page (its frame) is locked. */
export declare function isPageLocked(api: ExcalidrawImperativeAPI, pageId: string): boolean;
/**
 * Lock or unlock a page — the canvas2 analogue of the clone's lockPage: the
 * frame AND every member element get the flag, so nothing on the page can be
 * moved/edited until unlocked.
 *
 * Al desbloquear, cada cosa vuelve a como estaba: sigue fijo lo que ya lo era
 * (`OWN_LOCK`), y el papel lo es siempre.
 */
export declare function setPageLocked(api: ExcalidrawImperativeAPI, pageId: string, locked: boolean): void;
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
export declare function movePageTo(api: ExcalidrawImperativeAPI, pageId: string, targetIndex: number): void;
export declare function movePage(api: ExcalidrawImperativeAPI, pageId: string, direction: -1 | 1): void;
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
export declare function resizePage(api: ExcalidrawImperativeAPI, pageId: string, size: PageSize, opts?: {
    scaleContent?: boolean;
}): void;
/**
 * Cambia el tamaño de VARIAS páginas en UNA entrada de deshacer: el tamaño de
 * una presentación es de todas sus diapositivas (Archivo › Tamaño), y deshacer
 * el cambio no puede pedir un Ctrl+Z por diapositiva.
 */
export declare function resizePages(api: ExcalidrawImperativeAPI, pageIds: readonly string[], size: PageSize, opts?: {
    scaleContent?: boolean;
}): void;
/**
 * Copia del array con la página `pageId` a `size`. Puro; devuelve el MISMO
 * array si no hay nada que hacer (página que no existe o tamaño imposible).
 */
export declare function resizePageInArray(elements: readonly SceneElement[], pageId: string, size: PageSize, opts?: {
    scaleContent?: boolean;
}): readonly SceneElement[];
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
export declare function duplicatePage(api: ExcalidrawImperativeAPI, pageId: string, names?: PageNames): string | null;
//# sourceMappingURL=pages.d.ts.map