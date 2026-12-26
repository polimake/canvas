import type { ExcalidrawImperativeAPI } from '../../core/excal';
import type { Canvas2Labels } from '../shared/labels';
import type { SlidesImport } from '../workspaces/slides/SlidesWorkspace';
/**
 * Importar diapositivas, desde cualquier espacio. Vive en el editor y no en los
 * menús que lo ofrecen: el selector de ficheros y el aviso tienen que seguir
 * ahí cuando el menú se cierra. `node` es los dos; `open` abre el selector, y
 * falta si el host no importa o si solo se mira.
 */
export declare function useImportSlides({ api, importer, labels, afterPageId, onImported }: {
    api: ExcalidrawImperativeAPI | null;
    importer: SlidesImport | undefined;
    labels: Canvas2Labels;
    afterPageId: string | null;
    onImported: (firstPageId: string | undefined) => void;
}): {
    open: undefined;
    node: null;
} | {
    open: () => void | undefined;
    node: import("react").JSX.Element;
};
//# sourceMappingURL=useImportSlides.d.ts.map