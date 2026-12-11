import type { DocumentElement } from '../documents/model';

/** A stretch of a paragraph with one style. */
export interface TextRun { text: string; fontSize: number; fontFamily?: string; color: string }
/** A piece of text with one style, placed inside the paragraph. `full`: it is the whole line. */
export interface PlacedRun extends TextRun { x: number; y: number; width: number; height: number; full: boolean }

/** Advance widths of Helvetica (Arial, Arimo) in thousandths of an em, from the space (32) to «~» (126). */
const ADVANCES = [
  278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556,
  1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556,
  333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584,
];
const BOLDER = 1.06;
const isBold = (family: string | undefined) => /\b(bold|black|heavy)\b/i.test(family ?? '');

let pen: { font: string; measureText(text: string): { width: number } } | null | undefined;

/**
 * Width of a text. The reader has no font files: a browser measures with the font if the
 * computer has it (Arial, Calibri…) and with Arial if not; elsewhere, with Arial's widths.
 */
export function measureRun(text: string, fontSize: number, fontFamily?: string): number {
  if (pen === undefined) {
    try { pen = typeof OffscreenCanvas === 'undefined' ? null : new OffscreenCanvas(1, 1).getContext('2d'); } catch { pen = null; }
  }
  if (pen) {
    const name = (fontFamily ?? 'Arial').replace(/["\\]/g, ''), base = name.replace(/( Bold)?( Italic)?$/, '') || name;
    pen.font = `${/ Italic$/.test(name) ? 'italic ' : ''}${isBold(name) ? 'bold ' : ''}${fontSize}px "${base}", Arial, sans-serif`;
    return pen.measureText(text).width;
  }
  let width = 0;
  for (const letter of text.normalize('NFD').replace(/[\u0300-\u036f]/g, '')) width += ADVANCES[letter.charCodeAt(0) - 32] ?? (letter.charCodeAt(0) > 0x2e7f ? 1000 : 556);
  return width / 1000 * fontSize * (isBold(fontFamily) ? BOLDER : 1);
}

const sameStyle = (a: TextRun, b: TextRun) => a.fontSize === b.fontSize && a.fontFamily === b.fontFamily && a.color === b.color;

/** Neighbouring runs with the same style are one (PowerPoint cuts them for its spell checker). */
export function joinRuns(runs: TextRun[]): TextRun[] {
  const joined: TextRun[] = [];
  for (const run of runs) {
    const last = joined[joined.length - 1];
    // A space has no visible style: it does not open a run of its own.
    if (last && (sameStyle(last, run) || !run.text.trim())) last.text += run.text;
    else if (last && !last.text.trim()) joined[joined.length - 1] = { ...run, text: last.text + run.text };
    else joined.push({ ...run });
  }
  return joined;
}

/**
 * Lays a paragraph of several styles out in lines. The canvas has one style per text, so each
 * stretch becomes a text of its own, placed where it falls; whole lines that share a style stay together.
 */
export function layoutRuns(runs: TextRun[], options: { width: number; wrapWidth: number; align: DocumentElement['textAlign']; lineHeight: number }): { pieces: PlacedRun[]; height: number } {
  type Piece = { text: string; run: TextRun; width: number; space: boolean };
  const lines: Piece[][] = [[]];
  let pending: Piece[] = [], word: Piece[] = [];
  const widthOf = (pieces: Piece[]) => pieces.reduce((sum, piece) => sum + piece.width, 0);
  const endWord = () => {
    if (!word.length) return;
    const line = lines[lines.length - 1];
    if (line.length && widthOf(line) + widthOf(pending) + widthOf(word) > options.wrapWidth) lines.push([...word]);
    else line.push(...pending, ...word);
    pending = []; word = [];
  };
  for (const run of runs) {
    for (const text of run.text.match(/\n|[^\S\n]+|\S+/g) ?? []) {
      if (text === '\n') { endWord(); pending = []; lines.push([]); continue; }
      const piece = { text, run, width: measureRun(text, run.fontSize, run.fontFamily), space: !text.trim() };
      if (piece.space) { endWord(); pending.push(piece); } else word.push(piece);
    }
  }
  endWord();

  const pieces: PlacedRun[] = [], largest = Math.max(...runs.map(run => run.fontSize));
  let y = 0;
  for (const line of lines) {
    const size = line.length ? Math.max(...line.map(piece => piece.run.fontSize)) : largest, height = size * options.lineHeight;
    const width = widthOf(line);
    let x = options.align === 'center' ? (options.width - width) / 2 : options.align === 'right' ? options.width - width : 0;
    const placed: PlacedRun[] = [];
    let current: PlacedRun | undefined, gap = { text: '', width: 0 };
    for (const piece of line) {
      if (piece.space) gap = { text: gap.text + piece.text, width: gap.width + piece.width };
      else {
        if (current && sameStyle(current, piece.run)) { current.text += gap.text + piece.text; current.width += gap.width + piece.width; } else {
          // Smaller letters stand on the same baseline, not on the top of the line.
          const baseline = (fontSize: number) => fontSize * ((options.lineHeight - 1.2) / 2 + 0.95);
          current = { ...piece.run, text: piece.text, x, y: y + baseline(size) - baseline(piece.run.fontSize), width: piece.width, height: piece.run.fontSize * options.lineHeight, full: false };
          placed.push(current);
        }
        gap = { text: '', width: 0 };
      }
      x += piece.width;
    }
    const last = pieces[pieces.length - 1];
    if (placed.length === 1) placed[0].full = true;
    if (placed.length === 1 && last?.full && sameStyle(last, placed[0]) && Math.abs(last.y + last.height - y) < 0.01) {
      last.text += `\n${placed[0].text}`; last.height += height; last.width = Math.max(last.width, placed[0].width); last.x = Math.min(last.x, placed[0].x);
    } else pieces.push(...placed);
    y += height;
  }
  return { pieces, height: y };
}
