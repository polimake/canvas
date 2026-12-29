// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, waitFor } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { ExcalidrawImperativeAPI } from '../src/core/excal';

/**
 * Lo que el lienzo le pide a Excalidraw para comportarse como Canva, con el
 * Excalidraw COMPILADO que usan Studio y el escritorio y montado por el propio
 * lienzo: seleccionar no es un paso de deshacer, Mayúsculas+flecha mueve 10 px
 * y se deshace, Ctrl+D da índice propio a la copia y no salen ni la ayuda, ni
 * las pistas, ni la Biblioteca, ni «Generate». Son parches de
 * `vendor/excalidraw` (vendor/EXCALIDRAW.md): si una versión nueva suya los
 * pierde, o no se recompila, sale aquí.
 */
let Canvas2Editor: typeof import('../src/ui/editor/Canvas2').Canvas2Editor;
let CaptureUpdateAction: typeof import('../src/core/excal').CaptureUpdateAction;

beforeAll(async () => {
  // jsdom no pinta: un contexto 2D que lo acepta todo y mide medio em por letra.
  let font = '20px Arial';
  const contexto = new Proxy({ canvas: document.createElement('canvas') } as Record<string, unknown>, {
    get: (t, clave) => {
      if (clave === 'measureText') return (s: string) => ({ width: Array.from(s).length * parseFloat(font) * 0.5 });
      if (clave === 'font') return font;
      if (clave === 'getImageData') return () => ({ data: new Uint8ClampedArray(4) });
      if (clave === 'canvas') return t.canvas;
      return () => ({ addColorStop() {} });
    },
    set: (_t, clave, valor) => { if (clave === 'font') font = String(valor); return true; },
  });
  HTMLCanvasElement.prototype.getContext = (() => contexto) as never;
  Element.prototype.scrollIntoView = () => {};
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} }));
  vi.stubGlobal('FontFace', class { load() { return Promise.resolve(this); } });
  vi.stubGlobal('Path2D', class { addPath() {} });
  Object.defineProperty(document, 'fonts', { configurable: true, value: { add() {}, has: () => true, check: () => true, load: async () => [], addEventListener() {}, removeEventListener() {}, forEach() {} } });
  ({ Canvas2Editor } = await import('../src/ui/editor/Canvas2'));
  ({ CaptureUpdateAction } = await import('../src/core/excal'));
}, 60_000);
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

type Pieza = { id: string; type: string; x: number; y: number; index: string; frameId: string | null; text?: string; isDeleted?: boolean };
const base = {
  angle: 0, strokeColor: '#1e1e1e', backgroundColor: 'transparent', fillStyle: 'solid', strokeWidth: 2, strokeStyle: 'solid',
  roughness: 0, opacity: 100, groupIds: [], frameId: 'p1', roundness: null, seed: 1, version: 1, versionNonce: 1,
  isDeleted: false, boundElements: null, updated: 1, link: null, locked: false,
};
const caja = (id: string, x: number, index: string) => ({ ...base, id, type: 'rectangle', x, y: 100, width: 200, height: 200, index });
const escena = () => ({
  elements: [
    caja('a', 100, 'a1'), caja('b', 500, 'a2'),
    { ...base, id: 'p1', type: 'frame', x: 0, y: 0, width: 1080, height: 1080, index: 'a3', frameId: null, name: '1' },
  ],
  appState: {}, files: {},
});

async function abrir(props: object = {}) {
  let api!: ExcalidrawImperativeAPI;
  const vista = render(<Canvas2Editor initialScene={escena() as never} onReady={(a) => { api = a; }} {...props} />);
  await waitFor(() => expect(api?.getSceneElements().length).toBeGreaterThanOrEqual(3), { timeout: 10_000 });
  const poner = (datos: object) => act(async () => {
    api.updateScene({ captureUpdate: CaptureUpdateAction.IMMEDIATELY, ...datos } as never);
  });
  return {
    ...vista, api,
    piezas: () => api.getSceneElements() as unknown as Pieza[],
    pieza: (id: string) => api.getSceneElements().find((e) => e.id === id) as unknown as Pieza,
    /** Como un clic: cambia la selección y Excalidraw lo da por hecho. */
    seleccionar: (...ids: string[]) => poner({ appState: { selectedElementIds: Object.fromEntries(ids.map((id) => [id, true])) } }),
    /** Un cambio de verdad. */
    mover: (id: string, x: number) => poner({
      elements: api.getSceneElementsIncludingDeleted().map((e) => (e.id === id ? { ...e, x, version: e.version + 1, versionNonce: e.versionNonce + 1 } : e)),
    }),
    poner,
    tecla: (key: string, mods: object = {}) => act(async () => { fireEvent.keyDown(document, { key, ...mods }); fireEvent.keyUp(document, { key, ...mods }); }),
    apagado: (cual: 'undo' | 'redo') => (vista.container.querySelector(`[data-testid="button-${cual}"]`) as HTMLButtonElement).disabled,
  };
}
type Lienzo = Awaited<ReturnType<typeof abrir>>;
const ctrl = navigator.platform.startsWith('Mac') ? { metaKey: true } : { ctrlKey: true };
const deshacer = (l: Lienzo) => l.tecla('z', ctrl);
const rehacer = (l: Lienzo) => l.tecla('Z', { ...ctrl, shiftKey: true });

