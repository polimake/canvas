// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, renderHook } from '@testing-library/react';
import { excalMock, fakeApi, frame } from './helpers';

vi.mock('../src/core/excal', () => excalMock);

const { useRepaintImagesOnLoad } = await import('../src/ui/workspaces/slides/useRepaintImagesOnLoad.js');

/**
 * polimake/desktop#710: al abrir un diseño directamente en Presentación, una
 * foto se quedaba como hueco hasta recargar. Cuando una foto termina de cargar,
 * sus imágenes tienen que ser otro objeto (eso hace que Excalidraw las pinte
 * otra vez), pero iguales y con la misma versión: si no, abrir el diseño contaba
 * como un cambio y se reescribía el fichero (polimake/desktop#819).
 */
let decodes: Array<{ src: string; resolve: () => void; reject: () => void }> = [];

beforeEach(() => {
  decodes = [];
  class FakeImage {
    src = '';
    decode() {
      return new Promise<void>((resolve, reject) => decodes.push({ src: this.src, resolve, reject }));
    }
  }
  vi.stubGlobal('Image', FakeImage);
  vi.useFakeTimers();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const image = (id: string, fileId: string) => ({ id, type: 'image', fileId, version: 1, x: 0, y: 0, width: 10, height: 10 });

describe('useRepaintImagesOnLoad', () => {
  it('al cargar una foto, repinta sus imágenes dos veces y nada más, sin cambiar el diseño', async () => {
    const initial = [frame('p', 0, 0, 100, 100), image('i1', 'f1'), image('i2', 'f2')];
    const before = structuredClone(initial);
    const { api, get, commits } = fakeApi(
      initial,
      { f1: { id: 'f1', dataURL: 'http://x/f1.png' }, f2: { id: 'f2', dataURL: 'http://x/f2.png' } },
    );
    renderHook(() => useRepaintImagesOnLoad(api as never));
    expect(decodes.map((d) => d.src)).toEqual(['http://x/f1.png', 'http://x/f2.png']);

    decodes[0]!.resolve();
    await vi.advanceTimersByTimeAsync(0);
    const [, first] = get();
    expect(get().map((e: any, i: number) => e === initial[i])).toEqual([true, false, true]);

    // La segunda pasada, por si Excalidraw acabó de cargar la suya después.
    await vi.advanceTimersByTimeAsync(400);
    expect(commits).toHaveLength(2);
    expect(get()[1]).not.toBe(first);
    // Ni una versión de más: quien guarda no ve ningún cambio.
    expect(get()).toEqual(before);
    // Nunca al deshacer.
    expect(commits.every((c: any) => c.captureUpdate === excalMock.CaptureUpdateAction.NEVER)).toBe(true);
  });

  it('cada foto se mira una sola vez, también las que llegan después', async () => {
    const { api, notify } = fakeApi([image('i1', 'f1')], { f1: { id: 'f1', dataURL: 'http://x/f1.png' } });
    renderHook(() => useRepaintImagesOnLoad(api as never));
    notify();
    expect(decodes).toHaveLength(1);
    api.addFiles([{ id: 'f2', dataURL: 'http://x/f2.png' }]);
    notify();
    expect(decodes.map((d) => d.src)).toEqual(['http://x/f1.png', 'http://x/f2.png']);
  });

  it('una foto que no carga, o sin imagen en la escena, no toca nada', async () => {
    const { api, commits } = fakeApi([image('i1', 'f1')], {
      f1: { id: 'f1', dataURL: 'http://x/f1.png' },
      huerfana: { id: 'huerfana', dataURL: 'http://x/h.png' },
    });
    renderHook(() => useRepaintImagesOnLoad(api as never));
    decodes[0]!.reject();
    decodes[1]!.resolve();
    await vi.advanceTimersByTimeAsync(1000);
    expect(commits).toHaveLength(0);
  });

  it('al desmontar no vuelve a pintar', async () => {
    const { api, commits } = fakeApi([image('i1', 'f1')], { f1: { id: 'f1', dataURL: 'http://x/f1.png' } });
    const { unmount } = renderHook(() => useRepaintImagesOnLoad(api as never));
    decodes[0]!.resolve();
    await vi.advanceTimersByTimeAsync(0);
    expect(commits).toHaveLength(1);
    unmount();
    await vi.advanceTimersByTimeAsync(1000);
    expect(commits).toHaveLength(1);
  });
});
