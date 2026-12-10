import { PAGE_GAP } from './layout';
import { dedupeFontFaces, type CustomFontFace } from './fonts';

/**
 * Componentes de diseño reutilizables: el motor de instanciación.
 *
 * Un componente es una fila de `designs` (template=1, format='excalidraw') cuya
 * única página es la pieza a reutilizar. Este módulo la extrae, la clona con
 * identidad fresca y rellena sus huecos ("slots"). Es PURO a propósito — solo
 * tipos de ./excal, nada de DOM — porque corre en tres sitios: el navegador
 * (picker del editor), el worker (endpoint de instanciación que usa la IA por
 * MCP) y node (tests). El hermano impuro, `insertComponent.ts`, es quien habla
 * con la API de Excalidraw.
 *
 * Los slots viven en los ELEMENTOS, no en una plantilla aparte, para que un
 * componente se pueda seguir editando como cualquier diseño sin que el editor
 * sepa nada de slots:
 *
 *   - `customData: { c2: 'slot', name, maxChars? }` — forma canónica. `c2` es el
 *     mismo espacio de nombres que ya usa el papel de página ('pageBackground');
 *     nada en la ruta de guardado toca `customData`.
 *   - Azúcar de autoría: un elemento de texto cuyo contenido es exactamente
 *     `{{nombre}}` es un slot llamado `nombre`. Permite marcar huecos desde el
 *     editor de hoy, sin ninguna interfaz nueva.
 *   - Azúcar de imagen: si el componente no declara ningún slot de imagen, su
 *     imagen MÁS GRANDE es el slot implícito `foto`. Sustituir la foto es el
 *     relleno más común y las imágenes no tienen texto donde escribir `{{}}`.
 *
 * El manifiesto `componentMeta` de la fila es un ÍNDICE para elegir componente
 * sin abrir `editorConfig`; si manifiesto y escena divergen, manda la escena.
 */

// ─── Tipos ───────────────────────────────────────────────────────────────────
//
// Estructurales y PROPIOS a propósito: importar `SceneElement` (./excal) o
// `FileEntry` (./media), aunque sea con `import type`, mete esos ficheros en el
// programa de tsc del WORKER — y ni el CSS de Excalidraw ni los globals de DOM
// compilan allí. El `SceneElement` real los satisface; las funciones son
// genéricas para que los llamantes del paquete conserven su tipo exacto.

/** Lo mínimo que el motor necesita saber de un elemento de escena. */
export interface ComponentElement {
  id: string;
  type: string;
  x: number;
  y: number;
  width: number;
  height: number;
  frameId?: string | null;
  isDeleted?: boolean;
  customData?: unknown;
}

/** Entrada del mapa `files` (compatible con BinaryFileData de Excalidraw). */
export interface ComponentFileEntry {
  id: string;
  dataURL: string;
  mimeType: string;
  created?: number;
  lastRetrieved?: number;
}

export interface ComponentSlotInfo {
  name: string;
  type: 'text' | 'image';
  elementId: string;
  maxChars?: number;
  /** true si salió del azúcar (texto `{{…}}` o imagen mayor), no de customData. */
  implicit?: boolean;
}

/** Valor de relleno: texto plano, o imagen por URL (las medidas reales, si se
 *  conocen, evitan deformar — regla dura: la foto se contiene, no se recorta). */
export type SlotValue = string | { url: string; w?: number; h?: number };
export type SlotValues = Record<string, SlotValue>;

export interface ComponentFragment {
  /** El marco de página del componente. */
  frame: ComponentElement;
  /** Miembros del marco, papel de página incluido. */
  members: ComponentElement[];
  /** Solo los ficheros que referencian los miembros (dataURL = URL remota). */
  files: Record<string, ComponentFileEntry>;
  /** Tipografías que el componente trae consigo (editorConfig.fonts). */
  fonts: CustomFontFace[];
  pageSize: { width: number; height: number };
}

