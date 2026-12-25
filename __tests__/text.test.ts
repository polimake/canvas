import { describe, it, expect, vi } from 'vitest';
import { excalMock, fakeApi, frame, member } from './helpers';

vi.mock('../src/core/excal', () => excalMock);

const { insertTextPreset, keepPastedTextInPage, contrastTextColor, TEXT_PRESETS } = await import('../src/core/text.js');
const { DEFAULT_LABELS } = await import('../src/ui/shared/labels.js');

describe('text presets', () => {
  it('presets anchor at distinct vertical positions (no exact overlap)', () => {
    const { api } = fakeApi([frame('p1', 0, 0, 1080, 1350)]);
    const h = insertTextPreset(api as any, 'heading', { pageId: 'p1' });
    const s = insertTextPreset(api as any, 'subheading', { pageId: 'p1' });
    const els = api.getSceneElements();
    const heading = els.find((e: any) => e.id === h);
    const sub = els.find((e: any) => e.id === s);
    expect(heading.y).not.toBe(sub.y);
    expect(heading.frameId).toBe('p1');
  });

  it('font size scales with the page width (64px at 1080 → 128px at 2160)', () => {
    const { api } = fakeApi([frame('wide', 0, 0, 2160, 2700)]);
    const id = insertTextPreset(api as any, 'heading', { pageId: 'wide' });
    const el = api.getSceneElements().find((e: any) => e.id === id);
    expect(el.fontSize).toBe(128);
  });

  it('text color contrasts with the page background (white text on dark paper)', () => {
    const { api } = fakeApi([
      frame('dark', 0, 0, 1080, 1350),
      {
        ...member('bg', 'dark', 0, 0, 1080, 1350),
        locked: true,
        backgroundColor: '#1e1e1e',
        customData: { c2: 'pageBackground' },
      },
    ]);
    const id = insertTextPreset(api as any, 'body', { pageId: 'dark' });
    const el = api.getSceneElements().find((e: any) => e.id === id);
    expect(el.strokeColor).toBe('#ffffff');
  });

  it('defaults to dark text on the default white paper', () => {
    const { api } = fakeApi([frame('p1', 0, 0, 1080, 1350)]);
    const id = insertTextPreset(api as any, 'heading', { pageId: 'p1' });
    const el = api.getSceneElements().find((e: any) => e.id === id);
    expect(el.strokeColor).toBe('#1e1e1e');
  });

  it('selects the inserted element so the user can retype immediately', () => {
    const { api, commits } = fakeApi([frame('p1', 0, 0, 1080, 1350)]);
    const id = insertTextPreset(api as any, 'heading', { pageId: 'p1' });
    const last = commits[commits.length - 1];
    expect(last.appState?.selectedElementIds).toEqual({ [id!]: true });
  });

  it('contrastTextColor: luminance threshold', () => {
    expect(contrastTextColor('#ffffff')).toBe('#1e1e1e');
    expect(contrastTextColor('#1e1e1e')).toBe('#ffffff');
    expect(contrastTextColor(null)).toBe('#1e1e1e');
    expect(contrastTextColor('garbage')).toBe('#1e1e1e');
  });

  it('every preset declares a distinct anchor', () => {
    const anchors = TEXT_PRESETS.map((p) => p.anchorY);
    expect(new Set(anchors).size).toBe(anchors.length);
  });

  it('escribe el texto de quien llama, y sin él (o vacío) el del preset', () => {
    // Lo que se escribe se guarda con el diseño: lo da quien tiene las etiquetas.
    const { api } = fakeApi([frame('p1', 0, 0, 1080, 1350)]);
    const textoDe = (id: string | null) => api.getSceneElements().find((e: any) => e.id === id).text;

    expect(textoDe(insertTextPreset(api as any, 'heading', { pageId: 'p1', text: 'Heading' }))).toBe('Heading');
    expect(textoDe(insertTextPreset(api as any, 'heading', { pageId: 'p1' }))).toBe('Título');
    expect(textoDe(insertTextPreset(api as any, 'body', { pageId: 'p1', text: '' }))).toBe('Escribe algo…');
  });

  it('las etiquetas de serie dicen lo mismo que los presets', () => {
    // Están escritos dos veces: aquí, que no puede importar de `ui/`, y en las
    // etiquetas, que es lo que pinta e inserta el editor.
    for (const preset of TEXT_PRESETS) {
      expect(DEFAULT_LABELS.text[preset.key], preset.key).toBe(preset.label);
      expect(DEFAULT_LABELS.text[`${preset.key}Text` as const], preset.key).toBe(preset.text);
    }
  });
});

describe('el texto pegado entra en la página', () => {
  const pegar = async (nuevos: any[], activa = 'p2') => {
    const { api, get, commits } = fakeApi([frame('p1', 0, 0, 1000, 1000), frame('p2', 1100, 0, 1000, 1000)]);
    keepPastedTextInPage(api, activa);
    api.updateScene({ elements: [...get(), ...nuevos] });
    await new Promise((r) => setTimeout(r));
    return { commits: commits.slice(1), de: (id: string) => { const e = get().find((x) => x.id === id); return [e.x, e.y, e.frameId]; } };
  };
  const texto = (id: string, x: number, y: number, mas = {}) => ({ ...member(id, null as never, x, y, 400, 50), type: 'text', ...mas });

  it('junto a un borde, sin salirse; varias líneas, juntas', async () => {
    const { de, commits } = await pegar([texto('a', 700, 930, { frameId: 'p1' }), texto('b', 750, 990, { width: 300 })]);
    expect([de('a'), de('b')]).toEqual([[600, 890, 'p1'], [650, 950, 'p1']]);
    expect(commits.map((c) => c.captureUpdate)).toEqual(['NEVER']);
  });

  it('en la mesa, a la página activa', async () => {
    const { de } = await pegar([texto('a', 300, 1500)]);
    expect(de('a')).toEqual([1100, 950, 'p2']);
  });

  it('lo que no es texto no se mueve', async () => {
    const { commits } = await pegar([member('e', null as never, 900, 0, 400, 400)]);
    expect(commits).toEqual([]);
  });
});
