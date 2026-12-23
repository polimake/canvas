import { type ExcalidrawImperativeAPI } from '../../core/excal';
import { type PartialLabels } from '../shared/labels';
export declare function InsertPanel({ api, pageId, text, tools, labels, families }: {
    api: ExcalidrawImperativeAPI;
    pageId: string | null;
    text?: boolean;
    /** Con todas las herramientas (vista Canva, que no tiene barra). */
    tools?: boolean;
    labels?: PartialLabels;
    families?: {
        heading: string | null;
        body: string | null;
    };
}): import("react").JSX.Element;
//# sourceMappingURL=InsertPanel.d.ts.map