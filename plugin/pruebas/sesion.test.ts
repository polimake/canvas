import { afterEach, describe, expect, it, vi } from "vitest";
import type { Dibujado } from "../conservar";
import { crearNucleo } from "../nucleo";
import { ESPERA_DEL_BORRADOR, ESPERA_DEL_GUARDADO, LIMITE_AL_CERRAR, Sesion } from "../sesion";
import { comoFichero, variado } from "./disenos.mjs";
import { crearNucleoFalso } from "./nucleo-falso.mjs";

const cerrar: (() => void)[] = [];
afterEach(() => (vi.useRealTimers(), cerrar.splice(0).forEach((f) => f())));

/** Una sesión con un lienzo de mentira, que da su escena al montarse, como el de verdad. */
function montar(opciones: Record<string, unknown> = {}, { seAsienta = true, pierde = "" } = {}) {
  const { port1, port2 } = new MessageChannel();
  cerrar.push(() => (port1.close(), port2.close()));
  const falso = crearNucleoFalso(port2, opciones);
  const nucleo = crearNucleo(port1);
  const sesion = new Sesion(nucleo);
  nucleo.atender("alAbrir", (d: { ref: unknown; nombre: string }) => sesion.abrir(d));
  nucleo.atender("alCerrar", () => sesion.cerrar());
  nucleo.escuchar("alCambiarFuera", (d: { ref: unknown; revision: unknown }) => void sesion.cambioFuera(d));
  const lienzo = { escena: null as Dibujado | null, recargas: 0, montajes: 0 };
  const dar = () => sesion.llegaEscena(sesion.vista.clave, lienzo.escena!);
  const cargar = () => {
    const e = sesion.vista.abierta!.escena ?? { elements: [{ id: "nueva", type: "frame", version: 1, versionNonce: 1 }], appState: {}, files: {} };
    lienzo.escena = { ...e, elements: e.elements.filter((x) => x.id !== pierde), appState: { viewBackgroundColor: e.appState.viewBackgroundColor } };
    if (seAsienta) queueMicrotask(dar);
  };
  let clave = 0;
  sesion.suscribir(() => {
    if (sesion.vista.clave === clave || !sesion.vista.abierta) return;
    clave = sesion.vista.clave;
    lienzo.montajes++;
    sesion.ponerLienzo(clave, { soltar() {}, recargar: () => (lienzo.recargas++, cargar()) });
    cargar();
  });
  const escribir = (t: string) => {
    lienzo.escena = { ...lienzo.escena!, elements: lienzo.escena!.elements.map((e) => (e.id === "t1" ? { ...e, text: t, originalText: t, version: Number(e.version) + 1 } : e)) };
    dar();
  };
  const abrir = async (ref = "a") => {
    await sesion.abrir({ ref, nombre: `${ref}.excalidraw` });
    if (seAsienta) await vi.waitFor(() => expect(sesion.vista.asentada).toBe(true));
  };
  const dice = (ref = "a") => JSON.parse(falso.texto(ref)).elements.find((e: any) => e.id === "t1").text;
  const guardados = () => falso.pidio("documento.guardar").length;
  const sucios = () => falso.pidio("documento.sucio").map((p: any) => p.datos.sucio);
  return { falso, sesion, lienzo, escribir, abrir, dice, guardados, sucios, dar };
}
const ORIGINAL = comoFichero(variado());
const con = (t: string) => ORIGINAL.replaceAll('"Hola"', JSON.stringify(t));
const abierto = async (...o: Parameters<typeof montar>) => {
  const m = montar(...o);
  m.falso.poner("a", ORIGINAL);
  await m.abrir();
  return m;
};
/** Con los relojes de mentira ya puestos. */
const pasa = (ms: number) => vi.advanceTimersByTimeAsync(ms);

