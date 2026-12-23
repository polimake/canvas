import { type RefObject } from 'react';
import type { ExcalidrawImperativeAPI } from '../../../core/excal';
import { type PageSize } from '../../../core/pages';
import type { Canvas2Labels } from '../../shared/labels';
/**
 * El marco acoplado de la vista Experta: barra de opciones arriba, columna de
 * herramientas, páginas en pestañas y barra de estado. Va entre el lienzo y la
 * interfaz de Excalidraw (como en Presentación): sus herramientas y las
 * opciones de lo seleccionado se colocan encima con canvas2.css.
 */
export declare function AdvancedChrome({ api, root, labels, pages: withPages, pageSize, activePageId, onActiveChange, viewMode }: {
    api: ExcalidrawImperativeAPI;
    root: RefObject<HTMLElement | null>;
    labels: Canvas2Labels;
    pages: boolean;
    pageSize?: PageSize;
    activePageId: string | null;
    onActiveChange: (id: string) => void;
    viewMode: boolean;
}): import("react").JSX.Element;
//# sourceMappingURL=AdvancedChrome.d.ts.map