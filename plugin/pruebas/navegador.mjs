/**
 * `dist-plugin/` de verdad, en Chrome, dentro de la ventana de mentira de
 * `anfitrion.mjs`. Falla si hay algo en la consola o si se pide algo de fuera.
 *
 *   node pruebas/navegador.mjs [texto]     CAPTURAS=<carpeta> guarda fotos
 */
import assert from "node:assert/strict";
import { join } from "node:path";
import { chromium } from "playwright-core";
import { abrirAnfitrion } from "./anfitrion.mjs";
import { comoFichero, variado } from "./disenos.mjs";

const { url, cerrar } = await abrirAnfitrion();
const navegador = await chromium.launch({ channel: "chrome" });
const ORIGINAL = comoFichero(variado());
/** Lo que el marco no deja y ya se sabe: coger el teclado sin que nadie lo toque, la pantalla completa (se presenta dentro) y el portapapeles nuevo (Excalidraw copia por el de siempre). */
const DEL_MARCO = /focus-without-user-activation|fullscreen is not allowed|Clipboard API has been blocked/;

async function probar([nombre, consulta, hacer]) {
  const contexto = await navegador.newContext({ viewport: { width: 1280, height: 800 } });
  const pagina = await contexto.newPage();
  pagina.setDefaultTimeout(15000);
  const problemas = [];
  pagina.on("console", (m) => ["error", "warning"].includes(m.type()) && !DEL_MARCO.test(m.text()) && problemas.push(`consola: ${m.text()}`));
  pagina.on("pageerror", (e) => problemas.push(`error: ${e.stack}`));
  pagina.on("requestfailed", (r) => problemas.push(`petición fallida: ${r.url().slice(0, 100)}`));
  pagina.on("request", (r) => /^(http:\/\/127\.0\.0\.1:|data:|blob:)/.test(r.url()) || problemas.push(`petición a fuera: ${r.url()}`));
  try {
    await pagina.goto(url + (consulta || "?diseno=variado"));
    const marco = pagina.frameLocator("iframe");
    const p = {
      pagina,
      marco,
      dentro: () => pagina.frames()[1],
      estado: (t) => marco.locator("header").getByText(t, { exact: true }).waitFor(),
      texto: () => pagina.evaluate(() => nucleo.texto("ref-opaca")),
      escena: () => pagina.evaluate(() => JSON.parse(nucleo.texto("ref-opaca"))),
      cuantos: (metodo) => pagina.evaluate((m) => nucleo.pidio(m).length, metodo),
      sucios: () => pagina.evaluate(() => nucleo.pidio("documento.sucio").map((x) => x.datos.sucio)),
      foto: (f) => process.env.CAPTURAS && pagina.screenshot({ path: join(process.env.CAPTURAS, `${f}.png`) }),
      /** Dibuja un rectángulo en la página 1, con el teclado y el ratón. */
      dibujar: async (x = 480, y = 540) => {
        await marco.locator('[data-testid="toolbar-rectangle"]').first().locator("xpath=ancestor-or-self::label").click();
        await pagina.mouse.move(x, y);
        await pagina.mouse.down();
        await pagina.mouse.move(x + 90, y + 50, { steps: 4 });
        await pagina.mouse.up();
      },
    };
    await hacer(p);
    assert.deepEqual(problemas, []);
    return `bien  ${nombre}`;
  } catch (e) {
    process.exitCode = 1;
    if (process.env.CAPTURAS) await pagina.screenshot({ path: join(process.env.CAPTURAS, `MAL-${nombre.slice(0, 20).replace(/\W/g, "_")}.png`) }).catch(() => {});
    return `MAL   ${nombre}\n${e.message}\n${problemas.join("\n")}`;
  } finally {
    await contexto.close();
  }
}
const sinFallos = async (p) => assert.deepEqual(await p.pagina.evaluate(() => nucleo.fallos), []);
const abierto = async (p) => (await p.pagina.waitForFunction(() => window.abierto), await p.estado("Guardado"));
const cambiaron = async (p, n) => {
  await p.pagina.waitForFunction((k) => nucleo.pidio("documento.guardar").length >= k, n);
  await p.estado("Guardado");
};
const nuevos = (escena) => escena.elements.filter((e) => !ORIGINAL.includes(`"${e.id}"`) && e.customData?.c2 !== "pageBackground");

