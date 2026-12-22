/**
 * El diseño abierto y su guardado, sin pintar nada: qué se ha leído, con qué
 * revisión, si hay cambios y qué hacer si alguien lo cambió por fuera.
 */
import { NoEsUnDiseno, aBytes, abrirDiseno, estaTodo, firmaDe, paraGuardar, type Abierta, type Dibujado } from "./conservar";
import { ErrorDelNucleo, type Codigo, type Nucleo } from "./nucleo";

/** Lo que se espera desde el último cambio para guardar solo. */
export const ESPERA_DEL_GUARDADO = 1200;
/** Cada cuánto se deja un borrador, si hay algo nuevo sin guardar. */
export const ESPERA_DEL_BORRADOR = 4000;
/** El núcleo espera 10 segundos al cerrar: se contesta antes. */
export const LIMITE_AL_CERRAR = 8500;

export type EstadoDelGuardado = "guardado" | "sin_guardar" | "guardando" | "error" | "conflicto";

export interface Vista {
  /** Cambia cada vez que hay que montar el lienzo de nuevo. */
  clave: number;
  /** `null`: aún no hay diseño. */
  abierta: Abierta | null;
  /** El lienzo ya tiene la escena entera: antes no se puede tocar ni guardar. */
  asentada: boolean;
  soloLectura: null | "fichero" | "permiso" | "no_se_conserva";
  guardado: EstadoDelGuardado;
  /** Por qué no se pudo guardar, si `guardado` es «error». */
  motivo: Codigo | null;
  /** Quedó algo sin guardar la otra vez: sobre este mismo fichero, o sobre otro anterior. */
  borrador: null | "igual" | "otro";
  errorAlAbrir: null | "leer" | "formato";
  /** Este núcleo no sabe guardar copias. */
  sinCopias: boolean;
  /** No se pudo guardar la copia: lo abierto sigue como estaba. */
  copiaFallida: boolean;
}

/** Lo que la sesión necesita del lienzo montado. */
export interface Lienzo {
  /** Suelta ya lo que el lienzo tuviera a la espera: llega por `llegaEscena`. */
  soltar(): void;
  /** Cambia la escena sin mover la vista. */
  recargar(abierta: Abierta): void;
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
  recuperado: boolean;
  fondoAlAbrir: unknown;
  sucio: boolean;
  borrador: { bytes: ArrayBuffer; revision: unknown } | null;
  /** La firma del borrador que tiene el núcleo de lo que se está editando. */
  enBorrador: string | null;
}

type Leido = { bytes: ArrayBuffer; revision: unknown; soloLectura?: unknown; borrador?: { bytes: ArrayBuffer; revision: unknown } | null };

const iguales = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.every((v, i) => v === b[i]);
const codigoDe = (e: unknown): Codigo => (e instanceof ErrorDelNucleo ? e.codigo : "fallo");
/** Así contesta el núcleo (y el falso) a lo que todavía no tiene. */
const noLoTiene = (e: unknown) => codigoDe(e) === "no_existe";

export class Sesion {
  vista: Vista = { clave: 0, abierta: null, asentada: false, soloLectura: null, guardado: "guardado", motivo: null, borrador: null, errorAlAbrir: null, sinCopias: false, copiaFallida: false };
  private doc: Doc | null = null;
  private lienzo: Lienzo | null = null;
  private oyentes = new Set<() => void>();
  private reloj: ReturnType<typeof setTimeout> | undefined;
  private relojDelBorrador: ReturnType<typeof setTimeout> | undefined;
  private sinBorradores = false;
  private guardando: Promise<boolean> | null = null;
  private apertura = 0;

