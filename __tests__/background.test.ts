import { describe, it, expect, vi } from 'vitest';
import { excalMock, fakeApi, frame, member } from './helpers';

vi.mock('../src/core/excal', () => excalMock);

const { setPageBackgroundColor, getPageBackground, ensurePagePapers, fitPagePapersInArray, hasRaisedPaper } =
  await import('../src/core/background.js');

const isBg = (e: any) => e.customData?.c2 === 'pageBackground';

/** El papel de una página, como lo guarda un diseño. */
function paper(
  id: string,
  frameId: string | null,
  x: number,
  y: number,
  width: number,
  height: number,
  extra: Record<string, unknown> = {},
) {
  return {
    ...member(id, frameId as string, x, y, width, height),
    locked: true,
    backgroundColor: '#ffffff',
    customData: { c2: 'pageBackground' },
    ...extra,
  };
}

const box = (e: any) => [e.x, e.y, e.width, e.height];

describe('page background', () => {
  it('creates a locked full-bleed rect at the back of the page', () => {
    const { api } = fakeApi([
      frame('p1', 100, 50, 500, 500),
      member('m1', 'p1', 120, 60, 40, 40),
    ]);
    const id = setPageBackgroundColor(api as any, 'p1', '#d0ebff');
    expect(id).toBeTruthy();
    const els = api.getSceneElements();
    const bg = els.find(isBg);
    expect(bg).toMatchObject({
      x: 100,
      y: 50,
      width: 500,
      height: 500,
      locked: true,
      backgroundColor: '#d0ebff',
      frameId: 'p1',
    });
    // Back of the page = first among the page's members in array order.
    const members = els.filter((e: any) => e.frameId === 'p1');
    expect(members[0].id).toBe(bg.id);
    expect(getPageBackground(api as any, 'p1')).toBe('#d0ebff');
  });

  it('re-applying PATCHES the paper in place — same element id, bumped version', () => {
    const { api } = fakeApi([frame('p1', 0, 0, 500, 500)]);
    const firstId = setPageBackgroundColor(api as any, 'p1', '#ffffff');
    const secondId = setPageBackgroundColor(api as any, 'p1', '#1e1e1e');
    expect(secondId).toBe(firstId);
    const bgs = api.getSceneElements().filter(isBg);
    expect(bgs).toHaveLength(1);
    expect(bgs[0].backgroundColor).toBe('#1e1e1e');
    expect(bgs[0].version).toBeGreaterThan(0);
  });

  it("same-color re-apply is a no-op; 'transient' capture maps to EVENTUALLY", () => {
    const { api, commits } = fakeApi([frame('p1', 0, 0, 500, 500)]);
    setPageBackgroundColor(api as any, 'p1', '#ffffff');
    const before = commits.length;
    setPageBackgroundColor(api as any, 'p1', '#ffffff');
    expect(commits.length).toBe(before); // no commit at all
    setPageBackgroundColor(api as any, 'p1', '#d0ebff', { capture: 'transient' });
    expect(commits[commits.length - 1].captureUpdate).toBe('EVENTUALLY');
  });

  it('null removes the background', () => {
    const { api } = fakeApi([frame('p1', 0, 0, 500, 500)]);
    setPageBackgroundColor(api as any, 'p1', '#ffffff');
    setPageBackgroundColor(api as any, 'p1', null);
    expect(api.getSceneElements().filter(isBg)).toHaveLength(0);
    expect(getPageBackground(api as any, 'p1')).toBeNull();
  });

  it('ensurePagePapers migrates ALL paperless pages in ONE history-invisible commit', () => {
    const { api, commits } = fakeApi([
      frame('p1', 0, 0, 500, 500),
      frame('p2', 500, 0, 500, 500),
    ]);
    setPageBackgroundColor(api as any, 'p1', '#d0ebff');
    const before = commits.length;
    ensurePagePapers(api as any);
    // One batched commit, invisible to undo (first Ctrl+Z after opening a
    // legacy scene must not delete a page's paper).
    expect(commits.length).toBe(before + 1);
    expect(commits[commits.length - 1].captureUpdate).toBe('NEVER');
    const bgs = api.getSceneElements().filter(isBg);
    expect(bgs).toHaveLength(2);
    // The page that already had a background keeps its color.
    expect(getPageBackground(api as any, 'p1')).toBe('#d0ebff');
    expect(getPageBackground(api as any, 'p2')).toBe('#ffffff');
    // Idempotent.
    ensurePagePapers(api as any);
    expect(api.getSceneElements().filter(isBg)).toHaveLength(2);
  });

  // Con una segunda pasada, ver un diseño contaba como cambiarlo (polimake/desktop#819).
  it.each([
    ['vacía', ['p2'], ['papel', 'p2']],
    ['con el marco detrás', ['a', 'b', 'p2'], ['papel', 'a', 'b', 'p2']],
    ['con el marco delante', ['p2', 'a', 'b'], ['papel', 'a', 'b', 'p2']],
  ])('una página sin papel (%s) queda bien a la primera, sin mover a las demás', (_nombre, suyos, quedan) => {
    const el = (id: string) => (id === 'p2' ? frame('p2', 500, 0, 500, 500) : member(id, 'p2', 510, 10, 10, 10));
    const { api, get, commits } = fakeApi([
      paper('papel1', 'p1', 0, 0, 500, 500),
      frame('p1', 0, 0, 500, 500),
      ...suyos.map(el),
      { ...member('suelto', null as any, -90, 0, 10, 10), frameId: null },
    ]);
    ensurePagePapers(api as any);
    expect(get().map((e: any) => (e.frameId === 'p2' && isBg(e) ? 'papel' : e.id))).toEqual(['papel1', 'p1', ...quedan, 'suelto']);
    ensurePagePapers(api as any);
    expect(commits).toHaveLength(1);
  });

  it('migra una escena vieja: el marco pasa DETRAS de sus miembros', () => {
    // Issue #103. Los disenos ya guardados traen `[marco, papel, contenido…]`,
    // y Excalidraw inserta lo que lleva `frameId` en el hueco del MARCO, asi
    // que en esa forma un texto pegado caia DELANTE del papel opaco: invisible.
    // Al abrirlos, el normalizador los pasa a la forma nueva.
    const { api, get, commits } = fakeApi([
      frame('p1', 0, 0, 500, 500),
      member('papel', 'p1', 0, 0, 500, 500, { customData: { c2: 'pageBackground' }, locked: true }),
      member('foto', 'p1', 10, 10, 100, 100, { type: 'image' }),
    ]);

    const before = commits.length;
    ensurePagePapers(api as any);
    expect(commits.length).toBe(before + 1);
    expect(commits[commits.length - 1].captureUpdate).toBe('NEVER');

    const ids = get().map((e: any) => e.id);
    // El marco, al final de los suyos; el papel sigue siendo el suelo.
    expect(ids.indexOf('p1')).toBeGreaterThan(ids.indexOf('foto'));
    expect(ids.indexOf('papel')).toBeLessThan(ids.indexOf('foto'));

    // Idempotente: una vez migrada no vuelve a commitear (apto para onChange).
    const settled = commits.length;
    ensurePagePapers(api as any);
    expect(commits.length).toBe(settled);
  });

  it('vuelve a hundir un papel que se ha levantado', () => {
    // El fallo que dejaba una página tapada por su propio fondo PARA SIEMPRE:
    // la función solo miraba si el papel EXISTÍA, así que bastaba con que algo
    // lo subiera una vez (un deshacer, un reordenado con la lista incompleta)
    // para que nadie volviera a bajarlo nunca.
    const { api, get, commits } = fakeApi([
      frame('p1', 0, 0, 500, 500),
      member('texto', 'p1', 10, 10, 100, 20, { type: 'text' }),
    ]);
    setPageBackgroundColor(api as any, 'p1', '#ffffff');
    // Se levanta el papel a mano, simulando el reordenado defectuoso.
    const els = get();
    const papel = els.find(isBg);
    (api as any).updateScene({
      elements: [...els.filter((e: any) => e !== papel), papel],
    });
    expect(isBg(get().filter((e: any) => e.frameId === 'p1')[0])).toBe(false);

    const before = commits.length;
    ensurePagePapers(api as any);
    expect(commits.length).toBe(before + 1);
    expect(isBg(get().filter((e: any) => e.frameId === 'p1')[0])).toBe(true);
    // Y una vez hundido, no vuelve a commitear: apto para un onChange.
    const settled = commits.length;
    ensurePagePapers(api as any);
    expect(commits.length).toBe(settled);
  });

  it('does nothing for an unknown page', () => {
    const { api, get } = fakeApi([frame('p1', 0, 0, 500, 500)]);
    const before = get();
    expect(setPageBackgroundColor(api as any, 'ghost', '#fff')).toBeNull();
    expect(get()).toBe(before);
  });
});

