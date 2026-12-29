/**
 * El diseño abierto y su guardado, sin pintar nada: qué se ha leído, con qué
 * revisión, si hay cambios y qué hacer si alguien lo cambió por fuera.
 */
import { NoEsUnDiseno, aBytes, abrirDiseno, conSusFotos, estaTodo, firmaDe, fotosDe, paraGuardar, type Abierta, type Dibujado, type Objeto } from "./conservar";
import { Fotos, nombreParaAnadir, prepararFoto, type Pintada, type Preparar } from "./fotos";
import { ErrorDelNucleo, type Codigo, type Nucleo } from "./nucleo";

/** Lo que se espera desde el último cambio para guardar solo. */
export const ESPERA_DEL_GUARDADO = 1200;
/** Lo que se espera para volver a guardar solo lo que no se ha podido. */
export const ESPERA_AL_FALLAR = 10_000;
/** Cada cuánto se deja un borrador, si hay algo nuevo sin guardar. */
export const ESPERA_DEL_BORRADOR = 4000;
/** El núcleo espera 10 segundos al cerrar: se contesta antes. */
export const LIMITE_AL_CERRAR = 8500;
/** Lo exportado se manda por trozos: cada uno cruza la ventana entero. */
const TROZO = 4 * 1024 * 1024;

export type EstadoDelGuardado = "guardado" | "sin_guardar" | "guardando" | "error" | "conflicto";

export interface Vista {
  /** Cambia cada vez que hay que montar el lienzo de nuevo. */
  clave: number;
  /** `null`: aún no hay diseño. */
  abierta: Abierta | null;
  /** El lienzo ya tiene la escena entera: antes no se puede tocar ni guardar. */
  asentada: boolean;
  soloLectura: null | "fichero" | "permiso" | "tamano" | "no_se_conserva";
  guardado: EstadoDelGuardado;
  /** Por qué no se pudo guardar, si `guardado` es «error». */
  motivo: Codigo | null;
  /** En un conflicto: lo de fuera ya no es un diseño, y no se puede cargar. */
  otraRota: boolean;
  /** Quedó algo sin guardar la otra vez: sobre este mismo fichero, o sobre otro anterior. */
  borrador: null | "igual" | "otro";
  /** «pintar»: el lienzo no ha podido con lo que trae el diseño. */
  errorAlAbrir: null | "leer" | "formato" | "pintar";
  /** Este núcleo no sabe guardar copias. */
  sinCopias: boolean;
  /** No se pudo guardar la copia (el texto, si el núcleo dice por qué): lo abierto sigue como estaba. */
  copiaFallida: boolean | string;
  /** El del fichero, sin la extensión. */
  nombre: string;
  /** Hay fotos en camino. */
  cargandoFotos: boolean;
  /** Las fotos que no se pueden ver aquí, por su id. */
  fotosQueFaltan: string[];
  /** Por qué no se pudo añadir la última foto. */
  fotoFallida: null | Codigo | "de_fuera" | "no_es_foto";
}

/** Lo que la sesión necesita del lienzo montado. */
export interface Lienzo {
  /** Suelta ya lo que el lienzo tuviera a la espera: llega por `llegaEscena`. */
  soltar(): void;
  /** Cambia la escena sin mover la vista. */
  recargar(abierta: Abierta): void;
  /** Rellena los huecos de esas fotos. */
  pintar(fotos: Pintada[]): void;
  /** Pone fotos nuevas, en ese punto de la ventana o en la página que se ve. */
  insertar(fotos: Pintada[], en?: { x: number; y: number }): Promise<void>;
  /** Enseña y selecciona una foto que falta: la seleccionada, si es una de ellas, o la primera. */
  ensenar(faltan: string[]): string;
}

