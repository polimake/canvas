import type { DocumentElement } from '../documents/model';
/** A stretch of a paragraph with one style. */
export interface TextRun {
    text: string;
    fontSize: number;
    fontFamily?: string;
    color: string;
}
/** A piece of text with one style, placed inside the paragraph. `full`: it is the whole line. */
export interface PlacedRun extends TextRun {
    x: number;
    y: number;
    width: number;
    height: number;
    full: boolean;
}
/**
 * Width of a text. The reader has no font files: a browser measures with the font if the
 * computer has it (Arial, Calibri…) and with Arial if not; elsewhere, with Arial's widths.
 */
export declare function measureRun(text: string, fontSize: number, fontFamily?: string): number;
/** Neighbouring runs with the same style are one (PowerPoint cuts them for its spell checker). */
export declare function joinRuns(runs: TextRun[]): TextRun[];
/**
 * Lays a paragraph of several styles out in lines. The canvas has one style per text, so each
 * stretch becomes a text of its own, placed where it falls; whole lines that share a style stay together.
 */
export declare function layoutRuns(runs: TextRun[], options: {
    width: number;
    wrapWidth: number;
    align: DocumentElement['textAlign'];
    lineHeight: number;
}): {
    pieces: PlacedRun[];
    height: number;
};
//# sourceMappingURL=text-runs.d.ts.map