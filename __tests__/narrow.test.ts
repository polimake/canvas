import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { EXCALIDRAW_MOBILE, isExcalidrawMobile, isLyingPhone } from '../src/core/mobile';

describe('el modo móvil del lienzo', () => {
  it('cambia en los mismos números que Excalidraw', () => {
    const suyo = readFileSync(join(__dirname, '../vendor/excalidraw/packages/excalidraw/constants.ts'), 'utf8');
    const valor = (nombre: string) => Number(new RegExp(`${nombre} = (\\d+)`).exec(suyo)?.[1]);
    expect(EXCALIDRAW_MOBILE).toEqual({
      width: valor('MQ_MAX_WIDTH_PORTRAIT'),
      landscapeWidth: valor('MQ_MAX_WIDTH_LANDSCAPE'),
      landscapeHeight: valor('MQ_MAX_HEIGHT_LANDSCAPE'),
    });
  });

  it.each([
    ['teléfono de pie', 375, 619, true],
    ['teléfono tumbado', 932, 382, true],
    ['tableta de pie', 820, 1132, false],
    ['ventana ancha y baja', 1366, 400, false],
  ])('%s', (_nombre, ancho, alto, movil) => {
    expect(isExcalidrawMobile(ancho, alto)).toBe(movil);
  });

  it('un teléfono de pie dentro de una app es bajo, pero no está tumbado', () => {
    expect(isLyingPhone(932, 382)).toBe(true);
    expect(isLyingPhone(667, 327)).toBe(true);
    // Un iPhone 15 y un iPhone SE dentro de Studio.
    expect(isLyingPhone(393, 478)).toBe(false);
    expect(isLyingPhone(375, 372)).toBe(false);
  });
});
