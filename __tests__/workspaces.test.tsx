// @vitest-environment jsdom
import { useEffect, type ReactNode, type ButtonHTMLAttributes } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { excalMock, fakeApi, member, frame } from './helpers';
import { WORKSPACE_STORAGE_KEY } from '../src/ui/workspaces/preference';

let engine = fakeApi([member('shape', '', 20, 20, 100, 100)]);
const mounted = vi.fn();
const unmounted = vi.fn();
vi.mock('../src/core/excal', () => ({
  ...excalMock,
  MainMenu: Object.assign(({ children }: { children: ReactNode }) => <nav>{children}</nav>, {
    Group: ({ title, children }: { title: string; children: ReactNode }) => <div role="group" aria-label={title}>{children}</div>,
    Item: ({ onSelect, selected: _selected, shortcut: _shortcut, textStyle: _textStyle, ...props }:
      Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'onSelect'> & { onSelect?: () => void; selected?: boolean; shortcut?: string; textStyle?: unknown }) =>
      <button {...props} onClick={() => onSelect?.()} />,
    Separator: () => null,
    ItemCustom: ({ children, className }: { children: ReactNode; className?: string }) => <div className={className}>{children}</div>,
    DefaultItems: Object.fromEntries(['LoadScene', 'SaveToActiveFile', 'Export', 'SaveAsImage', 'ClearCanvas', 'SearchMenu', 'ToggleTheme', 'Help'].map(name => [name, () => null])),
  }),
  Excalidraw: function Engine({ excalidrawAPI, children, gridModeEnabled, theme }: { excalidrawAPI: (api: unknown) => void; children: ReactNode; gridModeEnabled?: boolean; theme?: string }) {
    useEffect(() => {
      mounted();
      excalidrawAPI(engine.api);
      return unmounted;
    }, []);
    return <div data-testid="engine" data-grid={gridModeEnabled} data-theme={theme}>{children}</div>;
  },
}));
const { Canvas2Editor } = await import('../src/ui/editor/Canvas2');
/** Un contenedor de escritorio: en jsdom todo mide 0 y saldría la distribución de móvil. */
const escritorio = (width = 1600) => vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(
  { x: 0, y: 0, left: 0, top: 0, right: width, bottom: 900, width, height: 900, toJSON: () => ({}) } as DOMRect,
);
const choose = (name: string) => fireEvent.click(screen.getByRole('menuitemradio', { name }));
const checked = (name: string) => screen.getByRole('menuitemradio', { name }).getAttribute('aria-checked');

