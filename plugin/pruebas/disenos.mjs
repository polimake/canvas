/** Diseños de prueba, sin nada de nadie: con todo lo que puede traer un fichero. */
import { readFileSync } from "node:fs";
import { deflateSync } from "node:zlib";

const PNG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
const LILITA = new URL("../../vendor/excalidraw-dist/dist/prod/fonts/Lilita/Lilita-Regular-i7dPIFZ9Zz-WBtRtedDbYEF8RXi4EwQ.woff2", import.meta.url);

let n = 0;
/** Un elemento entero, como los guarda Excalidraw. */
export const elemento = (type, id, x, y, width, height, mas = {}) => ({
  id, type, x, y, width, height, angle: 0, strokeColor: "#1e1e1e", backgroundColor: "transparent", fillStyle: "solid",
  strokeWidth: 2, strokeStyle: "solid", roughness: 0, opacity: 100, groupIds: [], frameId: null, index: `a${(n++).toString(36).padStart(4, "0")}V`,
  roundness: null, seed: 1, version: 3, versionNonce: 11, isDeleted: false, boundElements: [], updated: 1, link: null, locked: false, ...mas,
});
export const texto = (id, x, y, t, mas = {}) => elemento("text", id, x, y, t.length * 20, 50, {
  text: t, originalText: t, fontSize: 40, fontFamily: 2, textAlign: "left", verticalAlign: "top", containerId: null, autoResize: true, lineHeight: 1.25, ...mas,
});
const pagina = (i, x, mas = {}) => elemento("frame", `p${i}`, x, 0, 1080, 1080, { name: `Página ${i}`, ...mas });
const imagen = (id, x, y, fileId, mas = {}) => elemento("image", id, x, y, 200, 150, { fileId, status: "saved", scale: [1, 1], crop: null, ...mas });

/** Tres páginas con fotos de tres clases, letras, un componente y cosas que el lienzo no entiende. */
export function variado() {
  n = 0;
  const letra = `data:font/woff2;base64,${readFileSync(LILITA).toString("base64")}`;
  return {
    type: "excalidraw", version: 2, source: "https://polimake.com",
    elements: [
      pagina(1, 0), texto("t1", 100, 100, "Hola", { frameId: "p1", deOtroPrograma: { a: 1 } }),
      elemento("holograma", "raro", 10, 10, 50, 50, { frameId: "p1", cosas: [1, 2] }),
      elemento("rectangle", "r1", 100, 300, 300, 200, { frameId: "p1", backgroundColor: "#3a39f5" }),
      elemento("rectangle", "sin-tamano", 5, 5, 0, 0, { frameId: "p1" }),
      imagen("i1", 500, 100, "f-dentro", { frameId: "p1" }),
      pagina(2, 1200), imagen("i2", 1300, 100, "f-web", { frameId: "p2" }),
      imagen("i3", 1300, 400, "f-disco", { frameId: "p2", crop: { x: 10, y: 10, width: 100, height: 75, naturalWidth: 400, naturalHeight: 300 } }),
      texto("t2", 1300, 700, "Con su letra", { frameId: "p2" }),
      pagina(3, 2400), texto("hueco", 2500, 100, "{{titulo}}", { frameId: "p3", customData: { c2: "slot", name: "titulo", maxChars: 20 }, groupIds: ["g1"] }),
      elemento("ellipse", "e1", 2500, 300, 200, 200, { frameId: "p3", groupIds: ["g1"] }),
      texto("borrado", 0, 0, "ya no", { isDeleted: true }),
    ],
    appState: { viewBackgroundColor: "#fafafa", gridSize: 20, delFuturo: true },
    files: {
      "f-dentro": { id: "f-dentro", mimeType: "image/png", dataURL: PNG, created: 1, nota: "mía" },
      "f-web": { id: "f-web", mimeType: "image/jpeg", dataURL: "https://ejemplo.invalid/foto.jpg", created: 1 },
      "f-disco": { id: "f-disco", mimeType: "image/png", dataURL: "Diseño_imagenes/foto.png", created: 1 },
      "f-suelta": { id: "f-suelta", mimeType: "image/png", dataURL: PNG, created: 1 },
    },
    fonts: [{ family: "Mi Letra", src: letra }, { family: "De Marca", src: "../../letras/De Marca.ttf" }],
    cliente: { nombre: "Prueba" }, creditos: ["uno"], tags: ["a", "b"],
  };
}

function png(lado, semilla) {
  const crudo = Buffer.alloc((lado * 3 + 1) * lado);
  let s = semilla;
  for (let i = 0; i < crudo.length; i++) crudo[i] = i % (lado * 3 + 1) === 0 ? 0 : (s = (s * 1103515245 + 12345) & 0x7fffffff) >> 16;
  const tabla = Int32Array.from({ length: 256 }, (_, k) => { let c = k; for (let j = 0; j < 8; j++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1; return c; });
  const trozo = (tipo, datos) => {
    const cuerpo = Buffer.concat([Buffer.from(tipo), datos]);
    let c = -1; for (const b of cuerpo) c = (c >>> 8) ^ tabla[(c ^ b) & 255];
    const largo = Buffer.alloc(4); largo.writeUInt32BE(datos.length);
    const crc = Buffer.alloc(4); crc.writeInt32BE(~c);
    return Buffer.concat([largo, cuerpo, crc]);
  };
  const cabeza = Buffer.alloc(13); cabeza.writeUInt32BE(lado, 0); cabeza.writeUInt32BE(lado, 4); cabeza[8] = 8; cabeza[9] = 2;
  return `data:image/png;base64,${Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), trozo("IHDR", cabeza), trozo("IDAT", deflateSync(crudo, { level: 1 })), trozo("IEND", Buffer.alloc(0))]).toString("base64")}`;
}

/** 40 páginas, 2.400 elementos y 40 fotos dentro. */
export function grande({ paginas = 40, porPagina = 60 } = {}) {
  n = 0;
  const elements = [], files = {};
  for (let p = 1; p <= paginas; p++) {
    const x = (p - 1) * 1200, frameId = `p${p}`;
    elements.push(pagina(p, x), imagen(`i${p}`, x + 50, 50, `f${p}`, { frameId }));
    files[`f${p}`] = { id: `f${p}`, mimeType: "image/png", dataURL: png(300, p), created: 1 };
    for (let i = 0; i < porPagina - 2; i++) {
      const a = x + 40 + (i % 8) * 125, b = 250 + Math.floor(i / 8) * 95;
      elements.push(i % 2 ? texto(`t${p}-${i}`, a, b, `T${i}`, { frameId }) : elemento("rectangle", `r${p}-${i}`, a, b, 100, 70, { frameId, backgroundColor: "#e0533d" }));
    }
  }
  return { type: "excalidraw", version: 2, source: "https://polimake.com", elements, appState: { viewBackgroundColor: "#efece6" }, files };
}

export const comoFichero = (escena) => JSON.stringify(escena, null, 2);
