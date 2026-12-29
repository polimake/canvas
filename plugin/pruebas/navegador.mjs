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
import { comoFichero, elemento, variado } from "./disenos.mjs";

const { url, cerrar } = await abrirAnfitrion();
const navegador = await chromium.launch({ channel: "chrome" });
const ORIGINAL = comoFichero(variado());
/** Lo que el marco no deja y ya se sabe: coger el teclado sin que nadie lo toque. */
const DEL_MARCO = /focus-without-user-activation/;
const DISCO = "Diseño_imagenes/foto.png";

/** `esperado`: los avisos de la consola que esa prueba provoca a propósito. */
async function probar([nombre, consulta, hacer, esperado = /$^/]) {
  const contexto = await navegador.newContext({ viewport: { width: 1280, height: 800 } });
  const pagina = await contexto.newPage();
  pagina.setDefaultTimeout(15000);
  const problemas = [];
  pagina.on("console", (m) => ["error", "warning"].includes(m.type()) && !DEL_MARCO.test(m.text()) && !esperado.test(m.text()) && problemas.push(`consola: ${m.text()}`));
  pagina.on("pageerror", (e) => problemas.push(`error: ${e.stack}`));
  pagina.on("requestfailed", (r) => problemas.push(`petición fallida: ${r.url().slice(0, 100)}`));
  pagina.on("request", (r) => /^(http:\/\/(127\.0\.0\.1|plugin\.canvas\.localhost):|data:|blob:)/.test(r.url()) || problemas.push(`petición a fuera: ${r.url()}`));
  try {
    await pagina.goto(url + (consulta || "?diseno=variado"));
    const marco = pagina.frameLocator("iframe");
    const p = {
      pagina,
      marco,
      problemas,
      dentro: () => pagina.frames()[1],
      estado: (t) => marco.locator("header").getByText(t, { exact: true }).waitFor(),
      texto: () => pagina.evaluate(() => nucleo.texto("ref-opaca")),
      /** Abre el diseño de siempre con esas fotos ya en el equipo: `{ dirección: [ancho, alto, color, otro color, más] }`. */
      abrirCon: async (fotos, texto) => {
        await pagina.waitForFunction(() => window.nucleo);
        await pagina.evaluate(async ([fotos, texto]) => {
          for (const [d, [w, h, a, b, mas]] of Object.entries(fotos)) nucleo.fotos.set(d, { ...(await foto(w, h, a, b)), contenido: `c-${d}`, ...mas });
          if (texto) nucleo.poner("ref-opaca", texto);
          window.abierto = nucleo.abrir("ref-opaca", "Prueba.excalidraw");
        }, [fotos, texto]);
        await marco.locator("header").getByText("Guardado", { exact: true }).waitFor();
        await marco.getByText("Cargando fotos…").waitFor({ state: "detached" });
        // «Guardado» sale antes de que el lienzo dé su primera escena: lo que se haga antes no cuenta como cambio.
        await pagina.waitForTimeout(600);
      },
      /** Los colores que se ven en esos puntos de la ventana. */
      colores: async (...puntos) => {
        const png = (await pagina.screenshot()).toString("base64");
        return pagina.evaluate(async ([png, puntos]) => {
          const img = Object.assign(new Image(), { src: `data:image/png;base64,${png}` });
          await img.decode();
          const c = Object.assign(document.createElement("canvas"), { width: img.width, height: img.height }), x = c.getContext("2d", { willReadFrequently: true });
          x.drawImage(img, 0, 0);
          return puntos.map(([a, b]) => [...x.getImageData(a, b, 1, 1).data.slice(0, 3)].map((v) => (v > 200 ? "1" : v < 60 ? "0" : "?")).join(""));
        }, [png, puntos]);
      },
      soltar: (nombre, tipo, x = 640, y = 400) => pagina.frames()[1].evaluate(async ([nombre, tipo, x, y]) => {
        const c = Object.assign(document.createElement("canvas"), { width: 300, height: 200 });
        c.getContext("2d").fillRect(0, 0, 300, 200);
        const d = new DataTransfer();
        d.items.add(new File([await new Promise((r) => c.toBlob(r, "image/png"))], nombre, { type: tipo }));
        document.elementFromPoint(x, y).dispatchEvent(new DragEvent("drop", { dataTransfer: d, bubbles: true, cancelable: true, clientX: x, clientY: y }));
      }, [nombre, tipo, x, y]),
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

/** Las opciones de lo elegido, cuando no caben: la rueda de siempre las mueve, y sin barra encima. */
async function opcionesConRueda(p, foto) {
  const isla = p.marco.locator(".selected-shape-actions .Island").first();
  await isla.waitFor();
  const medidas = () => isla.evaluate((e) => ({ x: e.scrollLeft, sobra: e.scrollWidth - e.clientWidth, barra: e.offsetHeight - e.clientHeight }));
  const antes = await medidas();
  await p.foto(foto);
  assert.ok(antes.sobra > 20, `cabe todo: ${antes.sobra}`);
  assert.equal(antes.barra, 0, "hay una barra de desplazamiento encima");
  await isla.hover({ position: { x: 100, y: 20 } });
  await p.pagina.mouse.wheel(0, 3000);
  await p.pagina.waitForTimeout(300);
  await p.foto(`${foto}-al-final`);
  const luego = await medidas();
  assert.ok(luego.x >= luego.sobra - 1, `la rueda no llega al final: ${luego.x} de ${luego.sobra}`);
}

const PRUEBAS = [
  ["abre aislado, con sus letras, y cerrar sin tocar no escribe", "", async (p) => {
    await abierto(p);
    await p.pagina.waitForTimeout(2500);
    assert.match(await p.dentro().evaluate(() => origin), /^http:\/\/plugin\.canvas\.localhost:/);
    assert.equal(await p.dentro().evaluate(() => { try { return Boolean(parent.document); } catch { return "aislado"; } }), "aislado");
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
    // Lo que tardaría en ordenar las páginas, que no son del lienzo, y guardarlo él solo.
    await p.pagina.waitForTimeout(2500);
    await p.estado("Guardado");
    assert.deepEqual([await p.sucios(), await p.cuantos("documento.guardar")], [[], 0]);
    assert.deepEqual(await donde(), antes);
    await p.pagina.keyboard.press("Control+z");
    await p.dibujar(480, 560);
    await cambiaron(p, 1);
    assert.equal((await p.escena()).elements.find((e) => e.id === "t1").text, "Desde fuera");
  }],
  ...[["", {}], [", en Presentación", { workspace: "slides" }]].map(([donde, marca]) => [`una página que llega de fuera sin papel no se guarda sola${donde}`, "?sinabrir", async (p) => {
    await p.abrirCon({}, comoFichero({ ...variado(), ...marca }));
    // Un fichero como los deja el lienzo, y encima lo que añadiría otro programa.
    // El clic lleva el teclado al lienzo: el marco no le deja cogerlo solo.
    await p.pagina.mouse.click(640, 560);
    await p.pagina.keyboard.press("Control+a");
    await p.pagina.keyboard.press("ArrowRight");
    await cambiaron(p, 1);
    const d = await p.escena(), ultima = { ...d.elements.findLast((e) => e.type === "frame") };
    delete ultima.customData;
    d.elements.push({ ...ultima, id: "de-fuera", x: ultima.x + ultima.width + 777, index: null, boundElements: null });
    const texto = comoFichero(d), avisos = (await p.sucios()).length;
    await p.pagina.evaluate((t) => nucleo.cambiarFuera("ref-opaca", t), texto);
    // En Presentación, la tira solo lleva el número.
    await p.marco.getByText(/^(Página )?4$/).filter({ visible: true }).first().waitFor();
    await p.pagina.waitForTimeout(2500);
    assert.deepEqual([await p.cuantos("documento.guardar"), (await p.sucios()).length, await p.texto() === texto], [1, avisos, true]);
    // Y no se va a la que ha llegado.
    if (marca.workspace) assert.match(await p.marco.locator('[aria-current="true"]').first().getAttribute("aria-label"), /^Diapositiva 1\b/);
  }]),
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
  ["dañado por fuera: si se arregla con un trazo o un texto a medias, siguen ahí", "", async (p) => {
    await abierto(p);
    const pregunta = p.marco.getByRole("button", { name: "Cargar la otra versión" });
    const buena = ORIGINAL.replaceAll('"Hola"', '"Desde fuera"');
    const fuera = async (texto = buena) => (await p.pagina.evaluate((t) => nucleo.cambiarFuera("ref-opaca", t), texto), p.pagina.waitForTimeout(400));
    await fuera("roto");
    await p.marco.locator('[data-testid="toolbar-rectangle"]').first().locator("xpath=ancestor-or-self::label").click();
    await p.pagina.mouse.move(480, 540);
    await p.pagina.mouse.down();
    await p.pagina.mouse.move(570, 590, { steps: 4 });
    await fuera();
    await p.pagina.mouse.move(600, 620);
    await p.pagina.mouse.up();
    await pregunta.waitFor();
    await fuera("roto");
    await p.pagina.keyboard.press("t");
    await p.pagina.mouse.click(700, 600);
    await p.pagina.keyboard.type("A medias");
    await fuera();
    await p.pagina.keyboard.type(" y entero");
    await p.pagina.keyboard.press("Escape");
    await pregunta.waitFor();
    await p.foto("danado-a-medias");
    await p.marco.getByRole("button", { name: "Quedarme con la mía" }).click();
    await p.estado("Guardado");
    assert.deepEqual(nuevos(await p.escena()).map((e) => e.text ?? e.type), ["rectangle", "A medias y entero"]);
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
  ["el enlace de un elemento lo abre Polimake, y Ctrl+Z lo quita sin llevarse nada más", "", async (p) => {
    await abierto(p);
    await p.dibujar();
    const enlaceDe = async () => { await p.pagina.evaluate(() => nucleo.cerrar()); const n = nuevos(await p.escena()); assert.equal(n.length, 1); return n[0].link; };
    const poner = async (url) => {
      await p.pagina.keyboard.press("Control+k");
      await p.pagina.keyboard.press("Control+a");
      await p.pagina.keyboard.type(url);
      await p.pagina.keyboard.press("Enter");
      await p.marco.locator("a.excalidraw-hyperlinkContainer-link").click();
    };
    await poner("https://example.com/hola");
    await p.pagina.waitForFunction(() => nucleo.pidio("enlaces.abrir").length === 1);
    assert.equal(await p.pagina.evaluate(() => nucleo.pidio("enlaces.abrir")[0].datos.url), "https://example.com/hola");
    assert.equal(await enlaceDe(), "https://example.com/hola");
    await poner("ftp://example.com/hola");
    await p.marco.getByText("No se pudo abrir ese enlace").waitFor();
    assert.equal(p.pagina.context().pages().length, 1);
    const lienzo = () => p.dentro().evaluate(() => document.querySelector(".excalidraw").focus());
    await lienzo();
    await p.pagina.keyboard.press("Control+z");
    assert.equal(await enlaceDe(), "https://example.com/hola");
    await lienzo();
    await p.pagina.keyboard.press("Control+z");
    assert.equal(await enlaceDe(), null);
  }],
  ["ver todo, ver lo elegido y un diagrama con el teclado cuentan solo con lo que tapan los paneles", "", async (p) => {
    await abierto(p);
    const zoom = () => p.dentro().evaluate(() => Number.parseInt(document.querySelector(".reset-zoom-button").textContent));
    const tecla = async (t) => (await p.pagina.keyboard.press(t), p.pagina.waitForTimeout(700));
    const lienzo = () => p.dentro().evaluate(() => document.querySelector(".excalidraw").focus());
    const donde = () => p.marco.getByText("Página 1", { exact: true }).first().boundingBox();
    await p.dibujar();
    await lienzo();
    const antes = await donde();
    await tecla("Control+ArrowRight");
    assert.deepEqual(await donde(), antes);
    await tecla("Escape");
    await tecla("Shift+1");
    await p.foto("ver-todo");
    assert.ok((await zoom()) >= 20, `todo, al ${await zoom()} %`);
    await tecla("Control+a");
    await tecla("Shift+2");
    await p.foto("ver-lo-elegido");
    assert.ok((await zoom()) >= 20, `lo elegido, al ${await zoom()} %`);
  }],
  ["un diagrama traído de fuera se convierte en una página, la que ya había en blanco", "?sinabrir", async (p) => {
    const de = (id, type, ...lo) => elemento(type, id, ...lo);
    const punta = (elementId) => ({ elementId, focus: 0, gap: 5 });
    await p.abrirCon({}, comoFichero({ ...variado(), workspace: undefined, files: {}, elements: [
      de("a", "rectangle", 100, 100, 200, 100, { boundElements: [{ id: "f", type: "arrow" }] }),
      de("b", "rectangle", 500, 100, 200, 100, { boundElements: [{ id: "f", type: "arrow" }] }),
      de("f", "arrow", 305, 150, 190, 0, { points: [[0, 0], [190, 0]], startBinding: punta("a"), endBinding: punta("b"), startArrowhead: null, endArrowhead: "arrow", elbowed: false, lastCommittedPoint: null }),
      de("o", "ellipse", 300, 350, 220, 140),
    ] }));
    await p.foto("diagrama-antes");
    await p.marco.locator(".main-menu-trigger").click();
    await p.pagina.waitForTimeout(300);
    await p.foto("diagrama-menu");
    const pista = p.marco.getByText("4 sueltos");
    assert.ok((await pista.boundingBox()).height < 24, "la pista, en una línea");
    await p.marco.getByText("Convertir en páginas").click();
    await p.pagina.waitForTimeout(2000);
    await p.foto("diagrama-convertido");
    await p.pagina.evaluate(() => nucleo.cerrar());
    const { elements } = await p.escena(), paginas = elements.filter((e) => e.type === "frame");
    assert.equal(paginas.length, 1);
    for (const id of ["a", "b", "f", "o"]) assert.equal(elements.find((e) => e.id === id).frameId, paginas[0].id, id);
  }],
  ["las páginas se ordenan también con el dedo, manteniendo pulsado", "", async (p) => {
    await abierto(p);
    const cdp = await p.pagina.context().newCDPSession(p.pagina);
    await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 1 });
    const centro = async (n) => { const c = await p.marco.locator(".canvas2-page-chip").nth(n).boundingBox(); return { x: c.x + c.width / 2, y: c.y + c.height / 2 }; };
    const dedo = (type, ...touchPoints) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints });
    const desde = await centro(0), hasta = await centro(2);
    await dedo("touchStart", desde);
    await p.pagina.waitForTimeout(500);
    for (let i = 1; i <= 10; i++) {
      await dedo("touchMove", { x: desde.x + ((hasta.x + 12 - desde.x) * i) / 10, y: desde.y });
      await p.pagina.waitForTimeout(30);
    }
    await p.foto("dedo-arrastrando");
    await dedo("touchEnd");
    await cambiaron(p, 1);
    const orden = (await p.escena()).elements.filter((e) => e.type === "frame").sort((a, b) => a.x - b.x).map((e) => e.id);
    assert.deepEqual(orden, ["p2", "p3", "p1"]);
    await p.marco.locator(".canvas2-page-chip").nth(1).dblclick();
    await p.pagina.waitForTimeout(300);
    await p.foto("renombrar-en-la-tira");
  }],
  ["los textos de Excalidraw se leen: ni en inglés, ni con comillas, ni de otra cosa", "", async (p) => {
    await abierto(p);
    const lienzo = () => p.dentro().evaluate(() => document.querySelector(".excalidraw").focus());
    const titulos = () => p.dentro().evaluate(() => [...document.querySelectorAll(".excalidraw [title], .excalidraw [aria-label]")].flatMap((e) => [e.title, e.getAttribute("aria-label")]).join(" | "));
    // Ctrl+P no anuncia una paleta de comandos que aquí no está.
    await lienzo();
    await p.pagina.keyboard.press("Control+p");
    await p.pagina.waitForTimeout(300);
    assert.equal(await p.marco.getByText("paleta de comandos").count(), 0);
    // Un texto: sus tres letras rápidas y la lista.
    await p.pagina.keyboard.press("t");
    await p.pagina.mouse.click(560, 600);
    await p.pagina.keyboard.type("Prueba");
    await p.pagina.keyboard.press("Escape");
    let t = await titulos();
    assert.ok(/Dibujado a mano|Dibujo a mano|A mano/i.test(t) && !/Hand-drawn|Code\b/.test(t), t);
    await p.marco.getByTestId("font-family-show-fonts").click();
    const letras = await p.marco.locator(".FontPicker__container ~ *, .dropdown-menu.fonts, .properties-content").allInnerTexts();
    await p.foto("letras");
    assert.ok(/Lilita One/.test(letras.join()) && !/["]/.test(letras.join()) && !/antigua/i.test(letras.join()), letras.join());
    await p.pagina.keyboard.press("Escape");
    // Una flecha: qué es cada botón de punta.
    await lienzo();
    await p.pagina.keyboard.press("a");
    t = await titulos();
    assert.ok(t.includes("Punta del principio") && t.includes("Punta del final") && !t.includes("arrowhead_"), t);
    // Un rectángulo: con la paleta abierta, un número sin color no cambia de herramienta.
    await p.pagina.keyboard.press("v");
    await p.pagina.mouse.click(520, 380);
    assert.match(await titulos(), /Rayado \(Alt\+clic\).*Muy grueso/);
    await p.marco.locator(".color-picker__button.active-color").filter({ visible: true }).first().click();
    await p.pagina.keyboard.press("4");
    assert.ok(await p.marco.getByTestId("toolbar-selection").first().isChecked());
    await p.pagina.keyboard.press("Escape");
    // El panel de medidas, con dos distintos y la cuadrícula puesta.
    await p.pagina.keyboard.down("Shift");
    await p.pagina.mouse.click(590, 610);
    await p.pagina.keyboard.up("Shift");
    await p.pagina.keyboard.press("Alt+/");
    await p.pagina.keyboard.press("Control+'");
    await p.pagina.waitForTimeout(400);
    const panel = p.marco.locator(".exc-stats");
    assert.match(await panel.innerText(), /^Propiedades/);
    assert.ok((await panel.locator("input").evaluateAll((l) => l.map((e) => e.value))).includes("Varios"));
    await p.foto("propiedades");
    assert.match(await panel.innerText(), /Lienzo\s+Paso de la cuadrícula/);
  }],
  ["exportar dice que está en ello, por qué no se puede y si falta alguna foto", "", async (p) => {
    await abierto(p);
    const png = async () => {
      await p.marco.locator('[data-testid="main-menu-trigger"]').click();
      await p.marco.locator(".canvas2-menu-export").first().click();
    };
    const exportando = p.marco.getByText("Exportando…");
    await p.pagina.evaluate(() => void (nucleo.dialogo = new Promise((r) => (window.elegir = r))));
    await png();
    await exportando.waitFor();
    await p.foto("exportando");
    await p.pagina.evaluate(() => elegir());
    await p.marco.getByText("Exportado: Prueba - Página 1.png").waitFor();
    await p.marco.getByText("faltan 2 fotos: donde van, sale un hueco").waitFor();
    await p.foto("exportado-sin-fotos");
    await exportando.waitFor({ state: "detached" });
    await p.pagina.evaluate(() => (nucleo.exportarRepetido = "foto.jpg.png"));
    await png();
    await p.marco.getByText("Ya hay un «foto.jpg.png»: elige otro nombre").waitFor();
    await exportando.waitFor({ state: "detached" });
    p.problemas.splice(0);
  }],
  ["si el disco no contesta al guardar, lo dice, y se quita al guardarse", "", async (p) => {
    await abierto(p);
    await p.pagina.evaluate(() => (nucleo.retardo = 11500));
    await p.dibujar();
    const aviso = p.marco.getByText("no contesta. Tus cambios siguen aquí");
    await aviso.waitFor({ timeout: 30000 });
    await p.foto("tarda");
    await aviso.waitFor({ state: "detached" });
    await cambiaron(p, 1);
  }],
  ["dentro de un grupo, Escape vuelve al grupo entero, y otro lo suelta", "?sinabrir", async (p) => {
    const de = (id, x) => elemento("rectangle", id, x, 300, 200, 200, { frameId: "p1", groupIds: ["g"], backgroundColor: "#3a39f5", fillStyle: "solid" });
    await p.abrirCon({}, comoFichero({ ...variado(), elements: [elemento("frame", "p1", 0, 0, 1080, 1080, { name: "Página 1" }), de("a", 200), de("b", 600)] }));
    await p.pagina.waitForTimeout(600);
    const en = (x, y) => p.dentro().evaluate(([x, y]) => {
      const r = document.querySelector('[data-testid="canvas2-page-label"]').getBoundingClientRect(), z = parseFloat(document.querySelector(".reset-zoom-button").textContent) / 100;
      return [r.x + x * z, r.y + 30 + y * z];
    }, [x, y]);
    const marco = await p.pagina.locator("iframe").boundingBox();
    const [x, y] = await en(300, 400);
    await p.pagina.mouse.dblclick(marco.x + x, marco.y + y);
    await p.pagina.keyboard.press("ArrowRight");
    await p.pagina.keyboard.press("Escape");
    await p.pagina.keyboard.press("ArrowDown");
    await p.pagina.keyboard.press("Escape");
    await p.pagina.keyboard.press("ArrowDown");
    await p.pagina.keyboard.press("Control+s");
    await cambiaron(p, 1);
    const { elements } = await p.escena(), [a, b] = ["a", "b"].map((id) => elements.find((e) => e.id === id));
    assert.ok(a.x > 200 && b.x === 600, "las flechas, dentro, solo mueven uno");
    assert.ok(a.y > 300 && a.y === b.y, `tras Escape, los dos: ${a.y} y ${b.y}`);
    assert.ok(a.y < 310, `tras el segundo Escape, ninguno: ${a.y}`);
  }],
  ["Ctrl y un recuadro alrededor de uno solo de un grupo elige solo ese", "?sinabrir", async (p) => {
    const de = (id, x, y, alto) => elemento("rectangle", id, x, y, 200, alto, { frameId: "p1", groupIds: ["g"], backgroundColor: "#3a39f5", fillStyle: "solid" });
    await p.abrirCon({}, comoFichero({ ...variado(), elements: [elemento("frame", "p1", 0, 0, 1080, 1080, { name: "Página 1" }), de("a", 200, 300, 200), de("b", 600, 350, 100)] }));
    const caja = await p.marco.locator('[data-testid="canvas2-page-label"]').boundingBox();
    const z = parseFloat(await p.marco.locator(".reset-zoom-button").innerText()) / 100;
    const en = (x, y) => [caja.x + x * z, caja.y + 30 + y * z];
    const recuadro = async (de, a, tecla = "Control") => {
      await p.pagina.keyboard.down(tecla);
      await p.pagina.mouse.move(...en(...de));
      await p.pagina.mouse.down();
      await p.pagina.mouse.move(...en(...a), { steps: 6 });
      await p.pagina.mouse.up();
      await p.pagina.keyboard.up(tecla);
    };
    /** Cuánto baja cada uno al dar una vez a la flecha. */
    const bajan = async () => {
      const ys = async () => {
        await p.pagina.keyboard.press("Control+s");
        await p.pagina.waitForTimeout(500);
        return (await p.escena()).elements.filter((e) => e.type === "rectangle" && e.groupIds.length).map((e) => e.y);
      };
      const antes = await ys();
      await p.pagina.keyboard.press("ArrowDown");
      return (await ys()).map((y, i) => y - antes[i] > 0);
    };
    // Sin nada elegido, desde fuera.
    await recuadro([100, 200], [450, 560]);
    await p.foto("recuadro-en-grupo");
    assert.deepEqual(await bajan(), [true, false], "sin nada elegido");
    // Escape vuelve al grupo entero; con él elegido, desde el hueco de en medio.
    await p.pagina.keyboard.press("Escape");
    assert.deepEqual(await bajan(), [true, true], "tras Escape");
    await recuadro([540, 320], [860, 480]);
    assert.deepEqual(await bajan(), [false, true], "con el grupo elegido");
    // Pegado a uno, que Excalidraw cuenta como pulsarlo.
    await p.pagina.mouse.click(...en(950, 950));
    await recuadro([190, 290], [450, 560]);
    assert.deepEqual(await bajan(), [true, false], "empezando pegado");
    // Los dos: con Ctrl también se eligen.
    await recuadro([100, 200], [900, 600]);
    assert.deepEqual(await bajan(), [true, true], "los dos");
  }],
  ["un vídeo elegido no tapa «Más herramientas»", "?sinabrir", async (p) => {
    const diseno = variado();
    diseno.elements.find((e) => e.id === "r1").customData = { c2: "video", src: "https://ejemplo.invalid/v.mp4", posterTime: 0 };
    await p.abrirCon({}, comoFichero(diseno));
    await p.pagina.setViewportSize({ width: 1280, height: 680 });
    await p.pagina.waitForTimeout(600);
    await p.pagina.mouse.click(520, 380);
    await p.marco.locator('[data-testid="canvas2-video-frame"]').waitFor();
    await p.foto("video-elegido");
    await p.marco.locator(".App-toolbar__extra-tools-trigger").click({ timeout: 3000 });
  }],
  ["a 640, «Volver al contenido» se deja pulsar", "", async (p) => {
    await abierto(p);
    await p.pagina.setViewportSize({ width: 640, height: 720 });
    await p.pagina.waitForTimeout(600);
    await p.pagina.mouse.move(320, 400);
    for (let i = 0; i < 6; i++) await p.pagina.mouse.wheel(0, 900);
    const volver = p.marco.getByRole("button", { name: "Volver al contenido" });
    await volver.waitFor();
    await p.foto("estrecha-volver");
    await volver.click({ timeout: 3000 });
    await volver.waitFor({ state: "detached" });
  }],
  ["en estrecho, la hoja de paneles se cierra con Escape y al pulsar fuera", "", async (p) => {
    await abierto(p);
    await p.pagina.setViewportSize({ width: 640, height: 720 });
    await p.pagina.waitForTimeout(600);
    const hoja = p.marco.locator(".canvas2-mobile-sheet"), boton = p.marco.getByRole("button", { name: "Paneles", exact: true });
    await boton.click();
    await hoja.waitFor();
    await p.foto("hoja-paneles");
    await p.pagina.keyboard.press("Escape");
    await hoja.waitFor({ state: "detached", timeout: 3000 });
    await boton.click();
    await hoja.getByRole("button", { name: "Capas" }).click();
    await p.pagina.mouse.click(320, 300);
    await hoja.waitFor({ state: "detached", timeout: 3000 });
    // La X, como siempre.
    await boton.click();
    await hoja.waitFor();
    await hoja.getByRole("button", { name: "Cerrar" }).click();
    await hoja.waitFor({ state: "detached", timeout: 3000 });
  }],
  ["con el marco escondido, se abre centrado al enseñarlo, y al volver no se mueve", "?sinabrir", async (p) => {
    await p.pagina.waitForFunction(() => window.nucleo);
    const ver = (si) => p.pagina.evaluate((si) => (document.querySelector("iframe").style.display = si ? "" : "none"), si);
    await ver(false);
    await p.pagina.evaluate(() => void (window.abierto = nucleo.abrir("ref-opaca", "Prueba.excalidraw")));
    await p.pagina.evaluate(() => abierto);
    await p.pagina.waitForTimeout(3000);
    await ver(true);
    await p.pagina.waitForTimeout(1000);
    await p.foto("abierto-escondido");
    const donde = async () => {
      const { x, y } = await p.marco.locator('[data-testid="canvas2-page-label"]').first().boundingBox();
      return [Math.round(x), Math.round(y), await p.marco.locator(".reset-zoom-button").innerText()].join();
    };
    const [x, , zoom] = (await donde()).split(",");
    assert.equal(zoom, "50%");
    assert.ok(x > 200 && x < 500, `la página empieza en ${x}`);
    // Movida a mano, esconderlo y volver no la recoloca.
    await p.pagina.mouse.move(640, 400);
    await p.pagina.mouse.wheel(0, 150);
    await p.pagina.waitForTimeout(500);
    const movida = await donde();
    await ver(false);
    await p.pagina.waitForTimeout(500);
    await ver(true);
    await p.pagina.waitForTimeout(1000);
    assert.equal(await donde(), movida);
  }],
  ["con contraste alto se ven los colores, la opacidad, lo marcado y las formas", "", async (p) => {
    await p.pagina.emulateMedia({ forcedColors: "active" });
    await abierto(p);
    await p.dibujar();
    await p.pagina.waitForTimeout(500);
    await p.foto("contraste");
    // Lo pintado con un fondo sigue con su color: la herramienta puesta, el trazo elegido y el grosor marcado.
    const fondos = await p.dentro().evaluate(() => [".App-toolbar .ToolIcon_type_radio:checked + .ToolIcon__icon", ".color-picker__button.active-color", ".selected-shape-actions .buttonList .active", ".range-input"]
      .map((s) => getComputedStyle(document.querySelector(s)).forcedColorAdjust));
    assert.deepEqual(fondos, ["none", "none", "none", "none"]);
    await p.marco.getByRole("button", { name: "Diseño", exact: true }).click();
    await p.pagina.waitForTimeout(500);
    await p.foto("contraste-paneles");
    // En el menú ☰, el espacio de trabajo que está puesto.
    await p.marco.locator('[data-testid="main-menu-trigger"]').click();
    await p.marco.locator(".canvas2-menu-dot").first().waitFor();
    await p.foto("contraste-menu");
    const bordes = await p.dentro().evaluate(() => [...document.querySelectorAll(".canvas2-menu-dot")].map((e) => [e.closest("[aria-checked]").ariaChecked, parseFloat(getComputedStyle(e).borderTopWidth)]));
    assert.ok(bordes.length > 1 && bordes.every(([puesto, ancho]) => (puesto === "true" ? ancho > 4 : ancho >= 1 && ancho < 2)), JSON.stringify(bordes));
  }],
  ["solo para ver: el menú del lienzo no ofrece un panel que no sale", "?diseno=variado&lectura", async (p) => {
    await p.estado("Solo para ver");
    await p.pagina.waitForTimeout(600);
    await p.pagina.mouse.click(300, 600, { button: "right" });
    const menu = p.marco.locator(".context-menu");
    await menu.waitFor();
    await p.foto("menu-solo-ver");
    const dice = await menu.innerText();
    assert.ok(dice.includes("cuadrícula") && !dice.includes("Propiedades"), dice);
  }],
  ...["Libre", "Canva"].map((espacio) => [`con todo elegido, las opciones van en una fila y no tapan la página, en ${espacio}`, "?sinabrir", async (p) => {
    await p.abrirCon({}, comoFichero(variado()));
    await p.pagina.setViewportSize({ width: 1100, height: 720 });
    await p.marco.locator('[data-testid="main-menu-trigger"]').click();
    await p.marco.getByRole("menuitemradio", { name: espacio }).click();
    await p.pagina.waitForTimeout(600);
    await p.pagina.mouse.click(980, 600);
    await p.pagina.keyboard.press("Control+a");
    await opcionesConRueda(p, `opciones-${espacio}`);
    const isla = await p.marco.locator(".selected-shape-actions .Island").first().boundingBox();
    assert.ok(isla.height <= 44, `${isla.height} de alto`);
    for (const r of await p.marco.locator('[data-testid="canvas2-page-label"]').all()) {
      const c = await r.boundingBox();
      assert.ok(!c || c.y >= isla.y + isla.height || c.x >= isla.x + isla.width || c.x + c.width <= isla.x, "tapa el nombre de la página");
    }
  }]),
  ["las letras propias se eligen en el selector de letra", "", async (p) => {
    await abierto(p);
    await p.marco.getByText("50%").waitFor();
    await p.pagina.waitForTimeout(400);
    const t1 = async () => (await p.escena()).elements.find((e) => e.id === "t1").fontFamily;
    const antes = await t1();
    await p.pagina.mouse.click(470, 240);
    await p.marco.getByTestId("font-family-show-fonts").click();
    const letras = p.marco.locator(".dropdown-menu.fonts button");
    await p.foto("letras-propias");
    // La que falta en el equipo no: se pintaría con otra.
    assert.equal(await letras.filter({ hasText: "De Marca" }).count(), 0);
    await letras.filter({ hasText: /^Mi Letra$/ }).click();
    await cambiaron(p, 1);
    assert.notEqual(await t1(), antes);
    await p.marco.getByTestId("font-family-show-fonts").click();
    await p.marco.locator(".dropdown-menu.fonts button.dropdown-menu-item--selected").filter({ hasText: "Mi Letra" }).waitFor();
  }],
  ["solo para ver, en estrecho: el menú no lleva una franja vacía detrás", "?diseno=variado&lectura", async (p) => {
    await p.estado("Solo para ver");
    await p.pagina.setViewportSize({ width: 650, height: 720 });
    await p.pagina.waitForTimeout(700);
    await p.foto("ver-estrecho");
    const barra = await p.marco.locator(".App-bottom-bar > .Island").boundingBox();
    assert.ok(barra.width < 80, `${barra.width} de ancho`);
    const tira = await p.marco.locator("[data-canvas2-pages]").boundingBox();
    assert.ok(tira.x >= barra.x + barra.width && Math.abs(tira.y + tira.height - barra.y - barra.height) < 12, JSON.stringify({ tira, barra }));
    await p.marco.locator('[data-testid="main-menu-trigger"]').click();
    await p.pagina.waitForTimeout(300);
    await p.foto("ver-estrecho-menu");
    assert.ok((await p.marco.getByRole("menuitemradio", { name: "Canva" }).boundingBox()).width > 300);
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
  ["cambiar de idioma con un texto elegido cambia también los nombres de sus letras", "?idioma=en", async (p) => {
    await p.pagina.waitForFunction(() => window.abierto);
    await p.estado("Saved");
    await p.pagina.waitForTimeout(600);
    const titulos = () => p.dentro().evaluate(() => [...document.querySelectorAll(".selected-shape-actions [title]")].map((e) => e.title).join(" | "));
    await p.pagina.mouse.click(520, 380);
    assert.match(await titulos(), /Hachure \(Alt-Click\)/);
    await p.pagina.mouse.click(470, 240);
    assert.match(await titulos(), /Hand-drawn \| Normal \| Code \| Show font picker/);
    await p.pagina.evaluate(() => nucleo.avisar("alCambiarPreferencias", { idioma: "es-ES" }));
    await p.estado("Guardado");
    await p.pagina.waitForTimeout(600);
    assert.match(await titulos(), /Dibujado a mano \| Normal \| Código \| Mostrar el selector de fuentes/);
  }],
  ["un idioma que no tiene sale en inglés", "?idioma=fr-FR", async (p) => p.estado("Saved")],
  // En Presentación el lienzo repinta por su cuenta las que van llegando.
  ...[["", {}], [", en Presentación", { workspace: "slides" }]].map(([donde, marca]) => [`fotos: se ven, con su recorte, y abrir no toca el fichero${donde}`, "?sinabrir", async (p) => {
    const d = { ...variado(), ...marca }, i3 = d.elements.find((e) => e.id === "i3");
    // Solo la foto, a página completa. El recorte es la mitad derecha, hecho sobre una vista previa de 400 × 300.
    d.elements = d.elements.filter((e) => ["p2", "i3"].includes(e.id));
    Object.assign(i3, { x: 1300, y: 200, width: 600, height: 900, crop: { x: 200, y: 0, width: 200, height: 300, naturalWidth: 400, naturalHeight: 300 } });
    const texto = comoFichero(d);
    // El original es mayor: rojo a la izquierda, azul a la derecha.
    await p.abrirCon({ [DISCO]: [2000, 1500, "#f00", "#00f"] }, texto);
    await p.pagina.waitForTimeout(1200);
    const caja = await p.dentro().evaluate(() => { const r = document.querySelector(".excalidraw canvas").getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; });
    const vistos = new Set();
    const puntos = Array.from({ length: 40 }, (_, i) => [Math.round(caja[0] + (caja[2] * (i + 1)) / 42), Math.round(caja[1] + caja[3] / 2 + 40)]);
    for (const c of await p.colores(...puntos)) vistos.add(c);
    await p.foto("foto-con-recorte");
    assert.ok(vistos.has("001") && !vistos.has("100"), [...vistos].join());
    await p.pagina.evaluate(() => nucleo.cerrar());
    assert.deepEqual([await p.cuantos("documento.guardar"), await p.sucios(), await p.texto() === texto], [0, [], true]);
  }]),
  ["fotos: «Buscar foto…» rellena el hueco y se guarda", "?sinabrir", async (p) => {
    await p.abrirCon({ [DISCO]: [400, 300, "#0f0"], "nueva.png": [500, 100, "#f0f"] });
    await p.marco.getByText("Falta una foto.").waitFor();
    await p.foto("falta-una");
    await p.pagina.evaluate(() => (nucleo.fotoElegida = "nueva.png"));
    await p.marco.getByRole("button", { name: "Buscar foto…" }).click();
    await p.marco.getByText("Falta una foto.").waitFor({ state: "detached" });
    await cambiaron(p, 1);
    const { files } = await p.escena();
    assert.deepEqual([files["f-web"].dataURL, files["f-web"].contenido, files["f-disco"].dataURL], ["nueva.png", "c-nueva.png", DISCO]);
    await p.pagina.waitForTimeout(300);
    await p.foto("encontrada");
  }],
  ["fotos: con la herramienta, soltando y pegando, sin sus bytes en el fichero", "?sinabrir", async (p) => {
    await p.abrirCon({ "Playa.png": [600, 400, "#0ff"] });
    await p.pagina.evaluate(() => (nucleo.fotoElegida = "Playa.png"));
    await p.marco.locator('[data-testid="toolbar-image"]').first().locator("xpath=ancestor-or-self::label").click();
    await cambiaron(p, 1);
    await p.soltar("Suelta.png", "image/png");
    await cambiaron(p, 2);
    await p.dentro().evaluate(() => {
      const d = new DataTransfer();
      d.setData("text/plain", '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 30"><rect width="40" height="30" fill="red"/></svg>');
      document.body.dispatchEvent(new ClipboardEvent("paste", { clipboardData: d, bubbles: true, cancelable: true }));
    });
    await cambiaron(p, 3);
    const e = await p.escena();
    const fotos = nuevos(e).filter((x) => x.type === "image");
    assert.deepEqual(fotos.map((x) => e.files[x.fileId].dataURL), ["Playa.png", "Fotos/Suelta.png", "Fotos/Pegada.svg"]);
    assert.ok(fotos.every((x) => x.frameId && x.width > 1 && e.files[x.fileId].contenido));
    assert.ok(!(await p.texto()).includes("blob:"));
    await p.foto("fotos-nuevas");
    // Y al volver a abrir, ahí siguen.
    await p.pagina.keyboard.press("Control+z");
    await cambiaron(p, 4);
    assert.equal(nuevos(await p.escena()).length, 2);
  }],
  ["fotos: soltar otra cosa, o si falla, se dice y no cambia nada", "", async (p) => {
    await abierto(p);
    await p.soltar("otro.excalidraw", "");
    await p.marco.getByText("solo se pueden soltar imágenes").waitFor();
    await p.pagina.evaluate(() => (nucleo.falloAlAnadir = "solo_lectura"));
    await p.soltar("a.png", "image/png");
    await p.marco.getByText("no se puede escribir en la carpeta").waitFor();
    await p.pagina.waitForTimeout(1500);
    assert.equal(await p.texto(), ORIGINAL);
  }],
  ["de una web o de Excel: el texto entra, y de la imagen que no viene se dice", "", async (p) => {
    await abierto(p);
    const aviso = p.marco.getByText("Esa imagen no se puede traer de la web.");
    const deFuera = (tipo, datos, foto) => p.dentro().evaluate(([tipo, datos, foto]) => {
      const d = new DataTransfer();
      for (const [t, v] of Object.entries(datos)) d.setData(t, v);
      if (foto) d.items.add(new File(["x"], "image.png", { type: "image/png" }));
      const e = { bubbles: true, cancelable: true, clientX: 640, clientY: 400 };
      document.querySelector(".excalidraw").focus(); // como hace Ctrl+V
      if (tipo === "drop") document.elementFromPoint(640, 400).dispatchEvent(new DragEvent(tipo, { ...e, dataTransfer: d }));
      else document.body.dispatchEvent(new ClipboardEvent(tipo, { ...e, clipboardData: d }));
    }, [tipo, datos, foto]);
    await deFuera("drop", { "text/uri-list": "https://a.invalid/b.png", "text/html": '<img src="https://a.invalid/b.png">' });
    await aviso.waitFor();
    await p.marco.getByRole("alert").getByRole("button", { name: "Entendido" }).click();
    await p.pagina.mouse.move(640, 400);
    await deFuera("paste", { "text/plain": "Un trozo de web", "text/html": '<p>Un trozo de web<img src="https://a.invalid/b.png"></p>' });
    await aviso.waitFor();
    await cambiaron(p, 1);
    await deFuera("paste", { "text/plain": "Enero\tLunes", "text/html": "<table><td>Enero<td>Lunes</table>" }, true);
    await cambiaron(p, 2);
    assert.deepEqual(nuevos(await p.escena()).map((e) => e.text), ["Un trozo de web", "Enero        Lunes"]);
  }],
  ["el texto pegado entra en la página, también con el ratón fuera del lienzo", "", async (p) => {
    await abierto(p);
    const pegar = (texto) => p.dentro().evaluate((texto) => {
      const d = new DataTransfer();
      d.setData("text/plain", texto);
      document.querySelector(".excalidraw").dispatchEvent(new ClipboardEvent("paste", { clipboardData: d, bubbles: true, cancelable: true }));
    }, texto);
    // Pegado al borde derecho de la página 1, en la mesa y encima de la barra.
    for (const [i, [x, y]] of [[930, 500], [250, 600], [36, 320]].entries()) {
      await p.pagina.mouse.move(x, y);
      await pegar(`Un párrafo que no cabe a un lado ${i}`);
      await cambiaron(p, i + 1);
    }
    const dentro = async () => nuevos(await p.escena()).map((e) => e.frameId === "p1" && e.x >= 0 && e.y >= 0 && e.x + e.width <= 1080 && e.y + e.height <= 1080);
    assert.deepEqual(await dentro(), [true, true, true]);
    await p.foto("texto-pegado");
    await p.pagina.keyboard.press("Control+z");
    await cambiaron(p, 4);
    assert.deepEqual(await dentro(), [true, true]);
    await p.pagina.keyboard.press("Control+Shift+z");
    await cambiaron(p, 5);
    assert.deepEqual(await dentro(), [true, true, true]);
  }],
  ["la dirección de un vídeo entra como texto, y no se ofrece incrustar webs", "", async (p) => {
    await abierto(p);
    await p.pagina.mouse.move(640, 600);
    await p.dentro().evaluate(() => {
      const d = new DataTransfer();
      d.setData("text/plain", "https://www.youtube.com/watch?v=dQw4w9WgXcQ");
      document.querySelector(".excalidraw").dispatchEvent(new ClipboardEvent("paste", { clipboardData: d, bubbles: true, cancelable: true }));
    });
    await cambiaron(p, 1);
    assert.deepEqual(nuevos(await p.escena()).map((e) => [e.type, e.originalText]), [["text", "https://www.youtube.com/watch?v=dQw4w9WgXcQ"]]);
    await p.marco.locator(".App-toolbar__extra-tools-trigger").first().click();
    await p.marco.getByTestId("toolbar-laser").waitFor();
    assert.equal(await p.marco.getByTestId("toolbar-embeddable").first().isVisible(), false);
    await p.foto("mas-herramientas");
  }],
  ["fotos: lo copiado de otro diseño trae las suyas", "?sinabrir", async (p) => {
    await p.abrirCon({ "Playa.png": [600, 400, "#0ff"] });
    await p.pagina.mouse.move(640, 500);
    await p.dentro().evaluate(() => {
      const guardada = { id: "de-otro", mimeType: "image/png", dataURL: "Fotos/Playa.png", contenido: "c-Playa.png" };
      const e = { id: "x1", type: "image", fileId: "de-otro", x: 0, y: 0, width: 300, height: 200, angle: 0, strokeColor: "#000", backgroundColor: "transparent", fillStyle: "solid", strokeWidth: 1, strokeStyle: "solid", roughness: 0, opacity: 100, groupIds: [], frameId: null, roundness: null, seed: 1, version: 1, versionNonce: 1, isDeleted: false, boundElements: [], updated: 1, link: null, locked: false, status: "saved", scale: [1, 1], crop: null };
      const d = new DataTransfer();
      d.setData("text/plain", JSON.stringify({ type: "excalidraw/clipboard", elements: [e], files: { "de-otro": { id: "de-otro", dataURL: "blob:http://x/1", mimeType: "image/png", guardada } } }));
      document.body.dispatchEvent(new ClipboardEvent("paste", { clipboardData: d, bubbles: true, cancelable: true }));
    });
    await cambiaron(p, 1);
    const e = await p.escena();
    assert.equal(nuevos(e).length, 1);
    assert.deepEqual(e.files["de-otro"], { id: "de-otro", mimeType: "image/png", dataURL: "contenido:c-Playa.png", contenido: "c-Playa.png" });
  }],
  ["un SVG de dentro del fichero no se reescribe", "?sinabrir", async (p) => {
    const d = variado();
    Object.assign(d.files["f-dentro"], { mimeType: "image/svg+xml", dataURL: `data:image/svg+xml;base64,${Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 30"><rect width="40" height="30"/></svg>').toString("base64")}` });
    await p.abrirCon({}, comoFichero(d));
    await p.dibujar();
    await cambiaron(p, 1);
    assert.deepEqual((await p.escena()).files, d.files);
  }],
  ["exportar: los seis formatos, con las fotos; dice cómo ha acabado, y cancelar no es un fallo", "?sinabrir", async (p) => {
    const d = variado();
    d.elements = d.elements.filter((e) => e.id !== "raro");
    await p.abrirCon({ [DISCO]: [2000, 1500, "#f00", "#00f"], "https://ejemplo.invalid/foto.jpg": [400, 300, "#0f0"] }, comoFichero(d));
    const menu = async (nombre) => {
      await p.marco.locator('[data-testid="main-menu-trigger"]').click();
      await p.marco.locator('[data-testid="dropdown-menu"]').waitFor();
      if (nombre === "PNG") await p.foto("menu");
      await p.marco.locator(".canvas2-menu-export").nth(["PNG", "todas", "SVG", "PDF", "PPTX", "POTX"].indexOf(nombre)).click();
    };
    const hechos = () => p.pagina.evaluate(async () => Object.fromEntries(await Promise.all([...nucleo.exportados].map(async ([n, b]) => [n, { pesa: b.size, texto: (await b.text()).slice(0, 400000) }]))));
    for (const [i, nombre] of ["PNG", "SVG", "PDF", "PPTX", "POTX"].entries()) {
      await menu(nombre);
      await p.pagina.waitForFunction((n) => nucleo.exportados.size >= n, i + 1);
      await p.pagina.waitForTimeout(150);
    }
    await p.marco.getByText("Exportado: Prueba.potx").waitFor();
    const uno = await hechos();
    assert.deepEqual(Object.keys(uno).map((n) => n.split(".").pop()).sort(), ["pdf", "png", "potx", "pptx", "svg"]);
    assert.ok(Object.values(uno).every((x) => x.pesa > 2000), JSON.stringify(Object.entries(uno).map(([n, x]) => [n, x.pesa])));
    assert.ok(!Object.values(uno).some((x) => x.texto.includes("blob:http")));
    assert.ok(Object.keys(uno).every((n) => n.startsWith("Prueba")), Object.keys(uno).join());
    // Todas las páginas: una sola pregunta.
    await menu("todas");
    await p.pagina.waitForFunction(() => nucleo.exportados.size >= 8);
    assert.equal(await p.cuantos("medios.carpeta"), 1);
    await p.marco.getByText("Exportado: Prueba", { exact: true }).waitFor();
    assert.equal(await p.marco.getByText(/Exportado: Prueba - Página [23]/).count(), 0);
    assert.deepEqual(await p.pagina.evaluate(() => [...nucleo.exportados.keys()].slice(5)), [1, 2, 3].map((n) => `Prueba/Prueba - Página ${n}.png`));
    await p.pagina.waitForTimeout(150);
    // Si no se puede, dice por qué.
    await p.pagina.evaluate(() => (nucleo.falloDeCarpeta = "Ya hay un «Prueba»: elige otro nombre"));
    await menu("todas");
    await p.marco.getByText("No se pudo exportar. Ya hay un «Prueba»: elige otro nombre").waitFor();
    await p.foto("exportar-fallido");
    assert.match(p.problemas.splice(0).join(), /export failed ErrorDelNucleo: Ya hay un «Prueba»/);
    await p.marco.getByText("No se pudo exportar").waitFor({ state: "detached" });
    // Con un núcleo de antes, una a una; y cancelar la primera corta las demás.
    await p.pagina.evaluate(() => (nucleo.faltan.add("medios.carpeta"), (nucleo.cancelaAlExportar = true)));
    await menu("todas");
    await p.pagina.waitForFunction(() => nucleo.pidio("medios.guardar").length >= 9);
    await p.pagina.waitForTimeout(1000);
    assert.deepEqual([await p.cuantos("medios.guardar"), await p.pagina.evaluate(() => nucleo.exportados.size)], [9, 8]);
    assert.equal(await p.marco.getByText("No se pudo exportar").count(), 0);
    await p.pagina.evaluate(() => { nucleo.cancelaAlExportar = false; nucleo.faltan.add("medios.acabar"); });
    await menu("PNG");
    await p.marco.getByText("No se pudo exportar. Prueba con otro nombre").waitFor();
    await p.foto("sin-exportar");
    assert.match(p.problemas.splice(0).join(), /export failed ErrorDelNucleo: medios.acabar/);
    assert.equal(await p.texto(), comoFichero(d));
  }],
  ["teclado español: Ctrl y + agranda la vista, y no trae al frente", "?sinabrir", async (p) => {
    const suelto = [elemento("frame", "p1", 0, 0, 1080, 1080, { name: "Página 1" }), elemento("rectangle", "a", 200, 200, 400, 400, { frameId: "p1", backgroundColor: "#3a39f5", fillStyle: "solid" }), elemento("rectangle", "b", 500, 500, 400, 400, { frameId: "p1" })];
    await p.abrirCon({}, comoFichero({ ...variado(), elements: suelto }));
    await p.pagina.waitForTimeout(600);
    const azul = await p.dentro().evaluate(() => {
      const c = document.querySelector("canvas.static"), k = c.width / c.clientWidth, q = c.getBoundingClientRect(), { data, width } = c.getContext("2d").getImageData(0, 0, c.width, c.height);
      const i = Array.from({ length: data.length / 4 }, (_, i) => i * 4).find((i) => data[i] === 58 && data[i + 1] === 57 && data[i + 2] === 245) / 4;
      return [q.x + (i % width) / k + 20, q.y + Math.floor(i / width) / k + 20];
    });
    const marco = await p.pagina.locator("iframe").boundingBox();
    await p.pagina.mouse.click(marco.x + azul[0], marco.y + azul[1]);
    const zoom = p.marco.locator(".reset-zoom-button"), antes = parseInt(await zoom.innerText());
    const cdp = await p.pagina.context().newCDPSession(p.pagina);
    const tecla = async (key, code, keyCode) => { for (const type of ["rawKeyDown", "keyUp"]) await cdp.send("Input.dispatchKeyEvent", { type, key, code, modifiers: 2, windowsVirtualKeyCode: keyCode }); await p.pagina.waitForTimeout(300); };
    await tecla("+", "BracketRight", 187);
    const mas = parseInt(await zoom.innerText());
    assert.ok(mas > antes, `${antes} % y sigue en ${mas} %`);
    await tecla("-", "Slash", 189);
    assert.ok(parseInt(await zoom.innerText()) < mas, "Ctrl y - no achica");
    await p.pagina.waitForTimeout(400);
    await p.pagina.keyboard.press("Control+s");
    await p.pagina.waitForTimeout(600);
    assert.deepEqual((await p.escena()).elements.filter((e) => e.type === "rectangle" && e.id.length === 1).map((e) => e.id), ["a", "b"]);
  }],
  ["Presentación: buscar lleva a la diapositiva, Escape cierra el menú y el tamaño es de todas", "?sinabrir", async (p) => {
    const letra = { width: 400, height: 60, fontSize: 48, fontFamily: 5, textAlign: "left", verticalAlign: "top", containerId: null, lineHeight: 1.25, autoResize: true };
    const paginas = [1, 2, 3].flatMap((n) => [elemento("frame", `p${n}`, (n - 1) * 1128, 0, 1080, 1080, { name: `Página ${n}` }),
      elemento("text", `t${n}`, (n - 1) * 1128 + 100, 100, 400, 60, { ...letra, frameId: `p${n}`, text: `Texto ${n}`, originalText: `Texto ${n}` })]);
    await p.abrirCon({}, comoFichero({ ...variado(), workspace: "slides", elements: paginas }));
    await p.pagina.setViewportSize({ width: 1100, height: 720 });
    await p.pagina.waitForTimeout(600);
    await p.marco.getByRole("menuitem", { name: "Archivo" }).click();
    await p.pagina.keyboard.press("Escape");
    assert.equal(await p.marco.getByRole("menu").count(), 0, "el menú sigue abierto");
    await p.marco.getByRole("button", { name: "Buscar en la presentación" }).click();
    await p.pagina.keyboard.type("Texto 3");
    await p.marco.locator(".layer-ui__result-item").click();
    await p.pagina.waitForTimeout(900);
    await p.foto("buscar-diapositiva");
    assert.equal(await p.marco.locator('[data-slide-id="p3"] .canvas2-slides-thumb').getAttribute("aria-current"), "true");
    const blanco = await p.dentro().evaluate(() => {
      const c = document.querySelector("canvas.static"), { data } = c.getContext("2d").getImageData(c.width / 2, c.height / 2, 1, 1);
      return [...data.slice(0, 3)].join();
    });
    assert.equal(blanco, "255,255,255", "la 3 no está a la vista");
    await p.marco.getByRole("button", { name: "Fondo", exact: true }).click();
    await p.marco.getByRole("button", { name: /16:9/ }).click();
    await p.pagina.waitForTimeout(500);
    await p.pagina.keyboard.press("Control+s");
    await p.pagina.waitForTimeout(700);
    assert.deepEqual((await p.escena()).elements.filter((e) => e.type === "frame").map((e) => e.width), [1920, 1920, 1920]);
  }],
  ["Presentación: lo elegido en una diapositiva no se borra desde otra", "?sinabrir", async (p) => {
    await p.abrirCon({}, comoFichero({ ...variado(), workspace: "slides" }));
    await p.pagina.setViewportSize({ width: 1100, height: 720 });
    await p.pagina.waitForTimeout(600);
    const barra = p.marco.locator(".canvas2-object-actions");
    const azul = await p.dentro().evaluate(() => {
      const c = document.querySelector("canvas.static"), k = c.width / c.clientWidth, q = c.getBoundingClientRect(), { data, width } = c.getContext("2d").getImageData(0, 0, c.width, c.height);
      const i = Array.from({ length: data.length / 4 }, (_, i) => i * 4).find((i) => data[i] === 58 && data[i + 1] === 57 && data[i + 2] === 245) / 4;
      return [q.x + (i % width) / k + 20, q.y + Math.floor(i / width) / k + 20];
    });
    const marco = await p.pagina.locator("iframe").boundingBox();
    await p.pagina.mouse.click(marco.x + azul[0], marco.y + azul[1]);
    await barra.waitFor();
    await p.pagina.keyboard.press("Control+m");
    await p.pagina.waitForTimeout(500);
    assert.equal(await barra.count(), 0);
    await p.pagina.keyboard.press("Delete");
    await p.pagina.waitForTimeout(400);
    await p.pagina.keyboard.press("Control+s");
    await cambiaron(p, 1);
    assert.ok((await p.escena()).elements.some((e) => e.id === "r1"), "se ha borrado lo de la otra");
    // El submenú de la última que se ve, entero.
    await p.marco.locator('.canvas2-slides [role="option"], .canvas2-slides-thumb').last().click({ button: "right" });
    await p.marco.getByRole("menuitem", { name: /^Mover/ }).hover();
    const sub = await p.marco.locator(".canvas2-slides-submenu").boundingBox();
    await p.foto("submenu-mover");
    assert.ok(sub.y + sub.height <= 720, `llega a ${sub.y + sub.height}`);
  }],
  ["Presentación: al crear, duplicar o borrar desde el menú de la tira, el foco va a la elegida", "?sinabrir", async (p) => {
    const paginas = [1, 2, 3].map((n) => elemento("frame", `p${n}`, (n - 1) * 1128, 0, 1080, 1080, { name: `Diapositiva ${n}` }));
    await p.abrirCon({}, comoFichero({ ...variado(), workspace: "slides", elements: paginas }));
    await p.pagina.waitForTimeout(600);
    const tira = () => p.dentro().evaluate(() => {
      const todas = [...document.querySelectorAll("[data-slide-id]")];
      return { ids: todas.map((e) => e.dataset.slideId), elegida: todas.findIndex((e) => e.querySelector("[aria-current]")), foco: todas.findIndex((e) => e.contains(document.activeElement)) };
    });
    const conMenu = async (nombre) => {
      await p.pagina.keyboard.press("Shift+F10");
      await p.marco.getByRole("menuitem", { name: nombre }).focus();
      await p.pagina.keyboard.press("Enter");
      await p.pagina.waitForTimeout(500);
      return tira();
    };
    await p.marco.locator('[data-slide-id="p1"] button').click();
    for (const nombre of [/^Nueva diapositiva/, /^Duplicar diapositiva/]) {
      const t = await conMenu(nombre);
      await p.foto("tira-menu");
      assert.deepEqual([t.ids.length, t.elegida, t.foco], [4, 1, 1], `${nombre}`);
      // Retroceso borra la nueva, y no la de antes.
      await p.pagina.keyboard.press("Backspace");
      await p.pagina.waitForTimeout(500);
      const { ids, elegida, foco } = await tira();
      assert.deepEqual(ids, ["p1", "p2", "p3"]);
      assert.equal(foco, elegida);
      await p.marco.locator('[data-slide-id="p1"] button').click();
    }
    const t = await conMenu(/^Eliminar diapositiva/);
    assert.deepEqual([t.ids.join(), t.elegida, t.foco], ["p2,p3", 0, 0]);
  }],
  ["Presentación: Escape cierra el submenú y luego el menú, y las opciones que no caben se deslizan con la rueda", "?sinabrir", async (p) => {
    await p.abrirCon({}, comoFichero({ ...variado(), workspace: "slides" }));
    await p.pagina.setViewportSize({ width: 1100, height: 720 });
    await p.pagina.waitForTimeout(600);
    const menus = p.marco.getByRole("menu"), insertar = p.marco.getByRole("menuitem", { name: "Insertar" });
    const forma = async () => {
      await insertar.click();
      await p.marco.getByRole("menuitem", { name: "Forma", exact: true }).click(); // el ratón ya lo abre, y el clic no lo cierra
      assert.equal(await menus.count(), 2);
      await p.pagina.keyboard.press("Escape");
      assert.equal(await menus.count(), 1);
    };
    await forma();
    await p.pagina.keyboard.press("Escape");
    assert.equal(await menus.count(), 0, "el segundo Escape no cierra el menú");
    await forma();
    await p.pagina.mouse.click(900, 600);
    assert.equal(await menus.count(), 0, "pulsar en el lienzo no cierra el menú");
    // Con todo elegido, la barra no cabe.
    await p.pagina.keyboard.press("Control+a");
    await opcionesConRueda(p, "opciones-presentacion");
  }],
  ["Experta: las opciones que no caben se deslizan con la rueda", "?sinabrir", async (p) => {
    await p.abrirCon({}, comoFichero(variado()));
    await p.pagina.setViewportSize({ width: 1100, height: 720 });
    await p.marco.locator('[data-testid="main-menu-trigger"]').click();
    await p.marco.getByRole("menuitemradio", { name: "Experta" }).click();
    await p.pagina.waitForTimeout(600);
    await p.pagina.mouse.click(900, 640);
    await p.pagina.keyboard.press("Control+a");
    await opcionesConRueda(p, "opciones-experta");
  }],
  ...["Experta", "Libre"].map((espacio) => [`deshacer una página nueva deja otra elegida y a la vista, en ${espacio}`, "", async (p) => {
    await abierto(p);
    await p.marco.locator('[data-testid="main-menu-trigger"]').click();
    await p.marco.getByRole("menuitemradio", { name: espacio }).click();
    await p.pagina.waitForTimeout(500);
    const fichas = p.marco.locator(espacio === "Experta" ? ".canvas2-adv-tabs button[aria-pressed]" : ".canvas2-page-chip");
    const rotulos = p.marco.locator('[data-testid="canvas2-page-label"]');
    const antes = await fichas.count();
    await p.marco.getByRole("button", { name: "Añadir página", exact: true }).click();
    await p.pagina.waitForTimeout(700);
    assert.equal(await fichas.count(), antes + 1);
    await p.pagina.keyboard.press("Control+z");
    await p.pagina.waitForTimeout(900);
    await p.foto(`deshacer-pagina-${espacio}`);
    assert.equal(await fichas.count(), antes);
    const activa = p.marco.locator('[data-testid="canvas2-page-label"][data-active]');
    assert.equal(await activa.count(), 1, "no queda ninguna página elegida");
    const caja = await activa.boundingBox(), ventana = p.pagina.viewportSize();
    assert.ok(caja.x > 0 && caja.x < ventana.width - 100 && caja.y > 0 && caja.y < ventana.height, JSON.stringify(caja));
    // Con todas a la vista, los botones de la página no pisan los nombres.
    await p.marco.getByRole("button", { name: "Añadir página", exact: true }).click();
    await p.marco.getByRole("button", { name: "Añadir página", exact: true }).click();
    await p.pagina.waitForTimeout(500);
    await fichas.nth(1).click();
    await p.marco.getByRole("button", { name: "Ver todas las páginas" }).click();
    await p.pagina.waitForTimeout(900);
    await p.foto(`ver-todas-${espacio}`);
    const botones = await p.marco.locator('[data-testid="canvas2-page-actions"]').boundingBox();
    for (const r of await rotulos.all()) {
      const b = await r.boundingBox();
      assert.ok(b.x + b.width <= botones.x || b.x >= botones.x + botones.width || b.y + b.height <= botones.y || b.y >= botones.y + botones.height,
        `los botones ${JSON.stringify(botones)} pisan un nombre ${JSON.stringify(b)}`);
    }
  }]),
  ["Presentación: las notas a medio escribir se guardan al cerrar", "", async (p) => {
    await abierto(p);
    await p.marco.locator('[data-testid="main-menu-trigger"]').click();
    await p.marco.getByRole("menuitemradio", { name: "Presentación" }).click();
    await p.marco.getByRole("textbox", { name: "Notas del orador" }).click();
    await p.pagina.keyboard.type("Saludar");
    await p.pagina.evaluate(() => nucleo.cerrar());
    assert.equal((await p.escena()).elements.find((e) => e.type === "frame").customData.c2notes, "Saludar");
  }],
  ["Presentación: presenta dentro de la ventana, sin vista del orador", "", async (p) => {
    await abierto(p);
    await p.marco.locator('[data-testid="main-menu-trigger"]').click();
    await p.marco.getByRole("menuitemradio", { name: "Presentación" }).click();
    await p.marco.locator(".canvas2-slides-present-caret").click();
    await p.marco.getByText("Presentar desde el principio").waitFor();
    await p.marco.getByRole("button", { name: "Imagen", exact: true }).waitFor();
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
  ["un enlace que se abriría aquí mismo no se lleva el editor, y el de un objeto va a él", "?sinabrir", async (p) => {
    await p.pagina.waitForFunction(() => window.nucleo);
    const aqui = await p.dentro().evaluate(() => ((window.vivo = true), location.href));
    const con = async (link, mas) => {
      const d = { ...variado(), ...mas };
      d.elements.find((e) => e.id === "r1").link = link;
      await p.abrirCon({}, comoFichero(d));
      await p.pagina.waitForTimeout(800); // la vista va a su página
    };
    const globo = async () => {
      await p.pagina.mouse.click(520, 380);
      await p.marco.locator(".excalidraw-hyperlinkContainer-link").click();
    };
    for (const link of ["/algo", "//fuera.invalid/x", `https://fuera.invalid/?de=${new URL(aqui).origin}`]) {
      await con(link);
      await p.pagina.mouse.click(608, 321); // su icono
      await globo();
      await p.pagina.waitForTimeout(300);
      assert.equal(await p.dentro().evaluate(() => window.vivo), true, link);
      await p.marco.getByText("50%").waitFor();
    }
    await con(`${aqui}?element=e1`);
    await globo();
    await p.marco.getByText("100%").waitFor();
    await con(`${aqui}?element=e1`, { workspace: "slides" });
    await p.pagina.mouse.click(656, 324);
    await p.marco.locator('[data-slide-id="p3"] [aria-current="true"]').waitFor();
    await p.foto("enlace-a-un-objeto");
    assert.equal(await p.dentro().evaluate(() => window.vivo), true);
    assert.equal(await p.cuantos("documento.guardar"), 0);
  }],
  ...["", "Experta", "Presentación"].map((espacio) => [`flechas: las puntas se dejan pulsar${espacio && `, en ${espacio}`}`, "", async (p) => {
    await abierto(p);
    if (espacio) {
      await p.marco.locator('[data-testid="main-menu-trigger"]').click();
      await p.marco.getByRole("menuitemradio", { name: espacio }).click();
      await p.pagina.waitForTimeout(500);
    }
    await p.pagina.mouse.move(480, 540);
    await p.pagina.keyboard.press("a");
    await p.pagina.mouse.down();
    await p.pagina.mouse.move(800, 640, { steps: 4 });
    await p.pagina.mouse.up();
    const puntas = p.marco.locator(".picker .picker-option");
    // Las cuatro, que caen encima de los botones de la página.
    for (const i of [0, 1, 2, 3]) {
      if (!(await puntas.first().isVisible())) await p.marco.getByLabel("Punta del final").click();
      await puntas.nth(i).click();
    }
    await p.pagina.keyboard.press("Control+s");
    if (!espacio) await cambiaron(p, 1);
    await p.estado("Guardado");
    assert.equal(nuevos(await p.escena()).find((e) => e.type === "arrow").endArrowhead, "triangle_outline");
  }]),
  ["flechas: una unida a dos formas pasa a codo", "", async (p) => {
    await abierto(p);
    await p.dibujar(480, 540);
    await p.dibujar(760, 660);
    await p.pagina.mouse.move(573, 560);
    await p.pagina.keyboard.press("a");
    await p.pagina.mouse.down();
    await p.pagina.mouse.move(757, 690, { steps: 8 });
    await p.pagina.mouse.up();
    const flecha = async () => (await p.escena()).elements.find((e) => e.type === "arrow");
    await p.pagina.keyboard.press("Control+s");
    await p.estado("Guardado");
    const recta = await flecha();
    assert.ok(recta.startBinding && recta.endBinding && recta.points.length === 2);
    await p.marco.getByTestId("elbow-arrow").locator("xpath=ancestor-or-self::label").click();
    await p.pagina.keyboard.press("Control+s");
    await p.estado("Guardado");
    const { points } = await flecha();
    assert.ok(points.length > 2 && points.slice(1).every(([x, y], i) => x === points[i][0] || y === points[i][1]), JSON.stringify(points));
    await p.foto("flecha-en-codo");
    await p.pagina.keyboard.press("Control+z");
    await p.pagina.keyboard.press("Control+s");
    await p.estado("Guardado");
    const vuelta = await flecha();
    assert.deepEqual([vuelta.elbowed, vuelta.points.length], [false, 2]);
  }],
  ["flechas: una en codo vuelve a su sitio al deshacer que se movió su forma", "", async (p) => {
    await abierto(p);
    await p.dibujar(480, 540);
    await p.dibujar(760, 660);
    await p.pagina.mouse.move(573, 560);
    await p.pagina.keyboard.press("a");
    await p.marco.getByTestId("elbow-arrow").locator("xpath=ancestor-or-self::label").click();
    await p.pagina.mouse.move(573, 560);
    await p.pagina.mouse.down();
    await p.pagina.mouse.move(757, 690, { steps: 8 });
    await p.pagina.mouse.up();
    await p.pagina.keyboard.press("Escape");
    const flecha = async () => {
      await p.pagina.keyboard.press("Control+s");
      await p.estado("Guardado");
      const { x, y, points, startBinding, endBinding } = (await p.escena()).elements.find((e) => e.type === "arrow");
      assert.ok(startBinding && endBinding);
      return [[x, y], ...points].map((p) => p.map(Math.round));
    };
    const antes = await flecha();
    await p.pagina.mouse.move(805, 660);
    await p.pagina.mouse.down();
    await p.pagina.mouse.move(845, 600, { steps: 8 });
    await p.pagina.mouse.up();
    const movida = await flecha();
    assert.notDeepEqual(movida, antes);
    await p.foto("flecha-movida");
    await p.pagina.keyboard.press("Control+z");
    assert.deepEqual(await flecha(), antes);
    await p.foto("flecha-deshecha");
    await p.pagina.keyboard.press("Control+Shift+z");
    assert.deepEqual(await flecha(), movida);
  }],
  ["doble clic en una línea elegida edita sus puntos", "", async (p) => {
    await abierto(p);
    await p.marco.getByText("50%").waitFor();
    await p.pagina.waitForTimeout(400);
    await p.pagina.mouse.move(480, 600);
    await p.pagina.keyboard.press("l");
    await p.pagina.mouse.down();
    await p.pagina.mouse.move(800, 600, { steps: 4 });
    await p.pagina.mouse.up();
    await p.pagina.mouse.dblclick(560, 600);
    // El punto de en medio, hacia abajo: la línea pasa a tener tres.
    await p.pagina.mouse.move(640, 600);
    await p.pagina.mouse.down();
    await p.pagina.mouse.move(640, 700, { steps: 4 });
    await p.pagina.mouse.up();
    await p.foto("linea-puntos");
    await p.pagina.keyboard.press("Escape");
    await p.pagina.keyboard.press("Control+s");
    await cambiaron(p, 1);
    assert.deepEqual(nuevos(await p.escena()).map((e) => [e.type, e.points?.length]), [["line", 3]]);
  }],
  ["alinear un texto con una forma: sus botones se ven", "", async (p) => {
    await abierto(p);
    await p.marco.getByText("50%").waitFor();
    await p.pagina.mouse.click(520, 380);
    await p.pagina.keyboard.down("Shift");
    await p.pagina.mouse.click(470, 240);
    await p.pagina.mouse.click(700, 270);
    await p.pagina.keyboard.up("Shift");
    const boton = p.marco.getByTitle(/^Alinear a la izquierda —/);
    await boton.waitFor();
    // Si no cabe en la fila, la rueda lo trae.
    await p.marco.locator(".selected-shape-actions .Island").first().hover({ position: { x: 100, y: 20 } });
    await p.pagina.mouse.wheel(0, 3000);
    await p.pagina.waitForTimeout(300);
    await p.foto("alinear-con-texto");
    assert.ok(await boton.evaluate((e) => { const r = e.getBoundingClientRect(); return e.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)); }), "no se ve");
  }],
  ["botón derecho: en el hueco no coge el papel, lo bloqueado se desbloquea, y no corre el lienzo", "", async (p) => {
    await abierto(p);
    await p.pagina.setViewportSize({ width: 1100, height: 520 });
    await p.pagina.waitForTimeout(500);
    const caja = await p.marco.getByText("Página 1", { exact: true }).first().boundingBox();
    const menu = p.marco.locator(".context-menu"), opcion = (t) => menu.getByText(t, { exact: true });
    const abre = async (x, y) => (await p.pagina.mouse.click(caja.x + x, caja.y + y, { button: "right" }), menu.waitFor());
    const elige = async (t) => {
      await opcion(t).click();
      await p.pagina.waitForTimeout(400);
      await p.pagina.keyboard.press("Control+s");
      await p.estado("Guardado");
    };
    const azul = async () => (await p.escena()).elements.find((e) => e.id === "r1").locked;
    // El hueco: el menú del lienzo.
    await abre(150, 160);
    await opcion("Seleccionar todo").waitFor();
    assert.deepEqual([await opcion("Duplicar").count(), await opcion("Borrar").count(), await opcion("Desbloquear todo").count()], [0, 0, 0]);
    await p.pagina.keyboard.press("Escape");
    // El menú más alto que lo que hay: no se lleva el lienzo con él.
    const barra = () => p.marco.locator(".App-toolbar").first().evaluate((e) => e.getBoundingClientRect().y), antes = await barra();
    await abre(50, 90);
    assert.equal(await barra(), antes);
    await p.foto("menu-ventana-baja");
    for (const t of ["Meter la selección en un marco", "Añadir a la biblioteca", "Copiar el enlace al objeto"]) assert.equal(await opcion(t).isVisible(), false, t);
    await elige("Bloquear");
    assert.equal(await azul(), true);
    await p.pagina.keyboard.press("Escape");
    await abre(50, 90);
    await elige("Desbloquear");
    assert.equal(await azul(), false);
  }],
  ["botón derecho en una página: sin las opciones de marco que sueltan lo que lleva", "", async (p) => {
    await abierto(p);
    await p.marco.getByText("50%").waitFor();
    await p.pagina.waitForTimeout(400); // la vista acaba de encajarse
    const caja = await p.marco.getByText("Página 1", { exact: true }).first().boundingBox();
    const menu = p.marco.locator(".context-menu"), opcion = (t) => menu.getByText(t, { exact: true });
    // Por el borde, que es por donde se elige la página.
    await p.pagina.mouse.click(caja.x + 1, caja.y + 260, { button: "right" });
    await opcion("Seleccionar todos los elementos en el marco").waitFor();
    assert.equal(await opcion("Eliminar todos los elementos del marco").isVisible(), false);
    await p.foto("menu-pagina");
  }],
  ["botón derecho › «Enviar al fondo» no esconde nada bajo el papel", "", async (p) => {
    await abierto(p);
    await p.pagina.setViewportSize({ width: 1100, height: 520 });
    await p.pagina.waitForTimeout(500);
    const caja = await p.marco.getByText("Página 1", { exact: true }).first().boundingBox();
    await p.pagina.mouse.click(caja.x + 50, caja.y + 90, { button: "right" });
    await p.marco.locator(".context-menu").getByText("Enviar al fondo", { exact: true }).click();
    await p.pagina.waitForTimeout(900);
    await p.pagina.keyboard.press("Control+s");
    await p.pagina.waitForTimeout(600);
    const { elements } = await p.escena(), azul = elements.find((e) => e.id === "r1");
    assert.deepEqual(elements.filter((e) => e.frameId === azul.frameId).slice(0, 2).map((e) => e.customData?.c2 ?? e.id), ["pageBackground", "r1"]);
  }],
  ["copiar y pegar elementos", "", async (p) => {
    await abierto(p);
    await p.dibujar();
    await p.pagina.mouse.click(482, 565, { button: "right" });
    await p.marco.locator(".context-menu").getByText("Copiar", { exact: true }).waitFor();
    assert.equal(await p.marco.locator(".context-menu").getByText("Pegar", { exact: true }).isVisible(), false);
    const encima = await p.dentro().evaluate(() => [...document.querySelectorAll(".context-menu li")].filter((e) => e.checkVisibility()).map((e) => {
      const r = e.getBoundingClientRect();
      return [0.1, 0.5, 0.9].every((f) => e.contains(document.elementFromPoint(r.x + r.width * f, r.y + r.height / 2)));
    }));
    assert.ok(encima.length > 10 && encima.every(Boolean), "algo tapa el menú");
    await p.pagina.keyboard.press("Escape");
    await p.pagina.keyboard.press("Control+c");
    await p.pagina.mouse.move(560, 460);
    await p.pagina.keyboard.press("Control+v");
    await p.pagina.waitForTimeout(300);
    await p.pagina.keyboard.press("Control+s");
    await cambiaron(p, 1);
    assert.deepEqual(nuevos(await p.escena()).map((e) => e.frameId), ["p1", "p1"]);
  }],
  ["un sitio en las capas que no vale no impide abrirlo ni se escribe solo", "?sinabrir", async (p) => {
    const d = variado();
    for (const e of d.elements) if (["r1", "p2"].includes(e.id)) e.index = "zz";
    await p.abrirCon({}, comoFichero(d));
    await p.pagina.waitForTimeout(1500);
    await p.pagina.evaluate(() => nucleo.cerrar());
    assert.deepEqual([await p.sucios(), await p.cuantos("documento.guardar"), await p.texto()], [[], 0, comoFichero(d)]);
    await p.dibujar();
    await cambiaron(p, 1);
    assert.equal(nuevos(await p.escena()).length, 1);
  }],
  ["lo que el lienzo no puede pintar lo dice, y al arreglarse el fichero se abre", "?sinabrir", async (p) => {
    const d = variado();
    d.elements.find((e) => e.id === "r1").boundElements = "roto";
    const roto = comoFichero(d);
    await p.pagina.waitForFunction(() => window.nucleo);
    await p.pagina.evaluate((t) => (nucleo.poner("ref-opaca", t), void nucleo.abrir("ref-opaca", "Prueba.excalidraw")), roto);
    const aviso = p.marco.getByText("Este diseño tiene algo que no se puede mostrar");
    await aviso.waitFor();
    assert.equal(await p.marco.getByText(/Abriendo…|Buscar foto…/).count(), 0);
    await p.pagina.evaluate(() => nucleo.cerrar());
    assert.deepEqual([await p.sucios(), await p.cuantos("documento.guardar"), await p.texto()], [[], 0, roto]);
    await p.pagina.evaluate((t) => nucleo.cambiarFuera("ref-opaca", t), ORIGINAL);
    await p.estado("Guardado");
    assert.equal(await aviso.count(), 0);
    // Y si se estropea con él abierto, también.
    await p.pagina.evaluate((t) => nucleo.cambiarFuera("ref-opaca", t), roto);
    await aviso.waitFor();
    assert.deepEqual([await p.cuantos("documento.guardar"), await p.texto()], [0, roto]);
  }, /^TypeError: [$\w]+\.reduce is not a function/],
  ["una HEIC soltada, que Windows da sin tipo, entra y se guarda su fichero", "", async (p) => {
    await abierto(p);
    await p.soltar("IMG_1.HEIC", "");
    await cambiaron(p, 1);
    const e = await p.escena(), [foto] = nuevos(e);
    assert.deepEqual([foto.type, e.files[foto.fileId].dataURL], ["image", "Fotos/IMG_1.HEIC"]);
  }],
  ["con el núcleo de hoy, sin borradores ni copias", "?hoy", async (p) => {
    await abierto(p);
    await p.dibujar();
    await cambiaron(p, 1);
    await p.pagina.keyboard.press("Control+Shift+s");
    await p.marco.getByText("aún no puede guardar copias").waitFor();
  }],
  ["«Otro color…» del fondo es un paso de deshacer, suyo y de nadie más", "", async (p) => {
    await abierto(p);
    const fondo = async () => {
      await p.pagina.waitForTimeout(400); // lo que tarda en dar el cambio
      await p.pagina.keyboard.press("Control+s");
      await p.estado("Guardado");
      const e = await p.escena();
      return [e.elements.find((x) => x.customData?.c2 === "pageBackground").backgroundColor, nuevos(e).length];
    };
    await p.dibujar(480, 480);
    assert.deepEqual(await fondo(), ["#ffffff", 1]);
    await p.marco.getByRole("button", { name: "Diseño", exact: true }).click();
    // Como lo hace el selector: colores al arrastrar, y al cerrarlo el último otra vez.
    await p.marco.locator('input[type="color"]').evaluate((e) => {
      for (const color of ["#ffeeee", "#ff8888", "#ff0000"]) {
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(e, color);
        e.dispatchEvent(new Event("input", { bubbles: true }));
      }
      e.dispatchEvent(new Event("change", { bubbles: true }));
    });
    assert.deepEqual(await fondo(), ["#ff0000", 1]);
    await p.dibujar(480, 560);
    assert.deepEqual(await fondo(), ["#ff0000", 2]);
    await p.pagina.keyboard.press("Control+z");
    assert.deepEqual(await fondo(), ["#ff0000", 1]);
    await p.pagina.keyboard.press("Control+z");
    assert.deepEqual(await fondo(), ["#ffffff", 1]);
  }],
  ["un marco dibujado despacio es una página, y al deshacerlo se va también su papel", "", async (p) => {
    await abierto(p);
    const papeles = async () => {
      await p.pagina.waitForTimeout(900); // lo que tarda en ordenar las páginas
      await p.pagina.keyboard.press("Control+s");
      await p.estado("Guardado");
      const { elements } = await p.escena(), marcos = elements.filter((e) => e.type === "frame").map((e) => e.id);
      return [marcos.length, elements.filter((e) => e.customData?.c2 === "pageBackground").map((e) => marcos.indexOf(e.frameId)).sort().join()];
    };
    await p.pagina.mouse.click(250, 400);
    await p.pagina.keyboard.press("Control+-");
    await p.pagina.waitForTimeout(700); // la vista aún se mueve
    await p.pagina.keyboard.press("f");
    await p.pagina.mouse.move(100, 560);
    await p.pagina.mouse.down();
    await p.pagina.waitForTimeout(900); // despacio
    await p.pagina.mouse.move(300, 700, { steps: 4 });
    await p.pagina.mouse.up();
    assert.deepEqual(await papeles(), [4, "0,1,2,3"]);
    assert.ok((await p.escena()).elements.filter((e) => e.type === "frame").every((e) => e.width > 100 && e.height > 100));
    await p.pagina.keyboard.press("Control+z");
    assert.deepEqual(await papeles(), [3, "0,1,2"]);
    await p.pagina.keyboard.press("Control+Shift+z");
    assert.deepEqual(await papeles(), [4, "0,1,2,3"]);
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
