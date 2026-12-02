// @vitest-environment jsdom
import { beforeAll, describe, expect, it, vi } from 'vitest';

/**
 * `customData.espaciado` (aire entre letras, em) y `roundness.value` (radio, px)
 * con el Excalidraw COMPILADO que usan Studio y el escritorio. Las pruebas del
 * fuente van en `vendor/excalidraw/packages/excalidraw`.
 *
 * jsdom no tiene canvas: aquí cada carácter mide medio em.
 */
let exportStoredSceneSvg: typeof import('../src/core/export').exportStoredSceneSvg;
let restoreScene: typeof import('../src/core/serialize').restoreScene;

beforeAll(async () => {
  let font = '20px Arial';
  const contexto = new Proxy({} as Record<string, unknown>, {
    get: (_t, clave) => {
      if (clave === 'measureText') return (t: string) => ({ width: Array.from(t).length * parseFloat(font) * 0.5 });
      if (clave === 'font') return font;
      if (clave === 'getImageData') return () => ({ data: new Uint8ClampedArray(4) });
      return () => undefined;
    },
    set: (_t, clave, valor) => {
      if (clave === 'font') font = String(valor);
      return true;
    },
  });
  HTMLCanvasElement.prototype.getContext = (() => contexto) as never;
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
  vi.stubGlobal('FontFace', class { load() { return Promise.resolve(this); } });
  Object.defineProperty(document, 'fonts', { configurable: true, value: { add() {}, has: () => true, check: () => true, load: async () => [] } });
  ({ exportStoredSceneSvg } = await import('../src/core/export'));
  ({ restoreScene } = await import('../src/core/serialize'));
}, 60_000);

const texto = (customData?: object, extra: object = {}) => ({
  id: 't', type: 'text', x: 0, y: 0, width: 10, height: 25, text: 'hola', originalText: 'hola',
  fontSize: 20, fontFamily: 2, lineHeight: 1.25, textAlign: 'left', verticalAlign: 'top',
  autoResize: true, strokeColor: '#111111', ...(customData ? { customData } : {}), ...extra,
});
const foto = (roundness: object | null, extra: object = {}) => ({
  id: 'i', type: 'image', x: 0, y: 0, width: 200, height: 100, fileId: 'f', status: 'saved', scale: [1, 1], roundness, ...extra,
});
const files = { f: { id: 'f', mimeType: 'image/png', dataURL: 'data:image/png;base64,AAAA', created: 1 } };

describe('aire entre letras y radio con el Excalidraw compilado', () => {
  it('al abrir una escena la caja se mide con el aire y nada se pierde', () => {
    const [sin, con, apretado] = restoreScene({
      elements: [texto(), texto({ espaciado: 0.4 }, { id: 'b' }), texto({ espaciado: -0.05 }, { id: 'c' })],
    }).elements as unknown as { width: number; customData?: object }[];
    expect(sin.width).toBe(40);
    expect(con.width).toBe(40 + 4 * 0.4 * 20);
    expect(con.customData).toEqual({ espaciado: 0.4 });
    expect(apretado.width).toBe(40 - 4 * 0.05 * 20);
    expect((restoreScene({ elements: [foto({ type: 3, value: 999 })] }).elements as unknown as { roundness: object }[])[0].roundness)
      .toEqual({ type: 3, value: 999 });
  });

  it('el SVG lleva letter-spacing solo si el texto trae espaciado', async () => {
    const de = async (el: object) => (await exportStoredSceneSvg({ elements: [el] })).querySelector('text')!;
    expect((await de(texto({ espaciado: -0.05 }))).getAttribute('letter-spacing')).toBe('-1px');
    expect((await de(texto())).hasAttribute('letter-spacing')).toBe(false);
    expect((await de(texto({ c2: 'frase' }))).hasAttribute('letter-spacing')).toBe(false);
  });

  it('una foto se recorta con el radio pedido, hasta medio lado', async () => {
    const rx = async (roundness: object) =>
      (await exportStoredSceneSvg({ elements: [foto(roundness)], files })).querySelector('clipPath[id^="image-clipPath"] rect')!.getAttribute('rx');
    expect(await rx({ type: 3, value: 999 })).toBe('50');
    expect(await rx({ type: 3, value: 12 })).toBe('12');
    expect(await rx({ type: 3 })).toBe('25');
  });
});
