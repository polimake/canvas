/**
 * Del fichero al lienzo y del lienzo al fichero sin perder nada. Lo que el
 * lienzo descarta al cargar, no entiende o no puede enseñar aquí se aparta al
 * abrir y se repone al guardar.
 */
import { SLIDES_WORKSPACE, sceneOpensInSlides } from "../src/core/workspace";
import type { CustomFontFace } from "../src/core/fonts";

export type Objeto = Record<string, unknown>;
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
  /** Las fotos que usa y no van dentro, por su id, como vienen en `files`: hay que pedírselas al núcleo. */
  fotos: Record<string, Objeto>;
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
/** Los ids de las fotos que usan esos elementos. */
export const fotosDe = (elementos: readonly unknown[]): string[] => [
  ...new Set(elementos.flatMap((e) => (esObjeto(e) && e.type === "image" && typeof e.fileId === "string" && e.fileId ? [e.fileId] : []))),
];
export const vaDentro = (f: Objeto) => typeof f.dataURL === "string" && f.dataURL.startsWith("data:");
const estaBorrado = (e: unknown) => esObjeto(e) && e.isDeleted === true;

/** Una comilla o un salto cerraría la cadena del `@font-face` (lo mismo que mira el escritorio). */
const seguraEnCss = (t: string) => t.length > 0 && !/["'\\<>\u0000-\u001f\u007f]/.test(t);

export function abrirDiseno(bytes: Uint8Array): Abierta {
  // Un fichero recién creado, sin nada dentro.
  if (bytes.length === 0) {
    return { original: { type: "excalidraw", version: 2, source: "polimake" }, bom: "", escena: null, letras: [], letrasQueFaltan: [], fotos: {} };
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
  const fotos: Record<string, Objeto> = {};
  const delFichero = esObjeto(original.files) ? original.files : {};
  // Una copia: Excalidraw reescribe los SVG en el objeto que se le da.
  for (const [id, f] of Object.entries(delFichero)) if (esObjeto(f) && vaDentro(f)) files[id] = { ...f };
  for (const id of fotosDe(elements)) if (!files[id]) fotos[id] = esObjeto(delFichero[id]) ? delFichero[id] : {};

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
    fotos,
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

/** Lo que se guarda de las fotos que ha dado el núcleo, por su id. */
export type Guardadas = ReadonlyMap<string, Objeto>;

/**
 * Lo dibujado, encima del fichero del que salió. `fondoAlAbrir`: el que daba el
 * lienzo sin tocar nada; si sigue siendo ese, se queda el del fichero.
 */
export function paraGuardar(abierta: Abierta, dibujado: Dibujado, fondoAlAbrir: unknown, guardadas: Guardadas = new Map()): Objeto {
  const { original } = abierta;
  const appState: Objeto = { ...(esObjeto(original.appState) ? original.appState : {}), ...dibujado.appState };
  if (abierta.escena && dibujado.appState.viewBackgroundColor === fondoAlAbrir) {
    const elSuyo = esObjeto(original.appState) ? original.appState.viewBackgroundColor : undefined;
    if (elSuyo === undefined) delete appState.viewBackgroundColor;
    else appState.viewBackgroundColor = elSuyo;
  }
  const salida: Objeto = { ...original, ...dibujado, appState, elements: conLosApartados(original.elements, dibujado.elements), files: losFicheros(abierta, dibujado, guardadas) };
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
 * Las imágenes que usa el lienzo, cada una como venía en el fichero o como diga
 * `guardadas` (nunca lo que se pinta), y las del fichero que ya no usaba nadie.
 * Se va solo la de una imagen que se ha borrado.
 */
function losFicheros({ original, escena }: Abierta, dibujado: Dibujado, guardadas: Guardadas): Objeto {
  const delFichero = esObjeto(original.files) ? original.files : {};
  const seUsaban = new Set(fotosDe(escena?.elements ?? []));
  const seUsan = new Set(fotosDe(dibujado.elements));
  const salida: Objeto = {};
  for (const [id, f] of Object.entries(delFichero)) if (seUsan.has(id) || !seUsaban.has(id)) salida[id] = guardadas.get(id) ?? f;
  for (const id of seUsan) {
    const f = guardadas.get(id) ?? dibujado.files[id];
    if (!(id in delFichero) && f) salida[id] = f;
  }
  return salida;
}

/**
 * El fichero tal cual, con lo que se sabe ya de sus fotos: para una copia en otra
 * carpeta, donde una dirección relativa no lleva a ningún sitio.
 */
export function conSusFotos(bytes: Uint8Array, bom: string, guardadas: Guardadas): ArrayBuffer {
  const igual = () => bytes.slice().buffer as ArrayBuffer;
  if (!bytes.length || !guardadas.size) return igual();
  const fichero = JSON.parse(new TextDecoder().decode(bytes)) as Objeto;
  const files = esObjeto(fichero.files) ? fichero.files : {};
  const suyas = Object.keys(files).filter((id) => guardadas.has(id));
  if (!suyas.length) return igual();
  return enBytes(bom, { ...fichero, files: { ...files, ...Object.fromEntries(suyas.map((id) => [id, guardadas.get(id)])) } });
}

/** Como lo escribe hoy el escritorio: JSON con dos espacios. */
const enBytes = (bom: string, escena: Objeto): ArrayBuffer => new TextEncoder().encode(bom + JSON.stringify(escena, null, 2)).buffer as ArrayBuffer;
export const aBytes = (abierta: Abierta, escena: Objeto): ArrayBuffer => enBytes(abierta.bom, escena);
