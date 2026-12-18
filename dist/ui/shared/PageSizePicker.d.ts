import type { ExcalidrawImperativeAPI } from '../../core/excal';
import { type PageInfo, type PageSize } from '../../core/pages';
import type { Canvas2Labels } from './labels';
/** Ancho y alto de página admitidos, en píxeles. */
export declare const PAGE_SIZE_MIN = 100;
export declare const PAGE_SIZE_MAX = 8000;
/**
 * Tamaño y proporción de UNA página: los formatos de serie (4:5, 1:1, 9:16…),
 * las medidas a mano y si el contenido se escala con ella.
 *
 * Lo usan el panel «Diseño» y el botón de tamaño de la cabecera de la página
 * (PageActions), para que los dos ofrezcan exactamente lo mismo.
 */
export declare function PageSizePicker({ api, page, theme, labels: L, onResized, }: {
    api: ExcalidrawImperativeAPI;
    page: PageInfo;
    theme?: 'light' | 'dark';
    labels: Canvas2Labels;
    /** Tras cambiar el tamaño (para llevar la vista a la página, cerrar…). */
    onResized?: (size: PageSize) => void;
}): import("react").JSX.Element;
//# sourceMappingURL=PageSizePicker.d.ts.map