/**
 * El papel ocupa exactamente los límites de su marco. Hasta el 11/10 una página
 * añadida se guardaba con el papel 10 px por debajo (el margen que Excalidraw
 * pone a un marco sin hijos), y esos diseños siguen guardados así.
 */
describe('el papel, en su marco', () => {
  it('devuelve a su marco el papel guardado 10 px por debajo', () => {
    // Tal cual sale de un `.excalidraw` guardado: marco en (1128, 0), su papel
    // en (1128, 10).
    const escena = [
      frame('p1', 0, 0, 1080, 1080),
      paper('papel1', 'p1', 0, 0, 1080, 1080),
      frame('p2', 1128, 0, 1080, 1080),
      paper('papel2', 'p2', 1128, 10, 1080, 1080),
    ];
    const next = fitPagePapersInArray(escena as any);
    expect(next).not.toBe(escena);
    expect(box(next.find((e: any) => e.id === 'papel2'))).toEqual([1128, 0, 1080, 1080]);
    // La entrada no se toca: es una función pura.
    expect(box(escena[3])).toEqual([1128, 10, 1080, 1080]);
  });

  it('con todo en su sitio devuelve la MISMA referencia', () => {
    const escena = [
      frame('p1', 0, 0, 1080, 1080),
      paper('papel1', 'p1', 0, 0, 1080, 1080),
      member('m1', 'p1', 40, 40, 100, 100),
      frame('p2', 1128, 0, 1080, 1350),
      paper('papel2', 'p2', 1128, 0, 1080, 1350),
    ];
    expect(fitPagePapersInArray(escena as any)).toBe(escena);
  });

  it('es idempotente: la segunda pasada ya no encuentra nada', () => {
    const escena = [
      frame('p1', 0, 0, 1080, 1080),
      paper('papel1', 'p1', 0, 10, 1080, 1080),
    ];
    const una = fitPagePapersInArray(escena as any);
    expect(fitPagePapersInArray(una)).toBe(una);
  });

  it('una página sin papel se queda como está: aquí no se inventa ninguno', () => {
    const escena = [
      frame('p1', 0, 0, 1080, 1080),
      member('m1', 'p1', 40, 40, 100, 100),
      frame('p2', 1128, 0, 1080, 1080),
      paper('papel2', 'p2', 1128, 10, 1080, 1080),
    ];
    const next = fitPagePapersInArray(escena as any);
    expect(next).toHaveLength(escena.length);
    expect(next.filter(isBg).map((e: any) => e.id)).toEqual(['papel2']);
    // Y sin ningún papel en toda la escena, ni un elemento nuevo ni un cambio.
    const sinPapel = [frame('p1', 0, 0, 1080, 1080), member('m1', 'p1', 40, 40, 100, 100)];
    expect(fitPagePapersInArray(sinPapel as any)).toBe(sinPapel);
  });

  it('arregla varios papeles en varias páginas, cada uno contra SU marco', () => {
    const escena = [
      frame('p1', 0, 0, 1080, 1080),
      paper('papel1', 'p1', 0, 10, 1080, 1080),
      frame('p2', 1128, 0, 1080, 1350),
      paper('papel2', 'p2', 1128, 0, 1080, 1350),
      // Tamaño viejo: el marco se estiró a mano y el papel no le siguió.
      frame('p3', 2256, 0, 1920, 1080),
      paper('papel3', 'p3', 2256, 10, 1080, 1080),
      // Dos papeles en la misma página: los dos vuelven, no se borra ninguno.
      frame('p4', 4224, 300, 500, 500),
      paper('papel4a', 'p4', 4224, 310, 500, 500),
      paper('papel4b', 'p4', 4214, 290, 520, 520),
    ];
    const next = fitPagePapersInArray(escena as any);
    const por = (id: string) => next.find((e: any) => e.id === id);
    expect(box(por('papel1'))).toEqual([0, 0, 1080, 1080]);
    expect(box(por('papel3'))).toEqual([2256, 0, 1920, 1080]);
    expect(box(por('papel4a'))).toEqual([4224, 300, 500, 500]);
    expect(box(por('papel4b'))).toEqual([4224, 300, 500, 500]);
    // El que ya estaba bien es el mismo objeto de antes.
    expect(por('papel2')).toBe(escena[3]);
    expect(next.map((e: any) => e.id)).toEqual(escena.map((e) => e.id));
  });

  it('no mueve nada que no sea el papel, ni cambia de él otra cosa que su caja', () => {
    const escena = [
      frame('p1', 0, 0, 1080, 1080, { customData: { c2page: { index: 0 } } }),
      paper('papel1', 'p1', 0, 10, 1080, 1080, { backgroundColor: '#d0ebff' }),
      member('m1', 'p1', 40, 50, 100, 100),
      member('texto', 'p1', 200, 210, 300, 40, { type: 'text', fontSize: 32 }),
      // Suelto y justo encima del papel: no es de la página y no se toca.
      member('suelto', null as any, 0, 10, 1080, 1080),
    ];
    const next = fitPagePapersInArray(escena as any);
    next.forEach((e: any, i: number) => {
      if (e.id !== 'papel1') expect(e).toBe(escena[i]);
    });
    const papel = next[1] as any;
    expect(papel).toMatchObject({
      id: 'papel1',
      frameId: 'p1',
      locked: true,
      backgroundColor: '#d0ebff',
      customData: { c2: 'pageBackground' },
    });
    // Pasa por `patchElement`: la versión sube, que es lo que ve el historial.
    expect(papel.version).toBe(1);
  });

  it('deja en paz el papel sin marco: suelto, de un marco que ya no existe o de uno roto', () => {
    const escena = [
      frame('p1', 0, 0, 1080, 1080),
      paper('papel1', 'p1', 0, 0, 1080, 1080),
      paper('suelto', null, 300, 310, 1080, 1080),
      paper('huerfano', 'ya-no-existe', 300, 310, 1080, 1080),
      frame('roto', Number.NaN, 0, 1080, 1080),
      paper('papel-roto', 'roto', 2256, 10, 1080, 1080),
    ];
    expect(fitPagePapersInArray(escena as any)).toBe(escena);
  });

  it('no se pelea por ruido de coma flotante', () => {
    const escena = [
      frame('p1', 1128.0000001, 0, 1080, 1080),
      paper('papel1', 'p1', 1128, 0, 1080, 1080),
    ];
    expect(fitPagePapersInArray(escena as any)).toBe(escena);
  });

  it('ensurePagePapers quita el papel de un marco que ya no existe y el repetido: se queda el de color', () => {
    const papel = (id: string, de: string, backgroundColor: string) => ({ ...paper(id, de, 0, 0, 1080, 1080), backgroundColor });
    const { api, get, commits } = fakeApi([
      papel('blanco', 'p1', '#ffffff'),
      papel('rojo', 'p1', '#ff0000'),
      member('m1', 'p1', 40, 40, 100, 100),
      frame('p1', 0, 0, 1080, 1080),
      papel('huerfano', 'ya-no-existe', '#ffffff'),
    ]);
    ensurePagePapers(api as any);
    expect(get().map((e: any) => e.id)).toEqual(['rojo', 'm1', 'p1']);
    ensurePagePapers(api as any);
    expect(commits.map((c) => c.captureUpdate)).toEqual(['NEVER']);
  });

  it('sin su página no queda una hoja en blanco, tampoco sin ninguna página; una de color sí', () => {
    const suelto = (id: string, backgroundColor: string) => ({ ...paper(id, 'x', 0, 0, 10, 10), frameId: null, locked: true, backgroundColor });
    const { api, get } = fakeApi([suelto('blanco', '#ffffff'), suelto('rojo', '#ff0000')]);
    ensurePagePapers(api as any);
    expect(get().map((e: any) => e.id)).toEqual(['rojo']);
  });

  it('el papel que falta es el mismo que se quitó: rehacer un color lo encuentra', () => {
    const marco = frame('p1', 0, 0, 1080, 1080);
    const { api, get } = fakeApi([{ ...paper('hoja', 'p1', 0, 0, 1080, 1080), backgroundColor: '#ffffff' }]);
    ensurePagePapers(api as any);
    expect(get()).toEqual([]);
    api.updateScene({ elements: [...(api as any).getSceneElementsIncludingDeleted(), marco] });
    ensurePagePapers(api as any);
    expect(get().map((e: any) => e.id)).toEqual(['hoja', 'p1']);
  });

  it('ensurePagePapers lo aplica en UN commit invisible al historial, y luego se calla', () => {
    const { api, get, commits } = fakeApi([
      // Forma canónica de una página (ver `pageElementsInOrder`): los miembros
      // primero y el marco al final, o `ensurePagePapers` migraría el orden.
      paper('papel1', 'p1', 0, 0, 1080, 1080),
      member('m1', 'p1', 40, 40, 100, 100),
      frame('p1', 0, 0, 1080, 1080),
      paper('papel2', 'p2', 1128, 10, 1080, 1080),
      member('m2', 'p2', 1168, 40, 100, 100),
      frame('p2', 1128, 0, 1080, 1080),
    ]);
    const antes = get();
    ensurePagePapers(api as any);
    expect(commits).toHaveLength(1);
    expect(commits[0].captureUpdate).toBe('NEVER');
    expect(box(get().find((e: any) => e.id === 'papel2'))).toEqual([1128, 0, 1080, 1080]);
    // Todo lo demás, los mismos objetos y en el mismo orden.
    get().forEach((e: any, i: number) => {
      if (e.id !== 'papel2') expect(e).toBe(antes[i]);
    });
    // Apto para un `onChange`: con la escena ya en su sitio no vuelve a escribir.
    ensurePagePapers(api as any);
    expect(commits).toHaveLength(1);
  });

  it('ensurePagePapers no escribe nada cuando cada papel ya ocupa su marco', () => {
    const { api, get, commits } = fakeApi([
      paper('papel1', 'p1', 0, 0, 1080, 1080),
      member('m1', 'p1', 40, 40, 100, 100),
      frame('p1', 0, 0, 1080, 1080),
    ]);
    const antes = get();
    ensurePagePapers(api as any);
    expect(commits).toHaveLength(0);
    expect(get()).toBe(antes);
  });

  it('ensurePagePapers recoloca el marco y devuelve el papel a su sitio en UN commit, y luego se calla', () => {
    // Las dos migraciones a la vez: p1 guardada con la convención vieja (marco
    // delante de sus miembros) y p2 con el papel 10 px por debajo de su marco.
    const { api, get, commits } = fakeApi([
      frame('p1', 0, 0, 1080, 1080),
      paper('papel1', 'p1', 0, 0, 1080, 1080),
      member('m1', 'p1', 40, 40, 100, 100),
      paper('papel2', 'p2', 1128, 10, 1080, 1080),
      member('m2', 'p2', 1168, 40, 100, 100),
      frame('p2', 1128, 0, 1080, 1080),
    ]);
    ensurePagePapers(api as any);
    expect(commits).toHaveLength(1);
    expect(commits[0].captureUpdate).toBe('NEVER');
    // El marco de p1, detrás de los suyos; el resto, en su orden de siempre.
    expect(get().map((e: any) => e.id)).toEqual(['papel1', 'm1', 'p1', 'papel2', 'm2', 'p2']);
    // El papel de p2, en su marco.
    expect(box(get().find((e: any) => e.id === 'papel2'))).toEqual([1128, 0, 1080, 1080]);
    // Ya en su forma canónica: la siguiente pasada no escribe.
    const asentada = get();
    ensurePagePapers(api as any);
    expect(commits).toHaveLength(1);
    expect(get()).toBe(asentada);
  });

  it('ensurePagePapers coloca, hunde y crea en el mismo commit', () => {
    // Las tres mitades a la vez: p1 con el papel descolocado Y levantado, p2
    // sin papel.
    const { api, get, commits } = fakeApi([
      frame('p1', 0, 0, 1080, 1080),
      member('m1', 'p1', 40, 40, 100, 100),
      paper('papel1', 'p1', 0, 10, 1080, 1080),
      frame('p2', 1128, 0, 1080, 1080),
    ]);
    ensurePagePapers(api as any);
    expect(commits).toHaveLength(1);
    const p1 = get().filter((e: any) => e.frameId === 'p1');
    expect(p1.map((e: any) => e.id)).toEqual(['papel1', 'm1']);
    expect(box(p1[0])).toEqual([0, 0, 1080, 1080]);
    const nuevo = get().find((e: any) => e.frameId === 'p2' && isBg(e));
    expect(box(nuevo)).toEqual([1128, 0, 1080, 1080]);
  });
});

