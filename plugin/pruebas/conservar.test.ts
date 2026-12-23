import { describe, expect, it } from "vitest";
import { NoEsUnDiseno, aBytes, abrirDiseno, estaTodo, firmaDe, paraGuardar, type Dibujado } from "../conservar";
import { comoFichero, elemento, variado } from "./disenos.mjs";

const bytes = (t: string) => new TextEncoder().encode(t);
const abrir = (escena: unknown) => abrirDiseno(bytes(comoFichero(escena)));
const texto = (b: ArrayBuffer) => new TextDecoder("utf-8", { ignoreBOM: true }).decode(b);
/** Lo que daría el lienzo sin tocar nada: solo unas claves de `appState`. */
const lienzo = (a: ReturnType<typeof abrir>): Dibujado => ({ ...a.escena!, appState: { viewBackgroundColor: a.escena!.appState.viewBackgroundColor } });

describe("del fichero al lienzo y vuelta", () => {
  it("lo que el lienzo no entiende, los campos de otros y las imágenes de fuera vuelven igual", () => {
    const original = variado();
    const a = abrir(original);
    const vuelta = JSON.parse(texto(aBytes(a, paraGuardar(a, lienzo(a), "#fafafa"))));
    // Lo borrado se va, como hoy.
    expect(vuelta).toEqual({ ...original, elements: original.elements.filter((e: any) => !e.isDeleted) });
    expect(Object.keys(vuelta)).toEqual(Object.keys(original));
  });

  it("al lienzo no llega ninguna dirección de fuera", () => {
    const a = abrir(variado());
    expect(a.fotos).toEqual({ "f-web": variado().files["f-web"], "f-disco": variado().files["f-disco"] });
    for (const f of Object.values(a.escena!.files)) expect(f.dataURL).toMatch(/^data:/);
    expect(a.letras.map((l) => l.family)).toEqual(["Mi Letra"]);
    expect(a.letrasQueFaltan).toEqual(["De Marca"]);
  });

  it("lo que Excalidraw cambia en una foto de dentro no llega al fichero", () => {
    const a = abrir(variado());
    a.escena!.files["f-dentro"].dataURL = "data:otra";
    expect((paraGuardar(a, lienzo(a), "#fafafa") as any).files).toEqual(variado().files);
  });

  it("de una foto se escribe lo que se sabe de ella, nunca lo que se pinta", () => {
    const a = abrir(variado());
    const d = lienzo(a);
    const pintada = { ...d, files: { ...d.files, "f-disco": { id: "f-disco", dataURL: "blob:x" } } };
    const s = paraGuardar(a, pintada, "#fafafa", new Map([["f-disco", { ...variado().files["f-disco"], contenido: "c1" }]])) as any;
    expect(s.files["f-disco"]).toEqual({ ...variado().files["f-disco"], contenido: "c1" });
    expect(s.files["f-web"]).toEqual(variado().files["f-web"]);
  });

  it("al borrar una imagen se va solo la suya", () => {
    const a = abrir(variado());
    const d = lienzo(a);
    const files = Object.fromEntries(Object.entries(d.files).filter(([id]) => id !== "f-web"));
    const s = paraGuardar(a, { ...d, elements: d.elements.filter((e) => e.id !== "i2"), files }, "#fafafa") as any;
    expect(Object.keys(s.files)).toEqual(["f-dentro", "f-disco", "f-suelta"]);
    expect(s.files["f-disco"].dataURL).toBe("Diseño_imagenes/foto.png");
  });

  it("lo apartado sigue en su sitio aunque se borre lo de debajo", () => {
    const a = abrir(variado());
    const d = lienzo(a);
    const s = paraGuardar(a, { ...d, elements: d.elements.filter((e) => e.id !== "t1") }, "#fafafa") as any;
    expect(s.elements.slice(0, 4).map((e: any) => e.id)).toEqual(["p1", "raro", "r1", "sin-tamano"]);
  });

  it("conserva el BOM, y un fichero vacío es un diseño nuevo", () => {
    const a = abrirDiseno(bytes("\uFEFF" + comoFichero(variado())));
    expect(texto(aBytes(a, paraGuardar(a, lienzo(a), "#fafafa"))).startsWith("\uFEFF{")).toBe(true);
    expect(abrirDiseno(new Uint8Array()).escena).toBeNull();
  });

  it.each(["{", "[]", "{}", '{"elements":3}', "hola"])("no abre lo que no es un diseño: %s", (t) => {
    expect(() => abrirDiseno(bytes(t))).toThrow(NoEsUnDiseno);
  });

  it("una letra con comillas no entra en los estilos", () => {
    const a = abrir({ elements: [], fonts: [{ family: 'a"}body{', src: "data:x" }, { family: "b", src: 'data:"' }] });
    expect(a.letras).toEqual([]);
  });
});

describe("qué es un cambio", () => {
  it("mover la vista o seleccionar, no; editar, ordenar o cambiar el fondo, sí", () => {
    const d = lienzo(abrir(variado()));
    const f = firmaDe(d);
    expect(firmaDe({ ...d, appState: { ...d.appState, scrollX: 9, zoom: { value: 2 }, selectedElementIds: { t1: true } } })).toBe(f);
    expect(firmaDe({ ...d, elements: d.elements.map((e, i) => (i ? e : { ...e, version: 9 })) })).not.toBe(f);
    expect(firmaDe({ ...d, elements: [...d.elements].reverse() })).not.toBe(f);
    expect(firmaDe({ ...d, appState: { viewBackgroundColor: "#000" } })).not.toBe(f);
    expect(firmaDe({ ...d, workspace: "slides" })).not.toBe(f);
  });

  it("se nota si el lienzo ha perdido algo, salvo el papel de la página", () => {
    const a = abrir({ elements: [elemento("rectangle", "papel", 0, 0, 9, 9, { customData: { c2: "pageBackground" } }), elemento("rectangle", "r", 0, 0, 9, 9)] });
    const d = lienzo(a);
    expect(estaTodo(a, { ...d, elements: d.elements.filter((e) => e.id !== "papel") })).toBe(true);
    expect(estaTodo(a, { ...d, elements: d.elements.filter((e) => e.id !== "r") })).toBe(false);
  });
});
