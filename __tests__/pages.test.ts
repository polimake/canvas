import { describe, it, expect, vi } from 'vitest';
import { excalMock, fakeApi, frame, member } from './helpers';
import { PAGE_GAP } from '../src/core/layout';

vi.mock('../src/core/excal', () => excalMock);

const {
  addPage,
  listPages,
  getPageSize,
  deletePage,
  duplicatePage,
  movePage,
  movePageTo,
  renamePage,
  resizePage,
  relayoutPages,
  setPageLocked,
  isPageLocked,
  focusLayer,
  goToPage,
  deleteSelectedPages,
} = await import('../src/core/pages.js');


// Se importa de la fuente en vez de duplicarlo: un GAP a mano en el test se
// desincroniza del real y los tests dejan de comprobar el layout de verdad.
const GAP = PAGE_GAP;

/** Un marco YA marcado con su posición de documento (escena migrada). */
function ordered(
  id: string,
  index: number,
  x: number,
  y: number,
  width: number,
  height: number,
  extra: Record<string, unknown> = {},
) {
  return frame(id, x, y, width, height, { customData: { c2page: { index } }, ...extra });
}

describe('pages on frames', () => {
  it('addPage appends flush to the right with the requested size and a paper sheet', () => {
    const { api, get } = fakeApi([frame('p1', 0, 0, 1000, 800)]);
    const id = addPage(api as any, { width: 1080, height: 1920 });
    const added = get().find((e) => e.id === id);
    expect(added).toMatchObject({ type: 'frame', x: 1000 + GAP, width: 1080, height: 1920 });
    expect(listPages(api as any).map((p) => p.id)).toEqual(['p1', id]);
    // Every new page ships with a locked, sharp-cornered white paper rect.
    const paper = get().find((e) => e.frameId === id && e.customData?.c2 === 'pageBackground');
    expect(paper).toMatchObject({
      x: 1000 + GAP,
      width: 1080,
      height: 1920,
      locked: true,
      backgroundColor: '#ffffff',
      roughness: 0,
      roundness: null,
    });
  });

  it('deletePage removes the page and its members but refuses the last page', () => {
    const { api, get } = fakeApi([
      frame('p1', 0, 0, 500, 500),
      frame('p2', 700, 0, 500, 500),
      member('m2', 'p2', 720, 20, 50, 50),
    ]);
    deletePage(api as any, 'p2');
    expect(get().map((e) => e.id)).toEqual(['p1']);
    deletePage(api as any, 'p1');
    expect(get().map((e) => e.id)).toEqual(['p1']); // last page survives
  });

  it('duplicatePage clones members with fresh ids and remapped frameId', () => {
    const { api, get } = fakeApi([
      frame('p1', 0, 0, 500, 500, { name: 'Portada' }),
      member('m1', 'p1', 100, 100, 50, 50),
    ]);
    const newId = duplicatePage(api as any, 'p1');
    expect(newId).toBeTruthy();
    const clonedFrame = get().find((e) => e.id === newId);
    expect(clonedFrame).toMatchObject({ type: 'frame', x: 500 + GAP, name: 'Portada (copia)' });
    const clonedMember = get().find((e) => e.frameId === newId);
    expect(clonedMember).toBeTruthy();
    expect(clonedMember.id).not.toBe('m1');
    expect(clonedMember.x).toBe(100 + 500 + GAP);
  });

  it('movePage swaps order and carries members along', () => {
    const { api } = fakeApi([
      frame('p1', 0, 0, 500, 500),
      frame('p2', 660, 0, 500, 500),
      member('m2', 'p2', 700, 10, 20, 20),
    ]);
    movePage(api as any, 'p2', -1);
    const pages = listPages(api as any);
    expect(pages.map((p) => p.id)).toEqual(['p2', 'p1']);
    // After relayout p2 occupies the leftmost slot and its member kept its offset.
    const p2 = api.getSceneElements().find((e: any) => e.id === 'p2');
    const m2 = api.getSceneElements().find((e: any) => e.id === 'm2');
    expect(m2.x - p2.x).toBe(700 - 660);
  });

  it('movePageTo lleva una página a una posición lejana, no solo a la vecina', () => {
    const { api } = fakeApi([
      frame('a', 0, 0, 500, 500),
      frame('b', 660, 0, 500, 500),
      frame('c', 1320, 0, 500, 500),
      frame('d', 1980, 0, 500, 500),
      member('md', 'd', 2000, 10, 20, 20),
    ]);
    movePageTo(api as any, 'd', 0);
    expect(listPages(api as any).map((p) => p.id)).toEqual(['d', 'a', 'b', 'c']);
    // Los miembros viajan con su página, igual que en movePage.
    const d = api.getSceneElements().find((e: any) => e.id === 'd');
    const md = api.getSceneElements().find((e: any) => e.id === 'md');
    expect(md.x - d.x).toBe(2000 - 1980);
  });

  it('movePageTo hacia la derecha deja la página EN el índice pedido', () => {
    // El caso que el splice se come si se hace ingenuamente: al quitar primero,
    // los índices por encima del origen se desplazan uno a la izquierda.
    const { api } = fakeApi([
      frame('a', 0, 0, 500, 500),
      frame('b', 660, 0, 500, 500),
      frame('c', 1320, 0, 500, 500),
    ]);
    movePageTo(api as any, 'a', 2);
    expect(listPages(api as any).map((p) => p.id)).toEqual(['b', 'c', 'a']);
  });

  it('movePageTo ignora índices fuera de rango y el no-movimiento', () => {
    const inicial = [
      frame('a', 0, 0, 500, 500),
      frame('b', 660, 0, 500, 500),
    ];
    const { api } = fakeApi(inicial);
    const antes = api.getSceneElements();

    movePageTo(api as any, 'a', 0); // mismo sitio
    expect(api.getSceneElements()).toBe(antes); // ni un commit

    movePageTo(api as any, 'a', 99); // se recorta al último
    expect(listPages(api as any).map((p) => p.id)).toEqual(['b', 'a']);

    movePageTo(api as any, 'inexistente', 0);
    expect(listPages(api as any).map((p) => p.id)).toEqual(['b', 'a']);
  });

  it('resizePage with scaleContent remaps centers and scales sizes uniformly', () => {
    const { api } = fakeApi([
      frame('p1', 0, 0, 1000, 1000),
      member('m1', 'p1', 100, 100, 200, 200),
      member('t1', 'p1', 400, 400, 200, 100, { type: 'text', fontSize: 40 }),
    ]);
    resizePage(api as any, 'p1', { width: 500, height: 1000 });
    const els = api.getSceneElements();
    const f = els.find((e: any) => e.id === 'p1');
    expect(f).toMatchObject({ width: 500, height: 1000 });
    // sx=0.5 sy=1 k=0.5. m1 center (200,200) -> (100,200); size 100x100.
    const m1 = els.find((e: any) => e.id === 'm1');
    expect(m1).toMatchObject({ x: 50, y: 150, width: 100, height: 100 });
    // Text scales fontSize by k too.
    const t1 = els.find((e: any) => e.id === 't1');
    expect(t1.fontSize).toBe(20);
  });

  it('al escalar, los trazos escalan sus puntos y una flecha sigue entre sus formas', () => {
    const { api, get } = fakeApi([
      frame('p1', 0, 0, 1000, 1000),
      member('trazo', 'p1', 500, 500, 100, 100, { type: 'freedraw', points: [[0, 0], [-100, 100]] }),
      member('flecha', 'p1', 200, 100, 600, 50, { type: 'arrow', points: [[0, 0], [600, 50]] }),
    ]);
    resizePage(api as any, 'p1', { width: 2000, height: 500 });
    const de = (id: string) => get().find((e) => e.id === id)!;
    expect(de('trazo')).toMatchObject({ x: 925, y: 250, width: 50, points: [[0, 0], [-50, 50]] });
    expect(de('flecha')).toMatchObject({ x: 400, y: 50, width: 1200, height: 25, points: [[0, 0], [1200, 25]] });
  });

  it('resizePage always stretches the paper sheet to the exact new bounds', () => {
    const { api } = fakeApi([
      frame('p1', 0, 0, 1000, 1000),
      { ...member('bg', 'p1', 0, 0, 1000, 1000), locked: true, customData: { c2: 'pageBackground' } },
    ]);
    resizePage(api as any, 'p1', { width: 500, height: 1000 });
    const bg = api.getSceneElements().find((e: any) => e.id === 'bg');
    expect(bg).toMatchObject({ x: 0, y: 0, width: 500, height: 1000 });
  });

  it('resizePage without scaleContent keeps member geometry', () => {
    const { api } = fakeApi([
      frame('p1', 0, 0, 1000, 1000),
      member('m1', 'p1', 100, 100, 200, 200),
    ]);
    resizePage(api as any, 'p1', { width: 500, height: 500 }, { scaleContent: false });
    const m1 = api.getSceneElements().find((e: any) => e.id === 'm1');
    expect(m1).toMatchObject({ x: 100, y: 100, width: 200, height: 200 });
  });

  it('resizePage re-packs the following pages so nothing overlaps', () => {
    const { api } = fakeApi([
      frame('p1', 0, 0, 500, 500),
      frame('p2', 660, 0, 500, 500),
      member('m2', 'p2', 700, 10, 20, 20),
    ]);
    resizePage(api as any, 'p1', { width: 2000, height: 500 });
    const els = api.getSceneElements();
    const p2 = els.find((e: any) => e.id === 'p2');
    expect(p2.x).toBe(2000 + GAP);
    const m2 = els.find((e: any) => e.id === 'm2');
    expect(m2.x - p2.x).toBe(700 - 660);
  });

  it('relayoutPages is a no-op when already packed AND already marked', () => {
    const scene = [ordered('p1', 0, 0, 0, 500, 500), ordered('p2', 1, 500 + GAP, 0, 500, 500)];
    const { api, get } = fakeApi(scene);
    const before = get();
    relayoutPages(api as any);
    expect(get()).toBe(before); // no updateScene call → same reference
  });

  it('relayoutPages marks a legacy (unmarked) scene ONCE and then settles', () => {
    // La migración tiene que converger: si cada pasada volviera a escribir, la
    // normalización continua se dispararía a sí misma sin parar.
    const { api, get, commits } = fakeApi([
      frame('p1', 0, 0, 500, 500),
      frame('p2', 500 + GAP, 0, 500, 500),
    ]);
    relayoutPages(api as any, 'never');
    expect(commits).toHaveLength(1);
    const after = get();
    relayoutPages(api as any, 'never');
    expect(commits).toHaveLength(1);
    expect(get()).toBe(after);
  });

  it('setPageLocked locks the frame and every member; listPages reflects it', () => {
    const { api } = fakeApi([
      frame('p1', 0, 0, 500, 500),
      member('m1', 'p1', 10, 10, 20, 20),
    ]);
    setPageLocked(api as any, 'p1', true);
    expect(isPageLocked(api as any, 'p1')).toBe(true);
    expect(api.getSceneElements().every((e: any) => e.locked)).toBe(true);
    expect(listPages(api as any)[0].locked).toBe(true);
  });

  it('desbloquear una página deja fijo lo que ya lo estaba, y el papel', () => {
    const fijos = (els: any[]) => els.filter((e) => e.locked).map((e) => e.id);
    const { api, get, commits } = fakeApi([
      member('papel', 'p1', 0, 0, 500, 500, { locked: true, customData: { c2: 'pageBackground' } }),
      member('m1', 'p1', 10, 10, 20, 20),
      member('logo', 'p1', 10, 10, 20, 20, { locked: true, customData: { mio: 1 } }),
      frame('p1', 0, 0, 500, 500),
    ]);
    for (const vez of [1, 2]) {
      setPageLocked(api as any, 'p1', true);
      setPageLocked(api as any, 'p1', true);
      expect(fijos(get())).toEqual(['papel', 'm1', 'logo', 'p1']);
      setPageLocked(api as any, 'p1', false);
      expect(fijos(get())).toEqual(['papel', 'logo']);
      expect(commits).toHaveLength(vez * 2);
    }
    expect(get()[2].customData.mio).toBe(1);
    setPageLocked(api as any, 'p1', true);
    expect(fijos(get())).toHaveLength(4);
    api.updateScene({ elements: get().map((e: any) => (e.id === 'logo' ? { ...e, locked: false } : e)) });
    setPageLocked(api as any, 'p1', false);
    expect(fijos(get())).toEqual(['papel']);
    setPageLocked(api as any, 'p1', true);
    // «Desbloquear todo» no sabe de esto: lo que suelta ya no vuelve a quedarse fijo.
    api.updateScene({ elements: get().map((e: any) => ({ ...e, locked: false })) });
    setPageLocked(api as any, 'p1', true);
    setPageLocked(api as any, 'p1', false);
    expect(fijos(get())).toEqual([]);
  });

  it('getPageSize rounds live frame dimensions', () => {
    const { api } = fakeApi([frame('p1', 0, 0, 1080.4, 1919.6)]);
    expect(getPageSize(api as any, 'p1')).toEqual({ width: 1080, height: 1920 });
  });
});

