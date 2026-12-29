import { type ExcalidrawImperativeAPI } from '../../core/excal';
import { type PartialLabels } from '../shared/labels';
export declare function InsertPanel({ api, pageId, text, tools, onInsertImage, labels, families }: {
    api: ExcalidrawImperativeAPI;
    pageId: string | null;
    text?: boolean;
    /** Con todas las herramientas (vista Canva, que no tiene barra). */
    tools?: boolean;
    labels?: PartialLabels;
    /** El host elige la imagen y la mete en la página. Sin él, la herramienta de Excalidraw. */
    onInsertImage?: () => void;
    families?: {
        heading: string | null;
        body: string | null;
    };
}): import("react").JSX.Element;
//# sourceMappingURL=InsertPanel.d.ts.map