describe('hasRaisedPaper', () => {
  it('ve lo que se suelta en otra página por debajo de su papel', () => {
    // Como lo deja Excalidraw al soltar la caja de la página 1 en la 2: con el
    // `frameId` nuevo pero en su sitio del orden, antes del papel de la 2.
    const els = [
      paper('bg1', 'p1', 0, 0, 500, 500),
      member('m1', 'p2', 620, 60, 40, 40),
      frame('p1', 0, 0, 500, 500),
      paper('bg2', 'p2', 600, 0, 500, 500),
      frame('p2', 600, 0, 500, 500),
    ];
    expect(hasRaisedPaper(els as any)).toBe(true);
    const { api } = fakeApi(els);
    ensurePagePapers(api as any);
    expect(hasRaisedPaper(api.getSceneElements() as any)).toBe(false);
    const suyos = api.getSceneElements().filter((e: any) => e.frameId === 'p2');
    expect(suyos.map((e: any) => e.id)).toEqual(['bg2', 'm1']);
  });

  it('hundir el papel no mueve lo que se soltó: el Ctrl+Z lo devuelve a su sitio', () => {
    // Hundir el papel es un commit fuera del historial. Si lo que se cambia de
    // sitio es lo soltado, deshacer el gesto lo devuelve a la página 1 pero en
    // el hueco que era del papel: encima de todo lo de la página. Lo que baja es
    // el papel, y lo soltado se queda entre los mismos de antes.
    const els = [
      paper('bg1', 'p1', 0, 0, 500, 500),
      member('a', 'p1', 20, 20, 40, 40),
      member('m1', 'p2', 620, 60, 40, 40),
      member('b', 'p1', 40, 40, 40, 40),
      frame('p1', 0, 0, 500, 500),
      paper('bg2', 'p2', 600, 0, 500, 500),
      member('c', 'p2', 640, 40, 40, 40),
      frame('p2', 600, 0, 500, 500),
    ];
    const { api, get, commits } = fakeApi(els);
    ensurePagePapers(api as any);
    expect(commits.map((c: any) => c.captureUpdate)).toEqual(['NEVER']);
    expect(get().map((e: any) => e.id)).toEqual(['bg1', 'a', 'bg2', 'm1', 'b', 'p1', 'c', 'p2']);
    expect(hasRaisedPaper(get() as any)).toBe(false);
  });

  it('no salta con los papeles abajo, ni en páginas sin papel', () => {
    expect(
      hasRaisedPaper([
        paper('bg1', 'p1', 0, 0, 500, 500),
        member('m1', 'p1', 20, 60, 40, 40),
        frame('p1', 0, 0, 500, 500),
        member('m2', 'p2', 620, 60, 40, 40),
        frame('p2', 600, 0, 500, 500),
      ] as any),
    ).toBe(false);
  });
});
