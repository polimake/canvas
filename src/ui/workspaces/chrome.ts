import { MOBILE_CHROME_HEIGHT, MOBILE_TOOLBAR_HEIGHT } from '../../core/mobile';
import type { PageInsets } from '../../core/pages';
import type { CanvasWorkspace } from './types';

/**
 * Cuánto ocupa el cromo de cada vista. Los paneles van ENCIMA del lienzo y no a
 * su lado: si le quitaran ancho, por debajo de 730 px Excalidraw saltaría a su
 * distribución de móvil con la pantalla a 1024 (`core/mobile.ts`). Con estas
 * medidas la página se encaja en lo que queda libre y las piezas flotantes
 * (canvas2.css, `--c2-left` y `--c2-right`) no se meten debajo de un panel.
 */
const RAIL = 84;
const GAP = 12;
/** Experta: columna de herramientas, barra de opciones, pestañas y barra de estado, con su junta de 2 px. */
const TOOLS = 42;
const OPTIONS_BAR = 42;
const PAGE_TABS = 32;
const STATUS_BAR = 28;
/** Lo que ocupa el rótulo de la página sobre su marco. */
const PAGE_LABEL = 34;

/** Por debajo, los paneles se estrechan; con pantalla de sobra, se ensanchan. */
export const isCompactWidth = (width: number): boolean => width < 1100;
export const isWideWidth = (width: number): boolean => width >= 1800;

export interface ChromeState {
  workspace: CanvasWorkspace;
  narrow: boolean;
  /** Teléfono tumbado (`isLyingPhone`). */
  lying: boolean;
  compact: boolean;
  wide: boolean;
  /** Hay algún panel que ofrecer. */
  hasPanels: boolean;
  /** Hay uno abierto (en Experta el dock está siempre). */
  panelOpen: boolean;
  viewMode: boolean;
  /** Alto del lienzo, solo para el móvil: la hoja ocupa el 46 %. */
  height: number;
}

export interface Chrome {
  /** Ancho del panel (o del dock). */
  panel: number;
  /** Lo que tapan los paneles a cada lado, en px. */
  left: number;
  right: number;
  /** El hueco para la página, con su aire. `null`: el encuadre de serie. */
  insets: PageInsets | null;
  /** En móvil, hasta dónde llega lo que flota arriba: por encima no se pintan rótulos. */
  coveredTop: number;
}

/** La hoja del móvil, en proporción del alto (canvas2.css usa el mismo 46 %). */
const SHEET = 0.46;

export function workspaceChrome(s: ChromeState): Chrome {
  if (s.narrow) {
    // Tumbado no hay alto para apilar filas: vale el encuadre de `core/pages.ts`.
    if (s.lying) return { panel: 0, left: 0, right: 0, insets: null, coveredTop: MOBILE_TOOLBAR_HEIGHT };
    const bottom = s.panelOpen ? Math.round(s.height * SHEET) + GAP : s.viewMode ? 84 : 156;
    // Con la hoja abierta, la segunda fila se aparta (workspaces.css).
    const coveredTop = s.panelOpen ? MOBILE_TOOLBAR_HEIGHT : MOBILE_CHROME_HEIGHT;
    const top = s.viewMode ? 60 : coveredTop + PAGE_LABEL;
    return { panel: 0, left: 0, right: 0, insets: { top, right: GAP, bottom, left: GAP }, coveredTop };
  }
  const coveredTop = 0;
  const label = s.viewMode ? 0 : PAGE_LABEL;
  // Con un panel abierto y poco ancho, la tira de páginas sube una fila (canvas2.css).
  const strip = s.compact && s.panelOpen ? 128 : 76;
  if (s.workspace === 'design') {
    const panel = s.compact ? 296 : s.wide ? 340 : 320;
    const left = s.hasPanels ? RAIL + (s.panelOpen ? panel : 0) : 0;
    return { panel, left, right: 0, coveredTop, insets: { top: 60 + label, right: 16, bottom: strip, left: left + 16 } };
  }
  if (s.workspace === 'advanced') {
    const panel = s.compact ? 272 : 300;
    const left = s.viewMode ? 0 : TOOLS;
    const right = s.hasPanels ? panel + 2 : 0;
    return { panel, left, right, coveredTop,
      insets: { top: OPTIONS_BAR + PAGE_TABS + label + 8, right: right + 16, bottom: STATUS_BAR + 16, left: left + 16 } };
  }
  const panel = s.compact ? 316 : 340;
  const right = s.panelOpen ? panel + GAP : 0;
  return { panel, left: 0, right, coveredTop,
    insets: { top: 60 + label, right: right + 16, bottom: strip, left: s.viewMode ? 16 : 76 } };
}
