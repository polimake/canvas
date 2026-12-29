// @vitest-environment jsdom
import { act, render } from '@testing-library/react';
import { useRef } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { lacksRoomForSlides } from '../src/core/mobile';
import { useIsNarrow } from '../src/ui/hooks/narrow';

function Sonda() {
  const ref = useRef<HTMLDivElement>(null);
  return <div ref={ref}>{[useIsNarrow(ref), useIsNarrow(ref, lacksRoomForSlides)].join()}</div>;
}

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

it.each([
  ['teléfono tumbado: cuenta también el alto', 932, 382, 'true,true'],
  ['tableta de pie: editor de escritorio, sin sitio para Presentación', 820, 1132, 'false,true'],
  ['portátil', 1366, 720, 'false,false'],
])('%s', (_nombre, width, height, esperado) => {
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ width, height } as DOMRect);
  expect(render(<Sonda />).container.textContent).toBe(esperado);
});

it('escondido mide 0 y se queda como estaba', () => {
  let medir = () => {};
  vi.stubGlobal('ResizeObserver', class { constructor(f: () => void) { medir = f; } observe() {} disconnect() {} });
  const caja = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ width: 1366, height: 720 } as DOMRect);
  const { container } = render(<Sonda />);
  caja.mockReturnValue({ width: 0, height: 0 } as DOMRect);
  act(() => medir());
  expect(container.textContent).toBe('false,false');
});
