import { ROUNDNESS } from "../constants";
import { restoreElements } from "../data/restore";
import { distanceToBindableElement } from "../element/distance";
import { intersectElementWithLineSegment } from "../element/collision";
import type {
  ExcalidrawElement,
  ExcalidrawRectangleElement,
  NonDeletedExcalidrawElement,
} from "../element/types";
import { exportToSvg } from "../scene/export";
import { getCornerRadius } from "../shapes";
import type { BinaryFiles } from "../types";
import { lineSegment, pointFrom, type GlobalPoint } from "@excalidraw/math";
import { API } from "./helpers/api";

// Polimake: `roundness.value`, el radio en px de las esquinas.
const rect = (value?: number, width = 300, height = 100) =>
  ({
    ...API.createElement({
      type: "rectangle",
      x: 0,
      y: 0,
      width,
      height,
      roughness: 0,
      backgroundColor: "#ff0000",
      fillStyle: "solid",
    }),
    roundness: { type: ROUNDNESS.ADAPTIVE_RADIUS, ...(value && { value }) },
  } as ExcalidrawRectangleElement & NonDeletedExcalidrawElement);

const radio = (elemento: ExcalidrawElement) =>
  getCornerRadius(Math.min(elemento.width, elemento.height), elemento);

describe("el radio de las esquinas (roundness.value)", () => {
  it("mayor que medio lado se queda en medio lado: una píldora", () => {
    expect(radio(rect(999))).toBe(50);
    expect(radio(rect(60))).toBe(50);
    expect(radio(rect(999, 80, 400))).toBe(40);
  });

  it("pequeño, vale tal cual, también en formas pequeñas", () => {
    expect(radio(rect(8))).toBe(8);
    expect(radio(rect(40))).toBe(40);
    expect(radio(rect(16, 40, 40))).toBe(16);
  });

  it("sin él, el de serie: el 25 % del lado menor hasta 32", () => {
    expect(radio(rect())).toBe(25);
    expect(radio(rect(undefined, 400, 400))).toBe(32);
    for (const value of [0, -5, NaN, null]) {
      const raro = {
        ...rect(),
        roundness: { type: ROUNDNESS.ADAPTIVE_RADIUS, value },
      } as ExcalidrawElement;
      expect(radio(raro)).toBe(25);
    }
  });

  it("solo en el radio adaptable: los otros redondeos siguen igual", () => {
    for (const type of [ROUNDNESS.LEGACY, ROUNDNESS.PROPORTIONAL_RADIUS]) {
      expect(radio({ ...rect(), roundness: { type, value: 5 } })).toBe(25);
    }
    expect(radio({ ...rect(), roundness: null })).toBe(0);
  });

  it("restaurar una escena lo conserva", () => {
    expect(restoreElements([rect(999)], null)[0].roundness).toEqual({
      type: ROUNDNESS.ADAPTIVE_RADIUS,
      value: 999,
    });
  });

  it("el borde de una píldora se toca y se corta donde se ve", () => {
    const pildora = rect(999);
    const a = (x: number, y: number) =>
      distanceToBindableElement(pildora, pointFrom<GlobalPoint>(x, y));
    expect(a(0, 50)).toBeLessThan(1);
    expect(a(150, 0)).toBeLessThan(1);
    expect(a(0, 0)).toBeGreaterThan(15);
    const cortes = intersectElementWithLineSegment(
      pildora,
      lineSegment(
        pointFrom<GlobalPoint>(-50, 45),
        pointFrom<GlobalPoint>(350, 45),
      ),
    );
    expect(cortes.length).toBe(2);
  });

  const svg = (elementos: ExcalidrawElement[], files: BinaryFiles = {}) =>
    exportToSvg(
      elementos as NonDeletedExcalidrawElement[],
      { exportBackground: false, viewBackgroundColor: "#fff" },
      files,
    );

  it("en el SVG, las esquinas pedidas son arcos y las de serie no cambian", async () => {
    const trazo = async (elemento: ExcalidrawElement) =>
      (await svg([elemento])).querySelector("g path")!.getAttribute("d")!;
    // la primera esquina: de (w − r, 0) a (w, r) por el punto medio del arco, a
    // r·(1 − √½) de cada lado
    const r = 50;
    const numeros = (await trazo(rect(999))).match(/-?[\d.]+/g)!.map(Number);
    const [x0, y0, x1, y1, x2, y2, x3, y3] = numeros.slice(6, 14);
    expect([x0, y0, x3, y3]).toEqual([300 - r, 0, 300, r]);
    expect((x0 + 3 * x1 + 3 * x2 + x3) / 8).toBeCloseTo(
      300 - r * (1 - Math.SQRT1_2),
      1,
    );
    expect((y0 + 3 * y1 + 3 * y2 + y3) / 8).toBeCloseTo(
      r * (1 - Math.SQRT1_2),
      1,
    );
    // las de serie, la cuadrática de siempre
    expect(await trazo(rect())).toContain("C291.67 0, 300 8.33, 300 25");
  });

  const foto = {
    foto: {
      id: "foto",
      mimeType: "image/png",
      dataURL: "data:image/png;base64,AAAA",
      created: 1,
    },
  } as unknown as BinaryFiles;

  it("una foto, entera o recortada, se redondea con él en el SVG", async () => {
    const imagen = (value?: number, crop: unknown = null) =>
      ({
        ...API.createElement({ type: "image", width: 200, height: 100 }),
        fileId: "foto",
        status: "saved",
        crop,
        roundness: { type: ROUNDNESS.ADAPTIVE_RADIUS, ...(value && { value }) },
      } as unknown as ExcalidrawElement);
    const recorte = async (elemento: ExcalidrawElement) =>
      (await svg([elemento], foto)).querySelector("clipPath[id^=image] rect")!;

    expect((await recorte(imagen(999))).getAttribute("rx")).toBe("50");
    expect((await recorte(imagen(12))).getAttribute("rx")).toBe("12");
    expect((await recorte(imagen())).getAttribute("rx")).toBe("25");

    // recortada: el redondeo cae sobre el trozo que se ve (el de la máscara)
    const crop = {
      x: 100,
      y: 50,
      width: 400,
      height: 200,
      naturalWidth: 800,
      naturalHeight: 600,
    };
    const rect = await recorte(imagen(12, crop));
    expect(
      ["x", "y", "width", "height"].map((a) => rect.getAttribute(a)),
    ).toEqual(["50", "25", "200", "100"]);
  });

  it("el recorte redondeado sigue en el fichero SVG", async () => {
    const elemento = {
      ...API.createElement({ type: "image", width: 200, height: 100 }),
      fileId: "foto",
      status: "saved",
      roundness: { type: ROUNDNESS.ADAPTIVE_RADIUS, value: 12 },
    } as unknown as ExcalidrawElement;
    const fichero = new XMLSerializer().serializeToString(
      await svg([elemento], foto),
    );
    expect(fichero).toMatch(/<g[^>]* clip-path="url\(#image-clipPath-/);
  });
});
