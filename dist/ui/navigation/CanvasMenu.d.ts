import { type ExcalidrawImperativeAPI } from '../../core/excal';
import { type SaveFile, type SaveFolder } from '../shared/exportActions';
import type { FilesMap } from '../hooks/pageThumbnails';
import type { SvgFontFace } from '../../core/svgFonts';
import { type PartialLabels } from '../shared/labels';
import { type CanvasWorkspace } from '../workspaces/types';
/**
 * Menú principal del editor: acciones de DOCUMENTO —convertir en páginas,
 * insertar texto, guardar como componente y exportar.
 *
 * Fondo y tamaño de la página estuvieron aquí y se han ido a la pestaña Diseño
 * del dock: son ajustes de UNA página y se buscan mirándola, no dentro de un
 * icono sin rótulo en la esquina opuesta.
 *
 * Ojo al montarlo: pasar un <MainMenu> como hijo de <Excalidraw> SUSTITUYE el
 * menú de fábrica entero, no le añade cosas. Por eso abajo se reponen a mano los
 * items de serie que merece la pena conservar.
 */
export interface CanvasMenuProps {
    /** Use the page actions, or retain the standard scene menu for a free canvas. */
    pages?: boolean;
    workspace?: CanvasWorkspace;
    onWorkspaceChange?: (workspace: CanvasWorkspace) => void;
    /** Puede llegar null en el primer render: ver el comentario del montaje en Canvas2. */
    api: ExcalidrawImperativeAPI | null;
    /** Página activa, gobernada por Canvas2Editor. */
    activePageId?: string | null;
    /** En modo lectura solo queda exportar: nada que mute el documento. */
    viewMode?: boolean;
    /** En móvil lleva también la mano y el candado, que no caben a la vista. */
    narrow?: boolean;
    /**
     * Trae el mapa de ficheros hidratado justo antes de exportar.
     *
     * Con imágenes remotas el canvas queda contaminado y `toBlob` muere con
     * SecurityError. Antes eso se resolvía ESCONDIENDO el grupo Exportar y
     * dejando el botón bueno en una barra aparte del host — o sea que exportar
     * estaba en el menú salvo justo cuando hacía falta.
     *
     * Se pide en el momento, y no se recibe un mapa ya hecho, porque uno
     * publicado hace diez segundos no incluiría una imagen añadida después: el
     * export saldría incompleto sin avisar.
     */
    hydrateFiles?: (opts?: {
        output?: 'blob' | 'dataurl';
    }) => Promise<FilesMap>;
    /**
     * Tipografías de la marca, para embeberlas en el SVG. Excalidraw mete las que
     * tiene REGISTRADAS, no las que sustituimos por `@font-face`, así que sin esto
     * un SVG abierto en otro equipo sale con la fuente de serie (ver svgFonts.ts).
     */
    fontFaces?: readonly SvgFontFace[];
    /** "Guardar página como componente" — la subida la hace el host. */
    onSaveComponent?: () => void;
    /** «Importar diapositivas…»: solo si el host sabe hacerlo. */
    onImportSlides?: () => void;
    /** Presentación no cabe: su entrada lo dice en vez de no hacer nada. */
    slidesTight?: boolean;
    /**
     * El tema del lienzo, elegido aquí y guardado por el host. Sin él, no hay
     * grupo: el tema lo manda el host por `theme` y Excalidraw no lo cambia.
     */
    themeChoice?: CanvasThemeChoice;
    /** Nombre del diseño: el de los ficheros que se exportan. */
    title?: string;
    /** Empieza o acaba de exportar: el menú ya está cerrado, y con muchas páginas tarda. */
    onExporting?: (busy: boolean) => void;
    /** Lo exportado, con sus nombres, para que el host diga que está y dónde. */
    onExported?: (files: string[]) => void;
    onExportError?: (error: unknown) => void;
    /** Quién guarda lo exportado; `null` esconde Exportar. Ver `Canvas2EditorProps`. */
    saveFile?: SaveFile | null;
    /** Ver `Canvas2EditorProps.saveFolder`. */
    saveFolder?: SaveFolder;
    /** Textos, inyectados por el host (ver labels.ts). */
    labels?: PartialLabels;
    /** Idioma de los textos al exportar a PowerPoint (`es-ES`). */
    lang?: string;
}
/** «Como la app», claro u oscuro: lo que elige la persona, no el tema pintado. */
export type CanvasThemeChoiceValue = 'app' | 'light' | 'dark';
export interface CanvasThemeChoice {
    value: CanvasThemeChoiceValue;
    onChange: (value: CanvasThemeChoiceValue) => void;
}
export declare function CanvasMenu({ pages: pageMode, workspace, onWorkspaceChange, api, activePageId, viewMode, narrow, hydrateFiles, fontFaces, onSaveComponent, onImportSlides, slidesTight, themeChoice, title, onExporting, onExported, onExportError, saveFile, saveFolder, labels: labelsProp, lang, }: CanvasMenuProps): import("react").JSX.Element;
//# sourceMappingURL=CanvasMenu.d.ts.map