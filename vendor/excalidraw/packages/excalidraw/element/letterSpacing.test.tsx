import React from "react";
import { Excalidraw } from "../index";
import { exportToCanvas, exportToSvg } from "../scene/export";
import { getDefaultAppState } from "../appState";
import { restoreElements } from "../data/restore";
import { API } from "../tests/helpers/api";
import { Keyboard, Pointer, UI } from "../tests/helpers/ui";
import { getTextEditor, updateTextEditor } from "../tests/queries/dom";
import {
  act,
  mockBoundingClientRect,
  render,
  restoreOriginalGetBoundingClientRect,
} from "../tests/test-utils";
import { actionTextAutoResize } from "../actions/actionTextAutoResize";
import { deepCopyElement } from "./newElement";
import {
  getApproxMinLineWidth,
  getLetterSpacing,
  getMinTextElementWidth,
  measureText,
} from "./textMeasurements";
import { wrapText } from "./textWrapping";
import type {
  ExcalidrawTextElement,
  FontString,
  NonDeletedExcalidrawElement,
} from "./types";

// Polimake: `customData.espaciado`, el aire entre letras en em. En las pruebas
// cada carácter mide 10 px, sea cual sea la letra.
const font = "20px Arial" as FontString;
const lineHeight = 1.25 as ExcalidrawTextElement["lineHeight"];

const text = (props: Record<string, unknown> = {}) =>
  ({
    ...API.createElement({
      type: "text",
      text: "hola",
      fontSize: 20,
      ...props,
    }),
    ...props,
  } as ExcalidrawTextElement);

const con = (espaciado: unknown, props: Record<string, unknown> = {}) =>
  ({
    ...text(props),
    customData: { espaciado },
  } as ExcalidrawTextElement & NonDeletedExcalidrawElement);