describe("abrir y guardar", () => {
  it("sin tocar nada no se escribe, ni con Ctrl+S ni al cerrar", async () => {
    const m = await abierto();
    m.dar();
    expect(await m.sesion.guardarYa()).toBe(true);
    await m.falso.cerrar();
    expect([m.guardados(), m.sucios()]).toEqual([0, []]);
    expect(m.falso.texto("a")).toBe(ORIGINAL);
  });

  it("al editar cambia solo lo tocado, y sucio se dice una vez", async () => {
    const m = await abierto();
    m.escribir("Uno");
    m.escribir("Dos");
    expect(m.sesion.vista.guardado).toBe("sin_guardar");
    expect(await m.sesion.guardarYa()).toBe(true);
    const espera = variado();
    espera.elements = espera.elements.filter((e: any) => !e.isDeleted);
    Object.assign(espera.elements.find((e: any) => e.id === "t1"), { text: "Dos", originalText: "Dos", version: 5 });
    expect(JSON.parse(m.falso.texto("a"))).toEqual(espera);
    await vi.waitFor(() => expect(m.sucios()).toEqual([true, false]));
  });

  it("guarda solo al rato", async () => {
    const m = await abierto();
    m.escribir("Solo");
    await vi.waitFor(() => expect(m.dice()).toBe("Solo"), ESPERA_DEL_GUARDADO + 1000);
  });

  it("lo que se dibuja mientras se guarda también se guarda", async () => {
    const m = await abierto();
    m.falso.retardo = 30;
    m.escribir("Uno");
    const g = m.sesion.guardarYa();
    m.escribir("Dos");
    expect(await g).toBe(true);
    expect([m.dice(), m.guardados()]).toEqual(["Dos", 2]);
  });

  it("a medio cargar, o con el lienzo vacío, no escribe", async () => {
    const m = montar({}, { seAsienta: false });
    m.falso.poner("a", ORIGINAL);
    await m.abrir();
    m.sesion.llegaEscena(m.sesion.vista.clave, { elements: [], appState: {}, files: {} });
    expect(m.sesion.vista.asentada).toBe(false);
    expect(await m.sesion.guardarYa()).toBe(true);
    m.dar();
    m.sesion.llegaEscena(m.sesion.vista.clave, { elements: [], appState: {}, files: {} });
    expect(await m.sesion.guardarYa()).toBe(false);
    expect([m.guardados(), m.falso.texto("a")]).toEqual([0, ORIGINAL]);
  });

  it("si el lienzo pierde algo al cargar, solo se puede ver", async () => {
    const m = await abierto({}, { pierde: "e1" });
    expect(m.sesion.vista.soloLectura).toBe("no_se_conserva");
    m.escribir("X");
    await m.sesion.guardarYa();
    expect(m.guardados()).toBe(0);
  });

  it("lo que no es un diseño no se abre ni se toca", async () => {
    const m = montar();
    m.falso.poner("a", "no soy un diseño");
    await expect(m.falso.abrir("a")).rejects.toMatchObject({ codigo: "entrada" });
    expect(m.sesion.vista.errorAlAbrir).toBe("formato");
    await m.falso.cerrar();
    expect(m.guardados()).toBe(0);
  });

  it("un fichero vacío se abre en blanco y no se escribe hasta tocarlo", async () => {
    const m = montar();
    m.falso.poner("a", "");
    await m.abrir();
    await m.falso.cerrar();
    expect(m.falso.texto("a")).toBe("");
  });

  it("de solo lectura no escribe nunca", async () => {
    const m = montar();
    m.falso.poner("a", ORIGINAL);
    m.falso.soloLectura = "fichero";
    await m.abrir();
    m.escribir("X");
    await m.falso.cerrar();
    expect([m.sesion.vista.soloLectura, m.guardados(), m.sucios()]).toEqual(["fichero", 0, []]);
  });

  it("si falla (con cualquier código) no se pierde nada, y se puede volver a intentar", async () => {
    const m = await abierto();
    m.falso.falloAlGuardar = "codigo_del_futuro";
    m.escribir("Mío");
    expect(await m.sesion.guardarYa()).toBe(false);
    expect(m.sesion.vista).toMatchObject({ guardado: "error", motivo: "fallo" });
    await expect(m.falso.cerrar()).rejects.toMatchObject({ codigo: "sin_guardar" });
    m.falso.falloAlGuardar = null;
    expect(await m.sesion.guardarYa()).toBe(true);
    expect(m.dice()).toBe("Mío");
  });

  it("elegir Presentación se guarda, y dejarla también", async () => {
    const m = await abierto();
    m.sesion.cambiaLaMarca(m.sesion.vista.clave, (e) => ({ ...e, workspace: "slides" }));
    await m.sesion.guardarYa();
    expect(JSON.parse(m.falso.texto("a")).workspace).toBe("slides");
    m.sesion.cambiaLaMarca(m.sesion.vista.clave, (e) => ({ ...e, workspace: undefined }));
    await m.sesion.guardarYa();
    expect(JSON.parse(m.falso.texto("a"))).not.toHaveProperty("workspace");
  });
});

