import type { PageInsets } from '../../core/pages';
import type { CanvasWorkspace } from './types';
/** Por debajo, los paneles se estrechan; con pantalla de sobra, se ensanchan. */
export declare const isCompactWidth: (width: number) => boolean;
export declare const isWideWidth: (width: number) => boolean;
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
export declare function workspaceChrome(s: ChromeState): Chrome;
//# sourceMappingURL=chrome.d.ts.map