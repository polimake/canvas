import { afterEach, describe, expect, it, vi } from "vitest";
import type { Dibujado } from "../conservar";
import type { Pintada, Sitio } from "../fotos";
import { crearNucleo } from "../nucleo";
import { ESPERA_AL_FALLAR, ESPERA_DEL_BORRADOR, ESPERA_DEL_GUARDADO, LIMITE_AL_CERRAR, Sesion } from "../sesion";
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
  /** Dónde va cada foto que se ha preparado, por su tipo. */
  const sitios: Record<string, Sitio> = {};
  const sesion = new Sesion(nucleo, async ({ bytes, tipo }, sitio) => {
    if (tipo === "roto") throw new Error("No es una imagen");
    sitios[tipo] = sitio;
    return { dataURL: `blob:${tipo}`, mimeType: tipo, original: new Blob([bytes], { type: tipo }) };
  });
  nucleo.atender("alAbrir", (d: { ref: unknown; nombre: string }) => sesion.abrir(d));
  nucleo.atender("alCerrar", () => sesion.cerrar());
  nucleo.escuchar("alCambiarFuera", (d: { ref: unknown; revision: unknown }) => void sesion.cambioFuera(d));
  const lienzo = { escena: null as Dibujado | null, recargas: 0, montajes: 0, falla: false, pintadas: [] as Pintada[], pendiente: null as null | (() => void) };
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
    lienzo.pintadas = [];
    sesion.ponerLienzo(clave, {
      soltar: () => (lienzo.pendiente?.(), (lienzo.pendiente = null)),
      recargar: () => {
        if (lienzo.falla) throw new Error("No se puede pintar");
        lienzo.recargas++;
        cargar();
      },
      pintar: (fotos) => void lienzo.pintadas.push(...fotos),
      insertar: async (fotos) => {
        lienzo.escena = {
          ...lienzo.escena!,
          elements: [...lienzo.escena!.elements, ...fotos.map((f) => ({ id: `e-${f.id}`, type: "image", fileId: f.id, version: 1 }))],
          files: { ...lienzo.escena!.files, ...Object.fromEntries(fotos.map((f) => [f.id, { ...f }])) },
        };
        dar();
      },
      ensenar: (faltan) => faltan[0],
    });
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
  const files = (ref = "a") => JSON.parse(falso.texto(ref)).files;
  const foto = (direccion: string, mas: object = {}) => void falso.fotos.set(direccion, { bytes: new Uint8Array(3).buffer, tipo: `image/${direccion}`, contenido: `c-${direccion}`, ...mas });
  const listas = () => vi.waitFor(() => expect(sesion.vista.cargandoFotos).toBe(false));
  return { falso, sesion, lienzo, sitios, escribir, abrir, dice, guardados, sucios, dar, files, foto, listas };
}
const DISCO = "Diseño_imagenes/foto.png";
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
  it("mientras exporta no se cierra, y al acabar sí", async () => {
    const m = await abierto();
    m.sesion.exportando = true;
    await expect(m.falso.cerrar()).rejects.toMatchObject({ codigo: "exportando" });
    m.sesion.exportando = false;
    await m.falso.cerrar();
  });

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
    // Dice por qué: si es por lo que pesa, una copia tampoco se podría guardar.
    m.falso.soloLectura = "tamano";
    await m.abrir();
    expect(m.sesion.vista.soloLectura).toBe("tamano");
  });

  it("si falla, lo vuelve a intentar solo, sin que el aviso parpadee", async () => {
    const m = await abierto();
    m.falso.falloAlGuardar = "no_existe";
    m.escribir("Mío");
    expect(await m.sesion.guardarYa()).toBe(false);
    m.falso.falloAlGuardar = null;
    const vistos: string[] = [];
    m.sesion.suscribir(() => void vistos.push(m.sesion.vista.guardado));
    await vi.waitFor(() => expect(m.dice()).toBe("Mío"), ESPERA_AL_FALLAR + 2000);
    await vi.waitFor(() => expect(m.sesion.vista.guardado).toBe("guardado"));
    expect(vistos).not.toContain("guardando");
  }, ESPERA_AL_FALLAR + 5000);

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

  it("si el lienzo no puede recargar lo de fuera, se monta otro", async () => {
    const m = await abierto();
    m.lienzo.falla = true;
    m.falso.cambiarFuera("a", con("Fuera"));
    await vi.waitFor(() => expect(m.lienzo.montajes).toBe(2));
    await vi.waitFor(() => expect(m.sesion.vista.asentada).toBe(true));
    expect([m.dice(), m.guardados()]).toEqual(["Fuera", 0]);
  });

  it("si el lienzo se cae lo dice, no escribe, y al arreglarse el fichero se abre", async () => {
    const m = await abierto();
    m.sesion.noSePinta(m.sesion.vista.clave - 1);
    expect(m.sesion.vista.errorAlAbrir).toBe(null);
    m.sesion.noSePinta(m.sesion.vista.clave);
    expect(m.sesion.vista.errorAlAbrir).toBe("pintar");
    m.falso.cambiarFuera("a", con("Arreglado"));
    await vi.waitFor(() => expect(m.lienzo.montajes).toBe(2));
    await vi.waitFor(() => expect(m.sesion.vista.asentada).toBe(true));
    expect(m.sesion.vista.errorAlAbrir).toBe(null);
    await m.falso.cerrar();
    expect([m.dice(), m.guardados(), m.lienzo.recargas]).toEqual(["Arreglado", 0, 0]);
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
    await vi.waitFor(() => expect(m.sesion.vista).toMatchObject({ guardado: "conflicto", otraRota: true }));
    // Sin haber tocado nada, lo bueno ya solo está en pantalla: no se cierra sin preguntar.
    await expect(m.falso.cerrar()).rejects.toMatchObject({ codigo: "conflicto" });
    expect(new TextDecoder().decode(m.falso.borradores.get("a").bytes)).toContain('"Hola"');
    expect(m.falso.texto("a")).toBe("roto");
    await m.sesion.quedarseConLoSuyo();
    expect([m.dice(), m.sesion.vista.guardado]).toEqual(["Hola", "guardado"]);
  });

  it.each([["otra versión buena", "Fuera"], ["la de antes", "Hola"]])("si lo de fuera se arregla y no se ha tocado nada, entra (%s)", async (_, texto) => {
    const m = await abierto();
    m.falso.cambiarFuera("a", ORIGINAL.slice(0, 900));
    await vi.waitFor(() => expect(m.falso.borradores.size).toBe(1), ESPERA_DEL_BORRADOR + 1000);
    m.falso.cambiarFuera("a", con(texto));
    await vi.waitFor(() => expect(m.sesion.vista).toMatchObject({ guardado: "guardado", asentada: true }));
    await vi.waitFor(() => expect(m.falso.borradores.size).toBe(0));
    expect(m.lienzo.escena!.elements.find((e) => e.id === "t1")!.text).toBe(texto);
    expect(m.guardados()).toBe(0);
  }, 10_000);

  it.each([["otra versión buena", "Fuera"], ["la de antes", "Hola"]])("si se arregla con un trazo aún sin entregar, no se pierde (%s)", async (_, texto) => {
    const m = await abierto();
    m.falso.cambiarFuera("a", "roto");
    await vi.waitFor(() => expect(m.sesion.vista.otraRota).toBe(true));
    m.lienzo.pendiente = () => m.escribir("Mío");
    m.falso.cambiarFuera("a", con(texto));
    await vi.waitFor(() => expect(m.sesion.vista).toMatchObject({ guardado: "conflicto", otraRota: false }));
    expect(m.lienzo.recargas).toBe(0);
    await m.sesion.quedarseConLoSuyo();
    expect([m.dice(), m.sesion.vista.guardado]).toEqual(["Mío", "guardado"]);
  });

  it("si solo se puede ver y lo de fuera ya no es un diseño, tampoco se cierra sin preguntar", async () => {
    const m = await abierto({}, { pierde: "e1" });
    expect(m.sesion.vista.soloLectura).toBe("no_se_conserva");
    m.falso.cambiarFuera("a", "roto");
    await vi.waitFor(() => expect(m.sesion.vista.otraRota).toBe(true));
    await expect(m.falso.cerrar()).rejects.toMatchObject({ codigo: "conflicto" });
    // La copia lleva también lo que aquí no se ve.
    expect(await m.sesion.guardarComo()).toBe(true);
    expect(JSON.parse(m.falso.texto([...m.falso.ficheros.keys()].find((k) => k !== "a") as string)).elements).toEqual(JSON.parse(ORIGINAL).elements);
  });

  it.each(["recargar", "guardarComo"] as const)("con una copia a medias no se carga la otra versión (primero, %s)", async (primero) => {
    const m = await abierto();
    m.falso.cambiarFuera("a", con("Fuera"), { avisar: false });
    m.escribir("Mío");
    await m.sesion.guardarYa();
    m.falso.nombreDeLaCopia = null as never;
    m.falso.retardo = 20;
    await Promise.all([m.sesion[primero](), m.sesion[primero === "recargar" ? "guardarComo" : "recargar"]()]);
    // Se ha cancelado: lo mío solo está en pantalla.
    expect([m.sesion.vista.guardado, m.sesion.vista.clave, m.lienzo.recargas]).toEqual(["conflicto", 1, 0]);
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
    expect(b.revision).toBe(m.falso.revision("a"));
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
    m.falso.ponerBorrador("a", con("Del borrador"));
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

  it("en uno de solo lectura, recuperarlo no lo borra, y se puede guardar en una copia", async () => {
    const m = montar();
    m.falso.poner("a", ORIGINAL);
    m.falso.soloLectura = "fichero";
    m.falso.ponerBorrador("a", con("Del borrador"));
    await m.abrir();
    m.sesion.recuperarBorrador();
    await vi.waitFor(() => expect(m.sesion.vista.asentada).toBe(true));
    await expect(m.falso.cerrar()).rejects.toMatchObject({ codigo: "sin_guardar" });
    expect([m.falso.borradores.size, m.guardados()]).toEqual([1, 0]);
    expect(await m.sesion.guardarComo()).toBe(true);
    const copia = [...m.falso.ficheros.keys()].find((k) => k !== "a") as string;
    expect([m.dice(copia), m.dice()]).toEqual(["Del borrador", "Hola"]);
  });

  it("uno que no se puede leer no se borra", async () => {
    const m = montar();
    m.falso.poner("a", ORIGINAL);
    m.falso.ponerBorrador("a", "roto");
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

  it("lo que no se pudo guardar y se deshace no vuelve la próxima vez", async () => {
    const m = await abierto();
    const antes = m.lienzo.escena;
    m.falso.falloAlGuardar = "disco_lleno";
    m.escribir("Mío");
    expect(await m.sesion.guardarYa()).toBe(false);
    expect(m.falso.borradores.size).toBe(1);
    m.lienzo.escena = antes;
    m.dar();
    await m.falso.cerrar();
    expect(m.falso.borradores.size).toBe(0);
  });

  it("si es igual que el fichero, no se ofrece", async () => {
    const m = montar();
    m.falso.poner("a", ORIGINAL);
    m.falso.ponerBorrador("a", ORIGINAL, "r0");
    await m.abrir();
    expect(m.sesion.vista.borrador).toBeNull();
  });
});

describe("las fotos", () => {
  const conFoto = async (mas: object = {}) => {
    const m = montar();
    m.falso.poner("a", ORIGINAL);
    m.foto(DISCO, mas);
    await m.abrir();
    await m.listas();
    return m;
  };

  it("se piden de una vez, se pintan, y abrir no ensucia el diseño", async () => {
    const m = await conFoto();
    expect(m.falso.pidio("medios.resolver").map((p: any) => p.datos.medios)).toEqual([[{ direccion: "https://ejemplo.invalid/foto.jpg" }, { direccion: DISCO }]]);
    expect(m.lienzo.pintadas.map((f) => f.id)).toEqual(["f-disco"]);
    expect(m.sesion.vista.fotosQueFaltan).toEqual(["f-web"]);
    expect(m.sitios[`image/${DISCO}`]).toEqual({ recorte: { ancho: 400, alto: 300 } });
    await m.falso.cerrar();
    expect([m.guardados(), m.sucios(), m.falso.texto("a")]).toEqual([0, [], ORIGINAL]);
  });

  it("al guardar otra cosa se apunta cuál es, y se queda con su dirección", async () => {
    const m = await conFoto({ media: "m1" });
    m.escribir("Uno");
    await m.sesion.guardarYa();
    expect(m.files()).toEqual({ ...variado().files, "f-disco": { ...variado().files["f-disco"], contenido: `c-${DISCO}`, media: "m1" } });
    expect(m.falso.texto("a")).not.toContain("blob:");
  });

  it("una que no se puede leer, o que no es una imagen, es un hueco", async () => {
    for (const mas of [{ sinConexion: true }, { tipo: "roto" }]) {
      const m = await conFoto(mas);
      expect(m.sesion.vista.fotosQueFaltan).toEqual(["f-web", "f-disco"]);
      expect(m.lienzo.pintadas).toEqual([]);
    }
  });

  it("con un núcleo que aún no sabe de fotos, se abre igual", async () => {
    const m = montar({ faltan: ["medios.resolver"] });
    m.falso.poner("a", ORIGINAL);
    await m.abrir();
    await m.listas();
    expect(m.sesion.vista.fotosQueFaltan).toHaveLength(2);
    m.escribir("Uno");
    await m.sesion.guardarYa();
    expect(m.files()).toEqual(variado().files);
  });

  it("si se borra el hueco, deja de decir que falta", async () => {
    const m = await conFoto();
    m.lienzo.escena = { ...m.lienzo.escena!, elements: m.lienzo.escena!.elements.filter((e) => e.fileId !== "f-web") };
    m.dar();
    expect(m.sesion.vista.fotosQueFaltan).toEqual([]);
  });

  it("«Buscar foto…» pone la señalada en su hueco, y se guarda", async () => {
    const m = await conFoto();
    m.foto("nueva.jpg");
    m.falso.fotoElegida = "nueva.jpg";
    await m.sesion.buscarFoto();
    expect(m.sesion.vista.fotosQueFaltan).toEqual([]);
    expect(m.sitios["image/nueva.jpg"]).toEqual({ forma: { ancho: 200, alto: 150 } });
    await m.sesion.guardarYa();
    expect(m.files()["f-web"]).toMatchObject({ id: "f-web", dataURL: "nueva.jpg", contenido: "c-nueva.jpg" });
    expect(m.guardados()).toBe(1);
  });

  it("al señalar una aparecen las demás de esa carpeta, cada una en su sitio", async () => {
    const m = await abierto();
    await m.listas();
    m.foto("Otra/foto.png", { enOtraCarpeta: true });
    m.foto("Otra/foto.jpg", { enOtraCarpeta: true });
    // Se señala la segunda, aunque el hueco que se enseña es el primero.
    m.falso.fotoElegida = "Otra/foto.png";
    await m.sesion.buscarFoto();
    await m.sesion.guardarYa();
    expect(m.sesion.vista.fotosQueFaltan).toEqual([]);
    expect(m.files()["f-web"]).toMatchObject({ dataURL: "https://ejemplo.invalid/foto.jpg", contenido: "c-Otra/foto.jpg" });
    expect(m.files()["f-disco"]).toMatchObject({ dataURL: DISCO, contenido: "c-Otra/foto.png" });
  });

  it("cancelar no dice nada ni ensucia", async () => {
    const m = await conFoto();
    await m.sesion.buscarFoto();
    await m.sesion.elegirFoto();
    expect([m.sesion.vista.fotoFallida, m.sesion.vista.guardado, m.guardados()]).toEqual([null, "guardado", 0]);
  });

  it("una elegida o soltada se guarda por su dirección, sin sus bytes", async () => {
    const m = await conFoto();
    m.foto("Playa.jpg", { media: "m2" });
    m.falso.fotoElegida = "Playa.jpg";
    await m.sesion.elegirFoto();
    await m.sesion.anadirFotos([new File(["x"], "Suelta.png")]);
    await m.sesion.guardarYa();
    const nuevas = Object.entries<any>(m.files()).filter(([id]) => !(id in variado().files));
    expect(nuevas.map(([id, f]) => ({ ...f, created: typeof f.created, id: f.id === id }))).toEqual([
      { id: true, mimeType: "image/Playa.jpg", dataURL: "Playa.jpg", created: "number", contenido: "c-Playa.jpg", media: "m2" },
      { id: true, mimeType: "image/png", dataURL: "Fotos/Suelta.png", created: "number", contenido: "c-Suelta.png" },
    ]);
  });

  it("HEIC y TIFF entran con su fichero; lo que no se puede usar lo dice, y las demás entran", async () => {
    const m = await conFoto();
    await m.sesion.anadirFotos([new File(["x"], "IMG_1.HEIC"), new File(["x"], "a.tif"), new File(["x"], "Pegada", { type: "image/tiff" })]);
    expect(m.sesion.vista.fotoFallida).toBe(null);
    await m.sesion.anadirFotos([new File(["x"], "a.psd", { type: "image/vnd.adobe.photoshop" }), new File(["x"], "sin extensión", { type: "image/jpeg" })]);
    expect(m.falso.pidio("medios.anadir").map((p: any) => p.datos.nombre)).toEqual(["IMG_1.HEIC", "a.tif", "Pegada.tiff", "sin extensión.jpg"]);
    expect([m.sesion.vista.fotoFallida, m.lienzo.escena!.elements.at(-1)!.type]).toEqual(["entrada", "image"]);
    await m.sesion.guardarYa();
    expect(Object.values<any>(m.files()).map((f) => f.dataURL)).toContain("Fotos/IMG_1.HEIC");
  });

  it("una editada en otro equipo se adapta a su sitio, y se apunta la de ahora", async () => {
    const m = montar();
    const d = variado();
    d.files["f-disco"].contenido = "c-antes";
    d.elements.filter((e: any) => e.fileId === "f-disco").forEach((e: any) => (e.crop = null));
    m.falso.poner("a", comoFichero(d));
    m.foto(DISCO);
    await m.abrir();
    await m.listas();
    expect(m.sitios[`image/${DISCO}`].forma).toBeDefined();
    m.escribir("Uno");
    await m.sesion.guardarYa();
    expect(m.files()["f-disco"]).toMatchObject({ dataURL: DISCO, contenido: `c-${DISCO}` });
  });

  it("si no se puede añadir, dice por qué y no pone nada", async () => {
    const m = await conFoto();
    m.falso.falloAlAnadir = "solo_lectura";
    await m.sesion.anadirFotos([new File(["x"], "a.png")]);
    expect([m.sesion.vista.fotoFallida, m.sesion.vista.guardado]).toEqual(["solo_lectura", "guardado"]);
  });

  it("de solo lectura no se añade ni se busca nada", async () => {
    const m = montar();
    m.falso.poner("a", ORIGINAL);
    m.falso.soloLectura = "fichero";
    await m.abrir();
    await Promise.all([m.sesion.elegirFoto(), m.sesion.buscarFoto(), m.sesion.anadirFotos([new File(["x"], "a.png")])]);
    expect([m.falso.pidio("medios.elegir"), m.falso.pidio("medios.anadir")]).toEqual([[], []]);
  });

  it("lo copiado de otro diseño trae sus fotos: por lo que son, no por su dirección de allí", async () => {
    const m = await conFoto();
    m.foto("contenido:c9", { contenido: "c9" });
    m.foto("D:\\fotos\\y.png", { contenido: "c-y" });
    const elementos = ["p1", "p2", "p3", "p4"].map((fileId) => ({ id: `e-${fileId}`, type: "image", fileId, version: 1 }));
    const pegado = m.sesion.pegarFotosDe(elementos, {
      p1: { id: "p1", dataURL: "blob:de-alli", guardada: { id: "p1", mimeType: "image/png", dataURL: "Fotos/x.png", contenido: "c9" } },
      p2: { id: "p2", dataURL: "data:image/png;base64,AAAA", mimeType: "image/png" },
      p3: { id: "p3", dataURL: "blob:de-alli", guardada: { id: "p3", dataURL: DISCO } },
      p4: { id: "p4", dataURL: "blob:de-alli", guardada: { id: "p4", dataURL: "D:\\fotos\\y.png" } },
    });
    m.lienzo.escena = { ...m.lienzo.escena!, elements: [...m.lienzo.escena!.elements, ...elementos] };
    m.dar();
    await pegado;
    await m.sesion.guardarYa();
    expect(m.files().p1).toEqual({ id: "p1", mimeType: "image/png", dataURL: "contenido:c9", contenido: "c9" });
    expect(m.files().p2).toMatchObject({ dataURL: "Fotos/Pegada.png", contenido: "c-Pegada.png" });
    // Con esa dirección aquí hay otra foto: mejor un hueco.
    expect(m.sesion.vista.fotosQueFaltan).toEqual(["f-web", "p3"]);
    expect(m.files().p4).toMatchObject({ dataURL: "D:\\fotos\\y.png", contenido: "c-y" });
    expect(m.falso.texto("a")).not.toContain("blob:");
  });

  it("un cambio de fuera no vuelve a leer las que ya están, y si una es otra monta el lienzo", async () => {
    const m = await conFoto();
    m.falso.cambiarFuera("a", con("Fuera"));
    await vi.waitFor(() => expect(m.lienzo.recargas).toBe(1));
    await vi.waitFor(() => expect(m.sesion.vista.asentada).toBe(true));
    await m.listas();
    expect([m.falso.pidio("medios.leer").length, m.lienzo.montajes]).toEqual([1, 1]);
    m.foto("Otra.png");
    m.falso.cambiarFuera("a", con("Fuera").replace(DISCO, "Otra.png"));
    await vi.waitFor(() => expect(m.lienzo.montajes).toBe(2));
    await vi.waitFor(() => expect(m.lienzo.pintadas.map((f) => f.dataURL)).toEqual(["blob:image/Otra.png"]));
  });

  it("una copia sin cambios dice cuáles son sus fotos: en otra carpeta su dirección no vale", async () => {
    const m = await conFoto();
    await m.sesion.guardarComo();
    const copia = [...m.falso.ficheros.keys()].find((k: string) => k !== "a")!;
    const esperado = variado();
    esperado.files["f-disco"].contenido = `c-${DISCO}`;
    expect(JSON.parse(m.falso.texto(copia))).toEqual(esperado);
    expect(m.falso.texto("a")).toBe(ORIGINAL);
  });

  it("exportar manda los trozos en orden, y cancelar no es un fallo", async () => {
    const m = await conFoto();
    const grande = new Blob([new Uint8Array(9 * 1024 * 1024).fill(7)]);
    expect(await m.sesion.guardarExportado(grande, "a.pdf")).toBe("a.pdf");
    expect(m.falso.pidio("medios.trozo").map((p: any) => p.datos.desde / 1024 / 1024)).toEqual([0, 4, 8]);
    expect(m.falso.exportados.get("a.pdf").size).toBe(grande.size);
    m.falso.cancelaAlExportar = true;
    expect(await m.sesion.guardarExportado(grande, "b.pdf")).toBe(null);
    m.falso.cancelaAlExportar = false;
    m.falso.faltan.add("medios.acabar");
    await expect(m.sesion.guardarExportado(grande, "c.pdf")).rejects.toMatchObject({ codigo: "no_existe" });
    await vi.waitFor(() => expect(m.falso.pidio("medios.descartar")).toHaveLength(1));
  });

  it("varios van a una carpeta con una sola pregunta, sin pisarse", async () => {
    const m = await conFoto();
    const { nombre, guardar } = (await m.sesion.elegirCarpeta("Cartel"))!;
    expect(nombre).toBe("Cartel");
    const uno = new Blob(["uno"]);
    expect([await guardar(uno, "Portada.png"), await guardar(uno, "Portada.png")]).not.toContain(null);
    expect([...m.falso.exportados.keys()]).toEqual(["Cartel/Portada.png", "Cartel/Portada (2).png"]);
    expect(m.falso.pidio("medios.carpeta")).toHaveLength(1);
  });

  it("la carpeta: cancelar no es un fallo, lo demás sí, y un núcleo de antes no la tiene", async () => {
    const m = await conFoto();
    m.falso.cancelaAlExportar = true;
    expect(await m.sesion.elegirCarpeta("Cartel")).toBe(null);
    m.falso.cancelaAlExportar = false;
    m.falso.falloDeCarpeta = "Ya hay un «Cartel»: elige otro nombre";
    await expect(m.sesion.elegirCarpeta("Cartel")).rejects.toMatchObject({ codigo: "fallo", message: "Ya hay un «Cartel»: elige otro nombre" });
    m.falso.faltan.add("medios.carpeta");
    expect(await m.sesion.elegirCarpeta("Cartel")).toBe(undefined);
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

  it("si el nombre no se admite, dice por qué", async () => {
    const m = await abierto();
    m.falso.noVale = "Ese nombre no vale.";
    expect(await m.sesion.guardarComo()).toBe(false);
    expect(m.sesion.vista).toMatchObject({ copiaFallida: "Ese nombre no vale.", guardado: "guardado" });
  });

  it("lo dibujado con el diálogo abierto queda en un borrador, y luego en la copia", async () => {
    const m = await abierto();
    let elegir = () => {};
    m.falso.dialogo = new Promise<void>((r) => (elegir = r));
    const copia = m.sesion.guardarComo();
    await vi.waitFor(() => expect(m.falso.pidio("documento.guardarComo")).toHaveLength(1));
    m.escribir("Mientras");
    expect(m.sesion.vista.guardado).toBe("sin_guardar");
    await vi.waitFor(() => expect(m.falso.borradores.has("a")).toBe(true), ESPERA_DEL_BORRADOR + 1000);
    elegir();
    expect(await copia).toBe(true);
    await m.falso.cerrar();
    const ref = [...m.falso.ficheros.keys()].find((k) => k !== "a") as string;
    expect([m.dice("a"), m.dice(ref)]).toEqual(["Hola", "Mientras"]);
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