interface FrameLike {
  id: string;
  type: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

// ─── Identidad ───────────────────────────────────────────────────────────────

function createId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${prefix}_${Math.random().toString(36).slice(2)}${Math.random().toString(36).slice(2)}`;
}

// ─── Clonado con identidad fresca ────────────────────────────────────────────

/**
 * Clona un grupo de elementos con ids nuevos, remapeando las referencias
 * internas (frameId, containerId, boundElements, bindings, groupIds) y,
 * opcionalmente, los fileId de las imágenes.
 *
 * Extraído de `duplicatePage` (pages.ts), que ahora delega aquí: la misma
 * mecánica sirve para duplicar una página y para instanciar un componente. Las
 * referencias a elementos FUERA del grupo se dejan tal cual (limitación
 * asumida, igual que en duplicatePage con los bindings entre páginas).
 *
 * `fileIdMap`: mapa vacío que se rellena con viejo→nuevo. Darlo activa el
 * remapeo — imprescindible al instanciar, porque `api.addFiles` de Excalidraw
 * NUNCA sobrescribe un id existente y dos inserciones del mismo componente
 * colisionarían.
 */
export function cloneSceneElements<T extends ComponentElement>(
  group: readonly T[],
  { dx = 0, dy = 0, fileIdMap }: { dx?: number; dy?: number; fileIdMap?: Map<string, string> } = {},
): { clones: T[]; idMap: Map<string, string> } {
  const idMap = new Map<string, string>();
  for (const e of group) idMap.set(e.id, createId('el'));
  const groupIdMap = new Map<string, string>();

  const clones = group.map((e) => {
    // Elements are plain serializable objects — deep clone, then rewrite ids.
    const clone: Record<string, unknown> = JSON.parse(JSON.stringify(e));
    clone.id = idMap.get(e.id);
    clone.x = (clone.x as number) + dx;
    clone.y = (clone.y as number) + dy;
    // Fresh identity for the store: bumped version, new nonce, and NO
    // inherited fractional index (updateScene re-derives it from array order).
    clone.version = ((clone.version as number) ?? 0) + 1;
    clone.versionNonce = Math.floor(Math.random() * 2 ** 31);
    clone.updated = Date.now();
    delete clone.index;

    if (typeof clone.frameId === 'string' && idMap.has(clone.frameId)) {
      clone.frameId = idMap.get(clone.frameId);
    }
    if (typeof clone.containerId === 'string' && idMap.has(clone.containerId)) {
      clone.containerId = idMap.get(clone.containerId);
    }
    if (Array.isArray(clone.boundElements)) {
      clone.boundElements = (clone.boundElements as Array<{ id: string }>).map((b) =>
        idMap.has(b.id) ? { ...b, id: idMap.get(b.id)! } : b,
      );
    }
    for (const key of ['startBinding', 'endBinding'] as const) {
      const binding = clone[key] as { elementId?: string } | null | undefined;
      if (binding?.elementId && idMap.has(binding.elementId)) {
        clone[key] = { ...binding, elementId: idMap.get(binding.elementId) };
      }
    }
    if (Array.isArray(clone.groupIds)) {
      clone.groupIds = (clone.groupIds as string[]).map((g) => {
        if (!groupIdMap.has(g)) groupIdMap.set(g, createId('gr'));
        return groupIdMap.get(g)!;
      });
    }
    if (fileIdMap && typeof clone.fileId === 'string') {
      if (!fileIdMap.has(clone.fileId)) fileIdMap.set(clone.fileId, createId('file'));
      clone.fileId = fileIdMap.get(clone.fileId);
    }
    return clone as unknown as T;
  });

  return { clones, idMap };
}

// ─── Medición de texto (heurística, sin DOM) ─────────────────────────────────

/**
 * Parte el texto en líneas que caben, midiendo a ojo por ancho medio de glifo,
 * y devuelve la altura resultante.
 *
 * No hay canvas donde medir de verdad (esto corre también en el worker): 0.52
 * de ancho medio por em es la misma heurística con la que se generaron los
 * diseños del sandbox, validada a ojo sobre cientos de piezas. Quien rellena
 * un slot con texto MUY por encima de `maxChars` se lleva un desbordamiento —
 * la medición aproximada no es un corrector de contenido.
 */
export function measureWrappedText(
  text: string,
  { width, fontSize, lineHeight = 1.2, factor = 0.52 }: {
    width: number;
    fontSize: number;
    lineHeight?: number;
    factor?: number;
  },
): { lines: string[]; text: string; height: number } {
  const max = Math.max(6, Math.floor(width / (fontSize * factor)));
  const lines: string[] = [];
  for (const paragraph of text.split('\n')) {
    let line = '';
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      const candidate = line ? `${line} ${word}` : word;
      if (candidate.length > max && line) {
        lines.push(line);
        line = word;
      } else line = candidate;
    }
    lines.push(line);
  }
  const kept = lines.filter((l) => l !== '' || lines.length === 1);
  return { lines: kept, text: kept.join('\n'), height: kept.length * fontSize * lineHeight };
}

/**
 * Encaja una imagen ENTERA dentro de una caja, centrada — contain, nunca cover.
 * Regla dura del proyecto: ni recorte ni deformación; el hueco que sobre lo
 * ocupa el fondo.
 */
export function fitImageInBox(
  ratio: number,
  box: { x: number; y: number; width: number; height: number },
): { x: number; y: number; width: number; height: number } {
  const safeRatio = Number.isFinite(ratio) && ratio > 0 ? ratio : 1.5;
  let width = box.width;
  let height = box.width / safeRatio;
  if (height > box.height) {
    height = box.height;
    width = box.height * safeRatio;
  }
  return {
    x: box.x + (box.width - width) / 2,
    y: box.y + (box.height - height) / 2,
    width,
    height,
  };
}

// ─── Detección de slots ──────────────────────────────────────────────────────

const SUGAR_RE = /^\{\{\s*([\w-]+)\s*\}\}$/;

function slotFromCustomData(e: ComponentElement): ComponentSlotInfo | null {
  const data = (e as { customData?: { c2?: unknown; name?: unknown; maxChars?: unknown } }).customData;
  if (!data || data.c2 !== 'slot' || typeof data.name !== 'string' || !data.name) return null;
  const type = e.type === 'image' ? 'image' : e.type === 'text' ? 'text' : null;
  if (!type) return null;
  const maxChars =
    typeof data.maxChars === 'number' && Number.isFinite(data.maxChars) && data.maxChars > 0
      ? Math.round(data.maxChars)
      : undefined;
  return { name: data.name, type, elementId: e.id, maxChars };
}

/**
 * Slots de un conjunto de elementos, en orden estable (customData primero,
 * azúcar después). Con nombres repetidos gana la primera aparición: dos
 * elementos anunciando el mismo hueco sería ambigüedad, no funcionalidad.
 */
export function listSlots(elements: readonly ComponentElement[]): ComponentSlotInfo[] {
  const out: ComponentSlotInfo[] = [];
  const seen = new Set<string>();
  const push = (slot: ComponentSlotInfo) => {
    if (seen.has(slot.name)) return;
    seen.add(slot.name);
    out.push(slot);
  };

  for (const e of elements) {
    const tagged = slotFromCustomData(e);
    if (tagged) push(tagged);
  }

  for (const e of elements) {
    if (e.type !== 'text') continue;
    const match = SUGAR_RE.exec(((e as { text?: unknown }).text as string) ?? '');
    if (match) push({ name: match[1], type: 'text', elementId: e.id, implicit: true });
  }

  // Imagen implícita: solo si ningún slot de imagen fue declarado.
  if (!out.some((s) => s.type === 'image')) {
    let biggest: ComponentElement | null = null;
    for (const e of elements) {
      if (e.type !== 'image') continue;
      const area = (e.width ?? 0) * (e.height ?? 0);
      if (!biggest || area > (biggest.width ?? 0) * (biggest.height ?? 0)) biggest = e;
    }
    if (biggest && !seen.has('foto')) {
      out.push({ name: 'foto', type: 'image', elementId: biggest.id, implicit: true });
    }
  }

  return out;
}

/**
 * Manifiesto `componentMeta` derivado de la escena — lo que "Guardar como
 * componente" siembra para que la IA tenga algo que buscar desde el minuto
 * uno. La descripción la pone el autor (o la IA) después; aquí solo se
 * inventaría lo verificable: los slots.
 */
export function deriveComponentMeta(
  elements: readonly ComponentElement[],
  { description = '', tags }: { description?: string; tags?: string[] } = {},
): { description: string; tags?: string[]; slots?: Record<string, { type: 'text' | 'image'; maxChars?: number }> } {
  const slots: Record<string, { type: 'text' | 'image'; maxChars?: number }> = {};
  for (const s of listSlots(elements)) {
    slots[s.name] = { type: s.type, ...(s.maxChars ? { maxChars: s.maxChars } : {}) };
  }
  return {
    description,
    ...(tags?.length ? { tags } : {}),
    ...(Object.keys(slots).length ? { slots } : {}),
  };
}

// ─── Extracción ──────────────────────────────────────────────────────────────

function isCanvas2EditorConfig(cfg: unknown): cfg is { elements: unknown; files?: unknown; fonts?: unknown } {
  return !!cfg && typeof cfg === 'object' && !Array.isArray(cfg) && Array.isArray((cfg as { elements?: unknown }).elements);
}

function normalizeFonts(raw: unknown): CustomFontFace[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter(
    (f): f is CustomFontFace =>
      !!f && typeof f === 'object' &&
      typeof (f as { family?: unknown }).family === 'string' &&
      typeof (f as { src?: unknown }).src === 'string',
  );
}

/**
 * Extrae la página `pageIndex` (por orden visual, izquierda→derecha) de un
 * `editorConfig` de canvas2 como fragmento instanciable. Devuelve null si el
 * config no es de canvas2 o no tiene marcos: un componente sin página no es
 * instanciable y tratarlo como "todos los elementos sueltos" escondería el
 * error de autoría.
 */
export function extractComponentFragment(
  editorConfig: unknown,
  pageIndex = 0,
): ComponentFragment | null {
  if (!isCanvas2EditorConfig(editorConfig)) return null;
  const elements = (editorConfig.elements as ComponentElement[]).filter(
    (e) => !(e as { isDeleted?: boolean }).isDeleted,
  );

  const frames = elements
    .filter((e): e is ComponentElement & FrameLike => e.type === 'frame')
    .sort((a, b) => a.x - b.x);
  const frame = frames[pageIndex];
  if (!frame) return null;

  const members = elements.filter((e) => (e as { frameId?: string | null }).frameId === frame.id);

  const referenced = new Set<string>();
  for (const e of members) {
    const fileId = (e as { fileId?: unknown }).fileId;
    if (typeof fileId === 'string') referenced.add(fileId);
  }
  const files: Record<string, ComponentFileEntry> = {};
  const rawFiles = (editorConfig.files ?? {}) as Record<string, ComponentFileEntry>;
  for (const id of referenced) {
    if (rawFiles[id]) files[id] = rawFiles[id];
  }

  return {
    frame,
    members,
    files,
    fonts: normalizeFonts(editorConfig.fonts),
    pageSize: { width: frame.width, height: frame.height },
  };
}

// ─── Relleno de slots ────────────────────────────────────────────────────────

function mimeFromUrl(url: string): string {
  const clean = url.split(/[?#]/)[0].toLowerCase();
  if (clean.endsWith('.png')) return 'image/png';
  if (clean.endsWith('.webp')) return 'image/webp';
  if (clean.endsWith('.svg')) return 'image/svg+xml';
  if (clean.endsWith('.gif')) return 'image/gif';
  return 'image/jpeg';
}

/**
 * Rellena slots SOBRE elementos ya clonados (los muta — por eso solo se llama
 * desde `instantiateComponent`, nunca sobre la escena del componente).
 *
 * Texto: se reenvuelve con la medición heurística y se fija `autoResize:false`
 * para que el envoltorio calculado sea el que se pinte. Una caja que el editor
 * ajustaba a su texto (`autoResize`, la de un `{{hueco}}` escrito a mano) mide lo
 * que medía el marcador, no lo que cabe: antes de partir, se ensancha hasta la
 * página con el mismo margen al otro lado (`slotTextWidth`). Lo que crece se
 * come antes el aire de debajo y, si no basta, empuja lo de su columna
 * (`reflowBelow`): un titular de tres líneas ya no pisa el dato (studio#500).
 * Imagen: URL remota por
 * referencia — nunca bytes — y, si vienen las medidas reales, contain dentro de
 * la caja del elemento marcador; sin medidas se conserva la caja tal cual.
 */
function fillSlots(
  clones: ComponentElement[],
  files: Record<string, ComponentFileEntry>,
  values: SlotValues,
  page: FrameLike | null = null,
): { unknown: string[] } {
  if (!Object.keys(values).length) return { unknown: [] };
  // Dónde estaba cada cosa antes de rellenar: con eso se mide el aire de la plantilla.
  const before = new Map(clones.map((e) => [e.id, { y: e.y, height: e.height ?? 0 }]));
  // Antes de tocar nada: cómo va alineada cada línea de frase y el margen de la página.
  const layout = page ? pageLayout(clones, page) : null;
  const slots = listSlots(clones);
  const byName = new Map(slots.map((s) => [s.name, s]));
  const byId = new Map(clones.map((e) => [e.id, e]));
  const unknown: string[] = [];
  marcarSolapesAdrede(clones);

  for (const [name, value] of Object.entries(values)) {
    const slot = byName.get(name);
    const el = slot ? (byId.get(slot.elementId) as Record<string, unknown> | undefined) : undefined;
    if (!slot || !el) {
      unknown.push(name);
      continue;
    }

    if (slot.type === 'text') {
      const text = typeof value === 'string' ? value : value.url;
      const xAntes = el.x as number;
      const copias = copiasDe(el, clones, slots);
      const fontSize = typeof el.fontSize === 'number' ? el.fontSize : 24;
      const lineHeight = typeof el.lineHeight === 'number' ? el.lineHeight : 1.2;
      // Dentro de una caja (un botón): el ancho de la caja menos su margen, y la caja
      // crece lo que crezca el texto. Si no, la regla del ancho de la página.
      // Un texto girado (una etiqueta en vertical) no ensancha su caja: la deformaría.
      const caja = el.angle ? undefined : cajaDe(el, clones, byId);
      const margenCaja = caja ? Math.max(0, (el.x as number) - (caja.x as number)) : 0;
      const espaciadoCaja = (el.customData as { espaciado?: unknown } | undefined)?.espaciado;
      const box = caja ? anchoEnCaja(el, caja, margenCaja, text, fontSize, typeof espaciadoCaja === 'number' ? espaciadoCaja : 0, page, layout) : slotTextWidth(el, page, layout);
      // Una línea de frase guarda `textAlign: left` aunque vaya centrada o a la derecha:
      // al darle todo el ancho, se le pone la alineación que se veía en su sitio.
      const deFrase = layout?.align.get(el.id as string);
      if (deFrase && box.width > (el.width as number)) el.textAlign = deFrase;
      el.x = box.x;
      el.width = box.width;
      const width = box.width;
      // El aire entre letras del texto (em) ensancha cada glifo.
      const espaciado = (el.customData as { espaciado?: unknown } | undefined)?.espaciado;
      const factor = 0.52 + (typeof espaciado === 'number' && Number.isFinite(espaciado) ? espaciado : 0);
      const wrapped = measureWrappedText(text, { width, fontSize, lineHeight, factor });
      const antes = typeof el.height === 'number' ? el.height : 0;
      // Lo que crece se mide contra el texto de la plantilla medido igual, no contra la caja: la
      // medida es aproximada y, con el mismo texto, no puede «crecer» (batería del 10/12 con
      // las 773 plantillas de producción). Sin texto de partida, contra la caja, como antes.
      const original = typeof el.originalText === 'string' && el.originalText ? el.originalText : typeof el.text === 'string' ? el.text : '';
      const deBase = original && !/^\{\{\s*[\w-]+\s*\}\}$/.test(original) ? measureWrappedText(original, { width, fontSize, lineHeight, factor }).height : null;
      el.text = wrapped.text;
      el.originalText = text;
      el.height = deBase === null ? wrapped.height : Math.max(0, antes + (wrapped.height - deBase));
      el.autoResize = false;
      if (caja && (el.height as number) > antes) caja.height = (caja.height as number) + ((el.height as number) - antes);
      // Un título en relieve son copias apiladas del mismo texto: cambian con su hueco.
      for (const c of copias) {
        c.text = el.text;
        c.originalText = text;
        c.x = (c.x as number) + ((el.x as number) - xAntes);
        c.width = el.width;
        c.height = el.height;
        c.textAlign = el.textAlign;
        c.autoResize = false;
      }
    } else {
      const image = typeof value === 'string' ? { url: value } : value;
      if (!image.url) {
        unknown.push(name);
        continue;
      }
      const fileId = createId('file');
      files[fileId] = {
        id: fileId,
        dataURL: image.url,
        mimeType: mimeFromUrl(image.url),
        created: Date.now(),
      } as ComponentFileEntry;
      el.fileId = fileId;
      if (image.w && image.h) {
        const box = {
          x: el.x as number,
          y: el.y as number,
          width: el.width as number,
          height: el.height as number,
        };
        Object.assign(el, fitImageInBox(image.w / image.h, box));
      }
      el.crop = null;
    }
  }

  reflowBelow(clones, before);
  return { unknown };
}

/**
 * Las copias de un hueco de texto: textos que no son hueco, de su mismo grupo y con el
 * mismo texto de ejemplo. Es como se hace un título en relieve o con sombra.
 */
function copiasDe(el: Record<string, unknown>, clones: ComponentElement[], slots: ComponentSlotInfo[]): Record<string, unknown>[] {
  const grupos = (el.groupIds as string[] | undefined) ?? [];
  const texto = el.text;
  if (!grupos.length || typeof texto !== 'string' || !texto) return [];
  const huecos = new Set(slots.map((s) => s.elementId));
  return (clones as unknown as Record<string, unknown>[]).filter(
    (c) => c !== el && c.type === 'text' && !huecos.has(c.id as string) && c.text === texto && ((c.groupIds as string[] | undefined) ?? []).some((g) => grupos.includes(g)),
  );
}

/**
 * Los textos que ya se pisan en la plantilla (un número grande sobre una banda, un relieve)
 * lo hacen adrede: cada uno guarda con quién, para que el comprobador no lo cuente como fallo.
 */
function marcarSolapesAdrede(clones: ComponentElement[]): void {
  const textos = (clones as unknown as Record<string, unknown>[]).filter((e) => e.type === 'text' && !e.isDeleted);
  const caja = (e: Record<string, unknown>) => ({ x: e.x as number, y: e.y as number, w: (e.width as number) ?? 0, h: (e.height as number) ?? 0 });
  for (const a of textos) {
    const ca = caja(a);
    const con = textos.filter((b) => {
      if (b === a) return false;
      const cb = caja(b);
      return Math.min(ca.x + ca.w, cb.x + cb.w) - Math.max(ca.x, cb.x) > 4 && Math.min(ca.y + ca.h, cb.y + cb.h) - Math.max(ca.y, cb.y) > 4;
    });
    if (con.length) a.customData = { ...((a.customData as object | undefined) ?? {}), pisaAdrede: con.map((b) => b.id as string) };
  }
}

/**
 * La caja de un texto, si va dentro de una: su contenedor (`containerId`) o, como
 * guarda el motor los botones, un rectángulo de su mismo grupo que lo envuelve.
 */
function cajaDe(
  el: Record<string, unknown>,
  clones: ComponentElement[],
  byId: Map<string, ComponentElement>,
): Record<string, unknown> | undefined {
  if (typeof el.containerId === 'string') return byId.get(el.containerId) as Record<string, unknown> | undefined;
  const grupo = (el.groupIds as string[] | undefined)?.at(0);
  if (!grupo) return undefined;
  const n = (v: unknown) => (typeof v === 'number' ? v : 0);
  // La más pequeña que lo envuelve: un número en su cuadrado, no la loseta entera de alrededor.
  const cajas = (clones as unknown as Array<Record<string, unknown>>).filter(
    (r) =>
      r !== el &&
      r.type === 'rectangle' &&
      (r.groupIds as string[] | undefined)?.at(0) === grupo &&
      n(r.x) <= n(el.x) + 0.5 &&
      n(r.y) <= n(el.y) + 0.5 &&
      n(r.x) + n(r.width) >= n(el.x) + n(el.width) - 0.5 &&
      n(r.y) + n(r.height) >= n(el.y) + n(el.height) - 0.5,
  );
  return cajas.sort((a, b) => n(a.width) * n(a.height) - n(b.width) * n(b.height))[0];
}

/**
 * El ancho de un texto dentro de su caja (un botón). La caja se ensancha para que el
 * texto quepa en una línea, hacia la derecha hasta el margen de la página (por los
 * dos lados si está centrada en ella); si ni así cabe, el texto se parte en ese
 * ancho máximo. Nunca encoge. Cambia la caja; devuelve dónde va el texto.
 */
function anchoEnCaja(
  el: Record<string, unknown>,
  caja: Record<string, unknown>,
  margenCaja: number,
  text: string,
  fontSize: number,
  espaciado: number,
  page: FrameLike | null,
  layout: { margin: number | null } | null,
): { x: number; width: number } {
  const n = (v: unknown) => (typeof v === 'number' ? v : 0);
  const dentro = Math.max(n(el.width), n(caja.width) - 2 * margenCaja);
  const necesita = Math.ceil(Math.max(...text.split('\n').map((l) => l.length)) * fontSize * (0.52 + espaciado)) + 2;
  if (!page || necesita <= dentro) return { x: n(caja.x) + margenCaja, width: dentro };
  const margen = layout?.margin ?? n(caja.x) - page.x;
  const izquierda = n(caja.x) - page.x;
  const derecha = page.x + page.width - (n(caja.x) + n(caja.width));
  const centrada = Math.abs(izquierda - derecha) < 2;
  const maxCaja = centrada ? page.width - 2 * Math.min(izquierda, margen) : page.width - izquierda - Math.min(derecha, margen);
  const cajaNueva = Math.max(n(caja.width), Math.min(maxCaja, necesita + 2 * margenCaja));
  if (centrada) caja.x = n(caja.x) - (cajaNueva - n(caja.width)) / 2;
  caja.width = cajaNueva;
  return { x: n(caja.x) + margenCaja, width: cajaNueva - 2 * margenCaja };
}

type Alineacion = 'left' | 'center' | 'right';

/**
 * Lo que hace falta saber de la página antes de rellenar. `margin`: el margen de
 * contenido, el menor hueco a la izquierda de lo que no va a sangre. `align`: cómo
 * va cada línea de una frase del motor (`customData.c2: 'frase'`), que se guarda
 * con `textAlign: left` aunque la frase vaya centrada o a la derecha: se ve en sus
 * líneas (mismo centro, centrada; mismo borde derecho, a la derecha) o, con una
 * sola, en sus márgenes.
 */
function pageLayout(clones: ComponentElement[], page: FrameLike): { margin: number | null; align: Map<string, Alineacion> } {
  const num = (v: unknown) => (typeof v === 'number' ? v : 0);
  const els = clones as unknown as Array<Record<string, unknown> & { id: string }>;
  const lefts = els.filter((e) => e.type !== 'frame' && num(e.x) - page.x > 1).map((e) => num(e.x) - page.x);
  const margin = lefts.length ? Math.min(...lefts) : null;
  const align = new Map<string, Alineacion>();
  const frases = els.filter((e) => e.type === 'text' && (e.customData as { c2?: unknown } | undefined)?.c2 === 'frase');
  const porGrupo = new Map<string, typeof frases>();
  for (const e of frases) {
    const g = (e.groupIds as string[] | undefined)?.at(-1) ?? e.id;
    porGrupo.set(g, [...(porGrupo.get(g) ?? []), e]);
  }
  for (const lineas of porGrupo.values()) {
    const izq = lineas.map((e) => num(e.x));
    const der = lineas.map((e) => num(e.x) + num(e.width));
    const centros = lineas.map((e) => num(e.x) + num(e.width) / 2);
    const iguales = (v: number[]) => Math.max(...v) - Math.min(...v) < 2;
    let a: Alineacion = 'left';
    if (lineas.length > 1 && !iguales(izq)) a = iguales(der) ? 'right' : iguales(centros) ? 'center' : 'left';
    else if (lineas.length === 1) {
      const left = izq[0] - page.x;
      const right = page.x + page.width - der[0];
      a = Math.abs(left - right) < 2 ? 'center' : margin !== null && right < left && Math.abs(right - margin) < 2 ? 'right' : 'left';
    }
    for (const e of lineas) align.set(e.id, a);
  }
  return { margin, align };
}

/**
 * El ancho en el que se parte un texto de hueco. Uno que el autor fijó
 * (`autoResize: false`) o que vive dentro de un contenedor se respeta. Uno que
 * el editor ajustaba a su texto se ensancha hasta la página: a la izquierda,
 * con el mismo margen al otro lado; a la derecha, igual desde su borde derecho;
 * centrado, por los dos lados hasta el margen de contenido de la página (el suyo
 * propio, en un hueco centrado, es todo lo que le sobra al marcador). Nunca encoge.
 */
function slotTextWidth(
  el: Record<string, unknown>,
  page: FrameLike | null,
  layout: { margin: number | null; align: Map<string, Alineacion> } | null = null,
): { x: number; width: number } {
  const x = typeof el.x === 'number' ? el.x : 0;
  const width = typeof el.width === 'number' ? el.width : 400;
  if (!page || el.autoResize === false || el.containerId) return { x, width };
  const left = x - page.x;
  const right = page.x + page.width - (x + width);
  if (left < 0 || right < 0) return { x, width };
  const align = layout?.align.get(el.id as string) ?? (el.textAlign as Alineacion | undefined) ?? 'left';
  if (align === 'right') {
    const wide = page.width - 2 * right;
    return wide > width ? { x: x + width - wide, width: wide } : { x, width };
  }
  if (align === 'center') {
    // Centrado en la página: hasta el margen de contenido. Si no, por los dos lados con su
    // propio centro, hasta el menor de sus dos márgenes.
    const enLaPagina = Math.abs(left - right) < 2;
    const margin = enLaPagina ? Math.min(left, layout?.margin ?? Infinity) : Math.min(left, right);
    const wide = page.width - 2 * margin;
    return wide > width ? { x: x - (wide - width) / 2, width: wide } : { x, width };
  }
  const wide = page.width - 2 * left;
  return wide > width ? { x, width: wide } : { x, width };
}

/**
 * Lo que un hueco creció se come antes el aire de debajo y, si no basta, baja lo
 * que tenía debajo en su columna (se solapa en horizontal). Entre una cosa y la
 * de debajo queda al menos la mitad del aire que había en la plantilla: dos
 * pegados (las dos líneas de un titular) bajan juntos, y un dato con 300 px de
 * aire hasta la fuente crece dentro de ese aire sin mover nada. De arriba abajo,
 * en cascada. Lo que encoge no sube nada, el marco no se toca, un texto dentro de
 * su caja va con ella y lo que empuja a un grupo desde fuera lo baja entero.
 */
function reflowBelow(clones: ComponentElement[], before: Map<string, { y: number; height: number }>): void {
  const num = (v: unknown) => (typeof v === 'number' ? v : 0);
  const items = (clones as unknown as Array<Record<string, unknown> & { id: string }>).filter((e) => e.type !== 'frame');
  const was = (e: { id: string }) => before.get(e.id) ?? { y: 0, height: 0 };
  const sorted = [...items].sort((a, b) => was(a).y - was(b).y);
  const shift = new Map<string, number>();
  // El grupo de cada uno (el más de fuera) y lo que empujan al grupo desde fuera: eso baja
  // a todos sus miembros. Dentro del grupo cada uno empuja al de debajo como cualquier otro
  // (las dos líneas de un titular); si eso contara como «el grupo baja», el de arriba
  // bajaría también y se volverían a pisar.
  const grupoDe = (e: Record<string, unknown>) => (e.groupIds as string[] | undefined)?.at(-1);
  const desdeFuera = new Map<string, number>();
  for (const e of sorted) {
    const top = was(e).y;
    const g = grupoDe(e);
    const container = typeof e.containerId === 'string' ? shift.get(e.containerId) : undefined;
    let s = container ?? 0;
    let fuera = 0;
    if (container === undefined) {
      const left = num(e.x);
      const right = left + num(e.width);
      for (const a of sorted) {
        if (a === e || !shift.has(a.id)) continue;
        const bottomBefore = was(a).y + was(a).height;
        if (bottomBefore > top + 0.5) continue;
        const aLeft = num(a.x);
        if (!(aLeft < right && aLeft + num(a.width) > left)) continue;
        const keep = Math.max(0, top - bottomBefore) / 2;
        const empuje = num(a.y) + num(a.height) + keep - top;
        s = Math.max(s, empuje);
        if (!g || grupoDe(a) !== g) fuera = Math.max(fuera, empuje);
      }
    }
    if (g) {
      s = Math.max(s, desdeFuera.get(g) ?? 0);
      desdeFuera.set(g, Math.max(desdeFuera.get(g) ?? 0, fuera));
    }
    shift.set(e.id, s);
    if (s > 0) e.y = top + s;
  }
  // Un miembro de arriba que se procesó antes de que empujaran al grupo desde fuera, también baja.
  for (const e of items) {
    const g = grupoDe(e);
    const s = g ? desdeFuera.get(g) ?? 0 : 0;
    if (s > (shift.get(e.id) ?? 0)) e.y = was(e).y + s;
  }
}

// ─── Instanciación ───────────────────────────────────────────────────────────

export interface InstantiatedComponent {
  /** Marco clonado primero, miembros después — listos para concatenar. */
  elements: ComponentElement[];
  /** Ficheros nuevos (ids recién acuñados) que la escena destino debe adoptar. */
  files: Record<string, ComponentFileEntry>;
  /** Tipografías del componente, para fusionar en `editorConfig.fonts`. */
  fonts: CustomFontFace[];
  pageId: string;
  pageSize: { width: number; height: number };
  /** Slots pedidos que el componente no tiene — se reporta, no se inventa. */
  unknownSlots: string[];
}

/**
 * Clona el fragmento con identidad fresca (elementos Y ficheros), lo desplaza
 * a (dx, dy) y rellena los slots. Puro: el resultado se integra después, sea
 * vía `commitElements` (navegador) o concatenando en `editorConfig` (worker).
 */
export function instantiateComponent(
  fragment: ComponentFragment,
  { slots = {}, dx = 0, dy = 0, origen }: { slots?: SlotValues; dx?: number; dy?: number; origen?: string } = {},
): InstantiatedComponent {
  const fileIdMap = new Map<string, string>();
  const { clones, idMap } = cloneSceneElements([fragment.frame, ...fragment.members], {
    dx,
    dy,
    fileIdMap,
  });

  const files: Record<string, ComponentFileEntry> = {};
  for (const [oldId, newId] of fileIdMap) {
    const entry = fragment.files[oldId];
    if (entry) files[newId] = { ...entry, id: newId } as ComponentFileEntry;
  }

  const page = (clones.find((e) => e.type === 'frame') ?? null) as (ComponentElement & FrameLike) | null;
  const { unknown } = fillSlots(clones, files, slots, page);
  // La página recuerda de qué plantilla viene y con qué huecos: con eso se rehace
  // igual otro día con otros textos (`replacePageWithComponent`, studio#500).
  if (origen && page) {
    const frameData = (page as { customData?: Record<string, unknown> }).customData;
    (page as { customData?: Record<string, unknown> }).customData = { ...(frameData ?? {}), plantilla: { id: origen, huecos: slots } };
  }

  return {
    elements: clones,
    files,
    fonts: fragment.fonts,
    pageId: idMap.get(fragment.frame.id)!,
    pageSize: fragment.pageSize,
    unknownSlots: unknown,
  };
}

// ─── Composición server-side ─────────────────────────────────────────────────

/**
 * Añade un componente como página nueva AL FINAL de un `editorConfig` de
 * canvas2, sin API de Excalidraw: es la mitad del motor que usa el endpoint
 * `/insert-component` (y por él, la IA vía MCP).
 *
 * No re-empaqueta las páginas existentes — solo coloca la nueva tras la última
 * (mismo `PAGE_GAP`), fusiona ficheros (los ids son recién acuñados: no puede
 * haber colisión) y deduplica tipografías. Devuelve null si el config no es de
 * canvas2: el endpoint convierte eso en un 400, no en una página perdida.
 */
export function appendComponentToEditorConfig(
  editorConfig: unknown,
  fragment: ComponentFragment,
  { slots = {}, origen }: { slots?: SlotValues; origen?: string } = {},
): {
  editorConfig: { elements: ComponentElement[]; appState: unknown; files: Record<string, ComponentFileEntry>; fonts?: CustomFontFace[] };
  pages: number;
  pageId: string;
  unknownSlots: string[];
} | null {
  if (!isCanvas2EditorConfig(editorConfig)) return null;
  const elements = (editorConfig.elements as ComponentElement[]).filter(
    (e) => !(e as { isDeleted?: boolean }).isDeleted,
  );

  const frames = elements
    .filter((e): e is ComponentElement & FrameLike => e.type === 'frame')
    .sort((a, b) => a.x - b.x);
  const last = frames[frames.length - 1] ?? null;

  // Tras la última página; en un lienzo aún sin páginas, donde estaba el marco
  // del componente (0 arbitrario sería igual de válido, esto conserva autoría).
  const dx = last ? last.x + last.width + PAGE_GAP - fragment.frame.x : 0;
  const dy = last ? last.y - fragment.frame.y : 0;

  const instance = instantiateComponent(fragment, { slots, dx, dy, origen });

  const existingFiles = ((editorConfig as { files?: unknown }).files ?? {}) as Record<string, ComponentFileEntry>;
  const existingFonts = normalizeFonts((editorConfig as { fonts?: unknown }).fonts);
  const mergedFonts = dedupeFontFaces([...existingFonts, ...instance.fonts]);

  return {
    editorConfig: {
      ...(editorConfig as object),
      elements: [...elements, ...instance.elements],
      appState: (editorConfig as { appState?: unknown }).appState ?? {},
      files: { ...existingFiles, ...instance.files },
      ...(mergedFonts.length ? { fonts: mergedFonts } : {}),
    },
    pages: frames.length + 1,
    pageId: instance.pageId,
    unknownSlots: instance.unknownSlots,
  };
}

// ─── Rehacer una página desde su plantilla ───────────────────────────────────

/** De qué plantilla viene una página y con qué huecos se rellenó; null si no viene de ninguna. */
export function pageTemplateOrigin(
  editorConfig: unknown,
  pageId: string,
): { id: string; huecos: SlotValues } | null {
  if (!isCanvas2EditorConfig(editorConfig)) return null;
  const frame = (editorConfig.elements as ComponentElement[]).find(
    (e) => e.id === pageId && e.type === 'frame' && !(e as { isDeleted?: boolean }).isDeleted,
  );
  const origen = (frame as { customData?: { plantilla?: unknown } } | undefined)?.customData?.plantilla as
    | { id?: unknown; huecos?: unknown }
    | undefined;
  if (!origen || typeof origen.id !== 'string' || !origen.id) return null;
  const huecos = origen.huecos && typeof origen.huecos === 'object' && !Array.isArray(origen.huecos) ? (origen.huecos as SlotValues) : {};
  return { id: origen.id, huecos };
}

/**
 * Rehace una página desde su plantilla, en su sitio: quita la página (su marco,
 * lo que tiene dentro y los ficheros que solo usaba ella) y pone una instancia
 * nueva del componente con esos huecos, donde estaba y en el mismo orden. Es
 * «actualizar la historia del día» sin que la composición se vaya deslizando
 * con los días: siempre sale como la plantilla (studio#500). Lo retocado a mano
 * en esa página se pierde a propósito. Null si el config no es de canvas2 o la
 * página no existe.
 */
export function replacePageWithComponent(
  editorConfig: unknown,
  pageId: string,
  fragment: ComponentFragment,
  { slots = {}, origen }: { slots?: SlotValues; origen?: string } = {},
): {
  editorConfig: { elements: ComponentElement[]; appState: unknown; files: Record<string, ComponentFileEntry>; fonts?: CustomFontFace[] };
  pages: number;
  pageId: string;
  unknownSlots: string[];
} | null {
  if (!isCanvas2EditorConfig(editorConfig)) return null;
  const elements = (editorConfig.elements as ComponentElement[]).filter(
    (e) => !(e as { isDeleted?: boolean }).isDeleted,
  );
  const old = elements.find((e): e is ComponentElement & FrameLike => e.id === pageId && e.type === 'frame');
  if (!old) return null;
  const isOld = (e: ComponentElement) => e.id === pageId || (e as { frameId?: string | null }).frameId === pageId;
  const at = elements.findIndex(isOld);
  const kept = elements.filter((e) => !isOld(e));

  const instance = instantiateComponent(fragment, { slots, dx: old.x - fragment.frame.x, dy: old.y - fragment.frame.y, origen });

  // Los ficheros que solo usaba la página que se va, fuera; los demás se quedan.
  const used = new Set<string>();
  for (const e of kept) {
    const fileId = (e as { fileId?: unknown }).fileId;
    if (typeof fileId === 'string') used.add(fileId);
  }
  const gone = new Set<string>();
  for (const e of elements) {
    const fileId = (e as { fileId?: unknown }).fileId;
    if (isOld(e) && typeof fileId === 'string' && !used.has(fileId)) gone.add(fileId);
  }
  const existingFiles = ((editorConfig as { files?: unknown }).files ?? {}) as Record<string, ComponentFileEntry>;
  const files = Object.fromEntries(Object.entries(existingFiles).filter(([id]) => !gone.has(id)));
  const mergedFonts = dedupeFontFaces([...normalizeFonts((editorConfig as { fonts?: unknown }).fonts), ...instance.fonts]);
  const before = elements.slice(0, at).filter((e) => !isOld(e));
  const after = elements.slice(at).filter((e) => !isOld(e));

  return {
    editorConfig: {
      ...(editorConfig as object),
      elements: [...before, ...instance.elements, ...after],
      appState: (editorConfig as { appState?: unknown }).appState ?? {},
      files: { ...files, ...instance.files },
      ...(mergedFonts.length ? { fonts: mergedFonts } : {}),
    },
    pages: elements.filter((e) => e.type === 'frame').length,
    pageId: instance.pageId,
    unknownSlots: instance.unknownSlots,
  };
}
