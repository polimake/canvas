// @vitest-environment jsdom
//
// Un diseño que es una presentación se abre en Presentación para todos: la
// marca `workspace: 'slides'` va en la escena (core/workspace.ts). El editor la
// lee al abrir, la cambia con lo que elige quien edita o al importar
// diapositivas, y se la da al host para guardarla.
import { useEffect, type ReactNode, type ButtonHTMLAttributes } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { excalMock, fakeApi, frame } from './helpers';
import { WORKSPACE_STORAGE_KEY } from '../src/ui/workspaces/preference';
import { sceneOpensInSlides, withSceneWorkspace } from '../src/core/workspace';
import type { Canvas2Controls } from '../src/ui/editor/Canvas2';

let engine = fakeApi([]);
vi.mock('../src/core/excal', () => ({
  ...excalMock,
  MainMenu: Object.assign(({ children }: { children: ReactNode }) => <nav>{children}</nav>, {
    Group: ({ title, children }: { title: string; children: ReactNode }) => <div role="group" aria-label={title}>{children}</div>,
    Item: ({ onSelect, selected: _s, shortcut: _sh, textStyle: _t, ...props }:
      Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'onSelect'> & { onSelect?: () => void; selected?: boolean; shortcut?: string; textStyle?: unknown }) =>
      <button {...props} onClick={() => onSelect?.()} />,
    Separator: () => null,
    DefaultItems: Object.fromEntries(['LoadScene', 'SaveToActiveFile', 'Export', 'SaveAsImage', 'ClearCanvas', 'SearchMenu', 'ToggleTheme', 'Help'].map(name => [name, () => null])),
  }),
  Excalidraw: function Engine({ excalidrawAPI, children }: { excalidrawAPI: (api: unknown) => void; children: ReactNode }) {
    useEffect(() => { excalidrawAPI(engine.api); }, []);
    return <div data-testid="engine" className="excalidraw">{children}</div>;
  },
}));
const { Canvas2Editor } = await import('../src/ui/editor/Canvas2');

const choose = (name: string) => fireEvent.click(screen.getAllByRole('menuitemradio', { name })[0]);
const shown = (container: HTMLElement) => container.querySelector('[data-workspace]')?.getAttribute('data-workspace');

function mount(props: Partial<Parameters<typeof Canvas2Editor>[0]> = {}) {
  let controls: Canvas2Controls | null = null;
  const onWorkspaceChange = vi.fn();
  const view = render(
    <Canvas2Editor pages onWorkspaceChange={onWorkspaceChange}
      onReady={(_api, c) => { controls = c; }} {...props} />,
  );
  return { ...view, onWorkspaceChange, controls: () => controls as unknown as Canvas2Controls };
}

beforeEach(() => {
  localStorage.clear();
  HTMLElement.prototype.scrollIntoView = vi.fn();
  engine = fakeApi([frame('p1', 0, 0, 1920, 1080, { customData: { c2page: { index: 0 } } })]);
  Object.assign(engine.api, { setActiveTool: vi.fn(), toggleSidebar: vi.fn() });
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
  // Escritorio: a menos de 861 px Presentación cae a Diseño.
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(
    { x: 0, y: 0, left: 0, top: 0, right: 1600, bottom: 900, width: 1600, height: 900, toJSON: () => ({}) } as DOMRect,
  );
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe('la marca de presentación (core/workspace)', () => {
  it('solo cuenta `slides`, y una escena sin marca o rara no', () => {
    expect(sceneOpensInSlides({ workspace: 'slides' })).toBe(true);
    for (const scene of [{ workspace: 'advanced' }, { elements: [] }, null, undefined, 'slides', [1]]) {
      expect(sceneOpensInSlides(scene)).toBe(false);
    }
  });

  it('pone, quita o deja la marca', () => {
    expect(withSceneWorkspace({ a: 1 }, true)).toEqual({ a: 1, workspace: 'slides' });
    expect(withSceneWorkspace({ a: 1, workspace: 'slides' }, false)).toEqual({ a: 1 });
    expect(withSceneWorkspace({ a: 1, workspace: 'slides' }, undefined)).toEqual({ a: 1, workspace: 'slides' });
  });
});

describe('Canvas2 y el diseño que se abre en Presentación', () => {
  it('una escena marcada abre en Presentación aunque el navegador recuerde otro espacio, sin tocar ese gusto', () => {
    localStorage.setItem(WORKSPACE_STORAGE_KEY, 'advanced');
    const { container, controls } = mount({ initialScene: { elements: [], workspace: 'slides' } });
    expect(shown(container)).toBe('slides');
    expect(controls().opensInSlides()).toBe(true);
    expect(localStorage.getItem(WORKSPACE_STORAGE_KEY)).toBe('advanced');
  });

  it('una escena sin marca abre en lo que recuerde el navegador', () => {
    localStorage.setItem(WORKSPACE_STORAGE_KEY, 'advanced');
    const { container, controls } = mount({ initialScene: { elements: [] } });
    expect(shown(container)).toBe('advanced');
    expect(controls().opensInSlides()).toBe(false);
  });

  it('elegir Presentación la pone, y dejarla la quita, en lo que se da al host', () => {
    localStorage.setItem(WORKSPACE_STORAGE_KEY, 'design');
    const { container, controls, onWorkspaceChange } = mount({ initialScene: { elements: [] } });
    choose('Presentación');
    expect(shown(container)).toBe('slides');
    expect(onWorkspaceChange).toHaveBeenLastCalledWith('slides');
    expect(controls().opensInSlides()).toBe(true);
    expect(controls().withWorkspace({ elements: [] })).toEqual({ elements: [], workspace: 'slides' });

    choose('Canva');
    expect(onWorkspaceChange).toHaveBeenLastCalledWith('design');
    expect(controls().opensInSlides()).toBe(false);
    expect(controls().withWorkspace({ elements: [], workspace: 'slides' })).toEqual({ elements: [] });
  });

  it('importar diapositivas hace del diseño una presentación', async () => {
    // En Presentación solo por gusto de este navegador: el diseño aún no lo es.
    localStorage.setItem(WORKSPACE_STORAGE_KEY, 'slides');
    const load = vi.fn(async () => ({ elements: [] }));
    const { container, controls } = mount({
      initialScene: { elements: [] },
      slides: { importSlides: { accept: '.pptx', load } },
    });
    expect(shown(container)).toBe('slides');
    expect(controls().opensInSlides()).toBe(false);
    const input = container.querySelector('input[type="file"]') as HTMLInputElement;
    await act(async () => {
      fireEvent.change(input, { target: { files: [new File(['x'], 'deck.pptx')] } });
    });
    expect(load).toHaveBeenCalledTimes(1);
    expect(controls().opensInSlides()).toBe(true);
  });
});
