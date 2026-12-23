import type { ExcalidrawImperativeAPI } from '../../core/excal';
import type { Canvas2Labels } from '../shared/labels';
/** La mano, junto al zoom: en la vista Canva no hay barra de herramientas. */
export declare function HandButton({ api, labels }: {
    api: ExcalidrawImperativeAPI;
    labels: Canvas2Labels;
}): import("react").JSX.Element;
/** Con una herramienta de dibujo puesta, la salida: «Listo» vuelve a seleccionar. */
export declare function DrawingDone({ api, labels }: {
    api: ExcalidrawImperativeAPI;
    labels: Canvas2Labels;
}): import("react").JSX.Element | null;
//# sourceMappingURL=DrawingTools.d.ts.map