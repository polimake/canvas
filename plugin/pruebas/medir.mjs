/** Un diseño grande en `dist-plugin/`: lo que tarda en abrir y en guardar, y la memoria. */
import { chromium } from "playwright-core";
import { abrirAnfitrion } from "./anfitrion.mjs";
import { comoFichero, grande } from "./disenos.mjs";

const { url, cerrar } = await abrirAnfitrion();
const navegador = await chromium.launch({ channel: "chrome", args: ["--enable-precise-memory-info"] });
const escena = grande();
console.log(`${escena.elements.length} elementos, ${Object.keys(escena.files).length} fotos, ${(comoFichero(escena).length / 1e6).toFixed(1)} MB`);
for (let vuelta = 1; vuelta <= 3; vuelta++) {
  const pagina = await navegador.newPage({ viewport: { width: 1280, height: 800 } });
  await pagina.goto(`${url}?diseno=grande`);
  const marco = pagina.frameLocator("iframe");
  await marco.locator("header").getByText("Guardado", { exact: true }).waitFor({ timeout: 60000 });
  const abrir = await pagina.evaluate(() => performance.now() - inicio);
  await pagina.waitForTimeout(1500);
  const memoria = () => pagina.frames()[1].evaluate(() => Math.round(performance.memory.usedJSHeapSize / 1e6));
  const alAbrir = await memoria();
  await marco.locator('[data-testid="toolbar-rectangle"]').first().locator("xpath=ancestor-or-self::label").click();
  await pagina.mouse.move(480, 300);
  await pagina.mouse.down();
  await pagina.mouse.move(560, 360, { steps: 3 });
  await pagina.mouse.up();
  const t = Date.now();
  await pagina.keyboard.press("Control+s");
  await pagina.waitForFunction(() => nucleo.pidio("documento.guardar").length > 0);
  await marco.locator("header").getByText("Guardado", { exact: true }).waitFor();
  console.log(`vuelta ${vuelta}: abrir ${Math.round(abrir)} ms · guardar ${Date.now() - t} ms · memoria ${alAbrir} MB al abrir, ${await memoria()} MB tras guardar`);
  await pagina.close();
}
await navegador.close();
cerrar();