describe('single-undo + ordering guarantees', () => {
  it('addPage with afterPageId inserts between pages, shifts the rest, renumbers — one commit', () => {
    const { api, commits } = fakeApi([
      frame('a', 0, 0, 500, 500, { name: 'Página 1' }),
      frame('b', 500, 0, 500, 500, { name: 'Página 2' }),
      member('mb', 'b', 600, 10, 20, 20),
    ]);
    const id = addPage(api as any, { width: 300, height: 300 }, { afterPageId: 'a' });
    expect(commits).toHaveLength(1);
    const pagesNow = listPages(api as any);
    expect(pagesNow.map((p) => p.id)).toEqual(['a', id, 'b']);
    expect(pagesNow.map((p) => p.name)).toEqual(['Página 1', 'Página 2', 'Página 3']);
    const b = api.getSceneElements().find((e: any) => e.id === 'b');
    // desplazada por el ancho de la página insertada + los dos carriles
    expect(b.x).toBe(500 + GAP + 300 + GAP);
    const mb = api.getSceneElements().find((e: any) => e.id === 'mb');
    expect(mb.x - b.x).toBe(100); // member offset preserved
  });

  it('la primera página de un dibujo sin páginas no lo tapa', () => {
    const { api, get } = fakeApi([member('dibujo', null, 0, 0, 300, 200)]);
    addPage(api as any, { width: 1080, height: 1080 });
    expect(get().map((e) => e.type)).toEqual(['rectangle', 'frame', 'rectangle']);
    expect(get().at(-1)!.id).toBe('dibujo');
  });

  it("addPage capture 'never' is invisible to history (init-created first page)", () => {
    const { api, commits } = fakeApi([]);
    addPage(api as any, { width: 100, height: 100 }, { capture: 'never' });
    expect(commits).toHaveLength(1);
    expect(commits[0].captureUpdate).toBe('NEVER');
  });

  it('duplicatePage inserts the copy right AFTER the source — one commit', () => {
    const { api, commits } = fakeApi([
      frame('a', 0, 0, 500, 500, { name: 'Página 1' }),
      frame('b', 500, 0, 400, 500, { name: 'Página 2' }),
    ]);
    const copy = duplicatePage(api as any, 'a');
    expect(commits).toHaveLength(1);
    const order = listPages(api as any);
    expect(order.map((p) => p.id)).toEqual(['a', copy, 'b']);
    expect(order[1].name).toBe('Página 1 (copia)');
    // The default-named page after the insertion point renumbers to its slot.
    expect(order[2].name).toBe('Página 3');
    const b = api.getSceneElements().find((e: any) => e.id === 'b');
    // a (500) + carril + copia (500) + carril
    expect(b.x).toBe(500 + GAP + 500 + GAP);
    // Clones carry no inherited fractional index.
    const clone = api.getSceneElements().find((e: any) => e.id === copy);
    expect('index' in clone).toBe(false);
  });

  it('movePage and resizePage are exactly one commit each (single undo entry)', () => {
    const { api, commits } = fakeApi([
      frame('a', 0, 0, 500, 500),
      frame('b', 500, 0, 500, 500),
    ]);
    movePage(api as any, 'b', -1);
    expect(commits).toHaveLength(1);
    resizePage(api as any, 'b', { width: 800, height: 500 });
    expect(commits).toHaveLength(2);
  });

  it('deletePage renumbers surviving default-named pages (custom names untouched)', () => {
    const { api } = fakeApi([
      frame('a', 0, 0, 500, 500, { name: 'Página 1' }),
      frame('b', 500, 0, 500, 500, { name: 'Página 2' }),
      frame('c', 1000, 0, 500, 500, { name: 'Portada' }),
    ]);
    deletePage(api as any, 'a');
    expect(listPages(api as any).map((p) => p.name)).toEqual(['Página 1', 'Portada']);
  });

  it('el orden lo manda la marca guardada, no la x: arrastrar no reordena', () => {
    // La página 3 se empuja a la izquierda de la 2. Antes, el siguiente
    // reempaquetado (o la simple recarga) consolidaba ese cambio de orden.
    const { api } = fakeApi([
      ordered('a', 0, 0, 0, 500, 500, { name: 'Página 1' }),
      ordered('b', 1, 500 + GAP, 0, 500, 500, { name: 'Página 2' }),
      ordered('c', 2, 400, 0, 500, 500, { name: 'Página 3' }),
    ]);
    relayoutPages(api as any);
    const now = listPages(api as any);
    expect(now.map((p) => p.id)).toEqual(['a', 'b', 'c']);
    expect(now.map((p) => p.name)).toEqual(['Página 1', 'Página 2', 'Página 3']);
    expect(now[2].x).toBe((500 + GAP) * 2);
  });

  it('devuelve a la fila una página arrastrada fuera, con su contenido', () => {
    const { api } = fakeApi([
      ordered('a', 0, 0, 0, 500, 500),
      ordered('b', 1, 500 + GAP, 380, 500, 500),
      member('mb', 'b', 500 + GAP + 40, 420, 20, 20),
    ]);
    relayoutPages(api as any);
    const els = api.getSceneElements();
    const b = els.find((e: any) => e.id === 'b');
    const mb = els.find((e: any) => e.id === 'mb');
    expect(b.y).toBe(0);
    // El miembro viaja con su marco: su desplazamiento relativo no cambia.
    expect(mb.y - b.y).toBe(40);
  });

  it('addPage hereda la y de la fila en vez de plantarse en 0', () => {
    const { api } = fakeApi([ordered('a', 0, 0, 900, 500, 500)]);
    const id = addPage(api as any, { width: 500, height: 500 });
    const added = api.getSceneElements().find((e: any) => e.id === id);
    expect(added.y).toBe(900);
  });

  it('adopta un marco dibujado a mano: le da nombre y número de página', () => {
    // La herramienta de marco de Excalidraw (tecla F) sigue accesible, y todo
    // marco de la escena ES una página para este modelo.
    const { api } = fakeApi([
      ordered('a', 0, 0, 0, 500, 500, { name: 'Página 1' }),
      frame('stray', 500 + GAP, 0, 300, 300, { name: 'Frame 1' }),
    ]);
    relayoutPages(api as any);
    expect(listPages(api as any).map((p) => p.name)).toEqual(['Página 1', 'Página 2']);
  });

  it('NO renombra en bloque una escena antigua: los nombres del usuario sobreviven', () => {
    const { api } = fakeApi([
      frame('a', 0, 0, 500, 500, { name: 'Portada' }),
      frame('b', 500 + GAP, 0, 500, 500, { name: 'Cierre' }),
    ]);
    relayoutPages(api as any);
    expect(listPages(api as any).map((p) => p.name)).toEqual(['Portada', 'Cierre']);
  });

  it('addPage recorta un tamaño imposible en vez de crear un marco de 0×0', () => {
    const { api } = fakeApi([]);
    const id = addPage(api as any, { width: 0, height: Number.NaN });
    const added = api.getSceneElements().find((e: any) => e.id === id);
    expect(added.width).toBe(1080);
    expect(added.height).toBe(1350);
  });

  it('element patches bump version so the history store can diff them', () => {
    const { api } = fakeApi([frame('a', 0, 0, 500, 500, { name: 'Página 1' })]);
    renamePage(api as any, 'a', 'Portada');
    const f = api.getSceneElements().find((e: any) => e.id === 'a');
    expect(f.name).toBe('Portada');
    expect(f.version).toBe(1);
  });

  describe('goToPage', () => {
    it.each([
      ['en escritorio', 1366, 720, { viewportZoomFactor: 0.72 }],
      ['con el teléfono de pie', 375, 619, { viewportZoomFactor: 0.72 }],
      // Debajo de la barra de herramientas y del rótulo de la página.
      ['con un teléfono grande tumbado', 932, 382, { viewportZoomFactor: 1, canvasOffsets: { top: 96, bottom: 0 } }],
      // Aquí la hoja sale pequeña y centrada ya queda libre.
      ['con un teléfono pequeño tumbado', 667, 327, { viewportZoomFactor: 0.72 }],
      ['con una historia en un teléfono de pie y bajo', 375, 553, { viewportZoomFactor: 1, canvasOffsets: { top: 148, bottom: 0 } }, 1920],
    ])('%s', (_donde, width, height, esperado, alto = 1350) => {
      const { api } = fakeApi([frame('p1', 0, 0, 1080, alto)]);
      api.updateScene({ appState: { width, height } as never });
      const scroll = vi.spyOn(api, 'scrollToContent');
      goToPage(api as any, 'p1');
      const opciones = (scroll.mock.calls[0] as unknown[])[1] as Record<string, unknown>;
      expect(opciones).toEqual({ fitToViewport: true, animate: true, duration: 300, ...esperado });
    });

    /** Un lienzo escondido: mide 0 hasta que se enseña. */
    const escondido = () => {
      const { api } = fakeApi([frame('p1', 0, 0, 1080, 1350), frame('p2', 1200, 0, 1080, 1350)]);
      const poner = (appState: Record<string, unknown>) => api.updateScene({ appState } as never);
      poner({ width: 0, height: 0, scrollX: 0, scrollY: 0, zoom: { value: 1 } });
      return { api, poner, scroll: vi.spyOn(api, 'scrollToContent') };
    };

    it('con el lienzo escondido, encaja una vez, al tener tamaño, la última que se pidió', () => {
      const { api, poner, scroll } = escondido();
      goToPage(api as any, 'p1');
      goToPage(api as any, 'p2');
      poner({ selectedElementIds: {} });
      expect(scroll).not.toHaveBeenCalled();
      poner({ width: 1280, height: 700 });
      poner({ width: 1000, height: 700 });
      expect(scroll).toHaveBeenCalledTimes(1);
      expect((scroll.mock.calls[0] as unknown[])[0]).toMatchObject({ id: 'p2' });
    });

    it('y si entretanto la vista se ha ido a otro sitio, no la mueve', () => {
      const { api, poner, scroll } = escondido();
      goToPage(api as any, 'p1');
      poner({ scrollX: 300 });
      poner({ width: 1280, height: 700 });
      expect(scroll).not.toHaveBeenCalled();
    });
  });

  describe('focusLayer', () => {
    it('selecciona la capa y la trae a pantalla SIN tocar el historial', () => {
      const { api, commits } = fakeApi([
        frame('p1', 0, 0, 500, 500),
        member('m1', 'p1', 20, 20, 50, 50),
      ]);
      const scroll = vi.spyOn(api, 'scrollToContent');

      expect(focusLayer(api as any, 'm1')).toBe(true);
      expect(api.getAppState().selectedElementIds).toEqual({ m1: true });
      // Navegar no es editar: deshacer justo después debe deshacer el último
      // cambio REAL, no este salto de vista.
      expect(commits.at(-1)?.captureUpdate).toBe('NEVER');
      expect(scroll).toHaveBeenCalledTimes(1);
      expect(scroll.mock.calls[0][0]).toMatchObject({ id: 'm1' });
    });

    it('no toca la escena cuando la capa ya no existe', () => {
      const { api, commits } = fakeApi([frame('p1', 0, 0, 500, 500)]);
      const scroll = vi.spyOn(api, 'scrollToContent');

      expect(focusLayer(api as any, 'fantasma')).toBe(false);
      expect(commits).toHaveLength(0);
      expect(scroll).not.toHaveBeenCalled();
    });

    it('trata una capa borrada como inexistente', () => {
      const { api } = fakeApi([
        frame('p1', 0, 0, 500, 500),
        member('m1', 'p1', 20, 20, 50, 50, { isDeleted: true }),
      ]);
      expect(focusLayer(api as any, 'm1')).toBe(false);
    });

    it('conserva los elementos tal cual: enfocar no edita el contenido', () => {
      const { api, get } = fakeApi([
        frame('p1', 0, 0, 500, 500),
        member('m1', 'p1', 20, 20, 50, 50),
      ]);
      const antes = get();
      focusLayer(api as any, 'm1');
      expect(get()).toEqual(antes);
    });
  });
});