beforeEach(() => {
  localStorage.clear();
  HTMLElement.prototype.scrollIntoView = vi.fn();
  engine = fakeApi([member('shape', '', 20, 20, 100, 100)]);
  mounted.mockClear();
  unmounted.mockClear();
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe('workspace switching', () => {
  it('preserves the engine, scene, selection and history across menu choices', () => {
    escritorio();
    engine.setSelected(['shape']);
    const onChange = vi.fn();
    const onSceneChange = vi.fn();
    const { container } = render(<Canvas2Editor onWorkspaceChange={onChange} onSceneChange={onSceneChange}
      library={<div>Media from host</div>} componentsPanel={<div>Saved components</div>} />);
    const surface = screen.getByTestId('engine');
    const scene = engine.get();
    const state = engine.api.getAppState();
    const history = [...engine.commits];
    choose('Experta');
    expect(container.querySelector('[data-workspace="advanced"]')).toBeTruthy();
    expect(screen.getByText('Saved components')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Archivos' }));
    expect(screen.getByText('Media from host')).toBeTruthy();
    expect(surface.getAttribute('data-grid')).toBe('false');
    choose('Canva');
    expect(surface.hasAttribute('data-grid')).toBe(false);
    choose('Libre');
    expect(container.querySelector('[data-workspace="excalidraw"]')).toBeTruthy();
    expect(screen.getByTestId('engine')).toBe(surface);
    expect(mounted).toHaveBeenCalledTimes(1);
    expect(unmounted).not.toHaveBeenCalled();
    expect(engine.get()).toBe(scene);
    expect(engine.api.getAppState()).toBe(state);
    expect(engine.commits).toEqual(history);
    expect(onSceneChange).not.toHaveBeenCalled();
    expect(onChange.mock.calls).toEqual([['advanced'], ['design'], ['excalidraw']]);
  });

  it('lets a controlled host accept a choice, and remembers only what the user picks', () => {
    const onChange = vi.fn();
    const { rerender } = render(<Canvas2Editor workspace="design" onWorkspaceChange={onChange} />);
    // Lo que impone el host (un diseño que se abre así) no es gusto del navegador.
    expect(localStorage.getItem(WORKSPACE_STORAGE_KEY)).toBeNull();
    choose('Experta');
    expect(onChange).toHaveBeenCalledWith('advanced');
    expect(checked('Canva')).toBe('true');
    expect(localStorage.getItem(WORKSPACE_STORAGE_KEY)).toBe('advanced');
    rerender(<Canvas2Editor workspace="advanced" onWorkspaceChange={onChange} />);
    expect(checked('Experta')).toBe('true');
    rerender(<Canvas2Editor workspace="slides" onWorkspaceChange={onChange} />);
    expect(localStorage.getItem(WORKSPACE_STORAGE_KEY)).toBe('advanced');
    expect(mounted).toHaveBeenCalledTimes(1);
  });

  it('keeps translated choices in the menu without a toolbar or hide button', () => {
    escritorio();
    const { container } = render(<Canvas2Editor defaultWorkspace="advanced" library={<div>Assets</div>}
      labels={{ workspace: { label: 'Workspace', advanced: 'Advanced', hidePanels: 'Hide', showPanels: 'Show' } }} />);
    expect(screen.getByRole('group', { name: 'Workspace' })).toBeTruthy();
    expect(checked('Advanced')).toBe('true');
    expect(container.querySelector('.canvas2-workspace-header')).toBeNull();
    expect(screen.queryByRole('combobox')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Hide' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Show' })).toBeNull();
    expect(screen.getByRole('complementary')).toBeTruthy();
  });

  // Excalidraw's Spanish has no string for its frame tool, so the menu entry read
  // "Frame tool" in a Spanish editor. The stylesheet paints the editor's own label
  // over it, and reads it from this custom property.
  it('hands the frame tool label to the stylesheet in the editor language', () => {
    const { container, rerender } = render(<Canvas2Editor />);
    const root = () => container.querySelector('[data-canvas2]') as HTMLElement;
    expect(root().style.getPropertyValue('--c2-frame-tool')).toBe('"Marco"');
    rerender(<Canvas2Editor labels={{ workspace: { frameTool: 'Frame tool' } }} />);
    expect(root().style.getPropertyValue('--c2-frame-tool')).toBe('"Frame tool"');
  });

  it('Exportar va junto, con seis botones cortos que el lector lee enteros', () => {
    render(<Canvas2Editor pages />);
    const grupo = screen.getByRole('group', { name: 'Exportar' });
    const botones = [...grupo.querySelectorAll('button')];
    expect(botones.map((b) => b.textContent)).toEqual(['PNG', 'PNG · todas', 'SVG', 'PDF', 'PowerPoint', 'Plantilla']);
    expect(botones[1].getAttribute('aria-label')).toBe('PNG · todas las páginas');
  });

  it('el tema del lienzo se elige en un desplegable', () => {
    const onChange = vi.fn();
    render(<Canvas2Editor themeChoice={{ value: 'app', onChange }} />);
    const tema = screen.getByRole('combobox', { name: 'Tema del lienzo' }) as HTMLSelectElement;
    expect([...tema.options].map((o) => o.text)).toEqual(['Como la app', 'Claro', 'Oscuro']);
    fireEvent.change(tema, { target: { value: 'dark' } });
    expect(onChange).toHaveBeenCalledWith('dark');
  });

  it('keeps host insertion slots out of read-only previews (switching workspace is allowed)', () => {
    render(<Canvas2Editor viewMode library={<div>Assets</div>} componentsPanel={<div>Components</div>}
      agentPanel={<div>Agent conversation</div>} />);
    expect(screen.queryByRole('complementary')).toBeNull();
    expect(screen.queryByText('Assets')).toBeNull();
    expect(screen.queryByText('Components')).toBeNull();
    expect(screen.queryByText('Agent conversation')).toBeNull();
  });

  it('offers the host agent in both workspaces without remounting the editor', () => {
    escritorio();
    render(<Canvas2Editor library={<div>Assets</div>} agentPanel={<div>Agent conversation</div>}
      labels={{ dock: { agent: 'Assistant' } }} />);
    expect(screen.queryByText('Agent conversation')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Assistant' }));
    expect(screen.getByRole('region', { name: 'Assistant' }).textContent).toContain('Agent conversation');
    choose('Experta');
    fireEvent.click(screen.getByRole('button', { name: 'Assistant' }));
    expect(screen.getByText('Agent conversation')).toBeTruthy();
    expect(mounted).toHaveBeenCalledTimes(1);
    expect(unmounted).not.toHaveBeenCalled();
  });

  it.each([undefined, 'invalid'])('defaults to Excalidraw for a missing or invalid preference (%s)', (saved) => {
    if (saved) localStorage.setItem(WORKSPACE_STORAGE_KEY, saved);
    render(<Canvas2Editor />);
    expect(checked('Libre')).toBe('true');
  });

  it('remembers the selection on remount, including the page editor', () => {
    const { unmount } = render(<Canvas2Editor />);
    choose('Experta');
    expect(localStorage.getItem(WORKSPACE_STORAGE_KEY)).toBe('advanced');
    unmount();
    render(<Canvas2Editor pages />);
    expect(checked('Experta')).toBe('true');
    choose('Canva');
    expect(localStorage.getItem(WORKSPACE_STORAGE_KEY)).toBe('design');
  });

  it('still switches when browser storage is unavailable', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked'); });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked'); });
    render(<Canvas2Editor />);
    choose('Experta');
    expect(checked('Experta')).toBe('true');
  });
});


