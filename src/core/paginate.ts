import {
  convertToExcalidrawElements,
  type ExcalidrawImperativeAPI,
  type SceneElement,
} from './excal';
import { commitElements, patchElement, type CaptureMode } from './mutate';
import { buildPageBackground } from './background';
import { elementsBounds, scaled } from './bounds';
import { packPagesInArray, renumberPagesInArray, type PageSize } from './pages';
import { PAGE_GAP } from './layout';
import { resolvePageNames, type PageNames } from './pageNames';

/**
 * Convertir una escena SIN estructura de páginas en un documento paginado.
 *
 * El modelo de páginas de canvas2 son marcos de Excalidraw (ver pages.ts), pero
 * hay dos formas habituales de acabar con una escena que NO los tiene:
 *
 *  - un diseño traído de fuera (importar un .excalidraw, pegar un carrusel
 *    entero, arrastrar seis imágenes al lienzo): todo queda suelto en el plano
 *    infinito. La tira de páginas sale vacía, exportar "la página actual" no
 *    exporta nada y el guardado registra `pages: 0`.
 *  - marcos dibujados a mano con la herramienta de Excalidraw: son páginas de
 *    verdad, pero sin papel, sin numerar y sin alinear en la fila.
 *
 * La agrupación es por SOLAPE de las cajas (cierre transitivo): cada slide de
 * un carrusel cae en su propio grupo, y el título escrito encima de una imagen
 * viaja con ella porque la solapa. Los grupos de Excalidraw y los textos
 * anclados a un contenedor se unen también por su vínculo explícito, que es más
 * fiable que la geometría cuando el texto sobresale del recuadro. Un diagrama (lo
 * que unen las flechas) y los trazos a mano son un dibujo, no una página por pieza.
 *
 * NO inventa contenido ni recorta: si un grupo es más grande que la página, se
 * reduce proporcionalmente para que quepa entero (nunca se amplía — estirar una
 * imagen por encima de su tamaño la emborrona sin ganar nada).
 */

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

function boxOf(el: SceneElement): Box {
  const [x, y, right, bottom] = elementsBounds([el]);
  return { x, y, width: right - x, height: bottom - y };
}

function unionBox(boxes: readonly Box[]): Box {
  const x = Math.min(...boxes.map((b) => b.x));
  const y = Math.min(...boxes.map((b) => b.y));
  const right = Math.max(...boxes.map((b) => b.x + b.width));
  const bottom = Math.max(...boxes.map((b) => b.y + b.height));
  return { x, y, width: right - x, height: bottom - y };
}

function overlaps(a: Box, b: Box): boolean {
  return (
    a.x < b.x + b.width &&
    b.x < a.x + a.width &&
    a.y < b.y + b.height &&
    b.y < a.y + a.height
  );
}

/** Lo que separa dos cajas; 0 si se tocan. */
function gapBetween(a: Box, b: Box): number {
  const x = Math.max(0, a.x - b.x - b.width, b.x - a.x - a.width);
  const y = Math.max(0, a.y - b.y - b.height, b.y - a.y - a.height);
  return Math.hypot(x, y);
}

/**
 * Elementos que NO pertenecen a ninguna página: ni son marcos ni están dentro
 * de uno. Son los candidatos a agruparse en páginas nuevas.
 */
export function looseElements(elements: readonly SceneElement[]): SceneElement[] {
  return elements.filter((e) => e.type !== 'frame' && !e.frameId);
}

/**
 * Cuánto se agranda la caja de una página candidata para decidir si un satélite
 * le pertenece: un cuarto de su tamaño por cada lado.
 */
const SATELLITE_REACH = 0.25;

/**
 * Un grupo es SATÉLITE si su área no llega a esta fracción de la del grupo más
 * grande. El salto real que separa un slide de su rótulo es de dos órdenes de
 * magnitud (205.000 px² frente a 5.400), así que el umbral no está peleado con
 * ningún caso realista.
 */
const SATELLITE_MAX_AREA = 0.15;

/**
 * Los rótulos vuelven con su slide.
 *
 * El solape no basta: en un guion de carrusel el número de slide ("01 ·
 * Portada") se escribe UNA MIGA por encima del recuadro, sin llegar a tocarlo,
 * y sin esto cada rótulo se convertía en su propia página — un carrusel de 11
 * slides salía en 22 páginas, alternando slide y rótulo.
 *
 * La regla no es la distancia a secas, que dependería de lo apretada que esté
 * la rejilla: un grupo minúsculo comparado con el mayor se considera adorno y se
 * pega a la página CANDIDATA más cercana que lo tenga a tiro (su caja agrandada
 * un cuarto contiene el centro del satélite). Si ninguna lo alcanza, el satélite
 * se queda como página propia: es mejor una página de más que tragarse un
 * elemento en la equivocada.
 */