describe('addPage y el margen de Excalidraw', () => {
  it('la página añadida y su papel caen en el mismo sitio, aunque Excalidraw mueva el marco por su margen', () => {
    // Como Excalidraw de verdad: un marco sin hijos sale en (x − 10, y − 10).
    const real = excalMock.convertToExcalidrawElements;
    const spy = vi.spyOn(excalMock, 'convertToExcalidrawElements').mockImplementation((skeletons: any[], opts?: unknown) =>
      real(skeletons, opts).map((el: any) => (el.type === 'frame' ? { ...el, x: el.x - 10, y: el.y - 10 } : el)),
    );
    try {
      const { api, get } = fakeApi([frame('p1', 0, 0, 1000, 800)]);
      const id = addPage(api as any, { width: 1080, height: 1920 });
      const pagina = get().find((e) => e.id === id) as any;
      const papel = get().find((e) => e.frameId === id && e.customData?.c2 === 'pageBackground') as any;
      expect([pagina.x, pagina.y, pagina.width, pagina.height]).toEqual([1000 + GAP, 0, 1080, 1920]);
      // El papel quedaba 10 px por debajo de su página (11/10).
      expect([papel.x, papel.y, papel.width, papel.height]).toEqual([pagina.x, pagina.y, 1080, 1920]);
    } finally {
      spy.mockRestore();
    }
  });
});

