/**
 * Un núcleo de mentira, al otro lado del puerto: ficheros en memoria con su
 * revisión, y rechaza lo que el plugin no declara. En JS sin nada, para que
 * valga igual en vitest y en la página de pruebas del navegador.
 */
export function crearNucleoFalso(puerto, { manifiesto, capacidades = ["documento", "medios"], tema = "claro", idioma = "es", faltan = [] } = {}) {
  const ficheros = new Map();
  const borradores = new Map();
  /** Todo lo que ha pedido el plugin, en orden. */
  const pedidos = [];
  const fallos = [];
  const pendientes = new Map();
  /** Las que dejaron de valer al guardar en otro sitio. */
  const caducadas = new Set();
  /** Las fotos dadas al documento, por su `ref`. */
  const dadas = new Map();
  const destinos = new Map();
  const carpetas = new Map();
  let abierta;
  let cola = Promise.resolve();
  let siguiente = 1;
  const falso = {
    ficheros,
    borradores,
    pedidos,
    /** Lo que se ha contestado con error: [método, código]. */
    fallos,
    /** Lo que este núcleo aún no tiene: contesta `no_existe`, como el de verdad. */
    faltan: new Set(faltan),
    /** Pon un código aquí y `documento.guardar` falla con él. */
    falloAlGuardar: null,
    /** «fichero» o «permiso»: `documento.leer` lo da como de solo lectura. */
    soloLectura: null,
    /** El núcleo de hoy no da la revisión en el conflicto. */
    conflictoSinRevision: false,
    /** `documento.guardarComo`: el nombre que elige la persona, o `null` si cancela. */
    nombreDeLaCopia: "Copia.excalidraw",
    /** El sitio elegido está abierto en otro marco. */
    enOtroMarco: false,
    /** Las fotos del equipo, por su dirección: `{ bytes, tipo, contenido, media, cambiado, enOtraCarpeta }`. Una `enOtraCarpeta` no aparece hasta que se elige una. */
    fotos: new Map(),
    /** `medios.elegir`: la dirección de la que elige la persona, o `null` si cancela. */
    fotoElegida: null,
    /** Pon un código aquí y `medios.anadir` falla con él. */
    falloAlAnadir: null,
    /** Lo exportado, por su nombre. */
    exportados: new Map(),
    cancelaAlExportar: false,
    /** Pon un texto aquí y `medios.carpeta` falla con él. */
    falloDeCarpeta: null,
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
    abrir: (ref, nombre = "diseño.excalidraw") => ((abierta = ref), falso.pedir("alAbrir", { ref, nombre })),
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
    if (!(bytes instanceof ArrayBuffer)) throw error("entrada");
    return new Uint8Array(bytes);
  };

  const vale = (ref) => {
    if (caducadas.has(ref) || !ficheros.has(ref)) throw error("no_existe");
  };

  const dar = (direccion) => {
    const f = falso.fotos.get(direccion);
    const ref = `foto-${++revisiones}`;
    dadas.set(ref, f);
    const { contenido, media, cambiado } = f;
    return { ref, nombre: direccion.split("/").pop(), tipo: "imagen", tamano: f.bytes.byteLength, direccion, contenido, ...(media ? { media } : {}), ...(cambiado ? { cambiado } : {}) };
  };
  const nombreDe = (direccion) => direccion?.split("/").pop();
  const donde = ({ contenido, media, direccion }) => {
    const hay = [...falso.fotos].filter(([, f]) => !f.enOtraCarpeta);
    const esta = (vale) => hay.find(([d, f]) => vale(f, d))?.[0];
    return (contenido && esta((f) => f.contenido === contenido || f.antes === contenido)) || (media && esta((f) => f.media === media)) || (direccion && esta((f, d) => d === direccion || (f.senalada && nombreDe(d) === nombreDe(direccion))));
  };
  const destinoDe = (destino) => destinos.get(destino) ?? (() => { throw error("sin_permiso"); })();

  const metodos = {
    "medios.elegir": ({ tipo }) => {
      if (tipo !== "imagen") throw error("entrada");
      if (falso.fotoElegida === null) throw error("cancelado");
      // Con una señalada, se mira también en su carpeta.
      for (const f of falso.fotos.values()) if (f.enOtraCarpeta) Object.assign(f, { enOtraCarpeta: false, senalada: true });
      return [dar(falso.fotoElegida)];
    },
    "medios.resolver": ({ medios }) => medios.map((m) => { const d = donde(m); return d ? dar(d) : null; }),
    "medios.leer": ({ ref }) => {
      const f = dadas.get(ref);
      if (!f) throw error("sin_permiso");
      if (f.sinConexion) throw error("sin_respuesta");
      return { bytes: f.bytes.slice(0), tipo: f.tipo };
    },
    "medios.anadir": ({ bytes, nombre }) => {
      if (falso.falloAlAnadir) throw error(falso.falloAlAnadir);
      if (!/\.(jpe?g|jpe|jfif|png|gif|webp|bmp|avif|svg|ico|heic|heif|tiff?)$/i.test(nombre) || !bytes.byteLength) throw error("entrada");
      const direccion = `Fotos/${nombre}`;
      falso.fotos.set(direccion, { bytes: hayBytes(bytes).buffer, tipo: /\.svg$/.test(nombre) ? "image/svg+xml" : /\.(hei[cf]|tiff?)$/i.test(nombre) ? "image/webp" : "image/png", contenido: `c-${nombre}` });
      return dar(direccion);
    },
    "medios.carpeta": ({ nombre }) => {
      if (typeof nombre !== "string") throw error("entrada");
      if (falso.cancelaAlExportar) throw error("cancelado");
      if (falso.falloDeCarpeta) throw error("fallo", falso.falloDeCarpeta);
      const carpeta = `carpeta-${++revisiones}`;
      carpetas.set(carpeta, { nombre, dentro: new Set() });
      return { carpeta, nombre };
    },
    "medios.guardar": ({ nombre, tamano, carpeta }) => {
      if (!/.\.(mp4|webm|mov|gif|mp3|wav|m4a|png|jpe?g|webp|svg|pdf|pptx|potx)$/i.test(nombre)) throw error("entrada");
      if (carpeta !== undefined) {
        // Ahí no pregunta, y no pisa: la segunda lleva «(2)».
        const c = carpetas.get(carpeta);
        if (!c) throw error("sin_permiso");
        const [base, extension] = [nombre.replace(/\.[^.]*$/, ""), nombre.split(".").pop()];
        for (let i = 2; c.dentro.has(nombre); i++) nombre = `${base} (${i}).${extension}`;
        c.dentro.add(nombre);
        nombre = `${c.nombre}/${nombre}`;
      } else if (falso.cancelaAlExportar) throw error("cancelado");
      const destino = `destino-${++revisiones}`;
      destinos.set(destino, { nombre, tamano, trozos: [], escrito: 0 });
      return { destino };
    },
    "medios.trozo": ({ destino, desde, bytes }) => {
      const d = destinoDe(destino);
      if (desde !== d.escrito) throw error("entrada");
      d.trozos.push(hayBytes(bytes));
      d.escrito += bytes.byteLength;
      return {};
    },
    "medios.acabar": ({ destino }) => {
      const d = destinoDe(destino);
      destinos.delete(destino);
      if (d.escrito !== d.tamano) throw error("entrada");
      falso.exportados.set(d.nombre, new Blob(d.trozos));
      return { nombre: d.nombre };
    },
    "medios.descartar": ({ destino }) => (destinoDe(destino), destinos.delete(destino), {}),
    "nucleo.saludar": ({ contrato }) => {
      if (contrato !== 1) throw error("contrato");
      return { capacidades, tema, idioma };
    },
    "documento.leer": ({ ref }) => {
      vale(ref);
      const f = ficheros.get(ref);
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
      vale(ref);
      const nuevos = hayBytes(bytes);
      if (ficheros.get(ref)?.revision !== revision) throw Object.assign(error("conflicto"), falso.conflictoSinRevision ? {} : { revision: ficheros.get(ref)?.revision });
      borradores.delete(ref);
      falso.poner(ref, nuevos, nuevaRevision());
      return { revision: falso.revision(ref) };
    },
    "documento.borrador": ({ ref, bytes, revision }) => {
      vale(ref);
      if (bytes === null) return borradores.delete(ref), {};
      borradores.set(ref, { bytes: hayBytes(bytes), revision });
      return {};
    },
    "documento.guardarComo": ({ bytes, nombre }) => {
      if (typeof nombre !== "string") throw error("entrada");
      if (falso.nombreDeLaCopia === null) throw error("cancelado");
      if (falso.enOtroMarco) throw error("fallo");
      borradores.delete(abierta);
      caducadas.add(abierta);
      const ref = `copia-${++revisiones}`;
      falso.poner(ref, hayBytes(bytes), nuevaRevision());
      abierta = ref;
      return { ref, revision: falso.revision(ref), nombre: falso.nombreDeLaCopia };
    },
    "documento.sucio": ({ ref }) => (vale(ref), {}),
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
    // Lo de `documento.*`, de uno en uno y en el orden en que llega.
    const turno = cola;
    let acabar = () => {};
    if (data.metodo.startsWith("documento.")) cola = new Promise((r) => (acabar = r));
    await turno;
    if (falso.retardo) await new Promise((r) => setTimeout(r, falso.retardo));
    try {
      const grupo = data.metodo.split(".")[0];
      const declarados = [...(manifiesto?.necesita ?? ["documento", "medios"]), ...(manifiesto?.aprovecha ?? [])];
      if (grupo !== "nucleo" && !(declarados.includes(grupo) && capacidades.includes(grupo))) throw error("sin_permiso", data.metodo);
      if (!metodos[data.metodo] || falso.faltan.has(data.metodo)) throw error("no_existe", data.metodo);
      const datos = metodos[data.metodo](data.datos);
      puerto.postMessage({ id: data.id, ok: true, datos }, datos.bytes ? [datos.bytes] : []);
    } catch (e) {
      puerto.postMessage({ id: data.id, ok: false, error: { codigo: e.codigo ?? "fallo", mensaje: e.message, revision: e.revision } });
      fallos.push([data.metodo, e.codigo]);
    } finally {
      acabar();
    }
  });
  puerto.start();
  return falso;
}