interface Doc {
  ref: unknown;
  nombre: string;
  revision: unknown;
  /** En conflicto, la revisión de fuera, si se sabe. */
  revisionDeFuera?: unknown;
  bytes: Uint8Array;
  abierta: Abierta;
  /** Lo último que dio el lienzo, y su firma. */
  ahora: Dibujado | null;
  /** La firma de lo que hay en el fichero. `null`: no es lo que se ve (un borrador recuperado). */
  guardada: string | null;
  /** Lo que se ve no está en el fichero: es un borrador recuperado, o lo de fuera está roto. */
  recuperado: boolean;
  fondoAlAbrir: unknown;
  sucio: boolean;
  borrador: { bytes: ArrayBuffer; revision: unknown } | null;
  /** La firma del borrador que tiene el núcleo de lo que se está editando. */
  enBorrador: string | null;
  fotos: Fotos;
}

type Leido = { bytes: ArrayBuffer; revision: unknown; soloLectura?: unknown; borrador?: { bytes: ArrayBuffer; revision: unknown } | null };

const iguales = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.every((v, i) => v === b[i]);
const codigoDe = (e: unknown): Codigo => (e instanceof ErrorDelNucleo ? e.codigo : "fallo");
/** Así contesta el núcleo (y el falso) a lo que todavía no tiene. */
const noLoTiene = (e: unknown) => codigoDe(e) === "no_existe";
const sinExtension = (nombre: string) => nombre.replace(/\.[^.]*$/, "");
/** Lo que se guardaría ahora: lo dibujado y las fotos señaladas a mano. */
const firmaDeAhora = (doc: Doc) => `${firmaDe(doc.ahora!)}|${doc.fotos.senaladas}`;

export class Sesion {
  vista: Vista = { clave: 0, abierta: null, asentada: false, soloLectura: null, guardado: "guardado", motivo: null, otraRota: false, borrador: null, errorAlAbrir: null, sinCopias: false, copiaFallida: false, nombre: "", cargandoFotos: false, fotosQueFaltan: [], fotoFallida: null };
  private doc: Doc | null = null;
  private lienzo: Lienzo | null = null;
  private oyentes = new Set<() => void>();
  private reloj: ReturnType<typeof setTimeout> | undefined;
  private relojDelBorrador: ReturnType<typeof setTimeout> | undefined;
  private sinBorradores = false;
  private guardando: Promise<boolean> | null = null;
  /** La persona está eligiendo dónde va la copia: puede tardar, y lo dibujado mientras solo está en pantalla. */
  private eligiendoSitio = false;
  private apertura = 0;
  /** Hay un diálogo de elegir foto abierto. */
  private eligiendo = false;

  constructor(
    private readonly nucleo: Nucleo,
    private readonly preparar: Preparar = prepararFoto
  ) {}

  suscribir = (oyente: () => void) => {
    this.oyentes.add(oyente);
    return () => void this.oyentes.delete(oyente);
  };

  private pintar(cambio: Partial<Vista>) {
    this.vista = { ...this.vista, ...cambio };
    for (const oyente of this.oyentes) oyente();
  }

  // ── Abrir ────────────────────────────────────────────────────────────────

  async abrir({ ref, nombre }: { ref: unknown; nombre: string }): Promise<void> {
    if (!(await this.guardarYa())) throw this.porQueNoSeGuardo();
    const apertura = ++this.apertura;
    try {
      const leido = await this.nucleo.pedir<Leido>("documento.leer", { ref });
      if (apertura !== this.apertura) throw new ErrorDelNucleo("cancelado", "Se ha abierto otro diseño");
      if (!(await this.guardarYa())) throw this.porQueNoSeGuardo();
      this.poner(ref, nombre, leido);
    } catch (e) {
      const formato = e instanceof NoEsUnDiseno;
      if (!this.doc && apertura === this.apertura) this.pintar({ errorAlAbrir: formato ? "formato" : "leer" });
      throw formato ? new ErrorDelNucleo("entrada", e.message) : e;
    }
  }

