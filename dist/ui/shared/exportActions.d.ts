import type { ExcalidrawImperativeAPI } from '../../core/excal';
import { listPages } from '../../core/pages';
import type { FilesMap } from '../hooks/pageThumbnails';
import type { SvgFontFace } from '../../core/svgFonts';
/**
 * Exportar desde el editor. Lo usan el menú ☰ (CanvasMenu) y Archivo ›
 * Descargar del espacio Presentación: un solo camino, con la misma hidratación
 * de imágenes y las mismas fuentes embebidas.
 */
export type ExportKind = 'png' | 'png-all' | 'svg' | 'pdf' | 'pptx' | 'potx';
/** Guarda un fichero exportado donde decida el host. `false`: la persona lo ha cancelado. */
export type SaveFile = (blob: Blob, name: string) => void | boolean | Promise<void | boolean>;
/**
 * Para exportar varios ficheros con una sola pregunta: pide dónde y devuelve
 * cómo guardar ahí cada uno. `null`: no se sigue (cancelado, o el host ya ha
 * dicho por qué no). `undefined`: aquí no se puede, y se pregunta por cada uno.
 */
export type SaveFolder = (name: string) => Promise<SaveFile | null | undefined>;
export interface ExportContext {
    /** Quién guarda lo exportado. Sin él, se descarga con el navegador. */
    saveFile?: SaveFile;
    /** Dónde van todas las páginas, si el host puede preguntarlo una vez. */
    saveFolder?: SaveFolder;
    activePageId?: string | null;
    /**
     * Trae el mapa de ficheros hidratado justo antes de exportar (ver
     * `CanvasMenuProps.hydrateFiles`): con imágenes remotas el canvas queda
     * contaminado y `toBlob` muere con SecurityError.
     */
    hydrateFiles?: (opts?: {
        output?: 'blob' | 'dataurl';
    }) => Promise<FilesMap>;
    /** Tipografías de la marca, para embeberlas en el SVG (svgFonts.ts). */
    fontFaces?: readonly SvgFontFace[];
    /** Nombre de serie del fichero cuando la página no da uno. */
    fallbackName: string;
    /** Los nombres de las páginas sin nombre (labels.pages). */
    pageNames?: Parameters<typeof listPages>[1];
    /** Nombre del diseño: el de los ficheros y el título del PowerPoint. */
    title?: string;
    /** Idioma de los textos en PowerPoint (`es-ES`). */
    lang?: string;
}
/** `fallback` es el nombre de serie, para cuando la página no da uno. */
export declare function safeFilename(name: string | undefined, fallback: string): string;
/**
 * El nombre (sin extensión) del fichero de una página. Con el nombre del diseño
 * delante: antes todos salían como «Página 1» y en la carpeta de descargas no
 * había forma de saber de cuál era cada uno. Un diseño de una página lleva solo
 * el suyo, salvo que la página tenga un nombre puesto a mano.
 */
export declare function exportBaseName(page: {
    name: string;
} | null | undefined, pageCount: number, ctx: Pick<ExportContext, 'title' | 'fallbackName'>): string;
/** Exporta y devuelve los nombres de los ficheros que ha dado a guardar, sin los cancelados. */
export declare function runCanvasExport(api: ExcalidrawImperativeAPI, kind: ExportKind, ctx: ExportContext): Promise<string[]>;
//# sourceMappingURL=exportActions.d.ts.map