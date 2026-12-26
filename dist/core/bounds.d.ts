import type { SceneElement } from './excal';
/** La caja `[x1, y1, x2, y2]` de varios elementos en la escena, con su giro. */
export declare function elementsBounds(elements: readonly SceneElement[]): [number, number, number, number];
/**
 * Lo que cambia en un elemento al escalarlo, menos su sitio. Una línea, una
 * flecha o un trazo son sus puntos: escalando solo la caja se quedaban como estaban.
 */
export declare function scaled(e: SceneElement, kx: number, ky?: number): Partial<SceneElement>;
//# sourceMappingURL=bounds.d.ts.map