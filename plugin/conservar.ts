/**
 * Del fichero al lienzo y del lienzo al fichero sin perder nada. Lo que el
 * lienzo descarta al cargar, no entiende o no puede enseñar aquí se aparta al
 * abrir y se repone al guardar.
 */
import { SLIDES_WORKSPACE, sceneOpensInSlides } from "../src/core/workspace";
import type { CustomFontFace } from "../src/core/fonts";

type Objeto = Record<string, unknown>;
const esObjeto = (x: unknown): x is Objeto => typeof x === "object" && x !== null && !Array.isArray(x);

/** Lo que da el lienzo: `onSceneChange`. */
export interface Dibujado {
  elements: readonly Objeto[];
  appState: Objeto;
  files: Record<string, Objeto>;
  workspace?: string;
}

export interface Abierta {
  /** El fichero, tal cual. */
  original: Objeto;
  bom: string;
  /** Lo que se le da al lienzo. `null`: un diseño nuevo, en blanco. */
  escena: Dibujado | null;
  /** Letras que se pueden cargar aquí: las que van dentro del fichero. */
  letras: CustomFontFace[];
  /** Las que declara el fichero y aquí no se pueden cargar. */
  letrasQueFaltan: string[];
  /** Cuántas imágenes salen como un hueco. */
  fotosQueFaltan: number;
}

export class NoEsUnDiseno extends Error {}

/** Los tipos que sabe cargar `restoreElement` de Excalidraw; los demás los tira. */
const TIPOS = new Set(["text", "freedraw", "image", "line", "draw", "arrow", "ellipse", "rectangle", "diamond", "iframe", "embeddable", "magicframe", "frame"]);
const DE_TRAZO = new Set(["line", "draw", "arrow", "freedraw"]);

/** ¿Lo carga el lienzo? Tira lo que no conoce y lo que no mide nada (`isInvisiblySmallElement`). */
function loCarga(e: unknown): e is Objeto {
  if (!esObjeto(e) || typeof e.id !== "string" || !TIPOS.has(e.type as string)) return false;
  if (DE_TRAZO.has(e.type as string)) return Array.isArray(e.points) && e.points.length >= 2;
  return !(e.width === 0 && e.height === 0);
}
const estaBorrado = (e: unknown) => esObjeto(e) && e.isDeleted === true;

/** El hueco de una imagen que aquí no se puede cargar, con su forma. */
function hueco(elemento: Objeto | undefined): string {
  const recorte = esObjeto(elemento?.crop) ? elemento.crop : null;
  const medida = (a: unknown, b: unknown) => Math.max(1, Math.round(Math.abs(Number(a) || Number(b) || 300)));
  const w = medida(recorte?.naturalWidth, elemento?.width);
  const h = medida(recorte?.naturalHeight, elemento?.height);
  const g = Math.max(1, Math.min(w, h) / 60);
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">` +
    `<g fill="none" stroke="#8a857c" stroke-width="${g}"><rect x="${g / 2}" y="${g / 2}" width="${w - g}" height="${h - g}" fill="#e4e0d8" stroke-dasharray="${g * 4} ${g * 3}"/>` +
    `<path d="M0 0L${w} ${h}M${w} 0L0 ${h}" opacity=".35"/></g></svg>`;
  return `data:image/svg+xml;base64,${btoa(svg)}`;
}

/** Una comilla o un salto cerraría la cadena del `@font-face` (lo mismo que mira el escritorio). */
const seguraEnCss = (t: string) => t.length > 0 && !/["'\\<>\u0000-\u001f\u007f]/.test(t);

export function abrirDiseno(bytes: Uint8Array): Abierta {
  // Un fichero recién creado, sin nada dentro.
  if (bytes.length === 0) {
    return { original: { type: "excalidraw", version: 2, source: "polimake" }, bom: "", escena: null, letras: [], letrasQueFaltan: [], fotosQueFaltan: 0 };
  }
  let original: unknown;
  let bom = "";
  try {
    const texto = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes);
    if (texto.startsWith("\uFEFF")) bom = "\uFEFF";
    original = JSON.parse(texto.slice(bom.length));
  } catch {
    throw new NoEsUnDiseno("No es un JSON en UTF-8");
  }
  if (!esObjeto(original) || !Array.isArray(original.elements)) throw new NoEsUnDiseno("No tiene elementos");

  const elements = original.elements.filter((e) => loCarga(e) && !estaBorrado(e)) as Objeto[];
  const files: Record<string, Objeto> = {};
  const delFichero = esObjeto(original.files) ? original.files : {};
  for (const [id, f] of Object.entries(delFichero)) {
    if (!esObjeto(f)) continue;
    const seVe = typeof f.dataURL === "string" && f.dataURL.startsWith("data:");
    files[id] = seVe ? f : { ...f, id, mimeType: "image/svg+xml", dataURL: hueco(elements.find((e) => e.fileId === id)) };
  }
  const fotosQueFaltan = elements.filter((e) => e.type === "image" && !(typeof e.fileId === "string" && files[e.fileId] && files[e.fileId] === delFichero[e.fileId])).length;

  const letras: CustomFontFace[] = [];
  const letrasQueFaltan: string[] = [];
  for (const l of Array.isArray(original.fonts) ? original.fonts : []) {
    if (!esObjeto(l) || typeof l.family !== "string" || typeof l.src !== "string" || !seguraEnCss(l.family)) continue;
    if (l.src.startsWith("data:") && seguraEnCss(l.src)) {
      letras.push({
        family: l.family,
        src: l.src,
        ...(typeof l.weight === "string" ? { weight: l.weight } : {}),
        ...(typeof l.style === "string" ? { style: l.style } : {}),
      });
    } else if (!letrasQueFaltan.includes(l.family)) letrasQueFaltan.push(l.family);
  }

  return {
    original,
    bom,
    escena: { elements, appState: esObjeto(original.appState) ? original.appState : {}, files, ...(sceneOpensInSlides(original) ? { workspace: SLIDES_WORKSPACE } : {}) },
    letras,
    letrasQueFaltan,
    fotosQueFaltan,
  };
}