describe("cambios desde fuera y conflictos", () => {
  it("sin cambios propios recarga sin volver a montar el lienzo", async () => {
    const m = await abierto();
    m.falso.cambiarFuera("a", con("Fuera"));
    await vi.waitFor(() => expect(m.lienzo.recargas).toBe(1));
    expect(m.lienzo.montajes).toBe(1);
    await vi.waitFor(() => expect(m.sesion.vista.asentada).toBe(true));
    m.escribir("Encima");
    expect(await m.sesion.guardarYa()).toBe(true);
    expect(m.dice()).toBe("Encima");
  });

  it("no hace caso del aviso de lo que acaba de guardar", async () => {
    const m = await abierto();
    m.escribir("Mío");
    await m.sesion.guardarYa();
    m.falso.avisar("alCambiarFuera", { ref: "a", revision: m.falso.revision("a") });
    await vi.waitFor(() => expect(m.falso.pidio("documento.leer")).toHaveLength(2));
    await new Promise((r) => setTimeout(r, 20));
    expect([m.lienzo.recargas, m.sesion.vista.guardado]).toEqual([0, "guardado"]);
  });

  it("con cambios propios pregunta, y no escribe hasta que se elige", async () => {
    const m = await abierto();
    m.escribir("Mío");
    m.falso.cambiarFuera("a", con("Fuera"));
    await vi.waitFor(() => expect(m.sesion.vista.guardado).toBe("conflicto"));
    m.escribir("Mío 2");
    expect(await m.sesion.guardarYa()).toBe(false);
    await expect(m.falso.cerrar()).rejects.toMatchObject({ codigo: "conflicto" });
    expect(m.dice()).toBe("Fuera");
    await m.sesion.quedarseConLoSuyo();
    expect([m.dice(), m.sesion.vista.guardado]).toEqual(["Mío 2", "guardado"]);
  });

  it.each([false, true])("un conflicto al guardar no pisa nada (sin revisión: %s)", async (conflictoSinRevision) => {
    const m = await abierto();
    m.falso.conflictoSinRevision = conflictoSinRevision;
    m.falso.cambiarFuera("a", con("Fuera"), { avisar: false });
    m.escribir("Mío");
    expect(await m.sesion.guardarYa()).toBe(false);
    expect([m.dice(), m.sesion.vista.guardado]).toEqual(["Fuera", "conflicto"]);
    await m.sesion.quedarseConLoSuyo();
    expect(m.dice()).toBe("Mío");
  });

  it("quedarse con lo del disco no escribe", async () => {
    const m = await abierto();
    m.falso.cambiarFuera("a", con("Fuera"), { avisar: false });
    m.escribir("Mío");
    await m.sesion.guardarYa();
    await m.sesion.recargar();
    await vi.waitFor(() => expect(m.sesion.vista).toMatchObject({ guardado: "guardado", asentada: true }));
    await m.falso.cerrar();
    expect([m.dice(), m.guardados()]).toEqual(["Fuera", 1]);
  });

  it("si vuelve a cambiar mientras se elige, pregunta otra vez", async () => {
    const m = await abierto();
    m.falso.cambiarFuera("a", con("Fuera"), { avisar: false });
    m.escribir("Mío");
    await m.sesion.guardarYa();
    m.falso.cambiarFuera("a", con("Fuera 2"), { avisar: false });
    await m.sesion.quedarseConLoSuyo();
    expect([m.dice(), m.sesion.vista.guardado]).toEqual(["Fuera 2", "conflicto"]);
  });

  it("si lo de fuera ya no es un diseño, se queda lo que se ve", async () => {
    const m = await abierto();
    m.falso.cambiarFuera("a", "roto");
    await vi.waitFor(() => expect(m.sesion.vista.guardado).toBe("conflicto"));
    expect(m.falso.texto("a")).toBe("roto");
  });
});