/**
 * El papel ocupa exactamente los límites de su marco, y lo que lo repone en un
 * diseño guardado (`fitPagePapersInArray`) corre en cada pasada del
 * normalizador. Para que eso no sea una pelea, ninguna operación de página
 * puede dejar el papel en otro sitio a propósito.
 */
describe('el papel y su marco', () => {
  const papelDe = (els: any[], pageId: string) =>
    els.find((e) => e.frameId === pageId && e.customData?.c2 === 'pageBackground');
  const caja = (e: any) => [e.x, e.y, e.width, e.height];

  it('ninguna operación de página despega el papel de su marco', async () => {
    const { fitPagePapersInArray, ensurePagePapers } = await import('../src/core/background.js');
    // Como Excalidraw de verdad: un marco sin hijos sale en (x − 10, y − 10).
    const real = excalMock.convertToExcalidrawElements;
    const spy = vi.spyOn(excalMock, 'convertToExcalidrawElements').mockImplementation((skeletons: any[], opts?: unknown) =>
      real(skeletons, opts).map((el: any) => (el.type === 'frame' ? { ...el, x: el.x - 10, y: el.y - 10 } : el)),
    );
    try {
      const { api, get } = fakeApi([]);
      const enSuSitio = (paso: string) => {
        const els = get();
        for (const pagina of els.filter((e) => e.type === 'frame')) {
          expect(caja(papelDe(els, pagina.id)), paso).toEqual(caja(pagina));
        }
        // Y la función que lo repone no tiene nada que hacer.
        expect(fitPagePapersInArray(els), paso).toBe(els);
      };

      const a = addPage(api as any, { width: 1080, height: 1080 });
      enSuSitio('addPage (primera)');
      const b = addPage(api as any, { width: 1080, height: 1350 });
      enSuSitio('addPage (al final)');
      addPage(api as any, { width: 500, height: 500 }, { beforePageId: a });
      enSuSitio('addPage (delante)');
      const copia = duplicatePage(api as any, b) as string;
      enSuSitio('duplicatePage');
      movePage(api as any, b, -1);
      enSuSitio('movePage');
      movePageTo(api as any, a, 3);
      enSuSitio('movePageTo');
      resizePage(api as any, b, { width: 1920, height: 1080 });
      enSuSitio('resizePage (escalando)');
      resizePage(api as any, a, { width: 794, height: 1123 }, { scaleContent: false });
      enSuSitio('resizePage (sin escalar)');
      deletePage(api as any, copia);
      enSuSitio('deletePage');
      setPageLocked(api as any, a, true);
      enSuSitio('setPageLocked');
      relayoutPages(api as any, 'never');
      ensurePagePapers(api as any, 'never');
      enSuSitio('normalizar');
    } finally {
      spy.mockRestore();
    }
  });

  it('abrir un diseño guardado con el papel descolgado lo devuelve, y no toca nada más', async () => {
    const { ensurePagePapers } = await import('../src/core/background.js');
    // El caso real: la segunda página se añadió antes del 11/10 y se guardó con
    // el marco en (1128, 0) y su papel en (1128, 10).
    const { api, get, commits } = fakeApi([
      // Miembros primero y el marco al final, como `pageElementsInOrder`.
      { ...member('papel-a', 'a', 0, 0, 1080, 1080), locked: true, customData: { c2: 'pageBackground' } },
      member('ma', 'a', 40, 40, 200, 200),
      ordered('a', 0, 0, 0, 1080, 1080, { name: 'Página 1' }),
      { ...member('papel-b', 'b', 1080 + GAP, 10, 1080, 1080), locked: true, customData: { c2: 'pageBackground' } },
      member('mb', 'b', 1080 + GAP + 40, 40, 200, 200),
      ordered('b', 1, 1080 + GAP, 0, 1080, 1080, { name: 'Página 2' }),
    ]);
    const antes = get();
    // Lo que hace el editor al abrir y en cada pasada del normalizador.
    const normalizar = () => {
      ensurePagePapers(api as any, 'never');
      relayoutPages(api as any, 'never');
    };

    normalizar();
    expect(commits).toHaveLength(1);
    expect(commits[0].captureUpdate).toBe('NEVER');
    expect(caja(papelDe(get(), 'b'))).toEqual([1080 + GAP, 0, 1080, 1080]);
    get().forEach((e: any, i: number) => {
      if (e.id !== 'papel-b') expect(e).toBe(antes[i]);
    });

    // Converge: la siguiente pasada no escribe, así que no se dispara a sí misma.
    const asentada = get();
    normalizar();
    expect(commits).toHaveLength(1);
    expect(get()).toBe(asentada);
  });
});

