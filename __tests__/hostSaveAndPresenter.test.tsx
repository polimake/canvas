// @vitest-environment jsdom
import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { CanvasMenuProps } from '../src/ui/navigation/CanvasMenu';
import { excalMock, fakeApi, frame } from './helpers';

vi.mock('../src/core/excal', () => {
  const Item = ({ onSelect, selected: _s, shortcut: _c, textStyle: _t, ...props }:
    Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'onSelect'> & { onSelect?: () => void; selected?: boolean; shortcut?: string; textStyle?: unknown }) =>
    <button {...props} onClick={() => onSelect?.()} />;
  return {
    ...excalMock,
    MainMenu: Object.assign(({ children }: { children: ReactNode }) => <nav>{children}</nav>, {
      Group: ({ title, children }: { title: string; children: ReactNode }) => <div role="group" aria-label={title}>{children}</div>,
      Item,
      ItemCustom: ({ children }: { children: ReactNode }) => <div>{children}</div>,
      Separator: () => null,
      DefaultItems: Object.fromEntries(['LoadScene', 'SaveToActiveFile', 'Export', 'SaveAsImage', 'ClearCanvas', 'SearchMenu', 'ToggleTheme', 'Help']
        .map((name) => [name, () => <span>{name}</span>])),
    }),
  };
});
const downloadBlob = vi.fn();
vi.mock('../src/core/export', async (original) => ({
  ...await original<object>(),
  exportScenePng: async () => new Blob(['png']),
  downloadBlob: (...args: unknown[]) => downloadBlob(...args),
}));
const { CanvasMenu } = await import('../src/ui/navigation/CanvasMenu');
const { PresentButton } = await import('../src/ui/workspaces/slides/PresentButton');
const { runCanvasExport } = await import('../src/ui/shared/exportActions');
const { mergeLabels } = await import('../src/ui/shared/labels');

afterEach(() => { cleanup(); downloadBlob.mockReset(); });
const api = () => fakeApi([frame('p1', 'Uno', 0, 0, 100, 100)]).api;
const menu = (props: Partial<CanvasMenuProps>) => render(<CanvasMenu api={api()} {...props} />);

describe('saveFile', () => {
  it('offers export by default, and hides it with null', () => {
    menu({ pages: true });
    expect(screen.getByRole('group', { name: 'Exportar' })).toBeTruthy();
    cleanup();
    menu({ pages: true, saveFile: null });
    expect(screen.queryByRole('group', { name: 'Exportar' })).toBeNull();
  });

  it('does the same with the free-canvas menu', () => {
    menu({ pages: false });
    expect(screen.getByText('SaveAsImage')).toBeTruthy();
    cleanup();
    menu({ pages: false, saveFile: null });
    for (const name of ['SaveToActiveFile', 'Export', 'SaveAsImage']) expect(screen.queryByText(name)).toBeNull();
    expect(screen.getByText('ClearCanvas')).toBeTruthy();
  });
});

describe('cancelar al guardar', () => {
  it('no cuenta como exportado, y deja de preguntar por las páginas que quedan', async () => {
    const saveFile = vi.fn(async () => false);
    const dos = fakeApi([frame('p1', 'Uno', 0, 0, 100, 100), frame('p2', 'Dos', 200, 0, 100, 100)]).api;
    expect(await runCanvasExport(dos, 'png-all', { saveFile, fallbackName: 'x' })).toEqual([]);
    expect(saveFile).toHaveBeenCalledTimes(1);
  });
});

describe('saveFolder', () => {
  const two = () => fakeApi([frame('p1', 'Uno', 0, 0, 100, 100), frame('p2', 'Dos', 200, 0, 100, 100)]).api;
  const run = async (kind: 'png' | 'png-all', folder: unknown, doc = two()) => {
    const saveFile = vi.fn(async () => true), inFolder = vi.fn(async () => true);
    const saveFolder = vi.fn(async () => (folder === 'yes' ? inFolder : folder) as never);
    const files = await runCanvasExport(doc, kind, { saveFile, saveFolder, fallbackName: 'x', title: 'Cartel: 1' });
    return [files.length, saveFolder.mock.calls, inFolder.mock.calls.length, saveFile.mock.calls.length];
  };
  it('pregunta una vez, con el nombre del diseño, y guarda ahí todas las páginas', async () => {
    expect(await run('png-all', 'yes')).toEqual([2, [['Cartel- 1']], 2, 0]);
  });
  it('si se cancela no exporta nada', async () => {
    expect(await run('png-all', null)).toEqual([0, [['Cartel- 1']], 0, 0]);
  });
  it('si el host no puede, guarda una a una', async () => {
    expect(await run('png-all', undefined)).toEqual([2, [['Cartel- 1']], 0, 2]);
  });
  it('no hace falta para una sola página', async () => {
    expect(await run('png', 'yes')).toEqual([1, [], 0, 1]);
    expect(await run('png-all', 'yes', api())).toEqual([1, [], 0, 1]);
  });
});

describe('slides.presenterView', () => {
  const open = (props: object) => {
    render(<PresentButton labels={mergeLabels(undefined)} shortcut="F5" onPresent={() => {}} {...props} />);
    fireEvent.click(screen.getByRole('button', { expanded: false }));
  };
  it('is offered by default, and hidden with false', () => {
    open({});
    expect(screen.getByText('Vista del orador')).toBeTruthy();
    cleanup();
    open({ presenterView: false });
    expect(screen.queryByText('Vista del orador')).toBeNull();
    expect(screen.getAllByText('Presentar').length).toBeGreaterThan(0);
  });
});

describe('exporting', () => {
  // `frame` de helpers llama a la página como a su id.
  it('downloads by default', async () => {
    expect(await runCanvasExport(api(), 'png', { activePageId: 'p1', fallbackName: 'x' })).toEqual(['p1.png']);
    expect(downloadBlob).toHaveBeenCalledWith(expect.any(Blob), 'p1.png');
  });

  it('hands the file to the host, waits for it and lets its error through', async () => {
    let done = false;
    const saveFile = async () => { await Promise.resolve(); done = true; };
    await runCanvasExport(api(), 'png', { fallbackName: 'x', saveFile });
    expect(done).toBe(true);
    expect(downloadBlob).not.toHaveBeenCalled();
    await expect(runCanvasExport(api(), 'png', { fallbackName: 'x', saveFile: () => Promise.reject(new Error('no')) })).rejects.toThrow('no');
  });
});