  private poner(ref: unknown, nombre: string, { bytes, revision, soloLectura, borrador }: Leido, { enSuSitio = false } = {}) {
    const copia = new Uint8Array(bytes);
    const abierta = abrirDiseno(copia);
    this.pararRelojes();
    if (this.doc) this.avisarSucio(this.doc, false);
    const pendiente = borrador && !iguales(new Uint8Array(borrador.bytes), copia) ? borrador : null;
    const antes = this.doc;
    this.doc = { ref, nombre, revision, bytes: copia, abierta, ahora: null, guardada: null, recuperado: false, fondoAlAbrir: undefined, sucio: false, borrador: pendiente, enBorrador: null, fotos: this.lasDe(abierta, antes) };
    // La marca de presentación la lee el lienzo al montarse, y una foto puesta no sabe cambiarla: se monta otra vez.
    const vale =
      enSuSitio && this.lienzo && abierta.escena && antes?.abierta.escena?.workspace === abierta.escena.workspace &&
      Object.entries(abierta.fotos).every(([id, entrada]) => antes!.fotos.esLaMisma(id, entrada));
    this.pintar({
      clave: this.vista.clave + (vale ? 0 : 1),
      abierta,
      asentada: false,
      soloLectura: soloLectura ? (soloLectura === "permiso" || soloLectura === "tamano" ? soloLectura : "fichero") : null,
      guardado: "guardado",
      otraRota: false,
      borrador: pendiente ? (pendiente.revision === revision ? "igual" : "otro") : null,
      errorAlAbrir: null,
      copiaFallida: false,
      nombre: sinExtension(nombre),
      fotoFallida: null,
      ...this.estadoDeLasFotos(),
    });
    if (!vale) return;
    try {
      this.lienzo!.recargar(abierta);
    } catch {
      // Trae algo que el lienzo no admite: al montarlo de nuevo se dice.
      this.pintar({ clave: this.vista.clave + 1 });
    }
  }

  /** El lienzo de `clave` se ha caído. */
  noSePinta(clave: number) {
    if (clave !== this.vista.clave) return;
    // Sin lienzo, lo siguiente que se abra monta uno nuevo.
    this.lienzo = null;
    this.pintar({ errorAlAbrir: "pintar" });
  }

  /** El lienzo de `clave` está montado (`null`: se ha quitado). */
  ponerLienzo(clave: number, lienzo: Lienzo | null) {
    if (clave === this.vista.clave) this.lienzo = lienzo;
  }

  /** El lienzo da su escena: la primera es la de partida; las demás, cambios. */
  llegaEscena(clave: number, escena: Dibujado) {
    const doc = this.doc;
    if (!doc || clave !== this.vista.clave) return;
    if (this.vista.asentada) {
      doc.ahora = escena;
      if (this.vista.fotosQueFaltan.length || doc.fotos.faltan.length) this.pintar(this.estadoDeLasFotos());
      return this.cambio(doc);
    }
    // A medio cargar: aún no vale para nada.
    if (escena.elements.length === 0) return;
    doc.ahora = escena;
    doc.guardada = doc.recuperado ? null : firmaDeAhora(doc);
    doc.fondoAlAbrir = escena.appState.viewBackgroundColor;
    const falta = !estaTodo(doc.abierta, escena);
    this.pintar({ asentada: true, ...(falta && !this.vista.soloLectura ? { soloLectura: "no_se_conserva" as const } : {}) });
    // Hasta ahora no: al cargar la escena, el lienzo tira las fotos que tuviera.
    this.lienzo?.pintar(doc.fotos.pintadas());
    if (doc.recuperado) this.cambio(doc);
  }

  /** Se ha elegido o dejado Presentación: el fichero lo dice, aunque no se dibuje nada. */
  cambiaLaMarca(clave: number, marcar: <T extends object>(escena: T) => T) {
    this.lienzo?.soltar();
    if (this.doc?.ahora && this.vista.asentada) this.llegaEscena(clave, marcar(this.doc.ahora));
  }

  // ── Las fotos ────────────────────────────────────────────────────────────

  private lasDe(abierta: Abierta, antes: Doc | null): Fotos {
    const fotos = new Fotos(this.nucleo, this.preparar, (nuevas) => {
      if (this.doc?.fotos !== fotos) return;
      if (nuevas.length && this.vista.asentada) this.lienzo?.pintar(nuevas);
      this.pintar(this.estadoDeLasFotos());
    });
    void fotos.abrir(abierta.fotos, abierta.escena?.elements ?? [], antes?.fotos);
    return fotos;
  }

