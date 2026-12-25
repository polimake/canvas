/**
 * Lo que entra por su cuenta (soltar, pegar, la herramienta de imagen) se coge
 * antes que Excalidraw, que metería las fotos dentro del fichero.
 */
import { fotosDe, type Objeto } from "./conservar";

const HERRAMIENTA = '[data-testid="toolbar-image"]';
/** Windows no dice el tipo de las del iPhone ni de los TIFF: el núcleo las da en WebP. */
const POR_NOMBRE = /\.(heic|heif|tiff?)$/i;

const escribiendo = (t: EventTarget | null) => t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
export const esFoto = (f: { type: string; name?: string }) => f.type.startsWith("image/") || POR_NOMBRE.test(f.name ?? "");

export type Pegado<F> =
  | { clase: "fotos"; fotos: F[] }
  | { clase: "svg"; svg: string }
  /** Elementos de Excalidraw con fotos que este diseño no tiene. `texto`: lo mismo, sin ellas. */
  | { clase: "elementos"; elementos: Objeto[]; files: Record<string, Objeto>; texto: string }
  /** Una imagen de una web, de la que solo viene la dirección, y el texto que venga con ella. */
  | { clase: "de_fuera"; texto: string }
  /** Celdas de Excel, que da también una foto de ellas. */
  | { clase: "celdas"; texto: string };

const conImagenDeWeb = (datos: { getData(tipo: string): string }) => /<img\b/i.test(datos.getData("text/html"));

/** Lo pegado, si trae fotos; si no, `null`, y es cosa del lienzo. */
export function quePega<F extends { type: string; name?: string }>(datos: { files: ArrayLike<F>; getData(tipo: string): string }, conoce: (id: string) => boolean): Pegado<F> | null {
  const fotos = Array.from(datos.files).filter(esFoto);
  const texto = datos.getData("text/plain").trim();
  if (fotos.length) return texto && datos.getData("text/html") ? { clase: "celdas", texto } : { clase: "fotos", fotos };
  if (texto.startsWith("<svg") && texto.endsWith("</svg>")) return { clase: "svg", svg: texto };
  if (texto.startsWith("{")) {
    try {
      const pegado = JSON.parse(texto) as { type?: unknown; elements?: Objeto[]; files?: Record<string, Objeto> };
      if (typeof pegado.type !== "string" || !pegado.type.startsWith("excalidraw") || !Array.isArray(pegado.elements)) return null;
      if (fotosDe(pegado.elements).every(conoce)) return null;
      return { clase: "elementos", elementos: pegado.elements, files: pegado.files ?? {}, texto: JSON.stringify({ ...pegado, files: {} }) };
    } catch {
      // No es de Excalidraw: texto normal.
      return null;
    }
  }
  return conImagenDeWeb(datos) ? { clase: "de_fuera", texto } : null;
}

export interface AlLlegar {
  conoce(id: string): boolean;
  /** La herramienta de imagen. */
  elegir(): void;
  /** Pegadas, o soltadas en ese punto de la ventana. */
  fotos(fotos: File[], en?: { x: number; y: number }): void;
  elementos(elementos: Objeto[], files: Record<string, Objeto>): void;
  noSePuede(por: "de_fuera" | "no_es_foto"): void;
}

/** Escucha en toda la ventana. Devuelve cómo quitarlo. */
export function recibir(ventana: Window, al: AlLlegar): () => void {
  const parar = (e: Event) => (e.preventDefault(), e.stopImmediatePropagation());
  const conFicheros = (e: DragEvent) => Boolean(e.dataTransfer?.types.includes("Files"));

  const alArrastrar = (e: DragEvent) => {
    if (!conFicheros(e)) return;
    parar(e);
    e.dataTransfer!.dropEffect = "copy";
  };
  // También un `.excalidraw`: el lienzo lo abriría encima de este diseño.
  const alSoltar = (e: DragEvent) => {
    const todos = Array.from(e.dataTransfer?.files ?? []);
    const deWeb = !todos.length && conImagenDeWeb(e.dataTransfer!);
    if (!conFicheros(e) && !deWeb) return;
    parar(e);
    const fotos = todos.filter(esFoto);
    if (fotos.length) al.fotos(fotos, { x: e.clientX, y: e.clientY });
    if (deWeb) al.noSePuede("de_fuera");
    else if (fotos.length < todos.length || !todos.length) al.noSePuede("no_es_foto");
  };
  const alPegar = (e: ClipboardEvent) => {
    if (escribiendo(e.target) || !e.clipboardData) return;
    const que = quePega(e.clipboardData, al.conoce);
    if (!que) return;
    parar(e);
    if (que.clase === "fotos") return al.fotos(que.fotos);
    if (que.clase === "svg") return al.fotos([new File([que.svg], "Pegada.svg", { type: "image/svg+xml" })]);
    if (que.clase === "de_fuera") al.noSePuede("de_fuera");
    // Sus fotos llegan después, como al abrir.
    if (que.clase === "elementos") al.elementos(que.elementos, que.files);
    if (!que.texto) return;
    // El texto y los elementos los pega el lienzo.
    const datos = new DataTransfer();
    datos.setData("text/plain", que.texto);
    e.target?.dispatchEvent(new ClipboardEvent("paste", { clipboardData: datos, bubbles: true, cancelable: true }));
  };
  const alPulsar = (e: Event) => {
    if (!(e.target instanceof Element) || !(e.target.closest(HERRAMIENTA) || e.target.closest("label")?.querySelector(HERRAMIENTA))) return;
    parar(e);
    al.elegir();
  };
  const alTeclear = (e: KeyboardEvent) => {
    if (e.key !== "9" || e.ctrlKey || e.metaKey || e.altKey || escribiendo(e.target)) return;
    parar(e);
    al.elegir();
  };

  const quitar = new AbortController();
  const opciones = { capture: true, signal: quitar.signal };
  ventana.addEventListener("dragover", alArrastrar, opciones);
  ventana.addEventListener("drop", alSoltar, opciones);
  ventana.addEventListener("paste", alPegar, opciones);
  ventana.addEventListener("click", alPulsar, opciones);
  ventana.addEventListener("keydown", alTeclear, opciones);
  return () => quitar.abort();
}
