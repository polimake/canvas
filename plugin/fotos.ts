/**
 * Las fotos del diseño. El núcleo las encuentra y da sus bytes; aquí se preparan
 * para pintarlas y se sabe qué se guarda de cada una: nunca los bytes ni la `ref`.
 */
import { fotosDe, type Objeto } from "./conservar";
import { ErrorDelNucleo, type Nucleo } from "./nucleo";

/** Lo que da el núcleo de una foto (0022, «Medios»). */
export interface Medio {
  ref: string;
  nombre: string;
  contenido?: string;
  media?: string;
  direccion?: string;
  /** Se editó en su mismo sitio: es la de ahora, con su `contenido` nuevo. */
  cambiado?: boolean;
}

/** Lo que se le da al lienzo. `guardada` viaja con lo que se copia, para pegarlo en otro diseño. */
export interface Pintada {
  id: string;
  mimeType: string;
  dataURL: string;
  created: number;
  guardada?: Objeto;
}

/** Una foto lista: lo que se pinta y, para exportar, la foto entera. */
export interface Lista {
  dataURL: string;
  mimeType: string;
  original: Blob;
}

interface Medida {
  ancho: number;
  alto: number;
}
/** Dónde va: el tamaño sobre el que se recortó y, si la foto es otra, la forma de su sitio. */
export interface Sitio {
  recorte?: Medida;
  forma?: Medida;
}
export type Preparar = (foto: { bytes: ArrayBuffer; tipo: string }, sitio: Sitio) => Promise<Lista>;

/** Cuántas se leen a la vez: cada una cruza entera la ventana. */
const A_LA_VEZ = 6;
/** Una dirección que solo vale en la carpeta de su diseño. */
const esRelativa = (d: string) => !/^([a-z][a-z0-9+.-]*:|[\\/])/i.test(d);
const texto = (x: unknown) => (typeof x === "string" && x ? x : undefined);

export class Fotos {
  /** Lo que va en el fichero de cada foto que ha encontrado el núcleo, por su id. */
  readonly guardadas = new Map<string, Objeto>();
  /** Sube al señalar fotos a mano: cambia lo que se guarda, aunque no se dibuje nada. */
  senaladas = 0;
  /** Cuántas cosas hay a medias. */
  cargando = 0;
  /** Las que no se pueden ver aquí, por su id. */
  faltan: string[] = [];
  private listas = new Map<string, Lista>();
  /** Las que venían en el fichero o se han pegado, como venían. */
  private entradas: Record<string, Objeto> = {};
  private elementos: readonly Objeto[] = [];

  constructor(
    private readonly nucleo: Nucleo,
    private readonly preparar: Preparar,
    /** `nuevas`: las que ya se pueden pintar. */
    private readonly alCambiar: (nuevas: Pintada[]) => void
  ) {}

  /** Las de un diseño recién abierto. De `antes` se quedan las que son las mismas. */
  async abrir(entradas: Record<string, Objeto>, elementos: readonly Objeto[], antes?: Fotos): Promise<void> {
    this.elementos = elementos;
    const pedir: Record<string, Objeto> = {};
    for (const [id, entrada] of Object.entries(entradas)) {
      const lista = antes?.listas.get(id);
      if (lista && antes!.esLaMisma(id, entrada)) {
        const { contenido, media } = antes!.guardadas.get(id) ?? {};
        this.listas.set(id, lista);
        this.guardadas.set(id, { ...entrada, ...(contenido ? { contenido } : {}), ...(media ? { media } : {}) });
      } else pedir[id] = entrada;
    }
    await this.traer(pedir);
  }

  /** ¿Es la foto que ya se está pintando con ese id? El lienzo no sabe cambiarla. */
  esLaMisma(id: string, { dataURL, contenido }: Objeto): boolean {
    const mia = this.guardadas.get(id);
    return !mia || (mia.dataURL === dataURL && (!contenido || !mia.contenido || mia.contenido === contenido));
  }

  conoce = (id: string) => id in this.entradas || this.guardadas.has(id);

  /** Todas las que ya se pueden pintar. */
  pintadas = (): Pintada[] => [...this.listas].map(([id, lista]) => this.pintada(id, lista));
  private pintada = (id: string, { dataURL, mimeType }: Lista): Pintada => ({ id, dataURL, mimeType, created: Date.now(), guardada: this.guardadas.get(id) });

