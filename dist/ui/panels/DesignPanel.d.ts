import type { ExcalidrawImperativeAPI } from '../../core/excal';
import { type BrandKitInput } from '../../core/brand';
import { type PartialLabels } from '../shared/labels';
export interface DesignPanelProps {
    api: ExcalidrawImperativeAPI;
    activePageId: string | null;
    theme?: 'light' | 'dark';
    viewMode?: boolean;
    /** Con la galería de marca encima. `false` donde la marca ya tiene su panel. */
    brand?: boolean;
    /** Tamaño en desplegable y medidas en una fila, para el dock de Experta. */
    compact?: boolean;
    /** El tamaño es de todas las páginas (Presentación). */
    allPages?: boolean;
    /** `projects.brandKit` crudo; lo traduce `BrandGallery`. */
    brandKit?: BrandKitInput | null;
    /** Textos, inyectados por el host (ver labels.ts). */
    labels?: PartialLabels;
}
export declare function DesignPanel({ api, activePageId, theme, viewMode, brandKit, brand, compact, allPages, labels: labelsProp, }: DesignPanelProps): import("react").JSX.Element;
//# sourceMappingURL=DesignPanel.d.ts.map