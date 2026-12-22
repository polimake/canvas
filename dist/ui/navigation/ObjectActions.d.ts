import { type RefObject } from 'react';
import type { ExcalidrawImperativeAPI } from '../../core/excal';
import type { Canvas2Labels } from '../shared/labels';
/**
 * Orden, duplicar y borrar, flotando junto a lo seleccionado. Hacen lo mismo que
 * el atajo de Excalidraw (`runCanvasKey`), con su mismo deshacer. Se apartan
 * mientras se arrastra o se escribe.
 */
export declare function ObjectActions({ api, root, labels }: {
    api: ExcalidrawImperativeAPI;
    root: RefObject<HTMLElement | null>;
    labels: Canvas2Labels;
}): import("react").JSX.Element | null;
//# sourceMappingURL=ObjectActions.d.ts.map