it('waits for hydration and opens the page selected in the preview', () => {
  const frames = [frame('p1', 0, 0, 300, 400), frame('p2', 420, 0, 300, 400), frame('p3', 840, 0, 300, 400)];
  engine = fakeApi([]);
  const scroll = vi.spyOn(engine.api, 'scrollToContent');
  const active = vi.fn();
  render(<Canvas2Editor pages initialScene={{ elements: frames as never }} initialPageIndex={2} onActivePageChange={active} />);
  expect(scroll).not.toHaveBeenCalled();
  expect(engine.get()).toEqual([]);
  act(() => { engine.api.updateScene({ elements: frames }); });
  expect(scroll).toHaveBeenCalledWith(expect.objectContaining({ id: 'p3' }), expect.anything());
  expect(active).toHaveBeenLastCalledWith('p3');
  expect(engine.get().filter((element) => element.type === 'frame')).toHaveLength(3);
});

it('clamps a preview page that was removed before entering the editor', () => {
  engine = fakeApi([frame('p1', 0, 0, 300, 400), frame('p2', 420, 0, 300, 400)]);
  const active = vi.fn();
  render(<Canvas2Editor pages initialPageIndex={8} onActivePageChange={active} />);
  act(() => { engine.api.updateScene({ elements: engine.get() }); });
  expect(active).toHaveBeenLastCalledWith('p2');
});

describe('dark theme', () => {
  const tema = (c: HTMLElement) => c.querySelector('[data-canvas2]')?.getAttribute('data-canvas2-theme');
  it('Experta abre en oscuro mientras nadie elija tema; elegido, manda lo elegido', () => {
    const { container, rerender } = render(<Canvas2Editor workspace="advanced" pages />);
    expect(tema(container)).toBe('dark');
    rerender(<Canvas2Editor workspace="advanced" pages theme="light" themeChoice={{ value: 'app', onChange: vi.fn() }} />);
    expect(tema(container)).toBe('dark');
    rerender(<Canvas2Editor workspace="advanced" pages theme="light" themeChoice={{ value: 'light', onChange: vi.fn() }} />);
    expect(tema(container)).toBe('light');
    rerender(<Canvas2Editor workspace="advanced" pages theme="light" />);
    expect(tema(container)).toBe('light');
    rerender(<Canvas2Editor workspace="design" pages />);
    expect(tema(container)).not.toBe('dark');
  });

  it('keeps a page design in its real colours: dark chrome, light scene', () => {
    const { container, unmount } = render(<Canvas2Editor theme="dark" pages />);
    // El oscuro de Excalidraw invierte el lienzo: un diseño rojo salía rosa.
    expect(screen.getByTestId('engine').getAttribute('data-theme')).toBe('light');
    expect(container.querySelector('[data-canvas2]')?.getAttribute('data-canvas2-theme')).toBe('dark');
    unmount();
    // Una pizarra sin páginas conserva el modo noche nativo.
    render(<Canvas2Editor theme="dark" />);
    expect(screen.getByTestId('engine').getAttribute('data-theme')).toBe('dark');
  });
});