  // ── Las que ya usa el diseño ─────────────────────────────────────────────

  private async traer(entradas: Record<string, Objeto>): Promise<void> {
    Object.assign(this.entradas, entradas);
    const ids = Object.keys(entradas);
    if (!ids.length) return;
    await this.ocupado(async () => {
      const medios = await this.resolver(ids).catch(() => []);
      await this.leerlas(ids.map((id, i) => [id, medios[i] ?? null]));
    });
  }

  private async resolver(ids: string[]): Promise<(Medio | null)[]> {
    const medios = ids.map((id) => {
      const { contenido, media, dataURL } = this.guardadas.get(id) ?? this.entradas[id] ?? {};
      return { contenido: texto(contenido), media: texto(media), direccion: texto(dataURL) };
    });
    return this.nucleo.pedir<(Medio | null)[]>("medios.resolver", { medios });
  }

  /** Lee y prepara las encontradas; las demás, a `faltan`. Devuelve cuántas se han podido traer. */
  private async leerlas(pares: [string, Medio | null][], otra?: string): Promise<number> {
    const cola = [...pares];
    let traidas = 0;
    const turno = async () => {
      for (let par; (par = cola.shift()); ) {
        const [id, medio] = par;
        const lista = medio && (await this.leer(medio, this.sitioDe(id, id === otra || this.haCambiado(id, medio))).catch(() => null));
        this.faltan = this.faltan.filter((x) => x !== id);
        if (medio && (lista || id !== otra)) this.apuntar(id, medio, id === otra);
        if (lista) {
          traidas++;
          this.listas.set(id, lista);
          this.alCambiar([this.pintada(id, lista)]);
        } else this.faltan.push(id);
      }
    };
    await Promise.all(Array.from({ length: Math.min(A_LA_VEZ, cola.length) }, turno));
    return traidas;
  }

  private async leer(medio: Medio, sitio: Sitio = {}): Promise<Lista> {
    return this.preparar(await this.nucleo.pedir<{ bytes: ArrayBuffer; tipo: string }>("medios.leer", { ref: medio.ref }), sitio);
  }

  /** Se editó. En otro equipo se encuentra por su dirección, y el núcleo no lo sabe. */
  private haCambiado(id: string, { cambiado, contenido }: Medio): boolean {
    const era = texto((this.guardadas.get(id) ?? this.entradas[id])?.contenido);
    return Boolean(cambiado || (era && contenido && era !== contenido));
  }

  /** Lo que se guardará de ella. Si ya tenía dirección se queda con la suya, salvo que sea otra foto. */
  private apuntar(id: string, { contenido, media, direccion }: Medio, esOtra = false) {
    const antes = this.guardadas.get(id) ?? this.entradas[id] ?? {};
    const suya = !esOtra && texto(antes.dataURL);
    this.guardadas.set(id, { ...antes, id, ...(suya || !direccion ? {} : { dataURL: direccion }), ...(contenido ? { contenido } : {}), ...(media ? { media } : {}) });
  }

  private sitioDe(id: string, esOtra: boolean): Sitio {
    const suyos = this.elementos.filter((e) => e.fileId === id);
    const recorte = suyos.map((e) => e.crop as { naturalWidth?: unknown; naturalHeight?: unknown } | null | undefined).find((c) => Number(c?.naturalWidth) > 0 && Number(c?.naturalHeight) > 0);
    if (recorte) return { recorte: { ancho: Number(recorte.naturalWidth), alto: Number(recorte.naturalHeight) } };
    return esOtra && suyos[0] ? { forma: { ancho: Math.abs(Number(suyos[0].width)), alto: Math.abs(Number(suyos[0].height)) } } : {};
  }

  /**
   * «Buscar foto…»: la persona señala `cual`, y el núcleo mira en esa carpeta las
   * demás que faltan. `elementos`: los que hay ahora.
   */
  async buscar(cual: string, elementos: readonly Objeto[]): Promise<void> {
    const [medio] = await this.nucleo.pedir<Medio[]>("medios.elegir", { tipo: "imagen" });
    this.elementos = elementos;
    await this.ocupado(async () => {
      const ids = [...new Set([cual, ...this.faltan])];
      const medios = await this.resolver(ids).catch((): (Medio | null)[] => ids.map(() => null));
      // Si es otra de las que faltan, va a su sitio y no al señalado.
      const esDeOtra = Boolean(medio.contenido) && medios.some((m) => m?.contenido === medio.contenido);
      if (!esDeOtra) medios[0] = medio;
      if (await this.leerlas(ids.map((id, i) => [id, medios[i] ?? null]), esDeOtra ? undefined : cual)) this.senaladas++;
    });
  }