describe('createBlankScene', () => {
  it('la página va en (0, 0) con su papel encima, aunque Excalidraw la mueva por su margen', async () => {
    // Como Excalidraw de verdad: un marco sin hijos sale en (−10, −10) (04/10).
    const real = excalMock.convertToExcalidrawElements;
    const spy = vi.spyOn(excalMock, 'convertToExcalidrawElements').mockImplementation((skeletons: any[], opts?: unknown) =>
      real(skeletons, opts).map((el: any) => (el.type === 'frame' ? { ...el, x: -10, y: -10 } : el)),
    );
    try {
      const { createBlankScene } = await import('../src/core/pages');
      const { elements } = createBlankScene({ width: 1080, height: 1350 });
      const pagina = elements.find((e: any) => e.type === 'frame') as any;
      const papel = elements.find((e: any) => e.type === 'rectangle') as any;
      expect([pagina.x, pagina.y, pagina.width, pagina.height]).toEqual([0, 0, 1080, 1350]);
      expect([papel.x, papel.y, papel.width, papel.height]).toEqual([0, 0, 1080, 1350]);
      expect(papel.frameId).toBe(pagina.id);
    } finally {
      spy.mockRestore();
    }
  });
});

/**
 * El nombre de una página se guarda con el diseño. Un host que no trabaja en
 * español da los suyos para lo NUEVO; los que ya están guardados no se
 * traducen, y los de serie se siguen reconociendo estén en el idioma que estén.
 */