function absorbSatellites(groups: Map<number, number[]>, boxes: readonly Box[]): void {
  if (groups.size < 2) return;

  const entries = [...groups.entries()].map(([root, indices]) => ({
    root,
    indices,
    box: unionBox(indices.map((i) => boxes[i])),
  }));
  const areas = entries.map((e) => e.box.width * e.box.height);
  const maxArea = Math.max(...areas);
  if (maxArea <= 0) return;

  const anfitriones = entries.filter((_, i) => areas[i] >= maxArea * SATELLITE_MAX_AREA);
  const satelites = entries.filter((_, i) => areas[i] < maxArea * SATELLITE_MAX_AREA);
  if (anfitriones.length === 0 || satelites.length === 0) return;

  const centro = (b: Box) => ({ x: b.x + b.width / 2, y: b.y + b.height / 2 });

  for (const satelite of satelites) {
    const c = centro(satelite.box);
    let elegido: (typeof anfitriones)[number] | null = null;
    let mejor = Infinity;
    for (const anfitrion of anfitriones) {
      const { box } = anfitrion;
      const margenX = box.width * SATELLITE_REACH;
      const margenY = box.height * SATELLITE_REACH;
      const alcanza =
        c.x >= box.x - margenX &&
        c.x <= box.x + box.width + margenX &&
        c.y >= box.y - margenY &&
        c.y <= box.y + box.height + margenY;
      if (!alcanza) continue;
      const h = centro(box);
      const d = (c.x - h.x) ** 2 + (c.y - h.y) ** 2;
      if (d < mejor) {
        mejor = d;
        elegido = anfitrion;
      }
    }
    if (!elegido) continue;
    elegido.indices.push(...satelite.indices);
    groups.delete(satelite.root);
  }
}

const isStroke = (e: SceneElement) => e.type === 'arrow' || e.type === 'line' || e.type === 'freedraw';

/** Con tantas piezas (sin contar trazos ni los textos de dentro de una forma), un grupo es un slide y no la caja de un diagrama. */
const SLIDE_PIECES = 3;

/**
 * Los dibujos, en una página: lo que une una flecha va junto, y con ello lo que
 * tiene al lado; un trazo solo no es una página, va con lo más cercano. Una flecha
 * entre dos slides no los junta.
 */
function joinDrawings(groups: Map<number, number[]>, boxes: readonly Box[], loose: readonly SceneElement[], find: (i: number) => number): void {
  const boxOfGroup = (root: number) => unionBox(groups.get(root)!.map((i) => boxes[i]));
  const slides = new Set([...groups].filter(([, indices]) =>
    indices.filter((i) => !isStroke(loose[i]) && !(loose[i] as { containerId?: string | null }).containerId).length >= SLIDE_PIECES,
  ).map(([root]) => root));
  const joined = new Map<number, number>();
  const home = (root: number): number => (joined.has(root) ? home(joined.get(root)!) : root);
  const join = (from: number, to: number) => {
    groups.get(to)!.push(...groups.get(from)!);
    groups.delete(from);
    joined.set(from, to);
    if (slides.has(from)) slides.add(to);
  };

  const indexById = new Map(loose.map((e, i) => [e.id, i]));
  const diagrams = new Set<number>();
  loose.forEach((el, i) => {
    const { startBinding, endBinding } = el as { startBinding?: { elementId: string } | null; endBinding?: { elementId: string } | null };
    for (const end of [startBinding, endBinding]) {
      const j = end ? indexById.get(end.elementId) : undefined;
      if (j === undefined) continue;
      const [a, b] = [home(find(i)), home(find(j))];
      if (a === b || (slides.has(a) && slides.has(b))) continue;
      join(a, b);
      if (diagrams.delete(a) || !isStroke(loose[a])) diagrams.add(b);
    }
  });

  for (const root of [...groups.keys()]) {
    if (!groups.has(root) || !groups.get(root)!.every((i) => isStroke(loose[i]))) continue;
    const box = boxOfGroup(root);
    const others = [...groups.keys()].filter((r) => r !== root);
    if (others.length) join(root, others.reduce((x, y) => (gapBetween(box, boxOfGroup(y)) < gapBetween(box, boxOfGroup(x)) ? y : x)));
  }

  for (const diagram of diagrams) {
    for (let more = groups.has(diagram); more; ) {
      const box = boxOfGroup(diagram);
      const near = [...groups.keys()].filter((r) => {
        if (r === diagram || slides.has(r)) return false;
        const other = boxOfGroup(r);
        return other.width * other.height <= box.width * box.height && gapBetween(box, other) <= Math.max(box.width, box.height) / 2;
      });
      near.forEach((r) => join(r, diagram));
      more = near.length > 0;
    }
  }
}

