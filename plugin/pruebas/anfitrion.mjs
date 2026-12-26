/**
 * La ventana del escritorio, de mentira: `dist-plugin/` en un marco con su propio
 * origen, el mismo `sandbox` y los mismos permisos (app/ui/marco.js) y la misma
 * CSP (app/src/plugins.rs), y un núcleo falso fuera.
 *
 *   node pruebas/anfitrion.mjs    lo deja abierto en http://127.0.0.1:5193
 */
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, join, normalize } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { comoFichero, grande, variado } from "./disenos.mjs";

const aqui = fileURLToPath(new URL(".", import.meta.url));
export const dist = join(aqui, "../../dist-plugin");
const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json", ".svg": "image/svg+xml", ".woff2": "font/woff2" };

/** Copiada de `POLITICA`; solo cambia quién lo puede enseñar. */
const politica = (ventana) =>
  "default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; " +
  "img-src 'self' http://medios.localhost data: blob:; media-src 'self' http://medios.localhost blob:; " +
  "font-src 'self' data:; connect-src 'self' http://medios.localhost; worker-src 'self' blob:; " +
  `frame-ancestors ${ventana}; base-uri 'none'; form-action 'none'`;

const DISENOS = { variado, grande, blanco: () => null };

const pagina = (manifiesto, origen) => `<!doctype html><meta charset="utf-8"><title>Diseños · núcleo falso</title>
<style>nav[hidden]{display:none!important}html,body{height:100%;margin:0;display:flex;flex-direction:column;font:13px system-ui}iframe{flex:1;border:0}nav{display:flex;flex-wrap:wrap;gap:8px;align-items:center;padding:8px;background:#222;color:#fff}nav a{color:#9cf}</style>
<nav hidden><b>Depuración · núcleo falso</b><a href="?ver&diseno=variado">Variado</a><a href="?ver&diseno=grande">Grande</a><a href="?ver&diseno=blanco">En blanco</a><a href="?ver&diseno=variado&borrador">Con borrador</a><a href="?ver&diseno=variado&lectura">Solo lectura</a><a href="?ver&diseno=variado&hoy">Núcleo de hoy</a>
<button id="fuera">Cambiar desde fuera</button><button id="callado">Cambiar sin avisar</button><label><input type="checkbox" id="falla"> Falla al guardar</label><button id="cerrar">Cerrar</button><button data-p='{"tema":"oscuro"}'>Oscuro</button><button data-p='{"tema":"claro"}'>Claro</button><button data-p='{"idioma":"es-ES"}'>Español</button><button data-p='{"idioma":"en"}'>Inglés</button><span id="dice"></span></nav>
<script type="module">
import { crearNucleoFalso } from "/nucleo-falso.mjs";
const q = new URLSearchParams(location.search);
const contenido = await (await fetch("/diseno/" + (q.get("diseno") ?? "variado"))).text();
const marco = document.createElement("iframe");
marco.sandbox = "allow-scripts allow-same-origin";
marco.allow = "fullscreen; clipboard-write";
marco.src = "${origen}/${manifiesto.entrada}";
addEventListener("message", (e) => {
  if (e.source !== marco.contentWindow || e.origin !== "${origen}" || e.data?.polimake !== "listo") return;
  const { port1, port2 } = new MessageChannel();
  const nucleo = (window.nucleo = crearNucleoFalso(port1, {
    manifiesto: ${JSON.stringify(manifiesto)}, capacidades: (q.get("capacidades") ?? "documento,medios,enlaces").split(","), tema: q.get("tema") ?? "claro", idioma: q.get("idioma") ?? "es",
    faltan: q.has("hoy") ? ["documento.borrador", "documento.guardarComo"] : [],
  }));
  nucleo.conflictoSinRevision = q.has("hoy");
  nucleo.poner("ref-opaca", contenido);
  if (q.has("lectura")) nucleo.soloLectura = "fichero";
  if (q.has("borrador")) nucleo.ponerBorrador("ref-opaca", contenido.replaceAll('"Hola"', '"Del borrador"'), q.get("borrador") || undefined);
  nucleo.alCambiar = () => (document.querySelector("#dice").textContent = "Revisión " + nucleo.revision("ref-opaca"));
  marco.contentWindow.postMessage({ polimake: "puerto" }, "${origen}", [port2]);
  window.inicio = performance.now();
  if (!q.has("sinabrir")) (window.abierto = nucleo.abrir("ref-opaca", "Prueba.excalidraw")).catch(() => {});
});
document.body.append(marco);
/** Una foto de verdad: la mitad izquierda de un color y la derecha de otro. */
window.foto = async (ancho, alto, a, b = a, tipo = "image/png") => {
  const c = Object.assign(document.createElement("canvas"), { width: ancho, height: alto }), x = c.getContext("2d");
  x.fillStyle = a; x.fillRect(0, 0, ancho, alto); x.fillStyle = b; x.fillRect(ancho / 2, 0, ancho / 2, alto);
  return { tipo, bytes: await (await new Promise((r) => c.toBlob(r, tipo))).arrayBuffer() };
};
window.conCambio = (texto) => { const d = JSON.parse(nucleo.texto("ref-opaca")); const t = d.elements.find((e) => e.id === "t1") ?? d.elements.find((e) => e.type === "text"); if (!t) return nucleo.texto("ref-opaca"); t.text = t.originalText = texto; t.version++; t.versionNonce++; return JSON.stringify(d, null, 2); };
if (q.has("ver")) {
  document.querySelector("nav").hidden = false;
  const dice = (t) => (document.querySelector("#dice").textContent = t);
  document.querySelector("#fuera").onclick = () => nucleo.cambiarFuera("ref-opaca", conCambio("Desde fuera"));
  document.querySelector("#callado").onclick = () => nucleo.cambiarFuera("ref-opaca", conCambio("Desde fuera"), { avisar: false });
  document.querySelector("#falla").onchange = (e) => (nucleo.falloAlGuardar = e.target.checked ? "disco_lleno" : null);
  const preferencias = { tema: "claro", idioma: "es-ES" };
  for (const b of document.querySelectorAll("[data-p]")) b.onclick = () => nucleo.avisar("alCambiarPreferencias", Object.assign(preferencias, JSON.parse(b.dataset.p)));
  document.querySelector("#cerrar").onclick = () => nucleo.cerrar().then(() => dice("Se puede cerrar"), (e) => dice("No se puede cerrar: " + e.codigo));
}
</script>`;

