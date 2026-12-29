import { describe, it, expect, vi } from 'vitest';
import { excalMock, fakeApi, frame, member } from './helpers';
import { PAGE_GAP } from '../src/core/layout';

vi.mock('../src/core/excal', () => excalMock);

const { convertToPages, clusterLooseElements, looseElements, paginateSceneInArray } =
  await import('../src/core/paginate.js');

/** Elemento suelto: sin `frameId`, o sea fuera de toda página. */
function loose(
  id: string,
  x: number,
  y: number,
  width: number,
  height: number,
  extra: Record<string, unknown> = {},
) {
  return {
    id,
    type: 'image',
    x,
    y,
    width,
    height,
    frameId: null,
    locked: false,
    opacity: 100,
    version: 0,
    ...extra,
  };
}

const isPaper = (e: any) => e.customData?.c2 === 'pageBackground';

describe('clusterLooseElements', () => {
  it('un carrusel en fila da un grupo por slide, de izquierda a derecha', () => {
    const slides = [
      loose('c', 2400, 0, 1080, 1350),
      loose('a', 0, 0, 1080, 1350),
      loose('b', 1200, 0, 1080, 1350),
    ];
    expect(clusterLooseElements(slides as any).map((g) => g.map((e) => e.id))).toEqual([
      ['a'],
      ['b'],
      ['c'],
    ]);
  });

  it('el texto encima de una imagen viaja con ella', () => {
    const els = [
      loose('img', 0, 0, 1080, 1350),
      loose('titulo', 80, 100, 900, 200, { type: 'text', fontSize: 96 }),
      loose('otro-slide', 1200, 0, 1080, 1350),
    ];
    const groups = clusterLooseElements(els as any).map((g) => g.map((e) => e.id).sort());
    expect(groups).toEqual([['img', 'titulo'], ['otro-slide']]);
  });

  it('un grupo de Excalidraw no se parte aunque sus piezas no se toquen', () => {
    const els = [
      loose('pie', 0, 1200, 300, 60, { groupIds: ['g1'] }),
      loose('logo', 700, 40, 120, 60, { groupIds: ['g1'] }),
    ];
    expect(clusterLooseElements(els as any)).toHaveLength(1);
  });

  it('un texto anclado sigue a su contenedor aunque se salga de la caja', () => {
    const els = [
      loose('caja', 0, 0, 200, 40, { type: 'rectangle' }),
      loose('etiqueta', 500, 500, 100, 20, { type: 'text', containerId: 'caja' }),
    ];
    expect(clusterLooseElements(els as any)).toHaveLength(1);
  });

  // Reproduce la forma de un guion de carrusel real (diseño ed173ee0): slides
  // de 405×506 en rejilla, cada uno con su rótulo numerado 12px POR ENCIMA sin
  // llegar a tocarlo. Sin absorción de satélites salían 2N páginas alternando
  // slide y rótulo.
  function guionDeCarrusel(n: number) {
    const els: any[] = [];
    for (let i = 0; i < n; i += 1) {
      const x = 80 + (i % 4) * 480;
      const y = 50 + Math.floor(i / 4) * 640;
      els.push(loose(`rotulo${i}`, x, y, 162, 18, { type: 'text', fontSize: 14 }));
      els.push(loose(`slide${i}`, x, y + 30, 405, 506, { type: 'rectangle' }));
    }
    return els;
  }

  it('el rótulo de un slide vuelve con él aunque no lo toque', () => {
    const grupos = clusterLooseElements(guionDeCarrusel(11) as any);
    expect(grupos).toHaveLength(11);
    // Cada página lleva su rótulo y su slide, y en el orden de los slides.
    expect(grupos.map((g) => g.map((e) => e.id).sort())).toEqual(
      Array.from({ length: 11 }, (_, i) => [`rotulo${i}`, `slide${i}`]),
    );
  });

  it('un satélite fuera del alcance se queda como página propia', () => {
    // La nota está a 3.000px del slide más cercano: no es su rótulo, es otra cosa.
    const els = [
      loose('slide', 0, 0, 1080, 1350, { type: 'rectangle' }),
      loose('nota', 4000, 4000, 60, 20, { type: 'text' }),
    ];
    expect(clusterLooseElements(els as any)).toHaveLength(2);
  });

  it('con grupos de tamaño parecido no se absorbe ninguno', () => {
    const els = [
      loose('a', 0, 0, 400, 500),
      loose('b', 600, 0, 400, 500),
      loose('c', 1200, 0, 380, 480),
    ];
    expect(clusterLooseElements(els as any)).toHaveLength(3);
  });

  const flecha = (id: string, x: number, y: number, dx: number, dy: number, de?: string, a?: string) =>
    loose(id, x, y, Math.abs(dx), Math.abs(dy), {
      type: 'arrow',
      points: [[0, 0], [dx, dy]],
      startBinding: de ? { elementId: de } : null,
      endBinding: a ? { elementId: a } : null,
    });
  const ids = (els: any[]) => clusterLooseElements(els as any).map((g) => g.map((e) => e.id).sort());

  it('un diagrama es una sola página: lo que unen sus flechas y lo que tiene al lado', () => {
    expect(ids([
      loose('a', 0, 0, 200, 100, { type: 'rectangle' }),
      loose('b', 400, 0, 200, 100, { type: 'rectangle' }),
      flecha('de-a-a-b', 205, 50, 190, 0, 'a', 'b'),
      loose('ovalo', 150, 250, 220, 140, { type: 'ellipse' }),
    ])).toEqual([['a', 'b', 'de-a-a-b', 'ovalo']]);
  });

  it('una flecha suelta o unos trazos a mano no son páginas', () => {
    const slides = [loose('s1', 0, 0, 400, 500), loose('s2', 600, 0, 400, 500)];
    expect(ids([...slides, flecha('nota', 1100, 250, 80, -40)])).toEqual([['s1'], ['nota', 's2']]);
    // Escrito a mano: cada letra es un trazo.
    const letra = (id: string, x: number) => loose(id, x, 0, 40, 60, { type: 'freedraw', points: [[0, 0], [40, 60]] });
    expect(ids([letra('h', 0), letra('o', 60), letra('y', 120)])).toEqual([['h', 'o', 'y']]);
  });

  it('una flecha entre dos slides no los junta', () => {
    const slide = (n: number) => [
      loose(`s${n}`, n * 600, 0, 400, 500, { type: 'rectangle' }),
      loose(`titulo${n}`, n * 600 + 20, 20, 300, 60, { type: 'text' }),
      loose(`cuerpo${n}`, n * 600 + 20, 200, 300, 60, { type: 'text' }),
    ];
    expect(ids([...slide(0), ...slide(1), flecha('sigue', 405, 250, 190, 0, 's0', 's1')])).toEqual([
      ['cuerpo0', 's0', 'sigue', 'titulo0'],
      ['cuerpo1', 's1', 'titulo1'],
    ]);
  });

  it('una rejilla se lee por filas y, dentro de cada fila, de izquierda a derecha', () => {
    const els = [
      loose('abajo-dcha', 1200, 1500, 1080, 1350),
      loose('arriba-dcha', 1200, 0, 1080, 1350),
      loose('abajo-izq', 0, 1500, 1080, 1350),
      loose('arriba-izq', 0, 0, 1080, 1350),
    ];
    expect(clusterLooseElements(els as any).map((g) => g[0].id)).toEqual([
      'arriba-izq',
      'arriba-dcha',
      'abajo-izq',
      'abajo-dcha',
    ]);
  });
});

