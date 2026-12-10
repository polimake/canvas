import { type ParseLimits, type ImportDocument } from '../documents/model';
export interface PptxParseOptions extends ParseLimits {
    /**
     * Nombre de una diapositiva que no trae el suyo; recibe su número (1 = la
     * primera). El nombre se guarda con el diseño, así que va en el idioma del
     * lienzo: quien llama pasa el `labels.pages.defaultName` de ese idioma. Sin
     * él, el de serie del editor («Página 3»), que es el que se renumera al
     * meter las diapositivas entre otras páginas.
     */
    pageName?: (n: number) => string;
}
/** Reads slides from an OOXML ZIP, resolving their theme, layout and master. */
export declare function parsePptx(input: Uint8Array | ArrayBuffer, limits?: PptxParseOptions): ImportDocument;
//# sourceMappingURL=pptx.d.ts.map