export async function abrirAnfitrion(puerto = 0) {
  const manifiesto = JSON.parse(await readFile(join(dist, "manifiesto.json"), "utf8"));
  const suyo = `plugin.${manifiesto.id}.localhost`;
  const servidor = createServer(async (req, res) => {
    const { pathname } = new URL(req.url, "http://x");
    const ruta = decodeURIComponent(pathname);
    const [nombre, numero] = req.headers.host.split(":");
    const delPlugin = nombre === suyo;
    try {
      if (ruta === "/favicon.ico") return res.writeHead(204).end();
      if (ruta === "/" && !delPlugin) return req.url === "/" ? res.writeHead(302, { location: "/?ver" }).end() : res.writeHead(200, { "content-type": TIPOS[".html"] }).end(pagina(manifiesto, `http://${suyo}:${numero}`));
      if (ruta.startsWith("/diseno/")) {
        const escena = DISENOS[ruta.slice(8)]();
        return res.writeHead(200, { "content-type": "application/json; charset=utf-8" }).end(escena ? comoFichero(escena) : "");
      }
      const cuerpo = await readFile(join(delPlugin ? dist : aqui, normalize(ruta)));
      res.writeHead(200, {
        "content-type": TIPOS[extname(ruta)] ?? "application/octet-stream",
        "cache-control": "no-store",
        ...(delPlugin ? { "content-security-policy": politica(`http://127.0.0.1:${numero}`) } : {}),
      }).end(cuerpo);
    } catch {
      res.writeHead(404).end();
    }
  });
  await new Promise((listo, mal) => servidor.on("error", mal).listen(puerto, "127.0.0.1", listo));
  return { url: `http://127.0.0.1:${servidor.address().port}/`, cerrar: () => servidor.close() };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) console.log(`Abierto en ${(await abrirAnfitrion(5193)).url}`);