describe('paneles', () => {
  it('Canva abre en Elementos, y lo que se cierra se queda cerrado', () => {
    escritorio();
    render(<Canvas2Editor workspace="design" pages />);
    expect(screen.getByRole('region', { name: 'Elementos' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Elementos' }));
    expect(screen.queryByRole('region', { name: 'Elementos' })).toBeNull();
  });

  it('Experta lleva las páginas en pestañas: se cambia, se añade y se renombra', () => {
    escritorio();
    engine = fakeApi([frame('p1', 0, 0, 300, 400), frame('p2', 420, 0, 300, 400)]);
    const active = vi.fn();
    const { container } = render(<Canvas2Editor workspace="advanced" pages onActivePageChange={active} />);
    act(() => { engine.api.updateScene({ elements: engine.get() }); });
    const tabs = () => [...container.querySelectorAll<HTMLButtonElement>('.canvas2-adv-tabs > div > button')];
    expect(tabs()).toHaveLength(2);
    expect(container.querySelector('[data-canvas2-pages]')).toBeNull();
    fireEvent.click(tabs()[1]);
    expect(active).toHaveBeenLastCalledWith('p2');
    expect(tabs()[1].getAttribute('aria-pressed')).toBe('true');
    fireEvent.doubleClick(tabs()[1]);
    const input = container.querySelector<HTMLInputElement>('.canvas2-adv-tabs input')!;
    fireEvent.change(input, { target: { value: 'Portada' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(engine.get().find((e) => e.id === 'p2')?.name).toBe('Portada');
    fireEvent.click(container.querySelector('.canvas2-adv-add')!);
    expect(engine.get().filter((e) => e.type === 'frame' && !e.isDeleted)).toHaveLength(3);
  });
});

describe('Presentación', () => {
  it('pone el cromo de Slides sobre el MISMO motor y guarda las notas en la página', () => {
    // Un contenedor de escritorio: a menos de 861 px el espacio cae a Diseño (móvil).
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(
      { x: 0, y: 0, left: 0, top: 0, right: 1600, bottom: 900, width: 1600, height: 900, toJSON: () => ({}) } as DOMRect,
    );
    engine = fakeApi([frame('p1', 0, 0, 1920, 1080), frame('p2', 1968, 0, 1920, 1080)]);
    const { container } = render(<Canvas2Editor pages onWorkspaceChange={vi.fn()} />);
    act(() => { engine.api.updateScene({ elements: engine.get() }); });
    const surface = screen.getByTestId('engine');
    choose('Presentación');
    expect(container.querySelector('[data-workspace="slides"]')).toBeTruthy();
    expect(screen.getByTestId('engine')).toBe(surface);
    expect(mounted).toHaveBeenCalledTimes(1);
    expect(unmounted).not.toHaveBeenCalled();
    expect(screen.getByRole('menubar', { name: 'Menús de la presentación' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Diapositiva 1' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Diapositiva 2' })).toBeTruthy();
    // La tira de páginas y la barra de la página son las de los otros espacios.
    expect(container.querySelector('[data-canvas2-pages]')).toBeNull();
    expect(container.querySelector('[data-testid="canvas2-page-actions"]')).toBeNull();

    const notes = screen.getByRole('textbox', { name: 'Notas del orador' });
    const before = engine.commits.length;
    fireEvent.focus(notes);
    fireEvent.change(notes, { target: { value: 'Abrir con la pregunta' } });
    expect(engine.commits.length).toBe(before);
    fireEvent.blur(notes);
    expect(engine.commits.length).toBe(before + 1);
    const withNotes = engine.get().filter((e) => e.customData?.c2notes === 'Abrir con la pregunta');
    expect(withNotes).toHaveLength(1);
    expect(withNotes[0].type).toBe('frame');
  });

  it('sin páginas (pizarra libre) se pinta como Diseño y conserva la elección', () => {
    localStorage.setItem(WORKSPACE_STORAGE_KEY, 'slides');
    const { container } = render(<Canvas2Editor />);
    expect(container.querySelector('[data-workspace="design"]')).toBeTruthy();
    expect(screen.queryByRole('menubar')).toBeNull();
    expect(localStorage.getItem(WORKSPACE_STORAGE_KEY)).toBe('slides');
  });
});