describe("borradores", () => {
  it("cada pocos segundos, solo si hay algo nuevo sin guardar", async () => {
    const m = await abierto();
    vi.useFakeTimers();
    m.falso.falloAlGuardar = "fallo";
    m.escribir("Mío");
    const hay = () => m.falso.pidio("documento.borrador").length;
    await pasa(ESPERA_DEL_BORRADOR - 1);
    expect(hay()).toBe(0);
    await pasa(1);
    await vi.waitFor(() => expect(hay()).toBe(1));
    const b = m.falso.borradores.get("a");
    expect(b.revision).toBe("r1");
    expect(new TextDecoder().decode(b.bytes)).toContain('"Mío"');
    m.dar();
    await pasa(ESPERA_DEL_BORRADOR * 2);
    vi.useRealTimers();
    await new Promise((r) => setTimeout(r, 30));
    expect(hay()).toBe(1);
  });

  it("ofrece el que quedó, y recuperarlo lo guarda", async () => {
    const m = montar();
    m.falso.poner("a", ORIGINAL);
    m.falso.ponerBorrador("a", con("Del borrador"), "r1");
    await m.abrir();
    expect(m.sesion.vista.borrador).toBe("igual");
    expect(await m.sesion.guardarYa()).toBe(true);
    expect(m.guardados()).toBe(0);
    m.sesion.recuperarBorrador();
    await vi.waitFor(() => expect(m.sesion.vista.asentada).toBe(true));
    expect(await m.sesion.guardarYa()).toBe(true);
    expect(m.dice()).toBe("Del borrador");
  });

  it("si es de otra revisión lo dice, y descartarlo no escribe", async () => {
    const m = montar();
    m.falso.poner("a", ORIGINAL);
    m.falso.ponerBorrador("a", con("Viejo"), "r0");
    await m.abrir();
    expect(m.sesion.vista.borrador).toBe("otro");
    m.sesion.descartarBorrador();
    await vi.waitFor(() => expect(m.falso.borradores.size).toBe(0));
    await m.falso.cerrar();
    expect([m.guardados(), m.dice()]).toEqual([0, "Hola"]);
  });

  it("uno que no se puede leer no se borra", async () => {
    const m = montar();
    m.falso.poner("a", ORIGINAL);
    m.falso.ponerBorrador("a", "roto", "r1");
    await m.abrir();
    m.sesion.recuperarBorrador();
    await m.falso.cerrar();
    expect([m.sesion.vista.borrador, m.falso.borradores.size, m.guardados()]).toEqual([null, 1, 0]);
  });

  it.each(["deshacer hasta lo guardado", "quedarse con lo del disco"])("%s borra el que se dejó", async (como) => {
    const m = await abierto();
    const antes = m.lienzo.escena;
    m.falso.falloAlGuardar = como.startsWith("deshacer") ? "fallo" : "conflicto";
    vi.useFakeTimers();
    m.escribir("Mío");
    await pasa(ESPERA_DEL_GUARDADO);
    await vi.waitFor(() => expect(m.sesion.vista.guardado).not.toBe("guardando"));
    await pasa(ESPERA_DEL_BORRADOR);
    vi.useRealTimers();
    await vi.waitFor(() => expect(m.falso.borradores.size).toBe(1));
    if (como.startsWith("deshacer")) {
      m.lienzo.escena = antes;
      m.dar();
    } else await m.sesion.recargar();
    await vi.waitFor(() => expect(m.falso.borradores.size).toBe(0));
    expect([m.dice(), m.sesion.vista.guardado]).toEqual(["Hola", "guardado"]);
  });

  it("si es igual que el fichero, no se ofrece", async () => {
    const m = montar();
    m.falso.poner("a", ORIGINAL);
    m.falso.ponerBorrador("a", ORIGINAL, "r0");
    await m.abrir();
    expect(m.sesion.vista.borrador).toBeNull();
  });
});

