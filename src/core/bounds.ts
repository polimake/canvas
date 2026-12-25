import type { SceneElement } from './excal';

/** La caja `[x1, y1, x2, y2]` de varios elementos en la escena, con su giro. */
export function elementsBounds(elements: readonly SceneElement[]): [number, number, number, number] {
  let x1 = Infinity;
  let y1 = Infinity;
  let x2 = -Infinity;
  let y2 = -Infinity;
  for (const e of elements) {
    // Una línea se guarda desde su primer punto: los demás pueden ir hacia atrás.
    const points = (e as { points?: readonly (readonly [number, number])[] }).points;
    const xs = points?.length ? points.map((p) => p[0]) : [0, e.width];
    const ys = points?.length ? points.map((p) => p[1]) : [0, e.height];
    const [l, r, t, b] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const cx = e.x + (l + r) / 2;
    const cy = e.y + (t + b) / 2;
    const cos = Math.abs(Math.cos(e.angle || 0));
    const sin = Math.abs(Math.sin(e.angle || 0));
    const hw = ((r - l) * cos + (b - t) * sin) / 2;
    const hh = ((r - l) * sin + (b - t) * cos) / 2;
    x1 = Math.min(x1, cx - hw);
    x2 = Math.max(x2, cx + hw);
    y1 = Math.min(y1, cy - hh);
    y2 = Math.max(y2, cy + hh);
  }
  return [x1, y1, x2, y2];
}

/**
 * Lo que cambia en un elemento al escalarlo, menos su sitio. Una línea, una
 * flecha o un trazo son sus puntos: escalando solo la caja se quedaban como estaban.
 */
export function scaled(e: SceneElement, kx: number, ky = kx): Partial<SceneElement> {
  type Point = readonly [number, number];
  const { points, fixedSegments, fontSize } = e as {
    points?: readonly Point[]; fixedSegments?: readonly { start: Point; end: Point }[] | null; fontSize?: number;
  };
  const by = (p: Point): Point => [p[0] * kx, p[1] * ky];
  return {
    width: e.width * kx,
    height: e.height * ky,
    ...(points ? { points: points.map(by) } : {}),
    ...(fixedSegments ? { fixedSegments: fixedSegments.map((s) => ({ ...s, start: by(s.start), end: by(s.end) })) } : {}),
    ...(typeof fontSize === 'number' ? { fontSize: Math.max(4, fontSize * ky) } : {}),
  } as Partial<SceneElement>;
}