  private estadoDeLasFotos(): Pick<Vista, "cargandoFotos" | "fotosQueFaltan"> {
    const { fotos, ahora, abierta } = this.doc!;
    const seUsan = new Set(fotosDe(ahora?.elements ?? abierta.escena?.elements ?? []));
    return { cargandoFotos: fotos.cargando > 0, fotosQueFaltan: fotos.faltan.filter((id) => seUsan.has(id)) };
  }

  /** ¿Es una foto de este diseño? */
  tieneFoto = (id: string): boolean => Boolean(this.doc?.abierta.escena?.files[id] || this.doc?.fotos.conoce(id));

  /** El diseño, si ahora se puede tocar. */
  private seToca = () => (this.vista.asentada && !this.vista.soloLectura && !this.vista.borrador ? this.doc : null);

  /** La herramienta de imagen: la persona elige una y se pone en la página. */
  elegirFoto = (): Promise<void> => this.conElDialogo(async (doc) => {
    const foto = await doc.fotos.elegir();
    if (this.doc === doc) await this.lienzo?.insertar([foto]);
  });

  /** «Buscar foto…»: señala la que falta, y con ella las demás que haya en esa carpeta. */
  buscarFoto = (): Promise<void> => this.conElDialogo(async (doc) => {
    const { fotosQueFaltan } = this.vista;
    if (!fotosQueFaltan.length || !this.lienzo || !doc.ahora) return;
    await doc.fotos.buscar(this.lienzo.ensenar(fotosQueFaltan), doc.ahora.elements);
    // Lo que se guarda ha cambiado, aunque no se haya dibujado nada.
    if (this.doc === doc) this.cambio(doc);
  });

  /** Pegadas o soltadas. */
  async anadirFotos(ficheros: File[], en?: { x: number; y: number }): Promise<void> {
    const doc = this.seToca();
    if (!doc) return;
    const conNombre = ficheros.map((f) => [f, nombreParaAnadir(f)] as const);
    this.pintar({ fotoFallida: conNombre.some(([, nombre]) => !nombre) ? "entrada" : null });
    // Cada una por su lado: que falle una no quita las demás.
    const hechas = await Promise.allSettled(conNombre.flatMap(([f, nombre]) => (nombre ? [doc.fotos.anadir(f, nombre)] : [])));
    if (this.doc !== doc) return;
    const mal = hechas.find((h) => h.status === "rejected");
    if (mal) this.noSePudo(mal.reason);
    const fotos = hechas.flatMap((h) => (h.status === "fulfilled" ? [h.value] : []));
    if (fotos.length) await this.lienzo?.insertar(fotos, en).catch((e) => this.noSePudo(e));
  }

  /** Las de unos elementos de otro diseño, que el lienzo pega a la vez. */
  async pegarFotosDe(elementos: Objeto[], files: Record<string, Objeto>): Promise<void> {
    const doc = this.seToca();
    if (!doc) return;
    this.pintar({ fotoFallida: null });
    await doc.fotos.pegar(elementos, files).catch((e) => this.noSePudo(e));
  }

  avisarDeLaFoto = (fotoFallida: Vista["fotoFallida"]) => this.pintar({ fotoFallida });
  private noSePudo = (e: unknown) => this.pintar({ fotoFallida: codigoDe(e) });

  private async conElDialogo(hacer: (doc: Doc) => Promise<void>): Promise<void> {
    const doc = this.seToca();
    if (!doc || this.eligiendo) return;
    this.eligiendo = true;
    this.pintar({ fotoFallida: null });
    try {
      await hacer(doc);
    } catch (e) {
      if (codigoDe(e) !== "cancelado") this.noSePudo(e);
    } finally {
      this.eligiendo = false;
    }
  }

  // ── Exportar ─────────────────────────────────────────────────────────────

  paraExportar = async <T extends Record<string, object>>(files: T, dentro: boolean): Promise<T> => (this.doc ? this.doc.fotos.paraExportar(files, dentro) : files);