describe('convertToPages', () => {
  it('cada página nueva y su papel caen en el mismo sitio, aunque Excalidraw mueva el marco por su margen', () => {
    // Como Excalidraw de verdad: un marco sin hijos sale en (x − 10, y − 10).
    const real = excalMock.convertToExcalidrawElements;
    const spy = vi.spyOn(excalMock, 'convertToExcalidrawElements').mockImplementation((skeletons: any[], opts?: unknown) =>
      real(skeletons, opts).map((el: any) => (el.type === 'frame' ? { ...el, x: el.x - 10, y: el.y - 10 } : el)),
    );
    try {
      const { api, get } = fakeApi([loose('s1', 0, 0, 1080, 1350), loose('s2', 1200, 0, 1080, 1350)]);
      convertToPages(api as any);
      const frames = get().filter((e) => e.type === 'frame');
      expect(frames).toHaveLength(2);
      for (const f of frames) {
        const papel = get().find((e) => e.frameId === f.id && e.customData?.c2 === 'pageBackground');
        const slide = get().find((e) => e.frameId === f.id && e.type === 'image');
        expect([papel?.x, papel?.y, papel?.width, papel?.height]).toEqual([f.x, f.y, 1080, 1350]);
        // Y el slide, que mide lo mismo que la página, la llena sin desplazarse.
        expect([slide?.x, slide?.y]).toEqual([f.x, f.y]);
      }
    } finally {
      spy.mockRestore();
    }
  });

  it('convierte un carrusel suelto en páginas alineadas, con papel y numeradas', () => {
    const { api, get, commits } = fakeApi([
      loose('s1', 0, 0, 1080, 1350),
      loose('s2', 1200, 0, 1080, 1350),
      loose('s3', 2400, 0, 1080, 1350),
    ]);

    const { created, total } = convertToPages(api as any);
    expect({ created, total }).toEqual({ created: 3, total: 3 });
    // Una sola entrada de deshacer para toda la operación.
    expect(commits).toHaveLength(1);

    const frames = get()
      .filter((e) => e.type === 'frame')
      .sort((a, b) => a.x - b.x);
    expect(frames.map((f) => f.name)).toEqual(['Página 1', 'Página 2', 'Página 3']);
    // Tamaño heredado del slide y empaquetado a hueso desde x = 0.
    expect(frames.map((f) => [f.x, f.width, f.height])).toEqual([
      [0, 1080, 1350],
      [1080 + PAGE_GAP, 1080, 1350],
      [(1080 + PAGE_GAP) * 2, 1080, 1350],
    ]);

    // Cada slide queda DENTRO de su página, centrado, y con su papel detrás.
    for (const f of frames) {
      const miembros = get().filter((e) => e.frameId === f.id);
      expect(miembros.filter(isPaper)).toHaveLength(1);
      const contenido = miembros.filter((e) => !isPaper(e));
      expect(contenido).toHaveLength(1);
      expect(contenido[0]).toMatchObject({ x: f.x, y: f.y });
      // El papel va por DEBAJO del contenido (antes en el array).
      const idx = (id: string) => get().findIndex((e) => e.id === id);
      expect(idx(miembros.filter(isPaper)[0].id)).toBeLessThan(idx(contenido[0].id));
    }

    // Ya no queda nada suelto: la acción desaparece del menú.
    expect(looseElements(get() as any)).toHaveLength(0);
  });

  it('respeta las páginas que ya existen y añade las nuevas a continuación', () => {
    const { api, get } = fakeApi([
      frame('p1', 0, 0, 1080, 1350, { name: 'Portada' }),
      member('m1', 'p1', 10, 10, 100, 100),
      loose('suelto', 5000, 0, 1080, 1350),
    ]);

    const { created, total } = convertToPages(api as any);
    expect({ created, total }).toEqual({ created: 1, total: 2 });

    const frames = get()
      .filter((e) => e.type === 'frame')
      .sort((a, b) => a.x - b.x);
    expect(frames.map((f) => f.name)).toEqual(['Portada', 'Página 2']);
    expect(frames[1].x).toBe(1080 + PAGE_GAP);
    // El miembro de la página existente viaja con su marco, no se queda atrás.
    expect(get().find((e) => e.id === 'm1')).toMatchObject({ x: 10, frameId: 'p1' });
  });

  it('reduce (nunca amplía) el grupo que no cabe, sin recortarlo', () => {
    const { api, get } = fakeApi([
      frame('p1', 0, 0, 1000, 1000),
      loose('grande', 5000, 0, 2000, 1000),
    ]);

    convertToPages(api as any, { pageSize: { width: 1000, height: 1000 } });
    const nuevo = get()
      .filter((e) => e.type === 'frame')
      .find((f) => f.id !== 'p1')!;
    const escalado = get().find((e) => e.id === 'grande')!;
    // k = min(1, 1000/2000, 1000/1000) = 0,5 → cabe entero y queda centrado.
    expect(escalado.width).toBe(1000);
    expect(escalado.height).toBe(500);
    expect(escalado.x).toBe(nuevo.x);
    expect(escalado.y).toBe(nuevo.y + 250);
  });

  it('no amplía un grupo más pequeño que la página', () => {
    const { api, get } = fakeApi([loose('pequeño', 0, 0, 200, 200)]);
    convertToPages(api as any, { pageSize: { width: 1080, height: 1080 } });
    expect(get().find((e) => e.id === 'pequeño')).toMatchObject({ width: 200, height: 200 });
  });

  it('con scaleUp sí amplía, uniformemente y con el cuerpo de letra', () => {
    const { api, get } = fakeApi([
      loose('mini', 0, 0, 405, 506, { type: 'text', fontSize: 20 }),
    ]);
    // 1080/405 = 2,666…; 1350/506 = 2,668… → manda el menor, sin deformar.
    convertToPages(api as any, {
      pageSize: { width: 1080, height: 1350 },
      scaleUp: true,
    });
    const ampliado = get().find((e) => e.id === 'mini')!;
    const k = 1080 / 405;
    expect(ampliado.width).toBeCloseTo(1080, 5);
    expect(ampliado.height).toBeCloseTo(506 * k, 5);
    expect(ampliado.fontSize).toBeCloseTo(20 * k, 5);
  });

  it('una flecha se escala con sus puntos, y sigue donde estaba', () => {
    // Se guarda desde su primer punto, y aquí va hacia atrás.
    const { api, get } = fakeApi([
      loose('caja', 0, 0, 100, 100, { type: 'rectangle' }),
      loose('flecha', 100, 50, 80, 0, { type: 'arrow', points: [[0, 0], [-80, 0]] }),
    ]);
    convertToPages(api as any, { pageSize: { width: 1000, height: 1000 }, scaleUp: true });
    const f = get().find((e) => e.type === 'frame')!;
    expect(get().find((e) => e.id === 'flecha')).toMatchObject({ x: f.x + 1000, y: f.y + 500, width: 800, points: [[0, 0], [-800, 0]] });
  });

  it('con una sola página y en blanco, lo primero va en ella', () => {
    const { api, get } = fakeApi([
      frame('p1', 0, 0, 1080, 1350, { name: 'Página 1' }),
      member('papel', 'p1', 0, 0, 1080, 1350, { customData: { c2: 'pageBackground' } }),
      loose('s1', 50, 50, 1080, 1350),
      loose('s2', 1250, 50, 1080, 1350),
    ]);
    const hecho = convertToPages(api as any, { pageSize: { width: 1080, height: 1350 } });
    expect(hecho).toEqual({ created: 1, total: 2, first: 'p1' });
    expect(get().filter((e) => e.type === 'frame').map((f) => f.name)).toEqual(['Página 1', 'Página 2']);
    expect(get().find((e) => e.id === 's1')).toMatchObject({ frameId: 'p1', x: 0, y: 0 });
    expect(get().filter(isPaper)).toHaveLength(2);
  });

  it('escala el cuerpo de un texto junto con su caja', () => {
    const { api, get } = fakeApi([
      loose('t', 0, 0, 2000, 1000, { type: 'text', fontSize: 100 }),
    ]);
    convertToPages(api as any, { pageSize: { width: 1000, height: 1000 } });
    expect(get().find((e) => e.id === 't')).toMatchObject({ fontSize: 50 });
  });

  it('sin nada suelto solo alinea y renumera los marcos hechos a mano', () => {
    const { api, get } = fakeApi([
      frame('a', 0, 0, 1000, 1000, { name: 'Página 1' }),
      frame('b', 4000, 0, 1000, 1000, { name: 'Página 2' }),
    ]);
    const { created, total } = convertToPages(api as any);
    expect({ created, total }).toEqual({ created: 0, total: 2 });
    expect(get().find((e) => e.id === 'b')).toMatchObject({ x: 1000 + PAGE_GAP });
  });

  it('sobre un documento ya paginado y alineado no escribe nada', () => {
    // Marcado con su orden de documento: eso es lo que hace canónica a la
    // escena. Sin la marca queda la migración pendiente y sí hay que escribir.
    const { api, commits } = fakeApi([
      frame('a', 0, 0, 1000, 1000, { name: 'Página 1', customData: { c2page: { index: 0 } } }),
      frame('b', 1000 + PAGE_GAP, 0, 1000, 1000, {
        name: 'Página 2',
        customData: { c2page: { index: 1 } },
      }),
    ]);
    convertToPages(api as any);
    expect(commits).toHaveLength(0);
  });

  it('las páginas nuevas llevan el nombre que da quien llama; las que había, el suyo', () => {
    const { api, get } = fakeApi([
      frame('p1', 0, 0, 1080, 1350, { name: 'Página 1' }),
      loose('suelto', 5000, 0, 1080, 1350),
    ]);
    convertToPages(api as any, { names: { defaultName: (n) => `Page ${n}` } });
    const frames = get()
      .filter((e) => e.type === 'frame')
      .sort((a, b) => a.x - b.x);
    expect(frames.map((f) => f.name)).toEqual(['Página 1', 'Page 2']);
  });

  it('la función pura no muta el array de entrada', () => {
    const entrada = [loose('s1', 0, 0, 100, 100), loose('s2', 500, 0, 100, 100)];
    const copia = JSON.parse(JSON.stringify(entrada));
    paginateSceneInArray(entrada as any);
    expect(entrada).toEqual(copia);
  });
});
