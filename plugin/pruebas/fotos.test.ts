import { expect, it } from "vitest";
import { traeFotos } from "../fotos";

const datos = (tipos: Record<string, string>, files: { type: string }[] = []) => ({ files, getData: (t: string) => tipos[t] ?? "" });
const yaTiene = (id: string) => id === "mia";
const deExcalidraw = (files: object) => datos({ "text/plain": JSON.stringify({ type: "excalidraw/clipboard", elements: [], files }) });

it.each([
  ["un fichero de imagen", datos({}, [{ type: "image/png" }]), true],
  ["un SVG en texto", datos({ "text/plain": "<svg></svg>" }), true],
  ["una imagen de una web", datos({ "text/html": '<img src="https://a.invalid/b.png">' }), true],
  ["elementos con una foto de otro diseño", deExcalidraw({ otra: {} }), true],
  ["elementos con una foto de este", deExcalidraw({ mia: {} }), false],
  ["texto", datos({ "text/plain": "hola", "text/html": "<b>hola</b>" }), false],
  ["un JSON cualquiera", datos({ "text/plain": "{no" }), false],
])("al pegar %s", (_, d, espera) => expect(traeFotos(d, yaTiene)).toBe(espera));