describe('nombres de página', () => {
  const EN = {
    defaultName: (n: number) => `Page ${n}`,
    untitled: 'Page',
    copyName: (name: string) => `${name} (copy)`,
  };
  const nombres = (api: unknown) => listPages(api as any).map((p) => p.name);

  it('sin nombres del host, la primera página se llama como siempre', async () => {
    const { createBlankScene } = await import('../src/core/pages');
    const pagina = createBlankScene().elements.find((e: any) => e.type === 'frame') as any;
    expect(pagina.name).toBe('Página 1');
  });

  it('con los del host, lo nuevo nace con su nombre', async () => {
    const { createBlankScene } = await import('../src/core/pages');
    const pagina = createBlankScene(undefined, EN).elements.find((e: any) => e.type === 'frame') as any;
    expect(pagina.name).toBe('Page 1');

    const { api } = fakeApi([]);
    addPage(api as any, { width: 100, height: 100 }, { names: EN });
    addPage(api as any, { width: 100, height: 100 }, { names: EN });
    expect(nombres(api)).toEqual(['Page 1', 'Page 2']);
  });

  it('unos nombres a medias caen a los de serie en lo que falte', () => {
    const { api } = fakeApi([frame('a', 0, 0, 500, 500, { name: 'Portada' })]);
    duplicatePage(api as any, 'a', { defaultName: EN.defaultName });
    expect(nombres(api)).toEqual(['Portada', 'Portada (copia)']);
  });

  it('la copia lleva el nombre del host, también la de una página sin nombre', () => {
    const { api } = fakeApi([
      frame('a', 0, 0, 500, 500, { name: 'Cover' }),
      frame('b', 500 + GAP, 0, 500, 500, { name: null }),
    ]);
    const copiaDeA = duplicatePage(api as any, 'a', EN);
    const copiaDeB = duplicatePage(api as any, 'b', EN);
    const porId = (id: string | null) => api.getSceneElements().find((e: any) => e.id === id);
    expect(porId(copiaDeA).name).toBe('Cover (copy)');
    expect(porId(copiaDeB).name).toBe('Page (copy)');
  });

  it('las guardadas como «Página N» se siguen renumerando, y conservan su palabra trabajando en inglés', () => {
    const { api } = fakeApi([
      frame('a', 0, 0, 500, 500, { name: 'Página 1' }),
      frame('b', 500 + GAP, 0, 500, 500, { name: 'Página 2' }),
      frame('c', (500 + GAP) * 2, 0, 500, 500, { name: 'Página 3' }),
    ]);
    deletePage(api as any, 'a');
    expect(nombres(api)).toEqual(['Página 1', 'Página 2']);

    // La nueva nace en inglés; las que ya estaban no se traducen por ello.
    addPage(api as any, { width: 500, height: 500 }, { afterPageId: 'b', names: EN });
    expect(nombres(api)).toEqual(['Página 1', 'Page 2', 'Página 3']);
  });

  it('las guardadas como «Page N» se renumeran también trabajando en español', () => {
    const { api } = fakeApi([
      frame('a', 0, 0, 500, 500, { name: 'Page 1' }),
      frame('b', 500 + GAP, 0, 500, 500, { name: 'Page 2' }),
      frame('c', (500 + GAP) * 2, 0, 500, 500, { name: 'Page 3' }),
    ]);
    movePage(api as any, 'c', -1);
    expect(listPages(api as any).map((p) => [p.id, p.name])).toEqual([
      ['a', 'Page 1'],
      ['c', 'Page 2'],
      ['b', 'Page 3'],
    ]);

    // Sin nombres del host la nueva es «Página N», y las inglesas siguen siéndolo.
    addPage(api as any, { width: 500, height: 500 });
    expect(nombres(api)).toEqual(['Page 1', 'Page 2', 'Page 3', 'Página 4']);
  });

  it('un nombre puesto a mano no se renumera por parecerse al de serie', () => {
    const { api } = fakeApi([
      frame('x', 0, 0, 500, 500, { name: 'Sobra' }),
      frame('a', 500 + GAP, 0, 500, 500, { name: 'Página 2 (copia)' }),
      frame('b', (500 + GAP) * 2, 0, 500, 500, { name: 'Page 3 (copy)' }),
      frame('c', (500 + GAP) * 3, 0, 500, 500, { name: 'página 4' }),
      frame('d', (500 + GAP) * 4, 0, 500, 500, { name: 'Page four' }),
    ]);
    deletePage(api as any, 'x');
    expect(nombres(api)).toEqual(['Página 2 (copia)', 'Page 3 (copy)', 'página 4', 'Page four']);
  });

  it('el marco dibujado a mano se adopta con el nombre del host y el número de su sitio', () => {
    const { api } = fakeApi([
      ordered('a', 0, 0, 0, 500, 500, { name: 'Página 1' }),
      frame('stray', 500 + GAP, 0, 300, 300, { name: 'Frame 1' }),
    ]);
    relayoutPages(api as any, 'never', EN);
    expect(nombres(api)).toEqual(['Página 1', 'Page 2']);
  });

  it('una página sin nombre se enseña con el de serie de quien la lista', () => {
    const { api } = fakeApi([
      frame('a', 0, 0, 500, 500, { name: 'Portada' }),
      frame('b', 500 + GAP, 0, 500, 500, { name: null }),
    ]);
    expect(nombres(api)).toEqual(['Portada', 'Página 2']);
    expect(listPages(api as any, EN).map((p) => p.name)).toEqual(['Portada', 'Page 2']);
    // Solo se enseña: listar no escribe el nombre en el marco.
    expect(api.getSceneElements().find((e: any) => e.id === 'b').name).toBeNull();
  });
});

