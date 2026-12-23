import type { ExcalidrawImperativeAPI } from '../../core/excal';
import { type PartialLabels } from '../shared/labels';
export interface PageActionsProps {
    api: ExcalidrawImperativeAPI;
    activePageId?: string | null;
    theme?: 'light' | 'dark';
    onActiveChange?: (id: string) => void;
    /**
     * Excalidraw está en su modo móvil (ver `narrow.ts`): su barra va arriba, y lo
     * que quede debajo de ella no se pinta. «Eliminar página» caía sobre «Texto».
     */
    narrow?: boolean;
    /** Con `narrow`, hasta dónde llega lo que flota arriba. Sin decirlo, su barra. */
    coveredTop?: number;
    /** Textos, inyectados por el host (ver labels.ts). */
    labels?: PartialLabels;
}
export declare function PageActions({ api, activePageId, theme, onActiveChange, narrow, coveredTop, labels: labelsProp, }: PageActionsProps): import("react").JSX.Element | null;
//# sourceMappingURL=PageActions.d.ts.map