/**
 * PURA: reparte los elementos sueltos en grupos —un grupo, una página futura—
 * y los devuelve en orden de lectura (por filas, y dentro de cada fila de
 * izquierda a derecha).
 *
 * Se exporta para poder testear la agrupación sin montar el editor: es la única
 * parte con criterio discutible de toda la conversión.
 */
export function clusterLooseElements(loose: readonly SceneElement[]): SceneElement[][] {
  if (loose.length === 0) return [];

  const parent = loose.map((_, i) => i);
  const find = (i: number): number => {
    let root = i;
    while (parent[root] !== root) root = parent[root];
    // Compresión de caminos: sin ella, una tira larga de elementos encadenados
    // degrada a O(n) por consulta.
    let cur = i;
    while (parent[cur] !== root) {
      const next = parent[cur];
      parent[cur] = root;
      cur = next;
    }
    return root;
  };
  const union = (a: number, b: number) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent[rb] = ra;
  };

  const indexById = new Map(loose.map((e, i) => [e.id, i]));

  // 1. Vínculos EXPLÍCITOS. Van primero porque no dependen de la geometría: un
  //    texto anclado que sobresale de su recuadro, o un grupo de Excalidraw con
  //    dos piezas separadas, se partirían si solo mirásemos el solape.
  const byGroup = new Map<string, number[]>();
  loose.forEach((el, i) => {
    const container = (el as { containerId?: string | null }).containerId;
    if (container) {
      const j = indexById.get(container);
      if (j !== undefined) union(i, j);
    }
    for (const gid of (el as { groupIds?: readonly string[] }).groupIds ?? []) {
      const bucket = byGroup.get(gid);
      if (bucket) bucket.push(i);
      else byGroup.set(gid, [i]);
    }
  });
  for (const bucket of byGroup.values()) {
    for (let k = 1; k < bucket.length; k += 1) union(bucket[0], bucket[k]);
  }

  // 2. Solape geométrico, por pares. Cuadrático, pero sobre los elementos
  //    SUELTOS de un diseño: son decenas, no millones, y se ejecuta una vez por
  //    conversión (no en cada render).
  const boxes = loose.map(boxOf);
  for (let i = 0; i < loose.length; i += 1) {
    for (let j = i + 1; j < loose.length; j += 1) {
      if (find(i) !== find(j) && overlaps(boxes[i], boxes[j])) union(i, j);
    }
  }

  const groups = new Map<number, number[]>();
  loose.forEach((_, i) => {
    const root = find(i);
    const bucket = groups.get(root);
    if (bucket) bucket.push(i);
    else groups.set(root, [i]);
  });

  joinDrawings(groups, boxes, loose, find);
  absorbSatellites(groups, boxes);

  // Orden de lectura: se abren filas por solape VERTICAL. Un carrusel en línea
  // da una sola fila (izquierda → derecha, que es el orden de los slides); una
  // rejilla da tantas filas como tenga, cada una ordenada por x. Ordenar solo
  // por x mezclaría las filas de una rejilla; solo por y, los slides de una
  // fila quedarían en el orden accidental de sus coordenadas.
  const clusters = [...groups.values()].map((indices) => ({
    elements: indices.map((i) => loose[i]),
    box: unionBox(indices.map((i) => boxes[i])),
  }));
  clusters.sort((a, b) => a.box.y - b.box.y);

  const rows: { bottom: number; items: typeof clusters }[] = [];
  for (const cluster of clusters) {
    const row = rows[rows.length - 1];
    if (row && cluster.box.y < row.bottom) {
      row.items.push(cluster);
      row.bottom = Math.max(row.bottom, cluster.box.y + cluster.box.height);
    } else {
      rows.push({ bottom: cluster.box.y + cluster.box.height, items: [cluster] });
    }
  }

  return rows.flatMap((row) =>
    row.items.sort((a, b) => a.box.x - b.box.x).map((c) => c.elements),
  );
}