/**
 * Recuadro desde fuera de las páginas + Supr. Excalidraw borraba solo los marcos
 * y dejaba los papeles (bloqueados, imposibles de coger) y las formas sueltas.
 */
describe('deleteSelectedPages', () => {
  const papel = (id: string, frameId: string, x: number) =>
    member(id, frameId, x, 0, 100, 100, { locked: true, customData: { c2: 'pageBackground' } });
  function escena() {
    return [
      papel('bg1', 'p1', 0), member('a', 'p1', 10, 10, 20, 20),
      member('a-txt', 'p1', 10, 10, 20, 20, { type: 'text', containerId: 'a' }),
      ordered('p1', 0, 0, 0, 100, 100),
      papel('bg2', 'p2', 100 + GAP), member('b', 'p2', 100 + GAP + 10, 10, 20, 20),
      ordered('p2', 1, 100 + GAP, 0, 100, 100),
      papel('bg3', 'p3', 2 * (100 + GAP)), member('c', 'p3', 2 * (100 + GAP) + 10, 10, 20, 20),
      ordered('p3', 2, 2 * (100 + GAP), 0, 100, 100),
    ];
  }
  const ids = (els: any[]) => els.filter((e) => !e.isDeleted).map((e) => e.id);

  it('sin páginas en la selección no hace nada: borra Excalidraw', () => {
    const { api, commits, setSelected } = fakeApi(escena());
    setSelected(['a', 'b']);
    expect(deleteSelectedPages(api as any)).toBe(false);
    expect(commits).toHaveLength(0);
  });

  it('una página seleccionada se va con su papel y todo lo suyo, en un paso de deshacer', () => {
    const { api, get, commits, setSelected } = fakeApi(escena());
    setSelected(['p1', 'a']);
    expect(deleteSelectedPages(api as any)).toBe(true);
    expect(ids(get())).toEqual(['bg2', 'b', 'p2', 'bg3', 'c', 'p3']);
    expect(commits).toHaveLength(1);
    expect(commits[0].captureUpdate).toBe('IMMEDIATELY');
    // Nada se queda seleccionado (Excalidraw dejaba seleccionado lo huérfano).
    expect(commits[0].appState?.selectedElementIds).toEqual({});
  });

  it('lo demás seleccionado se borra también; lo no seleccionado de otras páginas, no', () => {
    const { api, get, setSelected } = fakeApi(escena());
    setSelected(['p2', 'b', 'c']);
    deleteSelectedPages(api as any);
    expect(ids(get())).toEqual(['bg1', 'a', 'a-txt', 'p1', 'bg3', 'p3']);
  });

  it('el recuadro que coge TODAS las borra todas, la primera también (18-12)', () => {
    const { api, get, setSelected } = fakeApi(escena());
    setSelected(['p1', 'p2', 'p3', 'a', 'b', 'c']);
    deleteSelectedPages(api as any);
    // Ni una página en blanco ni papeles sueltos: no queda nada.
    expect(ids(get())).toEqual([]);
  });

  it('el texto dentro de una forma se va con ella', () => {
    const { api, get, setSelected } = fakeApi(escena());
    setSelected(['p2', 'a']);
    deleteSelectedPages(api as any);
    expect(ids(get())).not.toContain('a-txt');
  });
});