  // ── Las que se añaden ────────────────────────────────────────────────────

  /** Una elegida con el diálogo. */
  async elegir(): Promise<Pintada> {
    const [medio] = await this.nucleo.pedir<Medio[]>("medios.elegir", { tipo: "imagen" });
    return this.ocupado(() => this.nueva(medio));
  }

  /** Una pegada o soltada: el núcleo la escribe junto al diseño. */
  anadir(foto: Blob, nombre: string, id?: string): Promise<Pintada> {
    return this.ocupado(async () => {
      const bytes = await foto.arrayBuffer();
      return this.nueva(await this.nucleo.pedir<Medio>("medios.anadir", { bytes, nombre }, { transferir: [bytes] }), id);
    });
  }

  private async nueva(medio: Medio, id: string = crypto.randomUUID()): Promise<Pintada> {
    // Sin dirección no se sabría qué guardar: mejor no ponerla que perderla al cerrar.
    if (!medio.direccion) throw new ErrorDelNucleo("fallo", "El núcleo no ha dicho qué dirección guardar");
    const lista = await this.leer(medio);
    this.guardadas.set(id, { id, mimeType: lista.mimeType, dataURL: medio.direccion, created: Date.now() });
    this.apuntar(id, medio);
    this.listas.set(id, lista);
    return this.pintada(id, lista);
  }

  /** Las de unos elementos copiados de otro diseño, que se acaban de pegar aquí. */
  async pegar(elementos: readonly Objeto[], files: Record<string, Objeto>): Promise<void> {
    this.elementos = [...this.elementos, ...elementos];
    const pedir: Record<string, Objeto> = {};
    const dentro: Promise<void>[] = [];
    for (const id of fotosDe(elementos)) {
      if (this.conoce(id)) continue;
      const f = files[id] ?? {};
      const entrada = (f.guardada as Objeto | undefined) ?? f;
      const direccion = texto(entrada.dataURL) ?? "";
      if (direccion.startsWith("data:")) {
        this.entradas[id] = {};
        dentro.push(this.anadir(enBlob(direccion), `Pegada.${extensionDe(entrada.mimeType)}`, id).then((p) => this.alCambiar([p])));
        continue;
      }
      // La relativa era de la carpeta del otro diseño: aquí llevaría a otra foto, o a ninguna.
      const vale = !esRelativa(direccion) ? direccion : entrada.contenido ? `contenido:${String(entrada.contenido)}` : "";
      pedir[id] = { ...entrada, id, dataURL: vale };
      // Aunque aquí no aparezca, que el fichero diga cuál es.
      if (vale) this.guardadas.set(id, pedir[id]);
    }
    // Con todas acabadas: si una no se puede, las demás sí.
    const hechas = await Promise.allSettled([...dentro, this.traer(pedir)]);
    const mal = hechas.find((h) => h.status === "rejected");
    if (mal) throw mal.reason;
  }

  private async ocupado<T>(hacer: () => Promise<T>): Promise<T> {
    this.cargando++;
    this.alCambiar([]);
    try {
      return await hacer();
    } finally {
      this.cargando--;
      this.alCambiar([]);
    }
  }

  // ── Exportar ─────────────────────────────────────────────────────────────

  /** `files` con cada foto entera: en `data:` para lo que las lleva dentro (SVG y PowerPoint). */
  async paraExportar<T extends Record<string, object>>(files: T, dentro: boolean): Promise<T> {
    const enteras = await Promise.all(
      [...this.listas].map(async ([id, { original }]) => [id, { id, mimeType: original.type, created: 1, dataURL: await direccionDe(original, dentro) }])
    );
    return { ...files, ...Object.fromEntries(enteras) };
  }
}

/** `image/svg+xml` → `svg`. */
export const extensionDe = (tipo: unknown) => /^image\/(?:x-)?([a-z0-9]+)/.exec(String(tipo))?.[1].replace("jpeg", "jpg").replace("icon", "ico") ?? "png";