export interface PaginateOptions {
  /**
   * Tamaño de las páginas nuevas. Sin él se usa el del grupo más grande, que
   * para un carrusel de slides iguales es exactamente el del slide — así la
   * conversión no reencuadra nada cuando no hace falta.
   */
  pageSize?: PageSize;
  /**
   * Permitir AMPLIAR un grupo más pequeño que la página, además de reducir el
   * que no cabe.
   *
   * Por defecto no: cuando el tamaño se deduce del propio contenido, ampliar
   * solo emborronaría las imágenes sin ganar nada. Cuando el tamaño lo IMPONE
   * quien llama —el menú, que hereda el de la página activa— la intención es
   * llenar ese lienzo, y es justo lo que hace `resizePage` al cambiar el tamaño
   * de una página con "Escalar el contenido" marcado. Mismo gesto, misma
   * respuesta.
   */
  scaleUp?: boolean;
  /** Color del papel de las páginas nuevas. */
  paperColor?: string;
  /** Cómo se llaman las páginas nuevas (ver `pageNames.ts`); sin él, las de serie. */
  names?: PageNames;
}

const PAPER_COLOR = '#ffffff';

export interface PaginateResult {
  elements: readonly SceneElement[];
  /** Páginas creadas a partir de elementos sueltos. */
  created: number;
  /** Total de páginas del documento después de convertir. */
  total: number;
  /** La primera página con lo que estaba suelto. */
  first: string | null;
}

/**
 * PURA: devuelve la escena ya paginada, empaquetada y renumerada. No toca el
 * editor — quien la aplica es {@link convertToPages}, en UN solo commit.
 */
export function paginateSceneInArray(
  elements: readonly SceneElement[],
  opts: PaginateOptions = {},
): PaginateResult {
  const existingFrames = elements
    .filter((e) => e.type === 'frame')
    .slice()
    .sort((a, b) => a.x - b.x);
  const loose = looseElements(elements);
  const clusters = clusterLooseElements(loose);

  if (clusters.length === 0) {
    // Sin nada suelto no hay páginas que crear, pero sí que ordenar: es el caso
    // de los marcos dibujados a mano, que existen desalineados y sin numerar.
    const order = existingFrames.map((f) => f.id);
    let next = packPagesInArray(elements, order);
    next = renumberPagesInArray(next, order);
    return { elements: next, created: 0, total: existingFrames.length, first: null };
  }

  const boxes = clusters.map((c) => unionBox(c.map(boxOf)));
  const pageSize: PageSize = opts.pageSize ?? {
    width: Math.round(Math.max(...boxes.map((b) => b.width))),
    height: Math.round(Math.max(...boxes.map((b) => b.height))),
  };

  // Las páginas nuevas arrancan a la derecha de las que ya hubiera; el
  // empaquetado final las alinea de todas formas, pero partir de una posición
  // coherente evita que el commit las haga aparecer encima de las existentes.
  const y = existingFrames[0]?.y ?? 0;
  let cursor = existingFrames.length
    ? Math.max(...existingFrames.map((f) => f.x + f.width)) + PAGE_GAP
    : 0;

  const looseIds = new Set(loose.map((e) => e.id));
  const out: SceneElement[] = elements.filter((e) => !looseIds.has(e.id));
  const newFrameIds: string[] = [];
  const { defaultName } = resolvePageNames(opts.names);

  // Un dibujo de fuera se abre con una página en blanco delante: lo primero va en ella.
  const [only] = existingFrames;
  const inOnly = existingFrames.length === 1 ? elements.filter((e) => e.frameId === only.id) : [];
  const blank = inOnly.length > 0 && inOnly.every((e) => (e.customData as { c2?: string } | undefined)?.c2 === 'pageBackground')
    && only.width === pageSize.width && only.height === pageSize.height ? only : null;

  clusters.forEach((cluster, index) => {
    const box = boxes[index];
    // Uniforme en los dos ejes: escalar por separado deformaría las imágenes.
    const encaje = Math.min(pageSize.width / Math.max(1, box.width), pageSize.height / Math.max(1, box.height));
    const k = opts.scaleUp ? encaje : Math.min(1, encaje);
    /** Centrado en la página, conservando la disposición relativa del grupo. */
    const placedIn = (page: SceneElement) => cluster.map((el) =>
      patchElement(el, {
        ...(k !== 1 ? scaled(el, k) : {}),
        frameId: page.id,
        x: page.x + (pageSize.width - box.width * k) / 2 + (el.x - box.x) * k,
        y: page.y + (pageSize.height - box.height * k) / 2 + (el.y - box.y) * k,
      } as Partial<SceneElement>));
    if (index === 0 && blank) {
      out.push(...placedIn(blank));
      return;
    }
    const x = cursor;
    cursor += pageSize.width + PAGE_GAP;

    const skeleton = [
      {
        type: 'frame',
        name: defaultName(existingFrames.length + newFrameIds.length + 1),
        x,
        y,
        width: pageSize.width,
        height: pageSize.height,
        children: [],
      },
    ] as Parameters<typeof convertToExcalidrawElements>[0];
    const [creado] = convertToExcalidrawElements(skeleton, {
      regenerateIds: true,
    }) as unknown as SceneElement[];
    // Excalidraw coloca un marco sin hijos con su margen de 10 px, en
    // (x − 10, y − 10) (ver `addPage`): lo de dentro se centra sobre la página
    // pedida, así que el marco tiene que estar donde se pidió.
    const frame = { ...creado, x, y, width: pageSize.width, height: pageSize.height } as SceneElement;
    newFrameIds.push(frame.id);

    // El papel va DELANTE de los miembros en el array: más tarde en el array es
    // más arriba en la pila, así que ponerlo después lo dibujaría tapando el
    // contenido de la página (ver zorder.ts).
    out.push(
      frame,
      ...buildPageBackground(frame.id, { x, y, ...pageSize }, opts.paperColor ?? PAPER_COLOR),
      ...placedIn(frame),
    );
  });

  const order = [...existingFrames.map((f) => f.id), ...newFrameIds];
  let next: readonly SceneElement[] = packPagesInArray(out, order);
  next = renumberPagesInArray(next, order);

  return { elements: next, created: newFrameIds.length, total: order.length, first: blank?.id ?? newFrameIds[0] };
}

