import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import tailwind from "@tailwindcss/vite";
import { defineConfig } from "vite";
import { canvasUiFonts } from "../src/vite.ts";
import { KIT, TOKENS } from "./kit.mjs";

const aqui = fileURLToPath(new URL(".", import.meta.url));
const LETRAS = `${aqui}../vendor/excalidraw-dist/dist/prod/fonts/`;
/** Assistant la cambia `canvasUiFonts` por la de Polimake; Xiaolai (chino y japonés) pesa 13 MB. */
const SIN_ESTAS_LETRAS = ["Assistant", "Xiaolai"];

/** Lo que pide el marco: el manifiesto dentro, un script normal y nada de fuera. */
const paraElMarco = {
  name: "para-el-marco",
  enforce: "pre",
  load(id) {
    // El plugin habla español e inglés: los otros 50 idiomas de Excalidraw no van.
    if (/excalidraw[\\/].*[\\/]locales[\\/](?!en-[A-Z0-9]{8}\.|es-ES-)/.test(id)) return "export default {};";
  },
  transform(codigo, id) {
    if (id.split("?")[0].endsWith("/plugin/estilos.css")) return `${codigo}\n@source "${KIT}/dist";\n`;
    if (!codigo.includes("ASSETS_FALLBACK_URL") || !id.includes("excalidraw")) return null;
    // Sus letras, solo de la carpeta del plugin: ni de internet ni las que no van.
    return cambiar(cambiar(codigo, /return (\w+)\.push\(new URL\(\w+,\w+\.ASSETS_FALLBACK_URL\)\),\1\}/g, "return $1}"), /(\w+)\((\w+),\.\.\.\w+\),(\1\(\w+,\.\.\.\w+\),\w+\._initialized=!0)/g, "$1($2),$3");
  },
  generateBundle() {
    const poner = (fileName, ruta) => this.emitFile({ type: "asset", fileName, source: readFileSync(ruta) });
    poner("manifiesto.json", aqui + "manifiesto.json");
    poner("icono.svg", aqui + "icono.svg");
    for (const familia of readdirSync(LETRAS)) {
      if (SIN_ESTAS_LETRAS.includes(familia)) continue;
      for (const letra of readdirSync(LETRAS + familia)) poner(`fonts/${familia}/${letra}`, `${LETRAS}${familia}/${letra}`);
    }
  },
  transformIndexHtml: {
    order: "post",
    // `type="module"` y `crossorigin` piden permiso de CORS desde un marco sin origen.
    handler: (html) => html.replace(/<script type="module" crossorigin/g, "<script defer").replace(/<link rel="stylesheet" crossorigin/g, '<link rel="stylesheet"'),
  },
};

/** Un retoque del código de Excalidraw; si al actualizarlo ya no encaja, que falle aquí. */
function cambiar(codigo, que, por) {
  const veces = codigo.match(que)?.length ?? 0;
  if (veces !== 1) throw new Error(`Excalidraw ha cambiado: ${que} aparece ${veces} veces`);
  return codigo.replace(que, por);
}

export default defineConfig({
  root: aqui,
  base: "./",
  publicDir: false,
  plugins: [paraElMarco, canvasUiFonts(), tailwind()],
  resolve: {
    alias: [
      { find: /^@polimake\/ui$/, replacement: `${KIT}/dist/index.js` },
      { find: "@polimake/ui/styles.css", replacement: `${KIT}/src/styles.css` },
      { find: /^@polimake\/tokens\/(.*)$/, replacement: `${TOKENS}/src/$1` },
    ],
    dedupe: ["react", "react-dom", "lucide-react"],
  },
  build: {
    outDir: "../dist-plugin",
    emptyOutDir: true,
    modulePreload: false,
    cssCodeSplit: false,
    assetsInlineLimit: (fichero) => (fichero.endsWith(".woff2") ? true : undefined),
    chunkSizeWarningLimit: 10000,
    rollupOptions: { output: { format: "iife", entryFileNames: "plugin.js", assetFileNames: "[name][extname]" } },
  },
});
