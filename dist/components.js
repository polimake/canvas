import { P as PAGE_GAP } from "./chunks/layout-L5bQ5REv.js";
import { dedupeFontFaces } from "./fonts.js";
function createId(prefix) {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `${prefix}_${Math.random().toString(36).slice(2)}${Math.random().toString(36).slice(2)}`;
}
function cloneSceneElements(group, { dx = 0, dy = 0, fileIdMap } = {}) {
  const idMap = /* @__PURE__ */ new Map();
  for (const e of group) idMap.set(e.id, createId("el"));
  const groupIdMap = /* @__PURE__ */ new Map();
  const clones = group.map((e) => {
    const clone = JSON.parse(JSON.stringify(e));
    clone.id = idMap.get(e.id);
    clone.x = clone.x + dx;
    clone.y = clone.y + dy;
    clone.version = (clone.version ?? 0) + 1;
    clone.versionNonce = Math.floor(Math.random() * 2 ** 31);
    clone.updated = Date.now();
    delete clone.index;
    if (typeof clone.frameId === "string" && idMap.has(clone.frameId)) {
      clone.frameId = idMap.get(clone.frameId);
    }
    if (typeof clone.containerId === "string" && idMap.has(clone.containerId)) {
      clone.containerId = idMap.get(clone.containerId);
    }
    if (Array.isArray(clone.boundElements)) {
      clone.boundElements = clone.boundElements.map(
        (b) => idMap.has(b.id) ? { ...b, id: idMap.get(b.id) } : b
      );
    }
    for (const key of ["startBinding", "endBinding"]) {
      const binding = clone[key];
      if ((binding == null ? void 0 : binding.elementId) && idMap.has(binding.elementId)) {
        clone[key] = { ...binding, elementId: idMap.get(binding.elementId) };
      }
    }
    if (Array.isArray(clone.groupIds)) {
      clone.groupIds = clone.groupIds.map((g) => {
        if (!groupIdMap.has(g)) groupIdMap.set(g, createId("gr"));
        return groupIdMap.get(g);
      });
    }
    if (fileIdMap && typeof clone.fileId === "string") {
      if (!fileIdMap.has(clone.fileId)) fileIdMap.set(clone.fileId, createId("file"));
      clone.fileId = fileIdMap.get(clone.fileId);
    }
    return clone;
  });
  return { clones, idMap };
}
function measureWrappedText(text, { width, fontSize, lineHeight = 1.2, factor = 0.52 }) {
  const max = Math.max(6, Math.floor(width / (fontSize * factor)));
  const lines = [];
  for (const paragraph of text.split("\n")) {
    let line = "";
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      const candidate = line ? `${line} ${word}` : word;
      if (candidate.length > max && line) {
        lines.push(line);
        line = word;
      } else line = candidate;
    }
    lines.push(line);
  }
  const kept = lines.filter((l) => l !== "" || lines.length === 1);
  return { lines: kept, text: kept.join("\n"), height: kept.length * fontSize * lineHeight };
}
function fitImageInBox(ratio, box) {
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
    height
  };
}
const SUGAR_RE = /^\{\{\s*([\w-]+)\s*\}\}$/;
function slotFromCustomData(e) {
  const data = e.customData;
  if (!data || data.c2 !== "slot" || typeof data.name !== "string" || !data.name) return null;
  const type = e.type === "image" ? "image" : e.type === "text" ? "text" : null;
  if (!type) return null;
  const maxChars = typeof data.maxChars === "number" && Number.isFinite(data.maxChars) && data.maxChars > 0 ? Math.round(data.maxChars) : void 0;
  return { name: data.name, type, elementId: e.id, maxChars };
}
function listSlots(elements) {
  const out = [];
  const seen = /* @__PURE__ */ new Set();
  const push = (slot) => {
    if (seen.has(slot.name)) return;
    seen.add(slot.name);
    out.push(slot);
  };
  for (const e of elements) {
    const tagged = slotFromCustomData(e);
    if (tagged) push(tagged);
  }
  for (const e of elements) {
    if (e.type !== "text") continue;
    const match = SUGAR_RE.exec(e.text ?? "");
    if (match) push({ name: match[1], type: "text", elementId: e.id, implicit: true });
  }
  if (!out.some((s) => s.type === "image")) {
    let biggest = null;
    for (const e of elements) {
      if (e.type !== "image") continue;
      const area = (e.width ?? 0) * (e.height ?? 0);
      if (!biggest || area > (biggest.width ?? 0) * (biggest.height ?? 0)) biggest = e;
    }
    if (biggest && !seen.has("foto")) {
      out.push({ name: "foto", type: "image", elementId: biggest.id, implicit: true });
    }
  }
  return out;
}
function deriveComponentMeta(elements, { description = "", tags } = {}) {
  const slots = {};
  for (const s of listSlots(elements)) {
    slots[s.name] = { type: s.type, ...s.maxChars ? { maxChars: s.maxChars } : {} };
  }
  return {
    description,
    ...(tags == null ? void 0 : tags.length) ? { tags } : {},
    ...Object.keys(slots).length ? { slots } : {}
  };
}
function isCanvas2EditorConfig(cfg) {
  return !!cfg && typeof cfg === "object" && !Array.isArray(cfg) && Array.isArray(cfg.elements);
}
function normalizeFonts(raw) {
  if (!Array.isArray(raw)) return [];
  return raw.filter(
    (f) => !!f && typeof f === "object" && typeof f.family === "string" && typeof f.src === "string"
  );
}
function extractComponentFragment(editorConfig, pageIndex = 0) {
  if (!isCanvas2EditorConfig(editorConfig)) return null;
  const elements = editorConfig.elements.filter(
    (e) => !e.isDeleted
  );
  const frames = elements.filter((e) => e.type === "frame").sort((a, b) => a.x - b.x);
  const frame = frames[pageIndex];
  if (!frame) return null;
  const members = elements.filter((e) => e.frameId === frame.id);
  const referenced = /* @__PURE__ */ new Set();
  for (const e of members) {
    const fileId = e.fileId;
    if (typeof fileId === "string") referenced.add(fileId);
  }
  const files = {};
  const rawFiles = editorConfig.files ?? {};
  for (const id of referenced) {
    if (rawFiles[id]) files[id] = rawFiles[id];
  }
  return {
    frame,
    members,
    files,
    fonts: normalizeFonts(editorConfig.fonts),
    pageSize: { width: frame.width, height: frame.height }
  };
}
function mimeFromUrl(url) {
  const clean = url.split(/[?#]/)[0].toLowerCase();
  if (clean.endsWith(".png")) return "image/png";
  if (clean.endsWith(".webp")) return "image/webp";
  if (clean.endsWith(".svg")) return "image/svg+xml";
  if (clean.endsWith(".gif")) return "image/gif";
  return "image/jpeg";
}
function fillSlots(clones, files, values, page = null) {
  var _a, _b;
  if (!Object.keys(values).length) return { unknown: [] };
  const before = new Map(clones.map((e) => [e.id, { y: e.y, height: e.height ?? 0 }]));
  const layout = page ? pageLayout(clones, page) : null;
  const slots = listSlots(clones);
  const byName = new Map(slots.map((s) => [s.name, s]));
  const byId = new Map(clones.map((e) => [e.id, e]));
  const unknown = [];
  marcarSolapesAdrede(clones);
  for (const [name, value] of Object.entries(values)) {
    const slot = byName.get(name);
    const el = slot ? byId.get(slot.elementId) : void 0;
    if (!slot || !el) {
      unknown.push(name);
      continue;
    }
    if (slot.type === "text") {
      const text = typeof value === "string" ? value : value.url;
      const xAntes = el.x;
      const copias = copiasDe(el, clones, slots);
      const fontSize = typeof el.fontSize === "number" ? el.fontSize : 24;
      const lineHeight = typeof el.lineHeight === "number" ? el.lineHeight : 1.2;
      const caja = el.angle ? void 0 : cajaDe(el, clones, byId);
      const margenCaja = caja ? Math.max(0, el.x - caja.x) : 0;
      const espaciadoCaja = (_a = el.customData) == null ? void 0 : _a.espaciado;
      const box = caja ? anchoEnCaja(el, caja, margenCaja, text, fontSize, typeof espaciadoCaja === "number" ? espaciadoCaja : 0, page, layout) : slotTextWidth(el, page, layout);
      const deFrase = layout == null ? void 0 : layout.align.get(el.id);
      if (deFrase && box.width > el.width) el.textAlign = deFrase;
      el.x = box.x;
      el.width = box.width;
      const width = box.width;
      const espaciado = (_b = el.customData) == null ? void 0 : _b.espaciado;
      const factor = 0.52 + (typeof espaciado === "number" && Number.isFinite(espaciado) ? espaciado : 0);
      const wrapped = measureWrappedText(text, { width, fontSize, lineHeight, factor });
      const antes = typeof el.height === "number" ? el.height : 0;
      const original = typeof el.originalText === "string" && el.originalText ? el.originalText : typeof el.text === "string" ? el.text : "";
      const deBase = original && !/^\{\{\s*[\w-]+\s*\}\}$/.test(original) ? measureWrappedText(original, { width, fontSize, lineHeight, factor }).height : null;
      el.text = wrapped.text;
      el.originalText = text;
      el.height = deBase === null ? wrapped.height : Math.max(0, antes + (wrapped.height - deBase));
      el.autoResize = false;
      if (caja && el.height > antes) caja.height = caja.height + (el.height - antes);
      for (const c of copias) {
        c.text = el.text;
        c.originalText = text;
        c.x = c.x + (el.x - xAntes);
        c.width = el.width;
        c.height = el.height;
        c.textAlign = el.textAlign;
        c.autoResize = false;
      }
    } else {
      const image = typeof value === "string" ? { url: value } : value;
      if (!image.url) {
        unknown.push(name);
        continue;
      }
      const fileId = createId("file");
      files[fileId] = {
        id: fileId,
        dataURL: image.url,
        mimeType: mimeFromUrl(image.url),
        created: Date.now()
      };
      el.fileId = fileId;
      if (image.w && image.h) {
        const box = {
          x: el.x,
          y: el.y,
          width: el.width,
          height: el.height
        };
        Object.assign(el, fitImageInBox(image.w / image.h, box));
      }
      el.crop = null;
    }
  }
  reflowBelow(clones, before);
  return { unknown };
}
function copiasDe(el, clones, slots) {
  const grupos = el.groupIds ?? [];
  const texto = el.text;
  if (!grupos.length || typeof texto !== "string" || !texto) return [];
  const huecos = new Set(slots.map((s) => s.elementId));
  return clones.filter(
    (c) => c !== el && c.type === "text" && !huecos.has(c.id) && c.text === texto && (c.groupIds ?? []).some((g) => grupos.includes(g))
  );
}
function marcarSolapesAdrede(clones) {
  const textos = clones.filter((e) => e.type === "text" && !e.isDeleted);
  const caja = (e) => ({ x: e.x, y: e.y, w: e.width ?? 0, h: e.height ?? 0 });
  for (const a of textos) {
    const ca = caja(a);
    const con = textos.filter((b) => {
      if (b === a) return false;
      const cb = caja(b);
      return Math.min(ca.x + ca.w, cb.x + cb.w) - Math.max(ca.x, cb.x) > 4 && Math.min(ca.y + ca.h, cb.y + cb.h) - Math.max(ca.y, cb.y) > 4;
    });
    if (con.length) a.customData = { ...a.customData ?? {}, pisaAdrede: con.map((b) => b.id) };
  }
}
function cajaDe(el, clones, byId) {
  var _a;
  if (typeof el.containerId === "string") return byId.get(el.containerId);
  const grupo = (_a = el.groupIds) == null ? void 0 : _a.at(0);
  if (!grupo) return void 0;
  const n = (v) => typeof v === "number" ? v : 0;
  const cajas = clones.filter(
    (r) => {
      var _a2;
      return r !== el && r.type === "rectangle" && ((_a2 = r.groupIds) == null ? void 0 : _a2.at(0)) === grupo && n(r.x) <= n(el.x) + 0.5 && n(r.y) <= n(el.y) + 0.5 && n(r.x) + n(r.width) >= n(el.x) + n(el.width) - 0.5 && n(r.y) + n(r.height) >= n(el.y) + n(el.height) - 0.5;
    }
  );
  return cajas.sort((a, b) => n(a.width) * n(a.height) - n(b.width) * n(b.height))[0];
}
function anchoEnCaja(el, caja, margenCaja, text, fontSize, espaciado, page, layout) {
  const n = (v) => typeof v === "number" ? v : 0;
  const dentro = Math.max(n(el.width), n(caja.width) - 2 * margenCaja);
  const necesita = Math.ceil(Math.max(...text.split("\n").map((l) => l.length)) * fontSize * (0.52 + espaciado)) + 2;
  if (!page || necesita <= dentro) return { x: n(caja.x) + margenCaja, width: dentro };
  const margen = (layout == null ? void 0 : layout.margin) ?? n(caja.x) - page.x;
  const izquierda = n(caja.x) - page.x;
  const derecha = page.x + page.width - (n(caja.x) + n(caja.width));
  const centrada = Math.abs(izquierda - derecha) < 2;
  const maxCaja = centrada ? page.width - 2 * Math.min(izquierda, margen) : page.width - izquierda - Math.min(derecha, margen);
  const cajaNueva = Math.max(n(caja.width), Math.min(maxCaja, necesita + 2 * margenCaja));
  if (centrada) caja.x = n(caja.x) - (cajaNueva - n(caja.width)) / 2;
  caja.width = cajaNueva;
  return { x: n(caja.x) + margenCaja, width: cajaNueva - 2 * margenCaja };
}
function pageLayout(clones, page) {
  var _a;
  const num = (v) => typeof v === "number" ? v : 0;
  const els = clones;
  const lefts = els.filter((e) => e.type !== "frame" && num(e.x) - page.x > 1).map((e) => num(e.x) - page.x);
  const margin = lefts.length ? Math.min(...lefts) : null;
  const align = /* @__PURE__ */ new Map();
  const frases = els.filter((e) => {
    var _a2;
    return e.type === "text" && ((_a2 = e.customData) == null ? void 0 : _a2.c2) === "frase";
  });
  const porGrupo = /* @__PURE__ */ new Map();
  for (const e of frases) {
    const g = ((_a = e.groupIds) == null ? void 0 : _a.at(-1)) ?? e.id;
    porGrupo.set(g, [...porGrupo.get(g) ?? [], e]);
  }
  for (const lineas of porGrupo.values()) {
    const izq = lineas.map((e) => num(e.x));
    const der = lineas.map((e) => num(e.x) + num(e.width));
    const centros = lineas.map((e) => num(e.x) + num(e.width) / 2);
    const iguales = (v) => Math.max(...v) - Math.min(...v) < 2;
    let a = "left";
    if (lineas.length > 1 && !iguales(izq)) a = iguales(der) ? "right" : iguales(centros) ? "center" : "left";
    else if (lineas.length === 1) {
      const left = izq[0] - page.x;
      const right = page.x + page.width - der[0];
      a = Math.abs(left - right) < 2 ? "center" : margin !== null && right < left && Math.abs(right - margin) < 2 ? "right" : "left";
    }
    for (const e of lineas) align.set(e.id, a);
  }
  return { margin, align };
}
function slotTextWidth(el, page, layout = null) {
  const x = typeof el.x === "number" ? el.x : 0;
  const width = typeof el.width === "number" ? el.width : 400;
  if (!page || el.autoResize === false || el.containerId) return { x, width };
  const left = x - page.x;
  const right = page.x + page.width - (x + width);
  if (left < 0 || right < 0) return { x, width };
  const align = (layout == null ? void 0 : layout.align.get(el.id)) ?? el.textAlign ?? "left";
  if (align === "right") {
    const wide2 = page.width - 2 * right;
    return wide2 > width ? { x: x + width - wide2, width: wide2 } : { x, width };
  }
  if (align === "center") {
    const enLaPagina = Math.abs(left - right) < 2;
    const margin = enLaPagina ? Math.min(left, (layout == null ? void 0 : layout.margin) ?? Infinity) : Math.min(left, right);
    const wide2 = page.width - 2 * margin;
    return wide2 > width ? { x: x - (wide2 - width) / 2, width: wide2 } : { x, width };
  }
  const wide = page.width - 2 * left;
  return wide > width ? { x, width: wide } : { x, width };
}
function reflowBelow(clones, before) {
  const num = (v) => typeof v === "number" ? v : 0;
  const items = clones.filter((e) => e.type !== "frame");
  const was = (e) => before.get(e.id) ?? { y: 0, height: 0 };
  const sorted = [...items].sort((a, b) => was(a).y - was(b).y);
  const shift = /* @__PURE__ */ new Map();
  const grupoDe = (e) => {
    var _a;
    return (_a = e.groupIds) == null ? void 0 : _a.at(-1);
  };
  const desdeFuera = /* @__PURE__ */ new Map();
  for (const e of sorted) {
    const top = was(e).y;
    const g = grupoDe(e);
    const container = typeof e.containerId === "string" ? shift.get(e.containerId) : void 0;
    let s = container ?? 0;
    let fuera = 0;
    if (container === void 0) {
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
  for (const e of items) {
    const g = grupoDe(e);
    const s = g ? desdeFuera.get(g) ?? 0 : 0;
    if (s > (shift.get(e.id) ?? 0)) e.y = was(e).y + s;
  }
}
function instantiateComponent(fragment, { slots = {}, dx = 0, dy = 0, origen } = {}) {
  const fileIdMap = /* @__PURE__ */ new Map();
  const { clones, idMap } = cloneSceneElements([fragment.frame, ...fragment.members], {
    dx,
    dy,
    fileIdMap
  });
  const files = {};
  for (const [oldId, newId] of fileIdMap) {
    const entry = fragment.files[oldId];
    if (entry) files[newId] = { ...entry, id: newId };
  }
  const page = clones.find((e) => e.type === "frame") ?? null;
  const { unknown } = fillSlots(clones, files, slots, page);
  if (origen && page) {
    const frameData = page.customData;
    page.customData = { ...frameData ?? {}, plantilla: { id: origen, huecos: slots } };
  }
  return {
    elements: clones,
    files,
    fonts: fragment.fonts,
    pageId: idMap.get(fragment.frame.id),
    pageSize: fragment.pageSize,
    unknownSlots: unknown
  };
}
function appendComponentToEditorConfig(editorConfig, fragment, { slots = {}, origen } = {}) {
  if (!isCanvas2EditorConfig(editorConfig)) return null;
  const elements = editorConfig.elements.filter(
    (e) => !e.isDeleted
  );
  const frames = elements.filter((e) => e.type === "frame").sort((a, b) => a.x - b.x);
  const last = frames[frames.length - 1] ?? null;
  const dx = last ? last.x + last.width + PAGE_GAP - fragment.frame.x : 0;
  const dy = last ? last.y - fragment.frame.y : 0;
  const instance = instantiateComponent(fragment, { slots, dx, dy, origen });
  const existingFiles = editorConfig.files ?? {};
  const existingFonts = normalizeFonts(editorConfig.fonts);
  const mergedFonts = dedupeFontFaces([...existingFonts, ...instance.fonts]);
  return {
    editorConfig: {
      ...editorConfig,
      elements: [...elements, ...instance.elements],
      appState: editorConfig.appState ?? {},
      files: { ...existingFiles, ...instance.files },
      ...mergedFonts.length ? { fonts: mergedFonts } : {}
    },
    pages: frames.length + 1,
    pageId: instance.pageId,
    unknownSlots: instance.unknownSlots
  };
}
function pageTemplateOrigin(editorConfig, pageId) {
  var _a;
  if (!isCanvas2EditorConfig(editorConfig)) return null;
  const frame = editorConfig.elements.find(
    (e) => e.id === pageId && e.type === "frame" && !e.isDeleted
  );
  const origen = (_a = frame == null ? void 0 : frame.customData) == null ? void 0 : _a.plantilla;
  if (!origen || typeof origen.id !== "string" || !origen.id) return null;
  const huecos = origen.huecos && typeof origen.huecos === "object" && !Array.isArray(origen.huecos) ? origen.huecos : {};
  return { id: origen.id, huecos };
}
function replacePageWithComponent(editorConfig, pageId, fragment, { slots = {}, origen } = {}) {
  if (!isCanvas2EditorConfig(editorConfig)) return null;
  const elements = editorConfig.elements.filter(
    (e) => !e.isDeleted
  );
  const old = elements.find((e) => e.id === pageId && e.type === "frame");
  if (!old) return null;
  const isOld = (e) => e.id === pageId || e.frameId === pageId;
  const at = elements.findIndex(isOld);
  const kept = elements.filter((e) => !isOld(e));
  const instance = instantiateComponent(fragment, { slots, dx: old.x - fragment.frame.x, dy: old.y - fragment.frame.y, origen });
  const used = /* @__PURE__ */ new Set();
  for (const e of kept) {
    const fileId = e.fileId;
    if (typeof fileId === "string") used.add(fileId);
  }
  const gone = /* @__PURE__ */ new Set();
  for (const e of elements) {
    const fileId = e.fileId;
    if (isOld(e) && typeof fileId === "string" && !used.has(fileId)) gone.add(fileId);
  }
  const existingFiles = editorConfig.files ?? {};
  const files = Object.fromEntries(Object.entries(existingFiles).filter(([id]) => !gone.has(id)));
  const mergedFonts = dedupeFontFaces([...normalizeFonts(editorConfig.fonts), ...instance.fonts]);
  const before = elements.slice(0, at).filter((e) => !isOld(e));
  const after = elements.slice(at).filter((e) => !isOld(e));
  return {
    editorConfig: {
      ...editorConfig,
      elements: [...before, ...instance.elements, ...after],
      appState: editorConfig.appState ?? {},
      files: { ...files, ...instance.files },
      ...mergedFonts.length ? { fonts: mergedFonts } : {}
    },
    pages: elements.filter((e) => e.type === "frame").length,
    pageId: instance.pageId,
    unknownSlots: instance.unknownSlots
  };
}
export {
  appendComponentToEditorConfig,
  cloneSceneElements,
  deriveComponentMeta,
  extractComponentFragment,
  fitImageInBox,
  instantiateComponent,
  listSlots,
  measureWrappedText,
  pageTemplateOrigin,
  replacePageWithComponent
};
//# sourceMappingURL=components.js.map