const esPapel = (e: Objeto) => esObjeto(e.customData) && e.customData.c2 === "pageBackground";

/** ¿Está en el lienzo todo lo que se le dio? Los papeles de página los rehace él. */
export function estaTodo(abierta: Abierta, dibujado: Dibujado): boolean {
  const hay = new Set(dibujado.elements.map((e) => e.id));
  return (abierta.escena?.elements ?? []).every((e) => hay.has(e.id) || esPapel(e));
}

/**
 * La firma de lo que se guarda: la versión de cada elemento, en su orden, el
 * fondo y si es una presentación. Mover la vista o seleccionar no la cambia.
 */
export function firmaDe({ elements, appState, workspace }: Dibujado): string {
  return `${String(appState.viewBackgroundColor)}|${workspace ?? ""}|${elements.map((e) => `${e.id}:${e.version}:${e.versionNonce}`).join(",")}`;
}

/**
 * Lo dibujado, encima del fichero del que salió. `fondoAlAbrir`: el que daba el
 * lienzo sin tocar nada; si sigue siendo ese, se queda el del fichero.
 */
export function paraGuardar(abierta: Abierta, dibujado: Dibujado, fondoAlAbrir: unknown): Objeto {
  const { original } = abierta;
  const appState: Objeto = { ...(esObjeto(original.appState) ? original.appState : {}), ...dibujado.appState };
  if (abierta.escena && dibujado.appState.viewBackgroundColor === fondoAlAbrir) {
    const elSuyo = esObjeto(original.appState) ? original.appState.viewBackgroundColor : undefined;
    if (elSuyo === undefined) delete appState.viewBackgroundColor;
    else appState.viewBackgroundColor = elSuyo;
  }
  const salida: Objeto = { ...original, ...dibujado, appState, elements: conLosApartados(original.elements, dibujado.elements), files: losFicheros(abierta, dibujado) };
  if (dibujado.workspace === undefined && sceneOpensInSlides(original)) delete salida.workspace;
  return salida;
}

/** Lo que el lienzo no cargó vuelve detrás de lo que tenía debajo. */
function conLosApartados(originales: unknown, dibujados: readonly Objeto[]): unknown[] {
  if (!Array.isArray(originales)) return [...dibujados];
  const vivos = new Set(dibujados.map((e) => e.id));
  const detrasDe = new Map<unknown, unknown[]>();
  let ultimo: unknown = null;
  for (const e of originales) {
    if (estaBorrado(e)) continue;
    if (loCarga(e)) {
      if (vivos.has(e.id)) ultimo = e.id;
    } else detrasDe.set(ultimo, [...(detrasDe.get(ultimo) ?? []), e]);
  }
  if (detrasDe.size === 0) return [...dibujados];
  return [...(detrasDe.get(null) ?? []), ...dibujados.flatMap((e) => [e, ...(detrasDe.get(e.id) ?? [])])];
}

/**
 * Las imágenes que usa el lienzo, cada una como venía en el fichero (nunca el
 * hueco), y las del fichero que ya no usaba nadie. Se va solo la de una imagen
 * que se ha borrado.
 */
function losFicheros({ original, escena }: Abierta, dibujado: Dibujado): Objeto {
  const delFichero = esObjeto(original.files) ? original.files : {};
  const seUsaban = new Set((escena?.elements ?? []).map((e) => e.fileId).filter(Boolean));
  const salida: Objeto = {};
  for (const [id, f] of Object.entries(delFichero)) if (dibujado.files[id] || !seUsaban.has(id)) salida[id] = f;
  for (const [id, f] of Object.entries(dibujado.files)) if (!(id in delFichero)) salida[id] = f;
  return salida;
}

/** Como lo escribe hoy el escritorio: JSON con dos espacios. */
export const aBytes = (abierta: Abierta, escena: Objeto): ArrayBuffer => new TextEncoder().encode(abierta.bom + JSON.stringify(escena, null, 2)).buffer as ArrayBuffer;