  /** Guarda lo exportado donde diga la persona, y da el nombre con el que ha quedado. `null`: lo ha cancelado. */
  guardarExportado = async (fichero: Blob, nombre: string, donde: { carpeta?: unknown } = {}): Promise<string | null> => {
    let destino: unknown;
    try {
      ({ destino } = await this.nucleo.pedir<{ destino: unknown }>("medios.guardar", { nombre, tamano: fichero.size, ...donde }));
    } catch (e) {
      if (codigoDe(e) === "cancelado") return null;
      throw e;
    }
    try {
      for (let desde = 0; desde < fichero.size; desde += TROZO) {
        const bytes = await fichero.slice(desde, desde + TROZO).arrayBuffer();
        await this.nucleo.pedir("medios.trozo", { destino, desde, bytes }, { transferir: [bytes] });
      }
      return (await this.nucleo.pedir<{ nombre: string }>("medios.acabar", { destino })).nombre;
    } catch (e) {
      this.nucleo.pedir("medios.descartar", { destino }).catch(() => {});
      throw e;
    }
  }

  /** Pregunta una vez dónde va una carpeta nueva, para varios ficheros. `null`: cancelado. `undefined`, con un núcleo de antes: un diálogo por fichero. */
  elegirCarpeta = async (nombre: string): Promise<{ nombre: string; guardar: (fichero: Blob, nombre: string) => Promise<string | null> } | null | undefined> => {
    try {
      const elegida = await this.nucleo.pedir<{ carpeta: unknown; nombre: string }>("medios.carpeta", { nombre });
      return { nombre: elegida.nombre, guardar: (fichero, suyo) => this.guardarExportado(fichero, suyo, { carpeta: elegida.carpeta }) };
    } catch (e) {
      if (noLoTiene(e)) return undefined;
      if (codigoDe(e) === "cancelado") return null;
      throw e;
    }
  };

  // ── El borrador de la otra vez ───────────────────────────────────────────

  /** Abre lo que quedó sin guardar. Se guarda encima de lo que hay ahora en el fichero. */
  recuperarBorrador() {
    const doc = this.doc;
    if (!doc?.borrador) return;
    const bytes = new Uint8Array(doc.borrador.bytes);
    let abierta: Abierta;
    try {
      abierta = abrirDiseno(bytes);
    } catch {
      // No se puede leer: se deja de ofrecer, pero no se borra.
      doc.borrador = null;
      return this.pintar({ borrador: null });
    }
    this.doc = { ...doc, abierta, ahora: null, guardada: null, recuperado: true, borrador: null, enBorrador: "recuperado", fotos: this.lasDe(abierta, doc) };
    this.pintar({ clave: this.vista.clave + 1, abierta, asentada: false, borrador: null, ...this.estadoDeLasFotos() });
  }

  descartarBorrador() {
    if (!this.doc?.borrador) return;
    this.doc.borrador = null;
    this.olvidarBorrador(this.doc);
    this.pintar({ borrador: null });
  }

  /** Que el núcleo no lo vuelva a ofrecer. */
  private olvidarBorrador(doc: Doc) {
    doc.enBorrador = null;
    this.nucleo.pedir("documento.borrador", { ref: doc.ref, bytes: null, revision: doc.revision }).catch(() => {});
  }

  // ── Guardar ──────────────────────────────────────────────────────────────

  private puedeGuardar(doc: Doc): boolean {
    return this.vista.asentada && !this.vista.soloLectura && !doc.borrador && doc.ahora !== null;
  }

  private hayCambios(doc: Doc): boolean {
    return this.puedeGuardar(doc) && (doc.recuperado || firmaDeAhora(doc) !== doc.guardada);
  }

  private cambio(doc: Doc) {
    const hay = this.hayCambios(doc);
    if (hay) this.dejarBorradorLuego();
    if (this.guardando && !this.eligiendoSitio) return;
    this.avisarSucio(doc, hay);
    if (this.vista.guardado === "conflicto") return;
    // Se ha deshecho hasta lo guardado: el borrador sobra. En uno de solo lectura, no: sigue sin guardar.
    if (!hay && doc.enBorrador && this.puedeGuardar(doc)) this.olvidarBorrador(doc);
    clearTimeout(this.reloj);
    this.pintar({ guardado: hay ? "sin_guardar" : "guardado" });
    if (hay) this.reloj = setTimeout(() => void this.guardarYa(), ESPERA_DEL_GUARDADO);
  }