/**
 * Aplica la paginación al editor en UN solo commit (una entrada de deshacer),
 * como el resto de operaciones compuestas del paquete.
 */
export function convertToPages(
  api: ExcalidrawImperativeAPI,
  opts: PaginateOptions & { capture?: CaptureMode } = {},
): Omit<PaginateResult, 'elements'> {
  const elements = api.getSceneElements();
  const { elements: next, ...result } = paginateSceneInArray(elements, opts);
  if (next !== elements) commitElements(api, next, opts.capture ?? 'undoable');
  return result;
}

/**
 * Mete los elementos sueltos DENTRO de una página que ya existe, en vez de
 * crear páginas nuevas para ellos.
 *
 * Es la otra mitad de {@link convertToPages}. Aquella sirve cuando lo suelto es
 * el documento entero (un guion dibujado en el plano infinito, que hay que
 * paginar); ésta sirve para el caso pequeño y mucho más frecuente: uno o dos
 * elementos que se quedaron en el hueco entre dos páginas o justo fuera del
 * borde. Ahí no quieres una página nueva, quieres que pertenezcan a la que
 * tienes delante.
 *
 * Importa porque un elemento sin página NO SE VE en el panel de capas, NO SALE
 * en ningún export y NO SALE en la miniatura — pero sí se ve en el lienzo y sí
 * se guarda. Es decir: lo tienes en pantalla y no está en lo que entregas.
 *
 * NO los recoloca a propósito: el usuario los dejó donde están y moverlos de
 * golpe desconcierta más que el propio problema. Con pertenecer a la página ya
 * dejan de ser invisibles; si además quedan fuera del recorte del marco, eso se
 * ve en pantalla y se arregla arrastrando.
 *
 * Los hijos ligados (el texto dentro de una forma) viajan con su contenedor:
 * mover el contenedor sin su texto dejaría al texto suelto, que es justo el
 * fallo que esto viene a arreglar.
 *
 * Un solo `updateScene` = una sola entrada de deshacer. Devuelve cuántos movió.
 */
export function adoptLooseIntoPage(
  api: ExcalidrawImperativeAPI,
  pageId: string,
  opts: { only?: readonly string[]; capture?: CaptureMode } = {},
): number {
  const elements = api.getSceneElements();
  if (!elements.some((e) => e.id === pageId && e.type === 'frame')) return 0;

  const filtro = opts.only ? new Set(opts.only) : null;
  const objetivo = new Set(
    looseElements(elements)
      .filter((e) => !filtro || filtro.has(e.id))
      .map((e) => e.id),
  );
  if (!objetivo.size) return 0;

  for (const e of elements) {
    const contenedor = (e as { containerId?: string | null }).containerId;
    if (contenedor && objetivo.has(contenedor)) objetivo.add(e.id);
  }

  let movidos = 0;
  const siguiente = elements.map((e) => {
    if (!objetivo.has(e.id) || e.type === 'frame') return e;
    movidos += 1;
    return { ...e, frameId: pageId, version: e.version + 1 } as SceneElement;
  });

  if (!movidos) return 0;
  commitElements(api, siguiente, opts.capture ?? 'undoable');
  return movidos;
}