const PRUEBAS = [
  ["abre aislado, con sus letras, y cerrar sin tocar no escribe", "", async (p) => {
    await abierto(p);
    await p.pagina.waitForTimeout(2500);
    assert.equal(await p.dentro().evaluate(() => origin), "null");
    const letras = await p.dentro().evaluate(() => [...document.fonts].filter((f) => f.status === "loaded").map((f) => f.family.replaceAll('"', "")));
    assert.ok(letras.includes("Funnel Sans"), letras.join());
    assert.deepEqual(await p.sucios(), []);
    await p.pagina.evaluate(() => nucleo.cerrar());
    assert.equal(await p.cuantos("documento.guardar"), 0);
    assert.equal(await p.texto(), ORIGINAL);
    await p.foto("claro");
  }],
  ["mover la vista, hacer zoom y seleccionar no es un cambio", "", async (p) => {
    await abierto(p);
    await p.pagina.mouse.click(520, 380);
    await p.pagina.mouse.wheel(300, 200);
    await p.pagina.keyboard.down("Control");
    await p.pagina.mouse.wheel(0, -200);
    await p.pagina.keyboard.up("Control");
    await p.pagina.keyboard.press("Control+a");
    await p.pagina.waitForTimeout(1800);
    assert.deepEqual([await p.sucios(), await p.cuantos("documento.guardar")], [[], 0]);
  }],
  ["dibujar guarda solo, y lo demás del fichero sigue igual", "", async (p) => {
    await abierto(p);
    await p.dibujar();
    await cambiaron(p, 1);
    const ahora = await p.escena(), antes = variado();
    assert.equal(nuevos(ahora).length, 1);
    for (const k of ["files", "fonts", "cliente", "creditos", "tags"]) assert.deepEqual(ahora[k], antes[k], k);
    assert.equal(ahora.appState.delFuturo, true);
    for (const e of antes.elements.filter((x) => !x.isDeleted)) assert.ok(ahora.elements.some((x) => x.id === e.id), e.id);
    assert.deepEqual(ahora.elements.find((e) => e.id === "raro"), antes.elements.find((e) => e.id === "raro"));
    assert.deepEqual(ahora.elements.find((e) => e.id === "t1").deOtroPrograma, { a: 1 });
    assert.deepEqual(ahora.elements.find((e) => e.id === "hueco").customData, antes.elements.find((e) => e.id === "hueco").customData);
    assert.deepEqual(await p.sucios(), [true, false]);
  }],
  ["con el teclado: Ctrl+S guarda en el acto y Ctrl+Z deshace", "", async (p) => {
    await abierto(p);
    await p.dibujar();
    await p.pagina.keyboard.press("Control+s");
    await cambiaron(p, 1);
    await p.pagina.keyboard.press("Control+z");
    await cambiaron(p, 2);
    assert.equal(nuevos(await p.escena()).length, 0);
    await p.pagina.keyboard.press("Control+o");
  }],
  ["Ctrl+S mientras se escribe un texto lo guarda", "", async (p) => {
    await abierto(p);
    await p.pagina.mouse.dblclick(480, 272);
    await p.pagina.keyboard.press("End");
    await p.pagina.keyboard.type(" y adiós");
    await p.pagina.keyboard.press("Control+s");
    // Sobre «Hola» o en un texto nuevo: depende de dónde caiga la página.
    await p.pagina.waitForFunction(() => nucleo.texto("ref-opaca").includes(" y adiós\""));
  }],
  ["un cambio de fuera entra sin mover la vista, y no se deshace", "", async (p) => {
    await abierto(p);
    await p.pagina.mouse.move(640, 500);
    await p.pagina.mouse.wheel(0, 150);
    await p.pagina.waitForTimeout(300);
    const donde = () => p.marco.getByText("Página 1", { exact: true }).first().boundingBox();
    const antes = await donde();
    await p.pagina.evaluate(() => nucleo.cambiarFuera("ref-opaca", conCambio("Desde fuera")));
    await p.pagina.waitForTimeout(1200);
    await p.estado("Guardado");
    assert.deepEqual(await donde(), antes);
    await p.pagina.keyboard.press("Control+z");
    await p.dibujar(480, 560);
    await cambiaron(p, 1);
    assert.equal((await p.escena()).elements.find((e) => e.id === "t1").text, "Desde fuera");
  }],
  ["conflicto: no pisa nada y se elige la mía", "", async (p) => {
    await abierto(p);
    await p.pagina.evaluate(() => nucleo.cambiarFuera("ref-opaca", conCambio("Desde fuera"), { avisar: false }));
    await p.dibujar();
    const mia = p.marco.getByRole("button", { name: "Quedarme con la mía" });
    await mia.waitFor();
    await p.foto("conflicto");
    assert.equal(nuevos(await p.escena()).length, 0);
    assert.equal(await p.pagina.evaluate(() => nucleo.cerrar().catch((e) => e.codigo)), "conflicto");
    await mia.click();
    await p.estado("Guardado");
    assert.equal(nuevos(await p.escena()).length, 1);
  }],
  ["conflicto: se elige la del disco", "", async (p) => {
    await abierto(p);
    await p.pagina.evaluate(() => nucleo.cambiarFuera("ref-opaca", conCambio("Desde fuera"), { avisar: false }));
    await p.dibujar();
    await p.marco.getByRole("button", { name: "Cargar la otra versión" }).click();
    await p.estado("Guardado");
    await p.pagina.waitForTimeout(1500);
    const e = await p.escena();
    assert.deepEqual([nuevos(e).length, e.elements.find((x) => x.id === "t1").text], [0, "Desde fuera"]);
  }],
  ["un fallo al guardar lo dice, deja borrador y se reintenta", "", async (p) => {
    await abierto(p);
    await p.pagina.evaluate(() => (nucleo.falloAlGuardar = "disco_lleno"));
    await p.dibujar();
    await p.estado("No se pudo guardar");
    await p.marco.getByText("no queda sitio en el disco").waitFor();
    assert.equal(await p.pagina.evaluate(() => nucleo.cerrar().catch((e) => e.codigo)), "sin_guardar");
    await p.pagina.waitForFunction(() => nucleo.borradores.size === 1);
    await p.pagina.evaluate(() => (nucleo.falloAlGuardar = null));
    await p.marco.getByRole("button", { name: "Volver a intentar" }).click();
    await p.estado("Guardado");
    assert.equal(nuevos(await p.escena()).length, 1);
  }],
  ["cerrar con cambios guarda antes", "", async (p) => {
    await abierto(p);
    await p.dibujar();
    await p.pagina.evaluate(() => nucleo.cerrar());
    assert.equal(nuevos(await p.escena()).length, 1);
  }],
  ["recuperar el borrador", "?borrador", async (p) => {
    await p.marco.getByRole("button", { name: "Recuperarlos" }).click();
    await p.pagina.waitForFunction(() => nucleo.texto("ref-opaca").includes("Del borrador"));
    await p.estado("Guardado");
  }],
  ["descartar un borrador de otra revisión", "?borrador=r0", async (p) => {
    await p.marco.getByText("después el diseño ha cambiado").waitFor();
    await p.foto("borrador");
    await p.marco.getByRole("button", { name: "Descartarlos" }).click();
    await p.pagina.evaluate(() => nucleo.cerrar());
    assert.equal(await p.texto(), ORIGINAL);
    assert.equal(await p.pagina.evaluate(() => nucleo.borradores.size), 0);
  }],
  ["guardar una copia con Ctrl+Mayús+S", "", async (p) => {
    await abierto(p);
    await p.dibujar();
    await p.pagina.keyboard.press("Control+Shift+s");
    await p.pagina.waitForFunction(() => nucleo.ficheros.size === 2);
    await p.estado("Guardado");
    await p.dibujar(480, 460);
    await cambiaron(p, 1);
    await sinFallos(p);
    assert.equal(await p.texto(), ORIGINAL);
  }],
  ["solo lectura: se ve y no se edita", "?lectura", async (p) => {
    await p.estado("Solo para ver");
    await p.pagina.mouse.click(520, 380);
    await p.pagina.keyboard.press("Delete");
    await p.pagina.waitForTimeout(1500);
    assert.deepEqual([await p.sucios(), await p.texto()], [[], ORIGINAL]);
    await p.foto("lectura");
  }],
  ["tema e idioma en vivo, sin perder lo que hay a medias", "", async (p) => {
    await abierto(p);
    await p.pagina.evaluate(() => (nucleo.falloAlGuardar = "fallo"));
    await p.dibujar();
    await p.estado("No se pudo guardar");
    await p.pagina.evaluate(() => nucleo.avisar("alCambiarPreferencias", { tema: "oscuro", idioma: "en-GB" }));
    await p.estado("Could not save");
    await p.marco.locator('[data-canvas2-theme="dark"]').first().waitFor();
    await p.marco.getByText("Page 1", { exact: true }).first().waitFor();
    await p.foto("oscuro");
    await p.pagina.evaluate(() => (nucleo.falloAlGuardar = null));
    await p.marco.getByRole("button", { name: "Try again" }).click();
    await p.estado("Saved");
    assert.equal(nuevos(await p.escena()).length, 1);
    await p.pagina.evaluate(() => nucleo.avisar("alCambiarPreferencias", { tema: "claro", idioma: "es-ES" }));
    await p.estado("Guardado");
  }],
  ["un idioma que no tiene sale en inglés", "?idioma=fr-FR", async (p) => p.estado("Saved")],
  ["las imágenes nuevas se paran con un aviso", "", async (p) => {
    await abierto(p);
    await p.marco.locator('[data-testid="toolbar-image"]').first().locator("xpath=ancestor-or-self::label").click();
    const aviso = p.marco.getByText("todavía no se pueden añadir imágenes");
    await aviso.waitFor();
    await p.marco.getByRole("button", { name: "Entendido" }).last().click();
    await p.dentro().evaluate(() => {
      const d = new DataTransfer();
      d.items.add(new File([new Uint8Array(9)], "a.png", { type: "image/png" }));
      document.querySelector(".excalidraw").dispatchEvent(new DragEvent("drop", { dataTransfer: d, bubbles: true, cancelable: true }));
    });
    await aviso.waitFor();
    await p.pagina.waitForTimeout(1500);
    assert.equal(await p.texto(), ORIGINAL);
  }],
  ["el menú no ofrece exportar", "", async (p) => {
    await abierto(p);
    await p.marco.locator('[data-testid="main-menu-trigger"]').click();
    await p.marco.locator('[data-testid="dropdown-menu"]').waitFor();
    await p.foto("menu");
    assert.equal(await p.marco.getByText(/PNG|PowerPoint|SVG/).count(), 0);
  }],
  ["Presentación: presenta dentro de la ventana, sin vista del orador", "", async (p) => {
    await abierto(p);
    await p.marco.locator('[data-testid="main-menu-trigger"]').click();
    await p.marco.getByRole("menuitemradio", { name: "Presentación" }).click();
    await p.marco.locator(".canvas2-slides-present-caret").click();
    await p.marco.getByText("Presentar desde el principio").waitFor();
    assert.equal(await p.marco.getByText("Vista del orador").count(), 0);
    await p.foto("slides");
    await p.pagina.keyboard.press("Escape");
    await cambiaron(p, 1);
    assert.equal((await p.escena()).workspace, "slides");
    await p.marco.locator(".canvas2-slides-present-main").click();
    await p.pagina.waitForTimeout(1500);
    await p.foto("presentando");
    await p.pagina.keyboard.press("ArrowRight");
    await p.pagina.keyboard.press("Escape");
    await p.marco.locator(".canvas2-slides-present-main").waitFor();
  }],
  ["copiar y pegar elementos", "", async (p) => {
    await abierto(p);
    await p.dibujar();
    await p.pagina.mouse.click(482, 565, { button: "right" });
    await p.marco.locator(".context-menu").waitFor();
    assert.equal(await p.marco.getByText(/como PNG/).filter({ visible: true }).count(), 0);
    await p.pagina.keyboard.press("Escape");
    await p.pagina.keyboard.press("Control+c");
    await p.pagina.mouse.move(560, 460);
    await p.pagina.keyboard.press("Control+v");
    await p.pagina.waitForTimeout(300);
    await p.pagina.keyboard.press("Control+s");
    await cambiaron(p, 1);
    assert.equal(nuevos(await p.escena()).length, 2);
  }],
  ["con el núcleo de hoy, sin borradores ni copias", "?hoy", async (p) => {
    await abierto(p);
    await p.dibujar();
    await cambiaron(p, 1);
    await p.pagina.keyboard.press("Control+Shift+s");
    await p.marco.getByText("aún no puede guardar copias").waitFor();
  }],
  ["un diseño en blanco no se escribe hasta que se dibuja", "?diseno=blanco", async (p) => {
    await abierto(p);
    await p.pagina.waitForTimeout(1500);
    assert.equal(await p.texto(), "");
    await p.foto("blanco");
    await p.dibujar(640, 400);
    await cambiaron(p, 1);
    const e = await p.escena();
    assert.equal(e.type, "excalidraw");
    assert.ok(e.elements.some((x) => x.type === "rectangle"));
  }],
  ["sin «documento» lo dice", "?capacidades=ninguna&sinabrir", async (p) => p.marco.getByText("no puede abrir diseños").waitFor()],
].filter(([n]) => n.includes(process.argv[2] ?? ""));

// De seis en seis: cada una lleva un editor entero.
const cola = [...PRUEBAS];
await Promise.all(Array.from({ length: 6 }, async () => {
  for (let x; (x = cola.shift()); ) console.log(await probar(x));
}));
await navegador.close();
cerrar();