  private pararRelojes() {
    clearTimeout(this.reloj);
    clearTimeout(this.relojDelBorrador);
    this.relojDelBorrador = undefined;
  }

  private avisarSucio(doc: Doc, sucio: boolean) {
    if (doc.sucio === sucio) return;
    doc.sucio = sucio;
    this.nucleo.pedir("documento.sucio", { ref: doc.ref, sucio }).catch(() => {});
  }

  /** Guarda lo que quede. `false`: hay cambios que no se han podido guardar. `solo`: nadie lo ha pedido, es otro intento. */
  async guardarYa(solo = false): Promise<boolean> {
    while (this.guardando) await this.guardando;
    this.guardando = this.guardar(false, solo).finally(() => (this.guardando = null));
    return this.guardando;
  }

  private async guardar(aunqueNoCambie: boolean, solo = false): Promise<boolean> {
    clearTimeout(this.reloj);
    const doc = this.doc;
    if (!doc) return true;
    this.lienzo?.soltar();
    if (!this.puedeGuardar(doc)) return !doc.recuperado;
    try {
      // Otra vuelta si se siguió dibujando mientras se guardaba.
      while (aunqueNoCambie || this.hayCambios(doc)) {
        if (this.vista.guardado === "conflicto") return false;
        const bytes = this.bytesDeAhora(doc);
        const firma = firmaDeAhora(doc);
        const copia = new Uint8Array(bytes.slice(0));
        this.avisarSucio(doc, true);
        // Mientras se reintenta solo, el aviso se queda quieto.
        if (!solo || this.vista.guardado !== "error") this.pintar({ guardado: "guardando" });
        // Antes de escribir, el núcleo lo deja en el borrador: si falla, ahí se queda.
        if (doc.enBorrador !== firma) doc.enBorrador = "al guardar";
        const { revision } = await this.nucleo.pedir<{ revision: unknown }>("documento.guardar", { ref: doc.ref, bytes, revision: doc.revision }, { transferir: [bytes] });
        this.yaEsta(doc, copia, revision, firma);
        aunqueNoCambie = false;
        this.lienzo?.soltar();
        // Al guardar, el núcleo lo da por limpio: si se siguió dibujando, se le vuelve a decir.
        if (this.hayCambios(doc)) {
          doc.sucio = false;
          this.avisarSucio(doc, true);
        }
      }
      if (doc.enBorrador && this.vista.guardado !== "conflicto") this.olvidarBorrador(doc);
      this.avisarSucio(doc, false);
      if (this.vista.guardado !== "conflicto") this.pintar({ guardado: "guardado" });
      return true;
    } catch (e) {
      const conflicto = codigoDe(e) === "conflicto";
      if (conflicto) doc.revisionDeFuera = (e as ErrorDelNucleo).revision;
      this.pintar({ guardado: conflicto ? "conflicto" : "error", motivo: codigoDe(e), otraRota: false });
      this.dejarBorradorLuego();
      // La red o el disco pueden volver sin que nadie toque nada.
      if (!conflicto && this.doc === doc) this.reloj = setTimeout(() => void this.guardarYa(true), ESPERA_AL_FALLAR);
      return false;
    }
  }

  private yaEsta(doc: Doc, bytes: Uint8Array, revision: unknown, firma: string) {
    doc.revision = revision;
    doc.guardada = firma;
    doc.bytes = bytes;
    doc.recuperado = false;
    doc.enBorrador = null;
  }

  private bytesDeAhora(doc: Doc): ArrayBuffer {
    // Con páginas siempre hay algo: sin nada, el lienzo no está bien y no se escribe encima.
    if (!doc.ahora?.elements.length) throw new Error("El lienzo está vacío");
    return aBytes(doc.abierta, paraGuardar(doc.abierta, doc.ahora, doc.fondoAlAbrir, doc.fotos.guardadas));
  }

