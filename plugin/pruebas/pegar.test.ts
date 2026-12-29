import { expect, it } from "vitest";
import { esFoto, quePega } from "../pegar";

const datos = (tipos: Record<string, string>, files: { type: string; name?: string }[] = []) => ({ files, getData: (t: string) => tipos[t] ?? "" });
const conoce = (id: string) => id === "mia";
const deExcalidraw = (...ids: string[]) => datos({ "text/plain": JSON.stringify({ type: "excalidraw/clipboard", elements: ids.map((fileId) => ({ type: "image", fileId })), files: { otra: { id: "otra" } } }) });

it.each([
  ["un fichero de imagen", datos({}, [{ type: "image/png" }]), "fotos"],
  ["un SVG en texto", datos({ "text/plain": "<svg></svg>" }), "svg"],
  ["una imagen de una web", datos({ "text/html": '<img src="https://a.invalid/b.png">' }), "de_fuera"],
  ["una imagen copiada en el navegador", datos({ "text/html": '<img src="https://a.invalid/b.png">' }, [{ type: "image/png" }]), "fotos"],
  ["un trozo de web con texto e imagen", datos({ "text/plain": "hola", "text/html": 'hola<img src="https://a.invalid/b.png">' }), "de_fuera"],
  ["celdas de Excel, que traen también su foto", datos({ "text/plain": "a\tb", "text/html": "<table></table>" }, [{ type: "image/png" }]), "celdas"],
  ["elementos con una foto de otro diseño", deExcalidraw("mia", "otra"), "elementos"],
  ["elementos con una foto que ni ellos traen", deExcalidraw("perdida"), "elementos"],
  ["elementos con una foto de este", deExcalidraw("mia"), undefined],
  ["texto", datos({ "text/plain": "hola", "text/html": "<b>hola</b>" }), undefined],
  ["un JSON cualquiera", datos({ "text/plain": "{no" }), undefined],
])("al pegar %s", (_, d, clase) => expect(quePega(d, conoce)?.clase).toBe(clase));

it("los elementos de otro diseño se pegan sin sus fotos, que llegan después", () => {
  const que = quePega(deExcalidraw("otra"), conoce);
  expect(que?.clase === "elementos" && JSON.parse(que.texto)).toEqual({ type: "excalidraw/clipboard", elements: [{ type: "image", fileId: "otra" }], files: {} });
});

it("las del iPhone y los TIFF son fotos aunque Windows no diga su tipo", () => {
  expect([{ type: "", name: "IMG_1.HEIC" }, { type: "", name: "a.tif" }, { type: "", name: "a.excalidraw" }].map(esFoto)).toEqual([true, true, false]);
});