describe('deshacer como en Canva: seleccionar no es un paso', () => {
  it('mover, seleccionar otras cosas y Ctrl+Z deshace el movimiento a la primera; y rehacer, igual', async () => {
    const l = await abrir();
    await l.seleccionar('a');
    await l.mover('a', 300);
    await l.seleccionar('b');
    await l.seleccionar();
    await deshacer(l);
    expect(l.pieza('a').x).toBe(100);
    await l.seleccionar('b');
    await rehacer(l);
    expect(l.pieza('a').x).toBe(300);
  });

  it('solo con selecciones no hay nada que deshacer, y el botón lo dice', async () => {
    const l = await abrir();
    expect(l.apagado('undo')).toBe(true);
    await l.seleccionar('a');
    await l.seleccionar('b');
    expect(l.apagado('undo')).toBe(true);
    await l.mover('a', 300);
    expect(l.apagado('undo')).toBe(false);
    await deshacer(l);
    expect([l.apagado('undo'), l.apagado('redo')]).toEqual([true, false]);
  });

  it('el fondo del lienzo sí es un cambio de verdad', async () => {
    const l = await abrir();
    const antes = l.api.getAppState().viewBackgroundColor;
    await l.poner({ appState: { viewBackgroundColor: '#123456' } });
    await l.seleccionar('a');
    await deshacer(l);
    expect(l.api.getAppState().viewBackgroundColor).toBe(antes);
  });

  it('un texto nuevo que ocupa dos pasos se deshace y se rehace de una vez', async () => {
    // Lo que graba Excalidraw al crear un texto con algo seleccionado: el
    // `pointerup` de la T, con el texto aún vacío, y al cerrar el editor, lo escrito.
    const l = await abrir();
    const texto = (text: string, version: number) => ({
      ...base, id: 't', type: 'text', x: 700, y: 700, width: 8 + text.length * 10, height: 25, index: 'a4', text, originalText: text,
      fontSize: 20, fontFamily: 2, lineHeight: 1.25, textAlign: 'left', verticalAlign: 'top', containerId: null, autoResize: true, version, versionNonce: version,
    });
    const con = (t: object) => ({ elements: [...l.api.getSceneElementsIncludingDeleted().filter((e) => e.id !== 't'), t] });
    await l.poner(con(texto('', 1)));
    await l.poner(con(texto('Ñandú', 2)));
    const textos = () => l.piezas().filter((e) => e.type === 'text').map((e) => e.text);
    expect(textos()).toEqual(['Ñandú']);
    await deshacer(l);
    expect(textos()).toEqual([]);
    expect(l.apagado('undo')).toBe(true);
    await rehacer(l);
    expect(textos()).toEqual(['Ñandú']);
  });
});

describe('Mayúsculas+flecha', () => {
  it('mueve 10 px, y cada toque es un paso de deshacer', async () => {
    const l = await abrir();
    await l.seleccionar('a');
    await l.tecla('ArrowRight', { shiftKey: true });
    await l.tecla('ArrowRight', { shiftKey: true });
    await l.tecla('ArrowDown', { shiftKey: true });
    const sitio = () => [l.pieza('a').x, l.pieza('a').y];
    expect(sitio()).toEqual([120, 110]);
    await deshacer(l);
    expect(sitio()).toEqual([120, 100]);
    await deshacer(l);
    expect(sitio()).toEqual([110, 100]);
    await rehacer(l);
    expect(sitio()).toEqual([120, 100]);
    expect(l.pieza('a').frameId).toBe('p1');
    expect(l.pieza('b').x).toBe(500);
  });

  it('la página se lleva lo que tiene dentro', async () => {
    const l = await abrir();
    await l.seleccionar('p1');
    await l.tecla('ArrowDown', { shiftKey: true });
    expect(['a', 'b', 'p1'].map((id) => l.pieza(id).y)).toEqual([110, 110, 10]);
    await deshacer(l);
    expect(['a', 'b', 'p1'].map((id) => l.pieza(id).y)).toEqual([100, 100, 0]);
  });

  it('la flecha sola sigue en 1 px, y con la cuadrícula manda su paso', async () => {
    const l = await abrir({ defaultWorkspace: 'design' });
    await l.seleccionar('a');
    await l.tecla('ArrowRight');
    expect(l.pieza('a').x).toBe(101);
    await l.poner({ appState: { gridModeEnabled: true, gridSize: 20 } });
    await l.tecla('ArrowRight');
    expect(l.pieza('a').x).toBe(121);
    await l.tecla('ArrowRight', { shiftKey: true });
    expect(l.pieza('a').x).toBe(122);
  });
});

