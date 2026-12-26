import { type ExcalidrawImperativeAPI } from '../../core/excal';
/**
 * Escape dentro de un grupo vuelve al grupo entero (o al que lo contiene), como
 * en Canva. Excalidraw no hace nada. `false`: no se estaba dentro de ninguno.
 */
export declare function leaveGroup(api: ExcalidrawImperativeAPI): boolean;
export declare function installCanvaPick(root: HTMLElement, api: ExcalidrawImperativeAPI, win?: Window): () => void;
//# sourceMappingURL=canvaPick.d.ts.map