describe("el aire entre letras (customData.espaciado)", () => {
  describe("al medir", () => {
    it("suma espaciado × tamaño detrás de cada letra, también de la última", () => {
      expect(measureText("hola", font, lineHeight).width).toBe(40);
      expect(measureText("hola", font, lineHeight, 0.4).width).toBe(72);
      expect(measureText("hola", font, lineHeight, -0.05).width).toBe(36);
      // la línea más ancha, y el alto no cambia
      expect(measureText("hola\nsi", font, lineHeight, 0.4)).toEqual({
        width: 72,
        height: 50,
      });
    });

    it("cuenta caracteres, no unidades de UTF-16", () => {
      const sin = measureText("a𝒜b", font, lineHeight).width;
      expect(measureText("a𝒜b", font, lineHeight, 0.5).width).toBe(sin + 30);
    });

    it("sin él, o con algo que no es un número, no cambia nada", () => {
      expect(getLetterSpacing(text())).toBe(0);
      for (const raro of ["0.4", null, NaN, Infinity, undefined]) {
        expect(getLetterSpacing(con(raro))).toBe(0);
      }
      const larga = "una frase larga que parte en varias líneas";
      expect(measureText(larga, font, lineHeight, 0)).toEqual(
        measureText(larga, font, lineHeight),
      );
      expect(wrapText(larga, font, 120, 0)).toBe(wrapText(larga, font, 120));
    });

    it("los mínimos llevan el de una letra", () => {
      expect(
        getMinTextElementWidth(font, lineHeight, 0.4) -
          getMinTextElementWidth(font, lineHeight),
      ).toBeCloseTo(8);
      expect(
        getApproxMinLineWidth(font, lineHeight, 0.4) -
          getApproxMinLineWidth(font, lineHeight),
      ).toBeCloseTo(8);
    });
  });

  it("parte las líneas con el aire puesto", () => {
    expect(wrapText("hola que tal", font, 80)).toBe("hola que\ntal");
    expect(wrapText("hola que tal", font, 80, 0.4)).toBe("hola\nque\ntal");
    expect(wrapText("hola que tal", font, 115)).toBe("hola que\ntal");
    expect(wrapText("hola que tal", font, 115, -0.1)).toBe("hola que tal");
    // una palabra que no cabe se parte por letras: 18 px cada una
    expect(wrapText("abcdef", font, 40, 0.4)).toBe("ab\ncd\nef");
  });

  it("restaurar una escena remide con él y lo conserva", () => {
    const [remedido] = restoreElements([con(0.4, { width: 5 })], null, {
      refreshDimensions: true,
      repairBindings: true,
    });
    expect(remedido.width).toBe(72);
    expect(remedido.customData).toEqual({ espaciado: 0.4 });

    const [partido] = restoreElements(
      [
        con(0.4, {
          text: "hola que tal",
          width: 80,
          autoResize: false,
        }),
      ],
      null,
      { refreshDimensions: true, repairBindings: true },
    ) as ExcalidrawTextElement[];
    expect(partido.text).toBe("hola\nque\ntal");
    expect(partido.width).toBe(80);
  });

  describe("en el editor", () => {
    const { h } = window;
    const mouse = new Pointer("mouse");

    beforeAll(() => mockBoundingClientRect({ width: 800, height: 400 }));
    afterAll(() => restoreOriginalGetBoundingClientRect());

    beforeEach(async () => {
      await render(<Excalidraw handleKeyboardGlobally={true} />);
    });

    const abrir = async (elemento: ExcalidrawTextElement) => {
      API.setElements([elemento]);
      UI.clickTool("selection");
      mouse.doubleClickAt(
        elemento.x + elemento.width / 2,
        elemento.y + elemento.height / 2,
      );
      return getTextEditor(".excalidraw-textEditorContainer > textarea");
    };

    it("el textarea lo lleva, y al escribir la caja sigue al texto", async () => {
      const elemento = con(0.4, { x: 10, y: 10, width: 72, height: 25 });
      const editor = await abrir(elemento);
      expect(editor.style.letterSpacing).toBe("0.4em");

      updateTextEditor(editor, "hola y más");
      Keyboard.exitTextEditor(editor);

      const [despues] = h.elements as ExcalidrawTextElement[];
      expect(despues.text).toBe("hola y más");
      expect(despues.width).toBe(180);
      expect(despues.customData).toEqual({ espaciado: 0.4 });
    });

    it("sin él, el textarea no lleva estilo", async () => {
      const elemento = text({ x: 10, y: 10, width: 40, height: 25 });
      const editor = await abrir(elemento);
      expect(editor.style.letterSpacing).toBe("");
    });

    it("al estrechar la caja parte con él, y al soltarla vuelve a una línea", () => {
      const elemento = con(0.4, {
        text: "hola que tal",
        fontSize: 40,
        x: 0,
        y: 0,
        width: 312,
        height: 50,
      });
      API.setElements([elemento]);
      UI.resize(elemento, "e", [-190, 0]);

      const [estrecho] = h.elements as ExcalidrawTextElement[];
      expect(estrecho.autoResize).toBe(false);
      expect(estrecho.text).toBe("hola\nque\ntal");

      act(() => {
        h.app.actionManager.executeAction(actionTextAutoResize);
      });
      const [suelto] = h.elements as ExcalidrawTextElement[];
      expect(suelto.text).toBe("hola que tal");
      expect(suelto.width).toBe(312);
      expect(suelto.customData).toEqual({ espaciado: 0.4 });
    });

    it("dentro de una forma, parte al ancho de la forma", () => {
      const caja = API.createElement({
        type: "rectangle",
        id: "caja",
        x: 0,
        y: 0,
        width: 200,
        height: 100,
        boundElements: [{ type: "text", id: "dentro" }],
      });
      const dentro = con(0.4, {
        id: "dentro",
        text: "hola que tal",
        containerId: "caja",
        width: 190,
        height: 50,
      });
      API.setElements([caja, dentro]);
      API.setSelectedElements([caja]);
      UI.resize(caja, "e", [-90, 0]);
      expect((h.elements[1] as ExcalidrawTextElement).text).toBe(
        "hola\nque\ntal",
      );
    });
  });

  it("duplicar lo conserva", () => {
    expect(deepCopyElement(con(0.4)).customData).toEqual({ espaciado: 0.4 });
  });

  describe("al exportar", () => {
    const svg = async (elemento: ExcalidrawTextElement) =>
      (
        await exportToSvg(
          [elemento] as NonDeletedExcalidrawElement[],
          { exportBackground: false, viewBackgroundColor: "#fff" },
          null,
        )
      ).querySelectorAll("text");

    it("el SVG lleva letter-spacing en cada línea, y sin él no", async () => {
      const lineas = await svg(con(-0.05, { text: "una\ndos" }));
      expect(lineas.length).toBe(2);
      lineas.forEach((linea) =>
        expect(linea.getAttribute("letter-spacing")).toBe("-1px"),
      );
      (await svg(text({ text: "una\ndos" }))).forEach((linea) =>
        expect(linea.hasAttribute("letter-spacing")).toBe(false),
      );
    });

    const pintado = async (elemento: ExcalidrawTextElement) => {
      const canvas = await exportToCanvas(
        [elemento] as NonDeletedExcalidrawElement[],
        { ...getDefaultAppState(), offsetTop: 0, offsetLeft: 0 } as any,
        {},
        { exportBackground: false, viewBackgroundColor: "#fff" },
      );
      const context = canvas.getContext("2d") as any;
      return {
        context,
        textos: context
          .__getDrawCalls()
          .filter((llamada: any) => llamada.type === "fillText")
          .map(({ props }: any) => [props.text, props.x]),
      };
    };

    it("donde el canvas no tiene letterSpacing, pinta letra a letra", async () => {
      // en las pruebas el canvas mide 1 px por carácter
      const { textos } = await pintado(con(0.4, { text: "hol\nsi" }));
      expect(textos).toEqual([
        ["h", 0],
        ["o", 9],
        ["l", 18],
        ["s", 0],
        ["i", 9],
      ]);
      // centrado y a la derecha, con el aire de la última dentro, en cada línea
      const centrado = await pintado(
        con(0.4, { text: "hol\nsi", textAlign: "center", width: 100 }),
      );
      expect(centrado.textos).toEqual([
        ["h", 36.5],
        ["o", 45.5],
        ["l", 54.5],
        ["s", 41],
        ["i", 50],
      ]);
      // sin él, la línea entera de una vez
      expect((await pintado(text({ text: "hol" }))).textos).toEqual([
        ["hol", 0],
      ]);
    });

    it("donde lo tiene, lo usa y pinta la línea entera", async () => {
      const puestos: string[] = [];
      Object.defineProperty(
        window.CanvasRenderingContext2D.prototype,
        "letterSpacing",
        {
          configurable: true,
          get: () => "0px",
          set: (valor: string) => puestos.push(valor),
        },
      );
      try {
        expect((await pintado(con(0.4))).textos).toEqual([["hola", 0]]);
        expect(puestos).toEqual(["8px"]);
        await pintado(text());
        expect(puestos).toEqual(["8px"]);
      } finally {
        delete (window.CanvasRenderingContext2D.prototype as any).letterSpacing;
      }
    });
  });
});