  /** Una copia en otro sitio, que pasa a ser el diseño abierto. `false`: no se ha guardado. */
  async guardarComo(): Promise<boolean> {
    while (this.guardando) await this.guardando;
    const doc = this.doc;
    if (!doc || !this.vista.asentada || doc.borrador) return false;
    clearTimeout(this.reloj);
    this.lienzo?.soltar();
    this.pintar({ copiaFallida: false });
    this.guardando = (async () => {
      try {
        const firma = firmaDeAhora(doc);
        // Sin cambios, el fichero tal cual (también uno que solo se puede leer), con lo que hace falta para encontrar sus fotos desde otra carpeta.
        const bytes = firma === doc.guardada ? conSusFotos(doc.bytes, doc.abierta.bom, doc.fotos.guardadas) : this.bytesDeAhora(doc);
        const copia = new Uint8Array(bytes.slice(0));
        this.eligiendoSitio = true;
        const nueva = await this.nucleo
          .pedir<{ ref: unknown; revision: unknown; nombre: string }>("documento.guardarComo", { bytes, nombre: doc.nombre }, { transferir: [bytes] })
          .finally(() => (this.eligiendoSitio = false));
        // La de antes ya no vale: de lo que siga sucio se avisa con la nueva.
        doc.sucio = false;
        doc.ref = nueva.ref;
        doc.nombre = nueva.nombre;
        doc.revisionDeFuera = undefined;
        this.yaEsta(doc, copia, nueva.revision, firma);
        this.pintar({ guardado: "guardado", otraRota: false, nombre: sinExtension(nueva.nombre), soloLectura: this.vista.soloLectura === "no_se_conserva" ? "no_se_conserva" : null });
        return true;
      } catch (e) {
        if (noLoTiene(e)) this.pintar({ sinCopias: true });
        else if (codigoDe(e) !== "cancelado") this.pintar({ copiaFallida: codigoDe(e) === "entrada" ? (e as Error).message : true });
        return false;
      }
    })().finally(() => (this.guardando = null));
    const bien = await this.guardando;
    // Lo que se dibujó mientras se elegía el sitio.
    if (this.doc === doc) this.cambio(doc);
    return bien;
  }

  private dejarBorradorLuego() {
    if (this.sinBorradores || this.relojDelBorrador) return;
    this.relojDelBorrador = setTimeout(() => {
      this.relojDelBorrador = undefined;
      void this.dejarBorrador();
    }, ESPERA_DEL_BORRADOR);
  }

  private async dejarBorrador(): Promise<void> {
    const doc = this.doc;
    if (!doc || this.sinBorradores || !this.hayCambios(doc)) return;
    // Mientras se guarda, no: llegaría detrás y dejaría un borrador de algo ya guardado.
    if (this.guardando && !this.eligiendoSitio) return this.dejarBorradorLuego();
    const firma = firmaDeAhora(doc);
    if (firma === doc.enBorrador) return;
    const { ref } = doc;
    try {
      const bytes = this.bytesDeAhora(doc);
      doc.enBorrador = firma;
      await this.nucleo.pedir("documento.borrador", { ref, bytes, revision: doc.revision }, { transferir: [bytes] });
    } catch (e) {
      // Ya es la copia, y la de antes no vale: lo que quede por guardar va con la nueva.
      if (doc.ref !== ref) return;
      if (doc.enBorrador === firma) doc.enBorrador = null;
      if (noLoTiene(e)) this.sinBorradores = true;
      else this.dejarBorradorLuego();
    }
  }

  private porQueNoSeGuardo() {
    return this.vista.guardado === "conflicto"
      ? new ErrorDelNucleo("conflicto", "El diseño cambió por fuera y falta elegir con cuál quedarse")
      : new ErrorDelNucleo("sin_guardar", "Hay cambios que no se han podido guardar");
  }

  // ── Cambios desde fuera ──────────────────────────────────────────────────