/** Las que `medios.anadir` escribe. HEIC y TIFF se quedan como son, y `leer` las da en WebP. */
const SE_ANADEN = /\.(jpe?g|jpe|jfif|png|gif|webp|bmp|avif|svg|ico|heic|heif|tiff?)$/i;
/** Con qué nombre se añade, o `null` si no se puede. */
export function nombreParaAnadir({ name, type }: { name: string; type: string }): string | null {
  if (SE_ANADEN.test(name)) return name;
  const conTipo = `${name || "Pegada"}.${extensionDe(type)}`;
  return type.startsWith("image/") && SE_ANADEN.test(conTipo) ? conTipo : null;
}

/** Sin `fetch`, que el marco no deja con `data:`. La de `core/media.ts` trae Excalidraw detrás. */
function enBlob(dataURL: string): Blob {
  const coma = dataURL.indexOf(",");
  const cabeza = dataURL.slice(5, coma);
  const cuerpo = dataURL.slice(coma + 1);
  const bytes = /;base64$/i.test(cabeza) ? Uint8Array.from(atob(cuerpo), (c) => c.charCodeAt(0)) : new TextEncoder().encode(decodeURIComponent(cuerpo));
  return new Blob([bytes], { type: cabeza.split(";")[0] });
}

const DIRECCIONES = new WeakMap<Blob, string>();
/** `blob:`, que no ocupa memoria de la página. Un SVG, en `data:`: con `blob:` puede dejar el lienzo sin exportar (`exportHydrate.ts`). */
async function direccionDe(foto: Blob, dentro = false): Promise<string> {
  if (dentro || foto.type === "image/svg+xml") {
    return new Promise((cumplir, fallar) => {
      const lector = new FileReader();
      lector.onload = () => cumplir(String(lector.result));
      lector.onerror = () => fallar(lector.error);
      lector.readAsDataURL(foto);
    });
  }
  const ya = DIRECCIONES.get(foto) ?? URL.createObjectURL(foto);
  DIRECCIONES.set(foto, ya);
  return ya;
}

/**
 * Los bytes, listos para el lienzo. Falla si no son una imagen: Excalidraw la
 * marcaría como rota en el diseño, y eso sería un cambio. El recorte va en
 * píxeles de la foto con la que se hizo: si esta mide otra cosa (el original de
 * una vista previa de Media), se pinta a aquel tamaño y se exporta la entera.
 */
export const prepararFoto: Preparar = async ({ bytes, tipo }, { recorte, forma }) => {
  const original = new Blob([bytes], { type: tipo });
  const dataURL = await direccionDe(original);
  const imagen = await new Promise<HTMLImageElement>((cumplir, fallar) => {
    const img = new Image();
    img.onload = () => cumplir(img);
    img.onerror = () => fallar(new Error("No es una imagen"));
    img.src = dataURL;
  });
  const { naturalWidth: w, naturalHeight: h } = imagen;
  const entera: Lista = { dataURL, mimeType: tipo, original };
  const quiere = recorte ?? forma;
  if (!w || !h || !quiere?.ancho || !quiere.alto) return entera;
  const mismaForma = Math.abs((w / h) * (quiere.alto / quiere.ancho) - 1) < 0.01;
  if (mismaForma && (!recorte || (w === recorte.ancho && h === recorte.alto))) return entera;
  // Otra forma: se llena el sitio sin deformarla, cortando lo que sobra.
  const ancho = Math.round(recorte?.ancho ?? Math.min(w, (h * quiere.ancho) / quiere.alto));
  const alto = Math.round(recorte?.alto ?? (ancho * quiere.alto) / quiere.ancho);
  const lienzo = document.createElement("canvas");
  lienzo.width = Math.max(1, ancho);
  lienzo.height = Math.max(1, alto);
  const escala = Math.max(ancho / w, alto / h);
  lienzo.getContext("2d")!.drawImage(imagen, (ancho - w * escala) / 2, (alto - h * escala) / 2, w * escala, h * escala);
  const pintada = await new Promise<Blob>((cumplir, fallar) => lienzo.toBlob((b) => (b ? cumplir(b) : fallar(new Error("No se pudo adaptar la foto"))), "image/webp", 0.92));
  return { dataURL: await direccionDe(pintada), mimeType: pintada.type, original: mismaForma ? original : pintada };
};
