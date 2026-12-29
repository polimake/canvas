import { describe, expect, it, vi } from 'vitest';
import { workspaceChrome, type ChromeState } from '../src/ui/workspaces/chrome';
import { elementsBounds } from '../src/core/bounds';
import { excalMock, fakeApi, frame, member } from './helpers';

vi.mock('../src/core/excal', () => excalMock);
const { getPageInsets, goToPage, isPageFitted, pageIsClear, setPageInsets } = await import('../src/core/pages');

const base: ChromeState = { workspace: 'excalidraw', narrow: false, lying: false, compact: false, wide: false, hasPanels: true, panelOpen: false, viewMode: false, height: 0 };

describe('lo que ocupa cada vista', () => {
  it('el panel abierto se descuenta del hueco de la página', () => {
    for (const workspace of ['excalidraw', 'design'] as const) {
      const shut = workspaceChrome({ ...base, workspace });
      const open = workspaceChrome({ ...base, workspace, panelOpen: true });
      const taken = (c: typeof shut) => c.insets!.left + c.insets!.right;
      expect(taken(open) - taken(shut)).toBeGreaterThanOrEqual(open.panel);
    }
  });

  it('en Experta el dock está siempre, haya o no un panel elegido', () => {
    expect(workspaceChrome({ ...base, workspace: 'advanced' })).toEqual(workspaceChrome({ ...base, workspace: 'advanced', panelOpen: true }));
    expect(workspaceChrome({ ...base, workspace: 'advanced', hasPanels: false }).right).toBe(0);
  });

  it('en móvil la hoja quita alto, no ancho; tumbado vale el encuadre de serie', () => {
    const open = workspaceChrome({ ...base, narrow: true, height: 780, panelOpen: true });
    expect([open.left, open.right]).toEqual([0, 0]);
    expect(open.insets!.bottom).toBeGreaterThan(780 * 0.46);
    expect(workspaceChrome({ ...base, narrow: true, lying: true, height: 390 }).insets).toBeNull();
  });

  it('en un teléfono de pie reserva la fila del modo aunque el lienzo sea bajo', () => {
    // Un iPhone dentro de Studio deja 478 px: se tomaba por tumbado y el modo tapaba el rótulo.
    const phone = workspaceChrome({ ...base, narrow: true, height: 478 });
    expect(phone.insets!.top).toBeGreaterThan(phone.coveredTop + 30);
    // Con la hoja abierta esa fila se aparta, y al mirar no hay rótulo.
    expect(workspaceChrome({ ...base, narrow: true, height: 478, panelOpen: true }).coveredTop).toBeLessThan(phone.coveredTop);
    expect(workspaceChrome({ ...base, narrow: true, height: 478, viewMode: true }).insets!.top).toBeLessThan(phone.coveredTop);
  });
});

describe('la página en el hueco libre', () => {
  const insets = { top: 90, right: 16, bottom: 76, left: 420 };

  it('al ir a una página se le pasan los márgenes a Excalidraw', () => {
    const engine = fakeApi([frame('p1', 0, 0, 1080, 1080)]);
    const scroll = vi.spyOn(engine.api, 'scrollToContent');
    setPageInsets(engine.api, insets);
    goToPage(engine.api, 'p1');
    expect(scroll.mock.calls[0][1]).toMatchObject({ canvasOffsets: insets });
    setPageInsets(engine.api, null);
    expect(getPageInsets(engine.api)).toBeNull();
  });

  it('distingue la página encajada de la que alguien ha acercado o tapa un panel', () => {
    const engine = fakeApi([frame('p1', 0, 0, 1000, 1000)]);
    setPageInsets(engine.api, insets);
    const view = (zoom: number, scrollX: number) => {
      vi.spyOn(engine.api, 'getAppState').mockReturnValue({ ...engine.api.getAppState(), width: 1280, height: 800, zoom: { value: zoom }, scrollX, scrollY: 200 } as never);
    };
    view(0.6, 750);
    expect(pageIsClear(engine.api, 'p1', insets)).toBe(true);
    expect(isPageFitted(engine.api, 'p1')).toBe(true);
    view(0.6, 300);
    expect(pageIsClear(engine.api, 'p1', insets)).toBe(false);
    view(0.4, 1200);
    expect(isPageFitted(engine.api, 'p1')).toBe(false);
  });
});

describe('la página en el teléfono', () => {
  const insets = { top: 148, right: 12, bottom: 156, left: 12 };
  const phone = (width: number, height: number, w: number, h: number) => {
    const engine = fakeApi([frame('p1', 0, 0, w, h)]);
    engine.api.updateScene({ appState: { width, height } as never });
    setPageInsets(engine.api, insets);
    const scroll = vi.spyOn(engine.api, 'scrollToContent');
    goToPage(engine.api, 'p1');
    const o = (scroll.mock.calls[0] as unknown[])[1] as { minZoom: number; maxZoom: number; canvasOffsets: typeof insets };
    expect(o.minZoom).toBe(o.maxZoom);
    return { engine, zoom: o.minZoom, offsets: o.canvasOffsets };
  };

  it('llena el hueco en vez de bajar de 10 en 10 %', () => {
    // 658 - 148 - 156 = 354 px para 1350: 26 %, no 20 %.
    expect(phone(412, 658, 1080, 1350)).toMatchObject({ zoom: 0.26, offsets: insets });
  });

  it('si entera se vería diminuta, crece y va pegada arriba, con el rótulo a la vista', () => {
    const { zoom, offsets } = phone(393, 478, 1080, 1350);
    expect(zoom).toBe(0.17);
    // El hueco mide justo lo que la hoja: Excalidraw, que centra, la deja en `top`.
    expect(478 - offsets.top - offsets.bottom).toBeCloseTo(1350 * zoom);
    expect(offsets.top).toBe(insets.top);
    // Bajo la tira de páginas, como mucho un cuarto.
    expect((1350 * zoom - (478 - insets.top - insets.bottom)) / (1350 * zoom)).toBeLessThanOrEqual(0.25);
  });

  it('nunca pide menos del 10 %, que es lo mínimo de Excalidraw', () => {
    expect(phone(375, 372, 1080, 1920).zoom).toBe(0.1);
  });

  it('sabe si sigue donde la dejó, también cuando el pie va tapado', () => {
    const { engine, zoom } = phone(393, 478, 1080, 1350);
    vi.useFakeTimers({ now: Date.now() + 5000 });
    const put = (z: number, y: number) => engine.api.updateScene({ appState: { zoom: { value: z }, scrollX: (393 - 1080 * z) / 2 / z, scrollY: y / z } as never });
    put(zoom, 148);
    expect(isPageFitted(engine.api, 'p1')).toBe(true);
    put(zoom, 60);
    expect(isPageFitted(engine.api, 'p1')).toBe(false);
    put(0.4, 148);
    expect(isPageFitted(engine.api, 'p1')).toBe(false);
    vi.useRealTimers();
  });
});

describe('elementsBounds', () => {
  it('cuenta el giro y las líneas que van hacia atrás', () => {
    const turned = { ...member('a', '', 0, 0, 100, 20), angle: Math.PI / 2 };
    expect(elementsBounds([turned as never]).map(Math.round)).toEqual([40, -40, 60, 60]);
    const line = { ...member('b', '', 50, 50, 30, 10), points: [[0, 0], [-30, 10]] };
    expect(elementsBounds([line as never])).toEqual([20, 50, 50, 60]);
  });
});