describe('Ctrl+D', () => {
  it('la copia lleva índice propio y lo que ya estaba conserva el suyo', async () => {
    const l = await abrir();
    const antes = new Map(l.piezas().map((e) => [e.id, e.index]));
    await l.seleccionar('a', 'b');
    await l.tecla('d', ctrl);
    const todas = l.piezas();
    expect(todas).toHaveLength(antes.size + 2);
    todas.slice(1).forEach((e, i) => expect(e.index > todas[i].index).toBe(true));
    for (const e of todas) if (antes.has(e.id)) expect(e.index).toBe(antes.get(e.id));
    await deshacer(l);
    expect(l.piezas()).toHaveLength(antes.size);
  });
});

describe('pegar', () => {
  it('lo pegado dentro de una página es de esa página, con índices en orden', async () => {
    const l = await abrir();
    const elegido = document.elementFromPoint;
    // Excalidraw solo pega si el puntero está sobre su lienzo.
    document.elementFromPoint = () => l.container.querySelector('canvas.interactive');
    try {
      await act(async () => {
        fireEvent.mouseMove(document, { clientX: 300, clientY: 300 });
        const texto = JSON.stringify({ type: 'excalidraw/clipboard', elements: [{ ...caja('z', 0, 'a1'), frameId: null }], files: {} });
        const evento = new Event('paste', { bubbles: true, cancelable: true });
        Object.assign(evento, { clipboardData: { types: ['text/plain'], files: [], items: [], getData: (tipo: string) => (tipo === 'text/plain' ? texto : '') } });
        document.dispatchEvent(evento);
      });
      await waitFor(() => expect(l.piezas().filter((e) => e.type === 'rectangle')).toHaveLength(3));
    } finally { document.elementFromPoint = elegido; }
    const pegada = l.piezas().find((e) => e.type === 'rectangle' && !['a', 'b'].includes(e.id))!;
    expect(pegada.frameId).toBe('p1');
    const todas = l.piezas();
    todas.slice(1).forEach((e, i) => expect(e.index > todas[i].index).toBe(true));
  });
});

describe('lo que el lienzo apaga de la interfaz de Excalidraw', () => {
  /** Lo de la pantalla, por ancho: Excalidraw cambia de interfaz con el de su contenedor. */
  const abrirA = async (width: number) => {
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({ x: 0, y: 0, top: 0, left: 0, right: width, bottom: 800, width, height: 800, toJSON() {} } as DOMRect);
    const l = await abrir();
    const uno = (selector: string) => l.container.querySelector(selector);
    const textos = (selector: string) => [...l.container.querySelectorAll(`${selector} .dropdown-menu-item__text`)].map((e) => e.textContent?.trim());
    return { ...l, uno, textos };
  };

  it.each([['escritorio', 1280], ['móvil', 390]])('en %s no hay Ayuda, ni pistas, ni botón de Biblioteca', async (_, ancho) => {
    const l = await abrirA(ancho);
    // Con la herramienta de texto Excalidraw siempre tiene una pista que dar.
    await l.tecla('t');
    expect(l.api.getAppState().activeTool.type).toBe('text');
    for (const pieza of ['.help-icon', '.HintViewer', '.default-sidebar-trigger']) expect(l.uno(pieza), pieza).toBeNull();
  });

  it('«Más herramientas» trae «Marco» en español y nada de «Generate» ni Mermaid', async () => {
    const l = await abrirA(1280);
    await act(async () => { fireEvent.click(l.uno('.App-toolbar__extra-tools-trigger')!); });
    expect(l.textos('.App-toolbar__extra-tools-dropdown')).toEqual(['Marco', 'Incrustar Web', 'Puntero láser']);
    expect(l.uno('.App-toolbar__extra-tools-dropdown')!.textContent).not.toMatch(/Generate|Mermaid/);
  });
});
