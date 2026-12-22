/**
 * Las fotos son del núcleo: van vinculadas, nunca dentro del fichero. Mientras
 * el contrato no tenga «medios», las que Excalidraw metería por su cuenta
 * (soltar, pegar, la herramienta de imagen) se paran aquí y se dice.
 */
const HERRAMIENTA = '[data-testid="toolbar-image"]';

const escribiendo = (t: EventTarget | null) => t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));

/** ¿Lo pegado trae una imagen que este diseño no tiene ya? */
export function traeFotos(datos: Pick<DataTransfer, "getData"> & { files: ArrayLike<{ type: string }> }, yaTiene: (id: string) => boolean): boolean {
  if (Array.from(datos.files).some((f) => f.type.startsWith("image/"))) return true;
  const texto = datos.getData("text/plain").trim();
  if (texto.startsWith("<svg") && texto.endsWith("</svg>")) return true;
  if (texto.startsWith("{")) {
    try {
      const { type, files } = JSON.parse(texto) as { type?: unknown; files?: object };
      if (typeof type === "string" && type.startsWith("excalidraw")) return Object.keys(files ?? {}).some((id) => !yaTiene(id));
    } catch {
      // No es de Excalidraw: texto normal.
    }
    return false;
  }
  return !texto && /<img\b/i.test(datos.getData("text/html"));
}

/** Escucha en toda la ventana, antes que el lienzo. Devuelve cómo quitarlo. */
export function pararFotos(ventana: Window, { yaTiene, avisar }: { yaTiene: (id: string) => boolean; avisar: () => void }): () => void {
  const parar = (e: Event) => (e.preventDefault(), e.stopImmediatePropagation(), avisar());
  const conFicheros = (e: DragEvent) => Boolean(e.dataTransfer?.types.includes("Files"));
  const alArrastrar = (e: DragEvent) => {
    if (!conFicheros(e)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
  };
  // También un `.excalidraw`: el lienzo lo abriría encima de este diseño.
  const alSoltar = (e: DragEvent) => conFicheros(e) && parar(e);
  const alPegar = (e: ClipboardEvent) => !escribiendo(e.target) && e.clipboardData && traeFotos(e.clipboardData, yaTiene) && parar(e);
  const alPulsar = (e: Event) => e.target instanceof Element && (e.target.closest(HERRAMIENTA) || e.target.closest("label")?.querySelector(HERRAMIENTA)) && parar(e);
  const alTeclear = (e: KeyboardEvent) => e.key === "9" && !e.ctrlKey && !e.metaKey && !e.altKey && !escribiendo(e.target) && parar(e);
  const opciones = { capture: true };
  ventana.addEventListener("dragover", alArrastrar, opciones);
  ventana.addEventListener("drop", alSoltar, opciones);
  ventana.addEventListener("paste", alPegar, opciones);
  ventana.addEventListener("click", alPulsar, opciones);
  ventana.addEventListener("keydown", alTeclear, opciones);
  return () => {
    ventana.removeEventListener("dragover", alArrastrar, opciones);
    ventana.removeEventListener("drop", alSoltar, opciones);
    ventana.removeEventListener("paste", alPegar, opciones);
    ventana.removeEventListener("click", alPulsar, opciones);
    ventana.removeEventListener("keydown", alTeclear, opciones);
  };
}