  constructor(private readonly nucleo: Nucleo) {}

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
    this.doc = { ref, nombre, revision, bytes: copia, abierta, ahora: null, guardada: null, recuperado: false, fondoAlAbrir: undefined, sucio: false, borrador: pendiente, enBorrador: null };
    // La marca de presentación la lee el lienzo al montarse: si cambia, se monta otra vez.
    const vale = enSuSitio && this.lienzo && abierta.escena && antes?.abierta.escena?.workspace === abierta.escena.workspace;
    this.pintar({
      clave: this.vista.clave + (vale ? 0 : 1),
      abierta,
      asentada: false,
      soloLectura: soloLectura ? (soloLectura === "permiso" ? "permiso" : "fichero") : null,
      guardado: "guardado",
      borrador: pendiente ? (pendiente.revision === revision ? "igual" : "otro") : null,
      errorAlAbrir: null,
      copiaFallida: false,
    });
    if (vale) this.lienzo!.recargar(abierta);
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
      return this.cambio(doc);
    }
    // A medio cargar: aún no vale para nada.
    if (escena.elements.length === 0) return;
    doc.ahora = escena;
    doc.guardada = doc.recuperado ? null : firmaDe(escena);
    doc.fondoAlAbrir = escena.appState.viewBackgroundColor;
    const falta = !estaTodo(doc.abierta, escena);
    this.pintar({ asentada: true, ...(falta && !this.vista.soloLectura ? { soloLectura: "no_se_conserva" as const } : {}) });
    if (doc.recuperado) this.cambio(doc);
  }

  /** Se ha elegido o dejado Presentación: el fichero lo dice, aunque no se dibuje nada. */
  cambiaLaMarca(clave: number, marcar: <T extends object>(escena: T) => T) {
    this.lienzo?.soltar();
    if (this.doc?.ahora && this.vista.asentada) this.llegaEscena(clave, marcar(this.doc.ahora));
  }

  /** ¿Es una imagen de este diseño? */
  tieneFoto(id: string): boolean {
    return Boolean(this.doc?.abierta.escena?.files[id]);
  }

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
    this.doc = { ...doc, abierta, ahora: null, guardada: null, recuperado: true, borrador: null, enBorrador: "recuperado" };
    this.pintar({ clave: this.vista.clave + 1, abierta, asentada: false, borrador: null });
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
    return this.puedeGuardar(doc) && firmaDe(doc.ahora!) !== doc.guardada;
  }

  private cambio(doc: Doc) {
    const hay = this.hayCambios(doc);
    if (hay) this.dejarBorradorLuego();
    if (this.guardando) return;
    this.avisarSucio(doc, hay);
    if (this.vista.guardado === "conflicto") return;
    // Se ha deshecho hasta lo guardado: el borrador sobra.
    if (!hay && doc.enBorrador) this.olvidarBorrador(doc);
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

  /** Guarda lo que quede. `false`: hay cambios que no se han podido guardar. */
  async guardarYa(): Promise<boolean> {
    while (this.guardando) await this.guardando;
    this.guardando = this.guardar(false).finally(() => (this.guardando = null));
    return this.guardando;
  }

  private async guardar(aunqueNoCambie: boolean): Promise<boolean> {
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
        const firma = firmaDe(doc.ahora!);
        const copia = new Uint8Array(bytes.slice(0));
        this.avisarSucio(doc, true);
        this.pintar({ guardado: "guardando" });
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
      this.pintar({ guardado: conflicto ? "conflicto" : "error", motivo: codigoDe(e) });
      this.dejarBorradorLuego();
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
    return aBytes(doc.abierta, paraGuardar(doc.abierta, doc.ahora, doc.fondoAlAbrir));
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
        const firma = firmaDe(doc.ahora!);
        // Sin cambios, el fichero tal cual: también uno que solo se puede leer.
        const bytes = firma === doc.guardada ? (doc.bytes.slice().buffer as ArrayBuffer) : this.bytesDeAhora(doc);
        const copia = new Uint8Array(bytes.slice(0));
        const nueva = await this.nucleo.pedir<{ ref: unknown; revision: unknown; nombre: string }>("documento.guardarComo", { bytes, nombre: doc.nombre }, { transferir: [bytes] });
        // La de antes ya no vale: de lo que siga sucio se avisa con la nueva.
        doc.sucio = false;
        doc.ref = nueva.ref;
        doc.nombre = nueva.nombre;
        doc.revisionDeFuera = undefined;
        this.yaEsta(doc, copia, nueva.revision, firma);
        this.pintar({ guardado: "guardado", soloLectura: this.vista.soloLectura === "no_se_conserva" ? "no_se_conserva" : null });
        return true;
      } catch (e) {
        if (noLoTiene(e)) this.pintar({ sinCopias: true });
        else if (codigoDe(e) !== "cancelado") this.pintar({ copiaFallida: true });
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
    if (this.guardando) return this.dejarBorradorLuego();
    const firma = firmaDe(doc.ahora!);
    if (firma === doc.enBorrador) return;
    try {
      const bytes = this.bytesDeAhora(doc);
      doc.enBorrador = firma;
      await this.nucleo.pedir("documento.borrador", { ref: doc.ref, bytes, revision: doc.revision }, { transferir: [bytes] });
    } catch (e) {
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
    // Vale lo que hay de verdad en el disco: el aviso puede ser de un guardado propio.
    if (this.doc !== doc || doc.ref !== ref || leido.revision === doc.revision) return;
    if (iguales(doc.bytes, new Uint8Array(leido.bytes))) return void (doc.revision = leido.revision);
    this.lienzo?.soltar();
    if (this.hayCambios(doc) || doc.recuperado) {
      doc.revisionDeFuera = leido.revision;
      clearTimeout(this.reloj);
      return this.pintar({ guardado: "conflicto" });
    }
    this.cargarLoDeFuera(doc, leido);
  }

  private cargarLoDeFuera(doc: Doc, leido: Leido) {
    try {
      this.poner(doc.ref, doc.nombre, { ...leido, borrador: doc.borrador }, { enSuSitio: true });
    } catch {
      // Lo de fuera ya no es un diseño: se queda lo que se ve, y no se escribe encima sin preguntar.
      doc.revisionDeFuera = leido.revision;
      this.pintar({ guardado: "conflicto" });
    }
  }

  /** Ante un conflicto: lo de fuera, y se pierde lo propio. */
  async recargar(): Promise<void> {
    const doc = this.doc;
    if (!doc) return;
    try {
      const leido = await this.nucleo.pedir<Leido>("documento.leer", { ref: doc.ref });
      if (this.doc !== doc) return;
      this.cargarLoDeFuera(doc, leido);
      // Lo propio se ha dejado a sabiendas. Si lo de fuera no se ha podido abrir, sigue ahí.
      if (this.doc !== doc && doc.enBorrador) this.olvidarBorrador(this.doc);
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
      this.pintar({ guardado: "sin_guardar" });
      return this.guardar(true);
    })().finally(() => (this.guardando = null));
    await this.guardando;
  }

  async cerrar(): Promise<void> {
    let limite: ReturnType<typeof setTimeout> | undefined;
    const aTiempo = await Promise.race([this.guardarYa(), new Promise<boolean>((r) => (limite = setTimeout(() => r(false), LIMITE_AL_CERRAR)))]);
    clearTimeout(limite);
    if (aTiempo) return;
    void this.dejarBorrador();
    throw this.porQueNoSeGuardo();
  }
}
