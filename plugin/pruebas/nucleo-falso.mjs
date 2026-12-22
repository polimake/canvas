/**
 * Un núcleo de mentira, al otro lado del puerto: ficheros en memoria con su
 * revisión, y rechaza lo que el plugin no declara. En JS sin nada, para que
 * valga igual en vitest y en la página de pruebas del navegador.
 */
export function crearNucleoFalso(puerto, { manifiesto, capacidades = ["documento"], tema = "claro", idioma = "es", faltan = [] } = {}) {
  const ficheros = new Map();
  const borradores = new Map();
  /** Todo lo que ha pedido el plugin, en orden. */
  const pedidos = [];
  const pendientes = new Map();
  let siguiente = 1;
  const falso = {
    ficheros,
    borradores,
    pedidos,
    /** Lo que este núcleo aún no tiene: contesta `no_existe`, como el de verdad. */
    faltan: new Set(faltan),
    /** Pon un código aquí y `documento.guardar` falla con él. */
    falloAlGuardar: null,
    /** El motivo por el que `documento.leer` lo da como de solo lectura. */
    soloLectura: null,
    /** `marco.js` de hoy quita la revisión del conflicto. */
    conflictoSinRevision: false,
    /** `documento.guardarComo`: el nombre que elige la persona, o `null` si cancela. */
    nombreDeLaCopia: "Copia.excalidraw",
    /** Lo que tarda en contestar, en ms. */
    retardo: 0,
    alCambiar: () => {},
    poner(ref, contenido, revision = "r1") {
      ficheros.set(ref, { bytes: typeof contenido === "string" ? new TextEncoder().encode(contenido) : contenido, revision });
      falso.alCambiar();
    },
    ponerBorrador: (ref, contenido, revision) => void borradores.set(ref, { bytes: new TextEncoder().encode(contenido), revision }),
    texto: (ref) => new TextDecoder("utf-8", { ignoreBOM: true }).decode(ficheros.get(ref).bytes),
    revision: (ref) => ficheros.get(ref).revision,
    pidio: (metodo) => pedidos.filter((p) => p.metodo === metodo),
    pedir(metodo, datos = {}) {
      return new Promise((cumplir, fallar) => {
        const id = siguiente++;
        pendientes.set(id, { cumplir, fallar });
        puerto.postMessage({ id, metodo, datos });
      });
    },
    abrir: (ref, nombre = "diseño.excalidraw") => falso.pedir("alAbrir", { ref, nombre }),
    cerrar: () => falso.pedir("alCerrar"),
    avisar: (aviso, datos) => puerto.postMessage({ aviso, datos }),
    /** Otro programa escribe el fichero, y se avisa al plugin. */
    cambiarFuera(ref, contenido, { avisar = true } = {}) {
      falso.poner(ref, contenido, nuevaRevision());
      if (avisar) falso.avisar("alCambiarFuera", { ref, revision: falso.revision(ref) });
    },
  };
  let revisiones = 1;
  const nuevaRevision = () => `r${++revisiones}`;
  const error = (codigo, mensaje = codigo) => Object.assign(new Error(mensaje), { codigo });
  const hayBytes = (bytes) => {
    if (!(bytes instanceof ArrayBuffer)) throw error("bytes");
    return new Uint8Array(bytes);
  };

  const metodos = {
    "nucleo.saludar": ({ contrato }) => {
      if (contrato !== 1) throw error("contrato");
      return { capacidades, tema, idioma };
    },
    "documento.leer": ({ ref }) => {
      const f = ficheros.get(ref);
      if (!f) throw error("no_existe");
      const b = borradores.get(ref);
      return {
        bytes: f.bytes.slice().buffer,
        revision: f.revision,
        ...(falso.soloLectura ? { soloLectura: falso.soloLectura } : {}),
        ...(b ? { borrador: { bytes: b.bytes.slice().buffer, revision: b.revision } } : {}),
      };
    },
    "documento.guardar": ({ ref, bytes, revision }) => {
      if (falso.falloAlGuardar) throw error(falso.falloAlGuardar);
      const nuevos = hayBytes(bytes);
      if (ficheros.get(ref)?.revision !== revision) throw Object.assign(error("conflicto"), falso.conflictoSinRevision ? {} : { revision: ficheros.get(ref)?.revision });
      borradores.delete(ref);
      falso.poner(ref, nuevos, nuevaRevision());
      return { revision: falso.revision(ref) };
    },
    "documento.borrador": ({ ref, bytes, revision }) => {
      borradores.set(ref, { bytes: hayBytes(bytes), revision });
      return {};
    },
    "documento.guardarComo": ({ bytes, nombre }) => {
      if (typeof nombre !== "string") throw error("entrada");
      if (falso.nombreDeLaCopia === null) throw error("cancelado");
      const ref = `copia-${++revisiones}`;
      falso.poner(ref, hayBytes(bytes), nuevaRevision());
      return { ref, revision: falso.revision(ref), nombre: falso.nombreDeLaCopia };
    },
    "documento.sucio": () => ({}),
  };

  puerto.addEventListener("message", async ({ data }) => {
    if (typeof data.ok === "boolean") {
      const p = pendientes.get(data.id);
      pendientes.delete(data.id);
      if (data.ok) p.cumplir(data.datos);
      else p.fallar(Object.assign(new Error(data.error.mensaje), { codigo: data.error.codigo }));
      return;
    }
    if (!data.metodo) return;
    pedidos.push(data);
    if (falso.retardo) await new Promise((r) => setTimeout(r, falso.retardo));
    try {
      const grupo = data.metodo.split(".")[0];
      const declarados = [...(manifiesto?.necesita ?? ["documento"]), ...(manifiesto?.aprovecha ?? [])];
      if (grupo !== "nucleo" && !(declarados.includes(grupo) && capacidades.includes(grupo))) throw error("sin_permiso", data.metodo);
      if (!metodos[data.metodo] || falso.faltan.has(data.metodo)) throw error("no_existe", data.metodo);
      const datos = metodos[data.metodo](data.datos);
      puerto.postMessage({ id: data.id, ok: true, datos }, datos.bytes ? [datos.bytes] : []);
    } catch (e) {
      puerto.postMessage({ id: data.id, ok: false, error: { codigo: e.codigo ?? "error", mensaje: e.message, revision: e.revision } });
    }
  });
  puerto.start();
  return falso;
}