  async cambioFuera({ ref }: { ref: unknown; revision?: unknown }): Promise<void> {
    // Puede ser el eco de lo que se está guardando: se sabe al acabar.
    while (this.guardando) await this.guardando;
    const doc = this.doc;
    if (!doc || doc.ref !== ref) return;
    let leido: Leido;
    try {
      leido = await this.nucleo.pedir<Leido>("documento.leer", { ref });
    } catch {
      // Ahora no se puede leer. Al guardar, la revisión dirá si cambió.
      return;
    }
    while (this.guardando) await this.guardando;
    if (this.doc !== doc || doc.ref !== ref) return;
    // Antes de mirar si se ha tocado algo: un trazo a medias también cuenta.
    this.lienzo?.soltar();
    const { otraRota } = this.vista;
    // Lo de fuera estaba roto y aquí no se ha tocado nada: si ya se puede abrir, se abre.
    if (otraRota && firmaDeAhora(doc) === doc.guardada) return this.cargarLoDeFuera(doc, leido);
    // Vale lo que hay de verdad en el disco: el aviso puede ser de un guardado propio.
    if (!otraRota && leido.revision === doc.revision) return;
    if (!otraRota && iguales(doc.bytes, new Uint8Array(leido.bytes))) return void (doc.revision = leido.revision);
    if (this.hayCambios(doc) || doc.recuperado) {
      doc.revisionDeFuera = leido.revision;
      clearTimeout(this.reloj);
      return this.pintar({ guardado: "conflicto", otraRota: false });
    }
    this.cargarLoDeFuera(doc, leido);
  }

  private cargarLoDeFuera(doc: Doc, leido: Leido) {
    try {
      this.poner(doc.ref, doc.nombre, { ...leido, borrador: doc.borrador }, { enSuSitio: true });
      // Lo propio, o no había o se ha dejado a sabiendas.
      if (doc.enBorrador) this.olvidarBorrador(this.doc!);
    } catch {
      // Lo de fuera ya no es un diseño: se queda lo que se ve, que ya no está en el fichero, y no se escribe encima sin preguntar.
      doc.revisionDeFuera = leido.revision;
      doc.recuperado = true;
      this.pintar({ guardado: "conflicto", otraRota: true });
      this.cambio(doc);
    }
  }

  /** Ante un conflicto: lo de fuera, y se pierde lo propio. */
  async recargar(): Promise<void> {
    const doc = this.doc;
    // Con una copia a medias no: si se cancela o falla, lo propio solo está en pantalla.
    if (!doc || this.guardando) return;
    try {
      const leido = await this.nucleo.pedir<Leido>("documento.leer", { ref: doc.ref });
      if (this.doc !== doc || this.guardando) return;
      this.cargarLoDeFuera(doc, leido);
    } catch {
      // No se ha podido leer: sigue el conflicto, con lo propio en pantalla.
    }
  }

  /** Ante un conflicto: lo propio, encima de lo de fuera (de la revisión que hay ahora). */
  async quedarseConLoSuyo(): Promise<void> {
    const doc = this.doc;
    if (!doc || this.guardando) return;
    this.guardando = (async () => {
      try {
        // Si ha vuelto a cambiar, será otro conflicto: tampoco se pisa.
        const revision = doc.revisionDeFuera ?? (await this.nucleo.pedir<Leido>("documento.leer", { ref: doc.ref })).revision;
        if (this.doc !== doc) return false;
        doc.revision = revision;
        doc.revisionDeFuera = undefined;
      } catch {
        return false;
      }
      this.pintar({ guardado: "sin_guardar", otraRota: false });
      return this.guardar(true);
    })().finally(() => (this.guardando = null));
    await this.guardando;
  }

  /** Se están sacando láminas: cerrar ahora las dejaría a medias. */
  exportando = false;

  async cerrar(): Promise<void> {
    let limite: ReturnType<typeof setTimeout> | undefined;
    const aTiempo = await Promise.race([this.guardarYa(), new Promise<boolean>((r) => (limite = setTimeout(() => r(false), LIMITE_AL_CERRAR)))]);
    clearTimeout(limite);
    if (aTiempo) {
      if (this.exportando) throw new ErrorDelNucleo("exportando", "Se está exportando");
      return;
    }
    void this.dejarBorrador();
    throw this.porQueNoSeGuardo();
  }
}