describe("guardar una copia", () => {
  it("desde ahí se escribe en la copia, y el original queda igual", async () => {
    const m = await abierto();
    m.escribir("En la copia");
    expect(await m.sesion.guardarComo()).toBe(true);
    const { ref } = m.falso.pidio("documento.guardarComo")[0].datos, copia = [...m.falso.ficheros.keys()].find((k) => k !== "a") as string;
    expect(ref).toBeUndefined();
    m.escribir("Otra vez");
    await m.sesion.guardarYa();
    expect([m.dice("a"), m.dice(copia)]).toEqual(["Hola", "Otra vez"]);
    // Nada con la ref de antes, que ya no vale.
    await vi.waitFor(() => expect(m.falso.pidio("documento.sucio").at(-1).datos).toEqual({ ref: copia, sucio: false }));
    expect(m.falso.fallos).toEqual([]);
  });

  it("si ese sitio no vale, lo dice y lo abierto sigue igual", async () => {
    const m = await abierto();
    m.falso.enOtroMarco = true;
    m.escribir("Mío");
    expect(await m.sesion.guardarComo()).toBe(false);
    expect(m.sesion.vista).toMatchObject({ copiaFallida: true, guardado: "sin_guardar" });
    expect(await m.sesion.guardarYa()).toBe(true);
    expect(m.dice()).toBe("Mío");
  });

  it("cancelar no cambia nada", async () => {
    const m = await abierto();
    m.falso.nombreDeLaCopia = null;
    m.escribir("Mío");
    expect(await m.sesion.guardarComo()).toBe(false);
    expect(await m.sesion.guardarYa()).toBe(true);
    expect(m.dice()).toBe("Mío");
  });

  it("de uno de solo lectura sale igual byte a byte, y ya se puede editar", async () => {
    const m = montar();
    m.falso.poner("a", ORIGINAL);
    m.falso.soloLectura = "fichero";
    await m.abrir();
    expect(await m.sesion.guardarComo()).toBe(true);
    const copia = [...m.falso.ficheros.keys()].find((k) => k !== "a") as string;
    expect(m.falso.texto(copia)).toBe(ORIGINAL);
    expect(m.sesion.vista.soloLectura).toBeNull();
  });
});

describe("cerrar y núcleos a medias", () => {
  it("cerrar guarda antes", async () => {
    const m = await abierto();
    m.escribir("Al cerrar");
    await m.falso.cerrar();
    expect(m.dice()).toBe("Al cerrar");
  });

  it("si el núcleo no contesta, cerrar lo dice antes de los 10 segundos", async () => {
    const m = await abierto();
    m.escribir("Mío");
    m.falso.retardo = 60000;
    vi.useFakeTimers();
    const fin = m.sesion.cerrar().then(() => "bien", (e) => e.codigo);
    await pasa(LIMITE_AL_CERRAR);
    expect(await fin).toBe("sin_guardar");
  });

  it("con el núcleo de hoy, sin borradores ni copias, edita y guarda", async () => {
    const m = await abierto({ faltan: ["documento.borrador", "documento.guardarComo"] });
    m.falso.falloAlGuardar = "fallo";
    vi.useFakeTimers();
    m.escribir("Mío");
    await pasa(ESPERA_DEL_GUARDADO);
    await vi.waitFor(() => expect(m.sesion.vista.guardado).toBe("error"));
    await pasa(ESPERA_DEL_BORRADOR);
    vi.useRealTimers();
    await vi.waitFor(() => expect(m.falso.pidio("documento.borrador")).toHaveLength(1));
    expect(await m.sesion.guardarComo()).toBe(false);
    expect(m.sesion.vista.sinCopias).toBe(true);
    m.falso.falloAlGuardar = null;
    expect(await m.sesion.guardarYa()).toBe(true);
    expect(m.dice()).toBe("Mío");
  });
});
