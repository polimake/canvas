import { jsxs, jsx, Fragment as Fragment$1 } from "react/jsx-runtime";
import { useState, useRef, useEffect, Fragment, useLayoutEffect, useMemo, useCallback, isValidElement, useId, useReducer } from "react";
import "./excal-B9VCWE94.js";
import { CaptureUpdateAction, newElementWith, convertToExcalidrawElements, restore, serializeAsJSON, exportToCanvas, exportToBlob, exportToSvg, FONT_FAMILY, MainMenu, viewportCoordsToSceneCoords, useI18n, getVisibleSceneBounds, Excalidraw, getNonDeletedElements } from "@excalidraw/excalidraw";
import { i as isPageBackground, B as BG_MARKER$1, g as pageOrderOf, P as PAGE_MARKER, h as framesInDocumentOrder, s as sceneToDocument, f as documentToPptx, n as notesOf, t as transitionOf, j as isSkippedFrame, S as SLIDE_NOTES_KEY, a as SLIDE_SKIP_KEY, b as SLIDE_TRANSITION_KEY, k as SLIDE_TRANSITIONS } from "./documentToPptx-CMWe-xWo.js";
import { cloneSceneElements } from "../components.js";
import { P as PAGE_GAP } from "./layout-BEpoNps2.js";
import { r as resolvePageNames, a as renumberedPageName, d as displayPageName, i as isDefaultPageName } from "./pageNames-CYq2eAyB.js";
import { fontFormatHint, buildFontFaceCss, fontFamilyAlias, fontFamilyCss, customFontFamilyId, normalizeFontSrc, dedupeFontFaces, normalizeFontName } from "../fonts.js";
import { createPortal, flushSync } from "react-dom";
const CAPTURE = {
  // One undo entry, immediately.
  undoable: CaptureUpdateAction.IMMEDIATELY,
  // Folded into the next step that EXCALIDRAW records by itself (a pointerup).
  // An `undoable` commit from here does not pick it up: `updateScene` leaves out
  // whatever already changed without being recorded.
  transient: CaptureUpdateAction.EVENTUALLY,
  // Invisible to history (load-time migrations) — does not advance the
  // snapshot, so it can never be "undone into".
  never: CaptureUpdateAction.NEVER
};
function patchElement(element, updates) {
  return newElementWith(element, updates);
}
function asSceneElements(elements) {
  return elements;
}
function detachMoved(current, next) {
  const inNext = new Set(next.map((el) => el.id));
  const inCurrent = new Set(current.map((el) => el.id));
  const before = current.filter((el) => inNext.has(el.id)).map((el) => el.id);
  const after = next.filter((el) => inCurrent.has(el.id)).map((el) => el.id);
  let lo = 0;
  while (lo < after.length && after[lo] === before[lo]) lo++;
  let hi = after.length - 1;
  while (hi > lo && after[hi] === before[hi]) hi--;
  const moved = new Set(lo < after.length ? after.slice(lo, hi + 1) : []);
  const live = new Set(current);
  let out = null;
  for (let i = 0; i < next.length; i++) {
    const el = next[i];
    if (!live.has(el)) continue;
    if (!moved.has(el.id)) continue;
    out ?? (out = next.slice());
    out[i] = { ...el };
  }
  return out ?? next;
}
function keepDeleted(current, next) {
  const inNext = new Set(next.map((el) => el.id));
  const after = /* @__PURE__ */ new Map();
  let prev = null;
  let missing = false;
  for (const el of current) {
    if (el.isDeleted && !inNext.has(el.id)) {
      const list = after.get(prev) ?? [];
      list.push(el);
      after.set(prev, list);
      missing = true;
      prev = el.id;
    } else if (inNext.has(el.id)) {
      prev = el.id;
    }
  }
  if (!missing) return next;
  const out = [];
  const emit = (id) => {
    for (const el of after.get(id) ?? []) {
      out.push(el);
      emit(el.id);
    }
  };
  emit(null);
  for (const el of next) {
    out.push(el);
    emit(el.id);
  }
  return out;
}
function commitElements(api, elements, capture = "undoable", appState) {
  var _a;
  const current = ((_a = api.getSceneElementsIncludingDeleted) == null ? void 0 : _a.call(api)) ?? api.getSceneElements();
  api.updateScene({
    elements: asSceneElements(detachMoved(current, keepDeleted(current, elements))),
    ...appState ? { appState } : {},
    captureUpdate: CAPTURE[capture]
  });
}
const BG_MARKER = "pageBackground";
function isPaper(el) {
  var _a;
  return ((_a = el.customData) == null ? void 0 : _a.c2) === BG_MARKER;
}
function floorFirst(members, orderedBottomFirst) {
  const paperIds = members.filter(isPaper).map((e) => e.id);
  if (paperIds.length === 0) return [...orderedBottomFirst];
  const paper = new Set(paperIds);
  return [...paperIds, ...orderedBottomFirst.filter((id) => !paper.has(id))];
}
function reorderMembersInArray(els, pageId, orderedMemberIdsBottomFirst) {
  const memberSlots = [];
  const byId = /* @__PURE__ */ new Map();
  els.forEach((e, i) => {
    if (e.frameId === pageId) {
      memberSlots.push(i);
      byId.set(e.id, e);
    }
  });
  if (memberSlots.length === 0) return els;
  const bottomFirst = floorFirst(
    memberSlots.map((slot) => els[slot]),
    orderedMemberIdsBottomFirst
  );
  const ordered = [];
  const seen = /* @__PURE__ */ new Set();
  for (const id of bottomFirst) {
    const e = byId.get(id);
    if (e && !seen.has(id)) {
      ordered.push(e);
      seen.add(id);
    }
  }
  for (const slot of memberSlots) {
    const e = els[slot];
    if (!seen.has(e.id)) {
      ordered.push(e);
      seen.add(e.id);
    }
  }
  const next = els.slice();
  memberSlots.forEach((slot, k) => {
    next[slot] = ordered[k];
  });
  return next;
}
function reorderPageMembers(api, pageId, orderedMemberIdsBottomFirst) {
  return reorderMembersInArray(
    api.getSceneElements(),
    pageId,
    orderedMemberIdsBottomFirst
  );
}
function sendMemberToBack(api, elementId, pageId) {
  const currentBottomFirst = api.getSceneElements().filter((e) => e.frameId === pageId).map((e) => e.id);
  const ordered = [elementId, ...currentBottomFirst.filter((id) => id !== elementId)];
  return reorderPageMembers(api, pageId, ordered);
}
const MESA = { light: "#efece6", dark: "#1c1a17" };
function mesaDelTema(theme) {
  return theme === "dark" ? MESA.dark : MESA.light;
}
function mesaGuardada(color2) {
  return color2 === MESA.dark ? MESA.light : color2;
}
function buildPageBackground(pageId, bounds, color2) {
  const skeleton = [
    {
      type: "rectangle",
      x: bounds.x,
      y: bounds.y,
      width: bounds.width,
      height: bounds.height,
      backgroundColor: color2,
      fillStyle: "solid",
      strokeColor: "#d4d4d8",
      strokeWidth: 1,
      roughness: 0,
      roundness: null
    }
  ];
  return convertToExcalidrawElements(skeleton, { regenerateIds: false }).map((el) => ({
    ...el,
    frameId: pageId,
    locked: true,
    customData: { c2: BG_MARKER$1 }
  }));
}
const PAPER_TOLERANCE = 0.01;
function sameBounds(a, b) {
  return Math.abs(a.x - b.x) <= PAPER_TOLERANCE && Math.abs(a.y - b.y) <= PAPER_TOLERANCE && Math.abs(a.width - b.width) <= PAPER_TOLERANCE && Math.abs(a.height - b.height) <= PAPER_TOLERANCE;
}
function fitPagePapersInArray(elements) {
  const frames2 = /* @__PURE__ */ new Map();
  for (const e of elements) {
    if (e.type === "frame" && !e.isDeleted) frames2.set(e.id, e);
  }
  if (frames2.size === 0) return elements;
  let next = null;
  for (let i = 0; i < elements.length; i += 1) {
    const e = elements[i];
    if (!e.frameId || e.isDeleted || !isPageBackground(e)) continue;
    const frame = frames2.get(e.frameId);
    if (!frame || e.locked && sameBounds(e, frame)) continue;
    if (![frame.x, frame.y, frame.width, frame.height].every(Number.isFinite)) continue;
    if (!next) next = elements.slice();
    next[i] = patchElement(e, {
      x: frame.x,
      y: frame.y,
      width: frame.width,
      height: frame.height,
      locked: true
    });
  }
  return next ?? elements;
}
function hasRaisedPaper(elements) {
  const firstOf = /* @__PURE__ */ new Map();
  for (const e of elements) {
    if (e.isDeleted || !e.frameId || firstOf.has(e.frameId)) continue;
    firstOf.set(e.frameId, e);
  }
  for (const [frameId, first] of firstOf) {
    if (isPageBackground(first)) continue;
    if (elements.some((e) => !e.isDeleted && e.frameId === frameId && isPageBackground(e))) return true;
  }
  return false;
}
function lowerPaperInArray(elements, frameId) {
  const first = elements.findIndex((e) => !e.isDeleted && e.frameId === frameId);
  const at = elements.findIndex((e) => !e.isDeleted && e.frameId === frameId && isPageBackground(e));
  if (first < 0 || at <= first) return elements;
  const paper = elements[at];
  const rest = elements.filter((_, i) => i !== at);
  return [...rest.slice(0, first), paper, ...rest.slice(first)];
}
const isWhite = (paper) => paper.backgroundColor.toLowerCase() === "#ffffff";
function ensurePagePapers(api, capture = "never") {
  var _a;
  const all = api.getSceneElements();
  const frames2 = all.filter((e) => e.type === "frame");
  const papers = new Map(frames2.map((f) => [f.id, null]));
  for (const e of all) {
    if (!isPageBackground(e) || !e.frameId || !papers.has(e.frameId)) continue;
    const other = papers.get(e.frameId);
    if (!other || isWhite(other) && !isWhite(e)) papers.set(e.frameId, e);
  }
  const elements = all.filter((e) => !isPageBackground(e) || (e.frameId ? papers.get(e.frameId) === e : !(e.locked && isWhite(e))));
  const missing = frames2.filter((f) => !papers.get(f.id));
  const sunk = frames2.filter((f) => {
    const members = elements.filter((e) => e.frameId === f.id);
    return members.length > 1 && !isPageBackground(members[0]);
  });
  const fitted = fitPagePapersInArray(elements);
  const frameBeforeMembers = frames2.filter((f) => {
    const frameAt = elements.indexOf(f);
    if (frameAt < 0) return false;
    return elements.some((e, i) => e.frameId === f.id && i > frameAt);
  });
  if (missing.length === 0 && sunk.length === 0 && frameBeforeMembers.length === 0 && fitted.length === all.length && fitted === elements) {
    return;
  }
  let combined = [...fitted];
  const known = ((_a = api.getSceneElementsIncludingDeleted) == null ? void 0 : _a.call(api)) ?? all;
  for (const frame of missing) {
    const old = known.find((e) => e.isDeleted && e.frameId === frame.id && isPageBackground(e) && isWhite(e));
    const { x, y, width, height } = frame;
    const paper = old ? [patchElement(old, { isDeleted: false, x, y, width, height })] : buildPageBackground(frame.id, frame, "#ffffff");
    const first = combined.findIndex((e) => e.frameId === frame.id);
    const at = first < 0 ? combined.findIndex((e) => e.id === frame.id) : first;
    combined = [...combined.slice(0, at), ...paper, ...combined.slice(at)];
  }
  for (const frame of frameBeforeMembers) {
    const rest = combined.filter((e) => e.id !== frame.id);
    let lastMember = -1;
    rest.forEach((e, i) => {
      if (e.frameId === frame.id) lastMember = i;
    });
    const self = combined.find((e) => e.id === frame.id);
    if (!self || lastMember < 0) continue;
    combined = [...rest.slice(0, lastMember + 1), self, ...rest.slice(lastMember + 1)];
  }
  for (const frame of sunk) combined = lowerPaperInArray(combined, frame.id);
  const kept = new Set(elements);
  const gone = all.filter((e) => !kept.has(e)).map((e) => patchElement(e, { isDeleted: true }));
  commitElements(api, [...combined, ...gone], capture);
}
function getPageBackground(api, pageId) {
  const bg = api.getSceneElements().find((e) => e.frameId === pageId && isPageBackground(e));
  return bg ? bg.backgroundColor ?? null : null;
}
function setPageBackgroundColor(api, pageId, color2, opts = {}) {
  var _a;
  const capture = opts.capture ?? "undoable";
  const elements = api.getSceneElements();
  const frame = elements.find(
    (e) => e.id === pageId && e.type === "frame"
  );
  if (!frame) return null;
  const existing = elements.find((e) => e.frameId === pageId && isPageBackground(e));
  if (!color2) {
    if (!existing) return null;
    commitElements(api, elements.filter((e) => e !== existing), capture);
    return null;
  }
  if (existing) {
    if (existing.backgroundColor === color2) {
      return existing.id;
    }
    const next = elements.map(
      (e) => e === existing ? patchElement(e, { backgroundColor: color2 }) : e
    );
    commitElements(api, next, capture);
    return existing.id;
  }
  const created = buildPageBackground(pageId, frame, color2);
  const id = ((_a = created[0]) == null ? void 0 : _a.id) ?? null;
  const appended = [...elements, ...created];
  const reordered = id ? reorderMembersInArray(appended, pageId, [id]) : appended;
  commitElements(api, reordered, capture);
  return id;
}
function elementsBounds(elements) {
  let x1 = Infinity;
  let y1 = Infinity;
  let x2 = -Infinity;
  let y2 = -Infinity;
  for (const e of elements) {
    const points = e.points;
    const xs = (points == null ? void 0 : points.length) ? points.map((p) => p[0]) : [0, e.width];
    const ys = (points == null ? void 0 : points.length) ? points.map((p) => p[1]) : [0, e.height];
    const [l, r, t, b] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const cx = e.x + (l + r) / 2;
    const cy = e.y + (t + b) / 2;
    const cos = Math.abs(Math.cos(e.angle || 0));
    const sin = Math.abs(Math.sin(e.angle || 0));
    const hw = ((r - l) * cos + (b - t) * sin) / 2;
    const hh = ((r - l) * sin + (b - t) * cos) / 2;
    x1 = Math.min(x1, cx - hw);
    x2 = Math.max(x2, cx + hw);
    y1 = Math.min(y1, cy - hh);
    y2 = Math.max(y2, cy + hh);
  }
  return [x1, y1, x2, y2];
}
function scaled(e, kx, ky = kx) {
  const { points, fixedSegments, fontSize } = e;
  const by = (p) => [p[0] * kx, p[1] * ky];
  return {
    width: e.width * kx,
    height: e.height * ky,
    ...points ? { points: points.map(by) } : {},
    ...fixedSegments ? { fixedSegments: fixedSegments.map((s) => ({ ...s, start: by(s.start), end: by(s.end) })) } : {},
    ...typeof fontSize === "number" ? { fontSize: Math.max(4, fontSize * ky) } : {}
  };
}
const EXCALIDRAW_MOBILE = { width: 730, landscapeWidth: 1e3, landscapeHeight: 500 };
const isExcalidrawMobile = (width, height) => width < EXCALIDRAW_MOBILE.width || height < EXCALIDRAW_MOBILE.landscapeHeight && width < EXCALIDRAW_MOBILE.landscapeWidth;
const MOBILE_TOOLBAR_HEIGHT = 62;
const SLIDES_MIN_WIDTH = 861;
const lacksRoomForSlides = (width, height) => width < SLIDES_MIN_WIDTH || isExcalidrawMobile(width, height);
const DEFAULT_PAGE_SIZE = { width: 1080, height: 1350 };
const PAGE_SIZE_PRESETS = [
  { key: "ig-post", label: "Post 4:5", width: 1080, height: 1350 },
  { key: "square", label: "Cuadrado 1:1", width: 1080, height: 1080 },
  { key: "story", label: "Story / Reel 9:16", width: 1080, height: 1920 },
  { key: "landscape", label: "Horizontal 16:9", width: 1920, height: 1080 },
  { key: "yt-thumb", label: "Miniatura YouTube", width: 1280, height: 720 },
  { key: "a4", label: "A4", width: 794, height: 1123 },
  { key: "default", label: "Lienzo clásico", width: 1640, height: 924 }
];
const PAPER_COLOR$1 = "#ffffff";
function createId() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `pg_${Math.random().toString(36).slice(2)}${Math.random().toString(36).slice(2)}`;
}
const framesInArray = framesInDocumentOrder;
const MIN_PAGE_SIDE = 16;
function usableSize(size) {
  const side = (v, fallback) => typeof v === "number" && Number.isFinite(v) && v > 0 ? Math.max(MIN_PAGE_SIDE, v) : fallback;
  return {
    width: side(size == null ? void 0 : size.width, DEFAULT_PAGE_SIZE.width),
    height: side(size == null ? void 0 : size.height, DEFAULT_PAGE_SIZE.height)
  };
}
function getFrames(api) {
  return framesInArray(api.getSceneElements());
}
function packPagesInArray(elements, orderedFrameIds) {
  const known = framesInArray(elements);
  if (known.length === 0) return elements;
  const order = orderedFrameIds ? orderedFrameIds.map((id) => known.find((f) => f.id === id)).filter((f) => Boolean(f)) : known;
  if (order.length === 0) return elements;
  const moves = /* @__PURE__ */ new Map();
  const anchorY = order[0].y;
  let cursor = Math.min(...order.map((f) => f.x));
  order.forEach((frame, index) => {
    const dx = cursor - frame.x;
    const dy = anchorY - frame.y;
    cursor += frame.width + PAGE_GAP;
    const stale = pageOrderOf(frame) !== index;
    if (Math.abs(dx) > 0.01 || Math.abs(dy) > 0.01 || stale) {
      moves.set(frame.id, { dx, dy, index });
    }
  });
  if (moves.size === 0) return elements;
  return elements.map((e) => {
    const isFrame = e.type === "frame";
    const move = moves.get(isFrame ? e.id : e.frameId ?? "");
    if (!move) return e;
    const updates = {};
    if (Math.abs(move.dx) > 0.01) updates.x = e.x + move.dx;
    if (Math.abs(move.dy) > 0.01) updates.y = e.y + move.dy;
    if (isFrame && pageOrderOf(e) !== move.index) {
      updates.customData = {
        ...e.customData ?? {},
        [PAGE_MARKER]: { index: move.index }
      };
    }
    return Object.keys(updates).length ? patchElement(e, updates) : e;
  });
}
function adoptStrayFramesInArray(elements, names) {
  const frames2 = elements.filter((e) => e.type === "frame");
  const strays = frames2.filter((f) => pageOrderOf(f) === null);
  if (strays.length === 0 || strays.length === frames2.length) return elements;
  const { defaultName } = resolvePageNames(names);
  const strayIds = new Set(strays.map((f) => f.id));
  let n = 0;
  return elements.map(
    (e) => strayIds.has(e.id) ? (
      // El número da igual: al llevar el patrón por defecto, `renumberPagesInArray`
      // le pone el de su posición real en el mismo commit.
      patchElement(e, { name: defaultName(++n) })
    ) : e
  );
}
function renumberPagesInArray(elements, orderedFrameIds) {
  const positionById = new Map(orderedFrameIds.map((id, i) => [id, i + 1]));
  let changed = false;
  const next = elements.map((e) => {
    if (e.type !== "frame") return e;
    const position = positionById.get(e.id);
    if (position === void 0) return e;
    const current = e.name ?? "";
    const target = renumberedPageName(current, position);
    if (!target || target === current) return e;
    changed = true;
    return patchElement(e, { name: target });
  });
  return changed ? next : elements;
}
function pageElementsInOrder(frame, members) {
  return [...members, ...frame];
}
function createBlankScene(pageSize = DEFAULT_PAGE_SIZE, names) {
  const size = usableSize(pageSize);
  const id = createId();
  const skeleton = [
    {
      type: "frame",
      id,
      name: resolvePageNames(names).defaultName(1),
      x: 0,
      y: 0,
      width: size.width,
      height: size.height,
      children: [],
      customData: { [PAGE_MARKER]: { index: 0 } }
    }
  ];
  const frame = convertToExcalidrawElements(skeleton, { regenerateIds: false }).map(
    (el) => el.type === "frame" ? { ...el, x: 0, y: 0, width: size.width, height: size.height } : el
  );
  const paper = buildPageBackground(
    id,
    { x: 0, y: 0, width: size.width, height: size.height },
    PAPER_COLOR$1
  );
  return {
    elements: asSceneElements([
      ...pageElementsInOrder(frame, paper)
    ])
  };
}
function listPages(api, names) {
  const { defaultName } = resolvePageNames(names);
  return getFrames(api).map((f, index) => ({
    id: f.id,
    name: f.name ?? defaultName(index + 1),
    index,
    width: Math.round(f.width),
    height: Math.round(f.height),
    locked: Boolean(f.locked),
    x: f.x,
    y: f.y
  }));
}
function getPageSize(api, pageId) {
  const frame = getFrames(api).find((f) => f.id === pageId);
  return frame ? { width: Math.round(frame.width), height: Math.round(frame.height) } : null;
}
function addPage(api, pageSize = DEFAULT_PAGE_SIZE, opts = {}) {
  var _a;
  const size = usableSize(pageSize);
  const elements = api.getSceneElements();
  const frames2 = framesInArray(elements);
  const anchorId = opts.afterPageId ?? opts.beforePageId;
  const source = anchorId ? frames2.find((f) => f.id === anchorId) : void 0;
  const before = source ? !opts.afterPageId : false;
  const id = createId();
  const x = source ? before ? source.x : source.x + source.width : frames2.length ? Math.max(...frames2.map((f) => f.x + f.width)) + PAGE_GAP : 0;
  const y = source ? source.y : ((_a = frames2[0]) == null ? void 0 : _a.y) ?? 0;
  const order = frames2.map((f) => f.id);
  const insertAt = source ? order.indexOf(source.id) + (before ? 0 : 1) : order.length;
  order.splice(insertAt, 0, id);
  const skeleton = [
    {
      type: "frame",
      id,
      name: resolvePageNames(opts.names).defaultName(insertAt + 1),
      x,
      y,
      width: size.width,
      height: size.height,
      children: []
    }
  ];
  const created = convertToExcalidrawElements(skeleton, { regenerateIds: false }).map(
    (el) => el.type === "frame" ? { ...el, x, y, width: size.width, height: size.height } : el
  );
  const paper = buildPageBackground(id, { x, y, width: size.width, height: size.height }, PAPER_COLOR$1);
  const page = pageElementsInOrder(created, paper);
  let combined = frames2.length ? [...elements, ...page] : [...page, ...elements];
  combined = packPagesInArray(combined, order);
  combined = renumberPagesInArray(combined, order);
  commitElements(api, combined, opts.capture ?? "undoable");
  return id;
}
function pageInView(elements, bounds, currentId) {
  const [x1, y1, x2, y2] = bounds;
  let best = null;
  let current = null;
  for (const e of elements) {
    if (e.type !== "frame" || e.isDeleted) continue;
    const w = Math.min(e.x + e.width, x2) - Math.max(e.x, x1);
    const h = Math.min(e.y + e.height, y2) - Math.max(e.y, y1);
    if (w <= 0 || h <= 0) continue;
    const area = w * h;
    if (e.id === currentId) current = { area, whole: area >= e.width * e.height * 0.995 };
    if (!best || area > best.area) best = { id: e.id, area };
  }
  if (!best) return null;
  if (currentId && current && (current.whole || current.area >= best.area * 0.995)) return currentId;
  return best.id;
}
const PAGE_VIEWPORT_COVERAGE = 0.72;
const INSET_COVERAGE = 1;
const pageInsets = /* @__PURE__ */ new WeakMap();
function setPageInsets(api, insets) {
  if (insets) pageInsets.set(api, insets);
  else pageInsets.delete(api);
}
const getPageInsets = (api) => pageInsets.get(api) ?? null;
function insetViewport(api, coverage) {
  const insets = pageInsets.get(api);
  return insets ? { viewportZoomFactor: coverage ?? INSET_COVERAGE, canvasOffsets: insets } : null;
}
const PAGE_LABEL_HEIGHT = 34;
const PAGE_STRIP_HEIGHT = 60;
function pageViewport(api, page, coverage) {
  const inset = insetViewport(api, coverage);
  if (inset) return inset;
  const { width, height, viewModeEnabled } = api.getAppState();
  const centered = { viewportZoomFactor: Math.min(1, Math.max(0.1, coverage ?? PAGE_VIEWPORT_COVERAGE)) };
  if (viewModeEnabled || !isExcalidrawMobile(width, height)) return centered;
  const top = MOBILE_TOOLBAR_HEIGHT + PAGE_LABEL_HEIGHT;
  const zoom = (free, factor = 1) => Math.max(1, Math.floor(Math.min(width / page.width, free / page.height) * factor * 10));
  const centeredTop = (height - page.height * zoom(height, centered.viewportZoomFactor) / 10) / 2;
  if (centeredTop >= top) return centered;
  const bottom = zoom(height - top - PAGE_STRIP_HEIGHT) === zoom(height - top) ? PAGE_STRIP_HEIGHT : 0;
  return { viewportZoomFactor: 1, canvasOffsets: { top, bottom } };
}
const lastJump = /* @__PURE__ */ new WeakMap();
const JUMP_MS = 400;
function isPageFitted(api, pageId) {
  if (Date.now() - (lastJump.get(api) ?? 0) < JUMP_MS) return true;
  const insets = pageInsets.get(api);
  const page = api.getSceneElements().find((e) => e.id === pageId);
  if (!insets || !page || !pageIsClear(api, pageId, insets)) return false;
  const { width, height, zoom } = api.getAppState();
  const fit = Math.min((width - insets.left - insets.right) / page.width, (height - insets.top - insets.bottom) / page.height) * INSET_COVERAGE;
  return Math.abs(Math.max(1, Math.floor(fit * 10)) / 10 - zoom.value) < 5e-3;
}
function pageIsClear(api, pageId, insets) {
  const page = api.getSceneElements().find((e) => e.id === pageId);
  if (!page) return false;
  const { scrollX, scrollY, zoom, width, height } = api.getAppState();
  const left = (page.x + scrollX) * zoom.value;
  const top = (page.y + scrollY) * zoom.value;
  return left >= insets.left - 1 && left + page.width * zoom.value <= width - insets.right + 1 && top >= insets.top - 1 && top + page.height * zoom.value <= height - insets.bottom + 1;
}
const pageChoosers = /* @__PURE__ */ new WeakMap();
function onPageJump(api, choose) {
  pageChoosers.set(api, choose);
  return () => {
    if (pageChoosers.get(api) === choose) pageChoosers.delete(api);
  };
}
const waitingJump = /* @__PURE__ */ new WeakMap();
function goToPage(api, pageId, opts) {
  var _a, _b;
  (_a = waitingJump.get(api)) == null ? void 0 : _a();
  const frame = api.getSceneElements().find((e) => e.id === pageId);
  if (!frame) return;
  if (frame.type === "frame") (_b = pageChoosers.get(api)) == null ? void 0 : _b(pageId);
  const before = api.getAppState();
  if (before.width === 0 || before.height === 0) {
    const off = api.onChange(() => {
      const now = api.getAppState();
      if (now.width === 0 || now.height === 0) return;
      stop();
      if (now.scrollX === before.scrollX && now.scrollY === before.scrollY && now.zoom.value === before.zoom.value) goToPage(api, pageId, opts);
    });
    const stop = () => {
      off();
      waitingJump.delete(api);
    };
    waitingJump.set(api, stop);
    return;
  }
  lastJump.set(api, Date.now());
  api.scrollToContent(frame, {
    fitToViewport: true,
    ...pageViewport(api, frame, opts == null ? void 0 : opts.coverage),
    animate: true,
    duration: 300
  });
}
function focusLayer(api, layerId, opts) {
  const elements = api.getSceneElements();
  const el = elements.find((e) => e.id === layerId && !e.isDeleted);
  if (!el) return false;
  commitElements(api, elements, "never", { selectedElementIds: { [layerId]: true } });
  api.scrollToContent(el, {
    fitToViewport: true,
    ...insetViewport(api, (opts == null ? void 0 : opts.coverage) ?? PAGE_VIEWPORT_COVERAGE) ?? { viewportZoomFactor: Math.min(1, Math.max(0.1, (opts == null ? void 0 : opts.coverage) ?? PAGE_VIEWPORT_COVERAGE)) },
    animate: true,
    duration: 300
  });
  return true;
}
function renamePage(api, pageId, name) {
  const next = api.getSceneElements().map(
    (e) => e.id === pageId && e.type === "frame" ? patchElement(e, { name }) : e
  );
  commitElements(api, next);
}
function fitAllPages(api, opts) {
  const marcos = framesInArray(api.getSceneElements());
  if (!marcos.length) return;
  api.scrollToContent(marcos, {
    fitToViewport: true,
    ...insetViewport(api, opts == null ? void 0 : opts.coverage) ?? { viewportZoomFactor: Math.min(1, Math.max(0.1, (opts == null ? void 0 : opts.coverage) ?? 0.9)) },
    animate: true,
    duration: 300
  });
}
function deletePage(api, pageId) {
  const elements = api.getSceneElements();
  if (framesInArray(elements).length <= 1) return false;
  let remaining = elements.filter(
    (e) => e.id !== pageId && e.frameId !== pageId
  );
  const order = framesInArray(remaining).map((f) => f.id);
  remaining = packPagesInArray(remaining, order);
  remaining = renumberPagesInArray(remaining, order);
  commitElements(api, remaining);
  return true;
}
function deleteSelectionWithPagesInArray(elements, selectedIds) {
  const live = elements.filter((e) => !e.isDeleted);
  const pages = framesInArray(live);
  const doomed = pages.filter((f) => selectedIds[f.id]);
  if (doomed.length === 0) return null;
  const pageIds = new Set(doomed.map((f) => f.id));
  const gone = /* @__PURE__ */ new Set();
  for (const e of live) {
    if (pageIds.has(e.id) || e.frameId && pageIds.has(e.frameId)) gone.add(e.id);
    else if (selectedIds[e.id] && !isPageBackground(e)) gone.add(e.id);
  }
  for (const e of live) {
    const container = e.containerId;
    if (container && gone.has(container)) gone.add(e.id);
  }
  let remaining = live.filter((e) => !gone.has(e.id));
  const order = framesInArray(remaining).map((f) => f.id);
  remaining = packPagesInArray(remaining, order);
  remaining = renumberPagesInArray(remaining, order);
  return remaining;
}
function deleteSelectedPages(api) {
  const selected = api.getAppState().selectedElementIds ?? {};
  const next = deleteSelectionWithPagesInArray(api.getSceneElements(), selected);
  if (!next) return false;
  commitElements(api, next, "undoable", {
    selectedElementIds: {},
    selectedGroupIds: {},
    editingGroupId: null,
    contextMenu: null
  });
  return true;
}
function relayoutPages(api, capture = "undoable", names) {
  const elements = api.getSceneElements();
  let next = adoptStrayFramesInArray(elements, names);
  next = packPagesInArray(next);
  next = renumberPagesInArray(next, framesInArray(next).map((f) => f.id));
  if (next === elements) return;
  commitElements(api, next, capture);
}
function isPageLocked(api, pageId) {
  const frame = getFrames(api).find((f) => f.id === pageId);
  return Boolean(frame == null ? void 0 : frame.locked);
}
const OWN_LOCK = "c2locked";
function setPageLocked(api, pageId, locked) {
  if (isPageLocked(api, pageId) === locked) return;
  const next = api.getSceneElements().map((e) => {
    var _a;
    if (e.id !== pageId && e.frameId !== pageId || isPageBackground(e)) return e;
    const mark = Boolean((_a = e.customData) == null ? void 0 : _a[OWN_LOCK]);
    const own = e.locked && (locked || mark);
    const keep = locked && own;
    return patchElement(e, {
      locked: locked || own,
      ...mark === keep ? {} : { customData: { ...e.customData, [OWN_LOCK]: keep || void 0 } }
    });
  });
  commitElements(api, next);
}
function movePageTo(api, pageId, targetIndex) {
  const elements = api.getSceneElements();
  const frames2 = framesInArray(elements);
  const from = frames2.findIndex((f) => f.id === pageId);
  if (from < 0) return;
  const to = Math.max(0, Math.min(frames2.length - 1, Math.trunc(targetIndex)));
  if (to === from) return;
  const order = frames2.map((f) => f.id);
  order.splice(to, 0, ...order.splice(from, 1));
  let next = packPagesInArray(elements, order);
  next = renumberPagesInArray(next, order);
  commitElements(api, next);
}
function movePage(api, pageId, direction) {
  const elements = api.getSceneElements();
  const frames2 = framesInArray(elements);
  const idx = frames2.findIndex((f) => f.id === pageId);
  if (idx < 0 || !frames2[idx + direction]) return;
  const order = frames2.map((f) => f.id);
  [order[idx], order[idx + direction]] = [order[idx + direction], order[idx]];
  let next = packPagesInArray(elements, order);
  next = renumberPagesInArray(next, order);
  commitElements(api, next);
}
function resizePage(api, pageId, size, opts = {}) {
  resizePages(api, [pageId], size, opts);
}
function resizePages(api, pageIds, size, opts = {}) {
  const before = api.getSceneElements();
  let next = before;
  for (const id of pageIds) next = resizePageInArray(next, id, size, opts);
  if (next === before) return;
  commitElements(api, packPagesInArray(next));
}
function resizePageInArray(elements, pageId, size, opts = {}) {
  const scaleContent = opts.scaleContent ?? true;
  const frame = elements.find(
    (e) => e.id === pageId && e.type === "frame"
  );
  if (!frame) return elements;
  if (!Number.isFinite(size.width) || !Number.isFinite(size.height)) return elements;
  if (size.width <= 0 || size.height <= 0) return elements;
  const sx = size.width / frame.width;
  const sy = size.height / frame.height;
  const k = Math.min(sx, sy);
  return elements.map((e) => {
    if (e.id === pageId && e.type === "frame") {
      return patchElement(e, { width: size.width, height: size.height });
    }
    if (e.frameId !== pageId) return e;
    if (isPageBackground(e)) {
      return patchElement(e, {
        x: frame.x,
        y: frame.y,
        width: size.width,
        height: size.height
      });
    }
    if (!scaleContent) return e;
    const [kx, ky] = e.type === "arrow" ? [sx, sy] : [k, k];
    const [x1, y1, x2, y2] = elementsBounds([e]);
    const [cx, cy] = [(x1 + x2) / 2, (y1 + y2) / 2];
    return patchElement(e, {
      ...scaled(e, kx, ky),
      x: frame.x + (cx - frame.x) * sx + (e.x - cx) * kx,
      y: frame.y + (cy - frame.y) * sy + (e.y - cy) * ky
    });
  });
}
function duplicatePage(api, pageId, names) {
  const elements = api.getSceneElements();
  const source = elements.find(
    (e) => e.id === pageId && e.type === "frame"
  );
  if (!source) return null;
  const members = elements.filter((e) => e.frameId === pageId);
  const { clones, idMap } = cloneSceneElements(
    [...pageElementsInOrder([source], members)],
    { dx: source.width + PAGE_GAP }
  );
  const cloneId = idMap.get(pageId);
  if (!cloneId) return null;
  const { copyName, untitled } = resolvePageNames(names);
  for (const clone of clones) {
    if (clone.id === cloneId) {
      clone.name = copyName(source.name ?? untitled);
    }
  }
  const order = framesInArray(elements).map((f) => f.id);
  order.splice(order.indexOf(pageId) + 1, 0, cloneId);
  let combined = [...elements, ...clones];
  combined = packPagesInArray(combined, order);
  combined = renumberPagesInArray(combined, order);
  commitElements(api, combined);
  return cloneId;
}
function isOrderKey(index) {
  if (typeof index !== "string" || !/^[A-Za-z][0-9A-Za-z]+$/.test(index) || /^A0{26}$/.test(index)) return false;
  const head = index.charCodeAt(0);
  const whole = head >= 97 ? head - 95 : 92 - head;
  return index.length === whole || index.length > whole && !index.endsWith("0");
}
function dropInvalidOrderKeys(elements) {
  const bad = (e) => {
    const index = e == null ? void 0 : e.index;
    return index !== void 0 && index !== null && !isOrderKey(index);
  };
  return elements.some(bad) ? elements.map((e) => bad(e) ? { ...e, index: null } : e) : elements;
}
function serializeScene(api) {
  return serializeAsJSON(
    api.getSceneElements(),
    api.getAppState(),
    api.getFiles(),
    "local"
  );
}
function parseScene(json) {
  try {
    const data = JSON.parse(json);
    if (!data || typeof data !== "object") return null;
    return {
      elements: data.elements ?? [],
      appState: data.appState ?? {},
      files: data.files ?? {}
    };
  } catch {
    return null;
  }
}
function restoreScene(scene) {
  const restored = restore(
    {
      elements: dropInvalidOrderKeys(Array.isArray(scene.elements) ? scene.elements : []),
      appState: scene.appState ?? {},
      files: scene.files ?? {}
    },
    null,
    null,
    { refreshDimensions: true, repairBindings: true }
  );
  return {
    elements: restored.elements,
    appState: scene.appState ?? {},
    files: restored.files ?? {}
  };
}
async function blobToDataUrl$2(blob, mime) {
  const buf = new Uint8Array(await blob.arrayBuffer());
  let binario = "";
  const CHUNK = 32768;
  for (let i = 0; i < buf.length; i += CHUNK) {
    binario += String.fromCharCode(...buf.subarray(i, i + CHUNK));
  }
  return `data:${mime};base64,${btoa(binario)}`;
}
function mimeFor(src) {
  switch (fontFormatHint(src)) {
    case "woff2":
      return "font/woff2";
    case "woff":
      return "font/woff";
    case "opentype":
      return "font/otf";
    case "truetype":
      return "font/ttf";
    default:
      return "application/octet-stream";
  }
}
async function inlineFontFaces(faces, fetcher) {
  const failed = [];
  const resueltas = await Promise.all(
    faces.map(async (f) => {
      if (f.src.startsWith("data:")) return f;
      try {
        return { ...f, src: await blobToDataUrl$2(await fetcher(f.src), mimeFor(f.src)) };
      } catch {
        failed.push(f.family);
        return f;
      }
    })
  );
  return { faces: resueltas, failed };
}
function appendFontFacesToSvg(svg, css) {
  if (!css.trim()) return svg;
  const doc = svg.ownerDocument;
  const NS = "http://www.w3.org/2000/svg";
  let defs = svg.querySelector("defs");
  if (!defs) {
    defs = doc.createElementNS(NS, "defs");
    svg.insertBefore(defs, svg.firstChild);
  }
  const style = doc.createElementNS(NS, "style");
  style.setAttribute("data-canvas2-fonts", "");
  style.textContent = css;
  defs.appendChild(style);
  return svg;
}
function dimensions(opts) {
  const scale = (opts == null ? void 0 : opts.scale) ?? 1;
  return (width, height) => ({
    width: width * scale,
    height: height * scale,
    scale
  });
}
function framesIn(elements) {
  return elements.filter((e) => e.type === "frame").slice().sort((a, b) => a.x - b.x);
}
function frames$2(api) {
  return framesIn(api.getSceneElements());
}
function findFrame(api, pageId) {
  if (!pageId) return null;
  return frames$2(api).find((f) => f.id === pageId) ?? null;
}
const sinFilo = (elements) => elements.map((e) => isPageBackground(e) ? { ...e, strokeColor: "transparent" } : e);
function exportAppState(api, opts) {
  return {
    exportBackground: (opts == null ? void 0 : opts.background) ?? true,
    exportWithDarkMode: (opts == null ? void 0 : opts.darkMode) ?? false,
    // La mesa oscura es de la vista: lo exportado lleva la clara.
    viewBackgroundColor: mesaGuardada(api.getAppState().viewBackgroundColor)
  };
}
function exportScenePng(api, opts) {
  const elements = (opts == null ? void 0 : opts.elements) ?? api.getSceneElements();
  const frame = (opts == null ? void 0 : opts.pageId) ? framesIn(elements).find((f) => f.id === opts.pageId) ?? null : null;
  if ((opts == null ? void 0 : opts.pageId) && !frame) {
    return Promise.reject(new Error(`exportScenePng: la página ${opts.pageId} no está en la escena`));
  }
  return exportToBlob({
    elements: sinFilo(elements),
    appState: exportAppState(api, opts),
    files: (opts == null ? void 0 : opts.files) ?? api.getFiles(),
    exportingFrame: frame,
    ...(opts == null ? void 0 : opts.maxWidthOrHeight) ? { maxWidthOrHeight: opts.maxWidthOrHeight } : { getDimensions: dimensions(opts) },
    mimeType: (opts == null ? void 0 : opts.mimeType) ?? "image/png",
    ...(opts == null ? void 0 : opts.quality) !== void 0 ? { quality: opts.quality } : {}
  });
}
async function exportSceneSvg(api, opts) {
  const svg = await sinRuidoDeFuentes(
    () => exportToSvg({
      elements: sinFilo((opts == null ? void 0 : opts.elements) ?? api.getSceneElements()),
      appState: exportAppState(api, opts),
      files: (opts == null ? void 0 : opts.files) ?? api.getFiles(),
      exportingFrame: findFrame(api, opts == null ? void 0 : opts.pageId)
    })
  );
  const faces = (opts == null ? void 0 : opts.fontFaces) ?? [];
  if (!faces.length) return svg;
  const resueltas = (opts == null ? void 0 : opts.fontFetcher) ? (await inlineFontFaces(faces, opts.fontFetcher)).faces : faces;
  return appendFontFacesToSvg(svg, buildFontFaceCss(resueltas));
}
let exportacionesSilenciadas = 0;
let consoleErrorReal = null;
async function sinRuidoDeFuentes(fn) {
  if (exportacionesSilenciadas === 0) {
    consoleErrorReal = console.error;
    console.error = (...args) => {
      if (typeof args[0] === "string" && args[0].startsWith("Couldn't find registered fonts for font-family")) {
        return;
      }
      consoleErrorReal == null ? void 0 : consoleErrorReal(...args);
    };
  }
  exportacionesSilenciadas += 1;
  try {
    return await fn();
  } finally {
    exportacionesSilenciadas -= 1;
    if (exportacionesSilenciadas === 0 && consoleErrorReal) {
      console.error = consoleErrorReal;
      consoleErrorReal = null;
    }
  }
}
async function exportStoredSceneSvg(scene, opts) {
  var _a;
  const restored = restoreScene(scene);
  const elements = restored.elements ?? [];
  const pages = elements.filter((e) => e.type === "frame").slice().sort((a, b) => a.x - b.x);
  const viewBackgroundColor = mesaGuardada(
    (_a = scene.appState) == null ? void 0 : _a.viewBackgroundColor
  );
  return sinRuidoDeFuentes(
    () => exportToSvg({
      elements,
      appState: {
        exportBackground: (opts == null ? void 0 : opts.background) ?? true,
        exportWithDarkMode: (opts == null ? void 0 : opts.darkMode) ?? false,
        viewBackgroundColor
      },
      files: restored.files ?? {},
      exportingFrame: (opts == null ? void 0 : opts.pageIndex) === void 0 ? null : pages[opts.pageIndex] ?? null
    })
  );
}
async function exportStoredScenePng(scene, opts) {
  var _a;
  const restored = restoreScene(scene);
  const elements = restored.elements ?? [];
  const pages = elements.filter((e) => e.type === "frame").slice().sort((a, b) => a.x - b.x);
  const viewBackgroundColor = mesaGuardada(
    (_a = scene.appState) == null ? void 0 : _a.viewBackgroundColor
  );
  return sinRuidoDeFuentes(
    () => exportToBlob({
      elements,
      appState: {
        exportBackground: (opts == null ? void 0 : opts.background) ?? true,
        exportWithDarkMode: (opts == null ? void 0 : opts.darkMode) ?? false,
        viewBackgroundColor
      },
      files: (opts == null ? void 0 : opts.files) ?? restored.files ?? {},
      exportingFrame: (opts == null ? void 0 : opts.pageIndex) === void 0 ? null : pages[opts.pageIndex] ?? null,
      ...(opts == null ? void 0 : opts.maxWidthOrHeight) ? { maxWidthOrHeight: opts.maxWidthOrHeight } : { getDimensions: dimensions({ scale: 1 }) },
      mimeType: "image/png"
    })
  );
}
function storedScenePageCount(scene) {
  if (!Array.isArray(scene.elements)) return 0;
  return scene.elements.filter(
    (e) => (e == null ? void 0 : e.type) === "frame" && !e.isDeleted
  ).length;
}
function captureThumbnail(api, opts) {
  var _a;
  const pageId = (opts == null ? void 0 : opts.pageId) ?? ((_a = frames$2(api)[0]) == null ? void 0 : _a.id);
  return exportScenePng(api, {
    pageId,
    scale: 1,
    maxWidthOrHeight: (opts == null ? void 0 : opts.maxSize) ?? 512,
    background: true
  });
}
function downloadBlob(blob, filename) {
  const url2 = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url2;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url2), 1e3);
}
async function exportScenePdf(api, opts) {
  const { jsPDF } = await import("jspdf");
  const elements = sinFilo((opts == null ? void 0 : opts.elements) ?? api.getSceneElements());
  const files = (opts == null ? void 0 : opts.files) ?? api.getFiles();
  const appState = exportAppState(api, opts);
  const targets = frames$2(api).length ? frames$2(api) : [null];
  let doc = null;
  const failures = [];
  for (const frame of targets) {
    try {
      const canvas = await exportToCanvas({
        elements,
        appState,
        files,
        exportingFrame: frame,
        getDimensions: dimensions(opts)
      });
      const w = canvas.width;
      const h = canvas.height;
      const orientation = w >= h ? "landscape" : "portrait";
      if (!doc) {
        doc = new jsPDF({ orientation, unit: "px", format: [w, h], hotfixes: ["px_scaling"] });
      } else {
        doc.addPage([w, h], orientation);
      }
      doc.addImage(canvas, "JPEG", 0, 0, w, h);
    } catch (err) {
      failures.push((frame == null ? void 0 : frame.name) ?? "page");
      console.error("[canvas2] PDF page export failed", frame == null ? void 0 : frame.name, err);
    }
  }
  if (!doc) {
    throw new Error(
      failures.length ? `No se pudo exportar ninguna página (${failures.join(", ")})` : "Nada que exportar"
    );
  }
  return doc.output("blob");
}
const THUMB_WIDTH = 64;
const DEBOUNCE_MS = 600;
function pageElements(api, pageId) {
  return api.getSceneElements().filter((e) => e.id === pageId || e.frameId === pageId);
}
function fileOf(api, el) {
  var _a;
  const { type, fileId } = el;
  if (type !== "image" || !fileId) return void 0;
  return (_a = api.getFiles()) == null ? void 0 : _a[fileId];
}
function pageFingerprint(api, pageId) {
  return pageElements(api, pageId).map((e) => {
    const { type, fileId } = e;
    const pending = type === "image" && fileId && !fileOf(api, e) ? "?" : "";
    return `${e.id}:${e.version}${pending}`;
  }).join(",");
}
function pageNeedsHydration(api, pageId) {
  return pageElements(api, pageId).some((e) => {
    var _a;
    const url2 = (_a = fileOf(api, e)) == null ? void 0 : _a.dataURL;
    return typeof url2 === "string" && !url2.startsWith("data:") && !url2.startsWith("blob:");
  });
}
function usePageThumbnails(api, opts) {
  const [thumbs, setThumbs] = useState({});
  const stampsRef = useRef({});
  const urlsRef = useRef({});
  const enabled = (opts == null ? void 0 : opts.enabled) ?? true;
  const files = opts == null ? void 0 : opts.files;
  const width = (opts == null ? void 0 : opts.width) ?? THUMB_WIDTH;
  const filesToken = files ? Object.keys(files).sort().join(",") : "";
  const filesRef = useRef(files);
  filesRef.current = files;
  const hydrateRef = useRef(opts == null ? void 0 : opts.hydrate);
  hydrateRef.current = opts == null ? void 0 : opts.hydrate;
  useEffect(() => {
    if (!api || !enabled) return;
    let cancelled = false;
    let lastSceneVersion = -1;
    let lastFilesCount = -1;
    let running = false;
    const tick = async () => {
      if (running || document.visibilityState === "hidden") return;
      const all = api.getSceneElements();
      let sceneVersion = all.length;
      for (const el of all) sceneVersion += el.version;
      const filesCount = Object.keys(api.getFiles() ?? {}).length;
      if (sceneVersion === lastSceneVersion && filesCount === lastFilesCount) return;
      running = true;
      let changed = false;
      const hostFiles = filesRef.current;
      let hydrated = null;
      const filesFor = (pageId) => {
        if (hostFiles) return Promise.resolve(hostFiles);
        const hydrate = hydrateRef.current;
        if (!hydrate || !pageNeedsHydration(api, pageId)) return Promise.resolve(void 0);
        hydrated ?? (hydrated = hydrate().catch((err) => {
          console.warn("[canvas2] no se pudieron hidratar las fotos de las miniaturas", err);
          return void 0;
        }));
        return hydrated;
      };
      const pages = listPages(api);
      const live = new Set(pages.map((p) => p.id));
      for (const id2 of Object.keys(urlsRef.current)) {
        if (!live.has(id2)) {
          URL.revokeObjectURL(urlsRef.current[id2]);
          delete urlsRef.current[id2];
          delete stampsRef.current[id2];
          changed = true;
        }
      }
      for (const page of pages) {
        if (!page.width || !page.height) continue;
        const stamp = `${pageFingerprint(api, page.id)}|${filesToken}`;
        if (stampsRef.current[page.id] === stamp) continue;
        let files2;
        try {
          files2 = await filesFor(page.id);
          if (cancelled) return;
          const blob = await exportScenePng(api, {
            pageId: page.id,
            maxWidthOrHeight: width,
            background: true,
            ...files2 ? { files: files2 } : {}
          });
          if (cancelled) return;
          const next = URL.createObjectURL(blob);
          const prev = urlsRef.current[page.id];
          urlsRef.current[page.id] = next;
          stampsRef.current[page.id] = stamp;
          changed = true;
          if (prev) setTimeout(() => URL.revokeObjectURL(prev), 1e3);
        } catch (err) {
          console.warn(
            `[canvas2] miniatura de página fallida (${page.name}) · ficheros hidratados: ${files2 ? Object.keys(files2).length : 0}`,
            err
          );
          stampsRef.current[page.id] = stamp;
        }
      }
      running = false;
      if (cancelled) return;
      lastSceneVersion = sceneVersion;
      lastFilesCount = filesCount;
      if (changed) setThumbs({ ...urlsRef.current });
    };
    void tick();
    const id = setInterval(() => void tick(), DEBOUNCE_MS);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [api, enabled, filesToken, width]);
  useEffect(
    () => () => {
      Object.values(urlsRef.current).forEach((u) => URL.revokeObjectURL(u));
      urlsRef.current = {};
    },
    []
  );
  return thumbs;
}
const palette = {
  // Monocromo cálido, como el resto del Studio desde el rediseño «Cosmos»: lo
  // activo va en TINTA, no en azul (el azul es solo para «Subir», en la app), y
  // los grises tiran a papel en vez de a acero.
  light: {
    bg: "#ffffff",
    fg: "#111111",
    sub: "#6e6962",
    border: "#e7e2d9",
    active: "#111111",
    activeFg: "#ffffff",
    hover: "#f3f0ea",
    danger: "var(--color-destructive, #e7000b)",
    dangerFg: "var(--color-state-ink, #ffffff)",
    warnBg: "rgba(138,90,0,0.10)",
    warnBorder: "rgba(138,90,0,0.35)",
    warnText: "#8a5a00"
  },
  // En oscuro la tinta se invierte: lo activo es el papel sobre negro.
  dark: {
    bg: "#262420",
    fg: "#f7f4ed",
    sub: "#a39e96",
    border: "#3a3731",
    active: "#f7f4ed",
    activeFg: "#111111",
    hover: "#34312c",
    danger: "var(--color-destructive, #ff6467)",
    dangerFg: "var(--color-state-ink, #1a1a1a)",
    warnBg: "rgba(227,163,58,0.12)",
    warnBorder: "rgba(227,163,58,0.35)",
    warnText: "#e3a33a"
  }
};
const ISLAND_SHADOW = {
  light: "0 1px 2px rgba(17,17,17,0.06), 0 2px 8px rgba(17,17,17,0.06)",
  dark: "0 1px 2px rgba(0,0,0,0.35), 0 2px 8px rgba(0,0,0,0.25)"
};
const POPOVER_SHADOW = {
  light: "0 2px 6px rgba(17,17,17,0.08), 0 12px 32px rgba(17,17,17,0.12)",
  dark: "0 2px 6px rgba(0,0,0,0.4), 0 12px 32px rgba(0,0,0,0.45)"
};
const PANEL_FONT = '"Polimake Funnel Sans", sans-serif';
function Svg({ children, size = 13 }) {
  const style = { display: "block", flexShrink: 0 };
  return /* @__PURE__ */ jsx(
    "svg",
    {
      width: size,
      height: size,
      viewBox: "0 0 24 24",
      fill: "none",
      stroke: "currentColor",
      strokeWidth: 2,
      strokeLinecap: "round",
      strokeLinejoin: "round",
      style,
      "aria-hidden": "true",
      children
    }
  );
}
const ChevronLeftIcon = () => /* @__PURE__ */ jsx(Svg, { children: /* @__PURE__ */ jsx("path", { d: "M15 18l-6-6 6-6" }) });
const ChevronRightIcon = () => /* @__PURE__ */ jsx(Svg, { children: /* @__PURE__ */ jsx("path", { d: "M9 18l6-6-6-6" }) });
const ChevronDownIcon = () => /* @__PURE__ */ jsx(Svg, { children: /* @__PURE__ */ jsx("path", { d: "M6 9l6 6 6-6" }) });
const GroupIcon = () => /* @__PURE__ */ jsxs(Svg, { children: [
  /* @__PURE__ */ jsx("rect", { x: "3.5", y: "3.5", width: "11", height: "11", rx: "2" }),
  /* @__PURE__ */ jsx("rect", { x: "9.5", y: "9.5", width: "11", height: "11", rx: "2" })
] });
const DuplicateIcon = () => /* @__PURE__ */ jsxs(Svg, { children: [
  /* @__PURE__ */ jsx("rect", { x: "9", y: "9", width: "12", height: "12", rx: "1" }),
  /* @__PURE__ */ jsx("path", { d: "M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" })
] });
const ResizeIcon = () => /* @__PURE__ */ jsxs(Svg, { children: [
  /* @__PURE__ */ jsx("rect", { x: "3", y: "6", width: "13", height: "15", rx: "1.5" }),
  /* @__PURE__ */ jsx("path", { d: "M14 3h7v7" }),
  /* @__PURE__ */ jsx("path", { d: "M21 3l-7 7" })
] });
const LockIcon = () => /* @__PURE__ */ jsxs(Svg, { children: [
  /* @__PURE__ */ jsx("rect", { x: "3", y: "11", width: "18", height: "11", rx: "1" }),
  /* @__PURE__ */ jsx("path", { d: "M7 11V7a5 5 0 0 1 10 0v4" })
] });
const UnlockIcon = () => /* @__PURE__ */ jsxs(Svg, { children: [
  /* @__PURE__ */ jsx("rect", { x: "3", y: "11", width: "18", height: "11", rx: "1" }),
  /* @__PURE__ */ jsx("path", { d: "M7 11V7a5 5 0 0 1 9.9-1" })
] });
const TrashIcon = () => /* @__PURE__ */ jsxs(Svg, { children: [
  /* @__PURE__ */ jsx("path", { d: "M3 6h18" }),
  /* @__PURE__ */ jsx("path", { d: "M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" }),
  /* @__PURE__ */ jsx("path", { d: "M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" })
] });
const EyeIcon = () => /* @__PURE__ */ jsxs(Svg, { children: [
  /* @__PURE__ */ jsx("path", { d: "M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" }),
  /* @__PURE__ */ jsx("circle", { cx: "12", cy: "12", r: "3" })
] });
const EyeOffIcon = () => /* @__PURE__ */ jsxs(Svg, { children: [
  /* @__PURE__ */ jsx("path", { d: "M9.9 4.24A9.12 9.12 0 0 1 12 4c6.5 0 10 8 10 8a13.16 13.16 0 0 1-1.67 2.68" }),
  /* @__PURE__ */ jsx("path", { d: "M6.61 6.61A13.5 13.5 0 0 0 2 12s3.5 8 10 8a9.74 9.74 0 0 0 5.39-1.61" }),
  /* @__PURE__ */ jsx("path", { d: "M2 2l20 20" })
] });
const PlusIcon = () => /* @__PURE__ */ jsx(Svg, { children: /* @__PURE__ */ jsx("path", { d: "M12 5v14M5 12h14" }) });
const TextIcon = () => /* @__PURE__ */ jsxs(Svg, { children: [
  /* @__PURE__ */ jsx("path", { d: "M4 6V4h16v2" }),
  /* @__PURE__ */ jsx("path", { d: "M12 4v16" }),
  /* @__PURE__ */ jsx("path", { d: "M9 20h6" })
] });
const CoverIcon = () => /* @__PURE__ */ jsxs(Svg, { children: [
  /* @__PURE__ */ jsx("path", { d: "M8 3H5a2 2 0 0 0-2 2v3" }),
  /* @__PURE__ */ jsx("path", { d: "M16 3h3a2 2 0 0 1 2 2v3" }),
  /* @__PURE__ */ jsx("path", { d: "M8 21H5a2 2 0 0 1-2-2v-3" }),
  /* @__PURE__ */ jsx("path", { d: "M16 21h3a2 2 0 0 0 2-2v-3" })
] });
const StretchIcon = () => /* @__PURE__ */ jsxs(Svg, { children: [
  /* @__PURE__ */ jsx("path", { d: "M3 12h18" }),
  /* @__PURE__ */ jsx("path", { d: "M6 9l-3 3 3 3" }),
  /* @__PURE__ */ jsx("path", { d: "M18 9l3 3-3 3" })
] });
const ImageIcon = () => /* @__PURE__ */ jsxs(Svg, { children: [
  /* @__PURE__ */ jsx("rect", { x: "3", y: "3", width: "18", height: "18", rx: "1" }),
  /* @__PURE__ */ jsx("circle", { cx: "9", cy: "9", r: "2" }),
  /* @__PURE__ */ jsx("path", { d: "M21 15l-5-5L5 21" })
] });
const SquareIcon = () => /* @__PURE__ */ jsx(Svg, { children: /* @__PURE__ */ jsx("rect", { x: "4", y: "4", width: "16", height: "16" }) });
const CircleIcon = () => /* @__PURE__ */ jsx(Svg, { children: /* @__PURE__ */ jsx("circle", { cx: "12", cy: "12", r: "9" }) });
const DiamondIcon = () => /* @__PURE__ */ jsx(Svg, { children: /* @__PURE__ */ jsx("path", { d: "M12 2l10 10-10 10L2 12Z" }) });
const LineIcon = () => /* @__PURE__ */ jsx(Svg, { children: /* @__PURE__ */ jsx("path", { d: "M5 19L19 5" }) });
const ArrowIcon = () => /* @__PURE__ */ jsxs(Svg, { children: [
  /* @__PURE__ */ jsx("path", { d: "M5 19L19 5" }),
  /* @__PURE__ */ jsx("path", { d: "M11 5h8v8" })
] });
const DrawIcon = () => /* @__PURE__ */ jsx(Svg, { children: /* @__PURE__ */ jsx("path", { d: "M3 17c3-6 6 4 9-2s6 2 9-4" }) });
const EraserIcon = () => /* @__PURE__ */ jsxs(Svg, { children: [
  /* @__PURE__ */ jsx("path", { d: "M8.5 20L3.8 15.3a1.5 1.5 0 0 1 0-2.1l9-9a1.5 1.5 0 0 1 2.1 0l5 5a1.5 1.5 0 0 1 0 2.1L11.5 20z" }),
  /* @__PURE__ */ jsx("path", { d: "M8.5 8.8l7 7M8.5 20H21" })
] });
const FrameIcon = () => /* @__PURE__ */ jsx(Svg, { children: /* @__PURE__ */ jsx("path", { d: "M6 2v20M18 2v20M2 6h20M2 18h20" }) });
const AlignLeftIcon = () => /* @__PURE__ */ jsxs(Svg, { children: [
  /* @__PURE__ */ jsx("path", { d: "M4 3v18" }),
  /* @__PURE__ */ jsx("rect", { x: "8", y: "8", width: "10", height: "8" })
] });
const AlignCenterHIcon = () => /* @__PURE__ */ jsxs(Svg, { children: [
  /* @__PURE__ */ jsx("path", { d: "M12 3v4M12 17v4" }),
  /* @__PURE__ */ jsx("rect", { x: "5", y: "7", width: "14", height: "10" })
] });
const AlignRightIcon = () => /* @__PURE__ */ jsxs(Svg, { children: [
  /* @__PURE__ */ jsx("path", { d: "M20 3v18" }),
  /* @__PURE__ */ jsx("rect", { x: "6", y: "8", width: "10", height: "8" })
] });
const AlignTopIcon = () => /* @__PURE__ */ jsxs(Svg, { children: [
  /* @__PURE__ */ jsx("path", { d: "M3 4h18" }),
  /* @__PURE__ */ jsx("rect", { x: "8", y: "8", width: "8", height: "10" })
] });
const AlignCenterVIcon = () => /* @__PURE__ */ jsxs(Svg, { children: [
  /* @__PURE__ */ jsx("path", { d: "M3 12h4M17 12h4" }),
  /* @__PURE__ */ jsx("rect", { x: "7", y: "5", width: "10", height: "14" })
] });
const AlignBottomIcon = () => /* @__PURE__ */ jsxs(Svg, { children: [
  /* @__PURE__ */ jsx("path", { d: "M3 20h18" }),
  /* @__PURE__ */ jsx("rect", { x: "8", y: "6", width: "8", height: "10" })
] });
const FitAllIcon = () => /* @__PURE__ */ jsxs("svg", { width: "15", height: "15", viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: "1.7", strokeLinecap: "round", strokeLinejoin: "round", children: [
  /* @__PURE__ */ jsx("path", { d: "M9 3H5a2 2 0 0 0-2 2v4" }),
  /* @__PURE__ */ jsx("path", { d: "M15 3h4a2 2 0 0 1 2 2v4" }),
  /* @__PURE__ */ jsx("path", { d: "M9 21H5a2 2 0 0 1-2-2v-4" }),
  /* @__PURE__ */ jsx("path", { d: "M15 21h4a2 2 0 0 0 2-2v-4" })
] });
const SLIDES_ES = {
  menubar: "Menús de la presentación",
  file: "Archivo",
  edit: "Editar",
  view: "Ver",
  insert: "Insertar",
  format: "Formato",
  slide: "Diapositiva",
  arrange: "Organizar",
  toolbar: "Herramientas",
  search: "Buscar en la presentación",
  newSlide: "Nueva diapositiva",
  newSlideAfter: "Nueva diapositiva detrás de esta",
  undo: "Deshacer",
  redo: "Rehacer",
  zoomFit: "Ajustar",
  zoomIn: "Acercar",
  zoomOut: "Alejar",
  select: "Seleccionar",
  textBox: "Cuadro de texto",
  image: "Imagen de la biblioteca",
  shape: "Forma",
  rectangle: "Rectángulo",
  ellipse: "Elipse",
  diamond: "Rombo",
  line: "Línea",
  arrow: "Flecha",
  comment: "Comentar",
  background: "Fondo",
  components: "Componentes",
  theme: "Tema",
  transition: "Transición",
  formatOptions: "Opciones de formato",
  hideMenus: "Ocultar los menús",
  showMenus: "Mostrar los menús",
  slides: "Diapositivas",
  slideN: (n) => `Diapositiva ${n}`,
  duplicateSlide: "Duplicar diapositiva",
  deleteSlide: "Eliminar diapositiva",
  skipSlide: "Saltar diapositiva",
  unskipSlide: "No saltar diapositiva",
  skipped: "Se salta al presentar",
  moveSlide: "Mover diapositiva",
  moveToStart: "Mover al principio",
  moveToEnd: "Mover al final",
  moveUp: "Subir",
  moveDown: "Bajar",
  changeBackground: "Cambiar fondo",
  applyComponent: "Aplicar componente",
  changeTheme: "Cambiar tema (marca)",
  pageSize: "Tamaño",
  pageSizeCurrent: (label) => `Tamaño: ${label}`,
  duplicate: "Duplicar",
  delete: "Eliminar",
  selectAll: "Seleccionar todo",
  group: "Agrupar",
  ungroup: "Desagrupar",
  align: "Alinear en la diapositiva",
  order: "Ordenar",
  bringToFront: "Traer al frente",
  bringForward: "Traer adelante",
  sendBackward: "Enviar atrás",
  sendToBack: "Enviar al fondo",
  present: "Presentar",
  presentFromStart: "Presentar desde el principio",
  presentOptions: "Opciones de presentación",
  gridView: "Vista de cuadrícula",
  backToSlide: "Volver a la diapositiva",
  showNotes: "Notas del orador",
  showFilmstrip: "Mostrar la tira",
  hideFilmstrip: "Ocultar la tira",
  workspace: "Espacio de trabajo",
  notes: "Notas del orador",
  notesPlaceholder: "Haz clic para añadir notas del orador",
  slideCount: (n) => n === 1 ? "1 diapositiva" : `${n} diapositivas`,
  panels: "Paneles",
  details: "Detalles",
  closePanel: "Cerrar el panel",
  themeInPresentation: "En esta presentación",
  importTheme: "Importar tema",
  importThemeHint: "De un .pptx o de otra marca del espacio",
  transitionNone: "Ninguna",
  transitionFade: "Fundido",
  transitionApplyAll: "Aplicar a todas las diapositivas",
  presenting: "Presentación",
  previous: "Anterior",
  next: "Siguiente",
  counter: (i, n) => `${i} / ${n}`,
  presenterView: "Vista del orador",
  presenterNext: "Siguiente",
  presenterEnd: "Fin de la presentación",
  presenterTimer: "Tiempo",
  exit: "Salir",
  escToExit: "Esc para salir",
  presenterBlocked: "El navegador ha bloqueado la ventana de la vista del orador",
  importSlides: "Importar diapositivas…",
  importing: "Importando…",
  imported: (n) => n === 1 ? "1 diapositiva importada" : `${n} diapositivas importadas`,
  importFailed: "No se pudo importar el archivo",
  importReasons: {
    empty: "está vacío",
    "too-large": "pesa demasiado",
    protected: "está protegido con contraseña",
    unsupported: "tiene que ser PDF o PowerPoint (.pptx)",
    "read-failed": "no se puede leer, puede que esté dañado",
    "no-media-library": "el proyecto no tiene biblioteca donde guardar sus imágenes"
  },
  keys: { shift: "Mayús", enter: "Intro", del: "Supr" }
};
const SLIDES_EN = {
  menubar: "Presentation menus",
  file: "File",
  edit: "Edit",
  view: "View",
  insert: "Insert",
  format: "Format",
  slide: "Slide",
  arrange: "Arrange",
  toolbar: "Tools",
  search: "Search the presentation",
  newSlide: "New slide",
  newSlideAfter: "New slide after this one",
  undo: "Undo",
  redo: "Redo",
  zoomFit: "Fit",
  zoomIn: "Zoom in",
  zoomOut: "Zoom out",
  select: "Select",
  textBox: "Text box",
  image: "Image from the library",
  shape: "Shape",
  rectangle: "Rectangle",
  ellipse: "Ellipse",
  diamond: "Diamond",
  line: "Line",
  arrow: "Arrow",
  comment: "Comment",
  background: "Background",
  components: "Components",
  theme: "Theme",
  transition: "Transition",
  formatOptions: "Format options",
  hideMenus: "Hide the menus",
  showMenus: "Show the menus",
  slides: "Slides",
  slideN: (n) => `Slide ${n}`,
  duplicateSlide: "Duplicate slide",
  deleteSlide: "Delete slide",
  skipSlide: "Skip slide",
  unskipSlide: "Unskip slide",
  skipped: "Skipped when presenting",
  moveSlide: "Move slide",
  moveToStart: "Move to beginning",
  moveToEnd: "Move to end",
  moveUp: "Move up",
  moveDown: "Move down",
  changeBackground: "Change background",
  applyComponent: "Apply component",
  changeTheme: "Change theme (brand)",
  pageSize: "Size",
  pageSizeCurrent: (label) => `Size: ${label}`,
  duplicate: "Duplicate",
  delete: "Delete",
  selectAll: "Select all",
  group: "Group",
  ungroup: "Ungroup",
  align: "Align on the slide",
  order: "Order",
  bringToFront: "Bring to front",
  bringForward: "Bring forward",
  sendBackward: "Send backward",
  sendToBack: "Send to back",
  present: "Present",
  presentFromStart: "Present from the beginning",
  presentOptions: "Presentation options",
  gridView: "Grid view",
  backToSlide: "Back to the slide",
  showNotes: "Speaker notes",
  showFilmstrip: "Show the filmstrip",
  hideFilmstrip: "Hide the filmstrip",
  workspace: "Workspace",
  notes: "Speaker notes",
  notesPlaceholder: "Click to add speaker notes",
  slideCount: (n) => n === 1 ? "1 slide" : `${n} slides`,
  panels: "Panels",
  details: "Details",
  closePanel: "Close the panel",
  themeInPresentation: "In this presentation",
  importTheme: "Import theme",
  importThemeHint: "From a .pptx or another brand in the space",
  transitionNone: "None",
  transitionFade: "Fade",
  transitionApplyAll: "Apply to all slides",
  presenting: "Presentation",
  previous: "Previous",
  next: "Next",
  counter: (i, n) => `${i} / ${n}`,
  presenterView: "Presenter view",
  presenterNext: "Next",
  presenterEnd: "End of presentation",
  presenterTimer: "Time",
  exit: "Exit",
  escToExit: "Esc to exit",
  presenterBlocked: "The browser blocked the presenter view window",
  importSlides: "Import slides…",
  importing: "Importing…",
  imported: (n) => n === 1 ? "1 slide imported" : `${n} slides imported`,
  importFailed: "The file could not be imported",
  importReasons: {
    empty: "it is empty",
    "too-large": "it is too large",
    protected: "it is password protected",
    unsupported: "it has to be a PDF or PowerPoint (.pptx) file",
    "read-failed": "it cannot be read, it may be damaged",
    "no-media-library": "the project has no library to keep its images in"
  },
  keys: { shift: "Shift", enter: "Enter", del: "Del" }
};
const DEFAULT_LABELS = {
  workspace: {
    elements: "Elementos",
    text: "Texto",
    brand: "Marca",
    page: "Página",
    files: "Archivos",
    searchElements: "Buscar elementos",
    noResults: "No se encontraron elementos.",
    rectangle: "Rectángulo",
    ellipse: "Círculo",
    diamond: "Rombo",
    arrow: "Flecha",
    draw: "Dibujar",
    line: "Línea",
    image: "Imagen",
    eraser: "Borrador",
    shapes: "Formas",
    lines: "Líneas y dibujo",
    more: "Más",
    done: "Listo",
    hand: "Mover el lienzo",
    insertGroup: "Insertar",
    designGroup: "Diseño",
    panelsButton: "Paneles",
    nothingSelected: "Nada seleccionado",
    collapsePanel: "Plegar",
    expandPanel: "Desplegar",
    pageOf: (index, total) => `Página ${index} de ${total}`,
    label: "Espacio de trabajo",
    excalidraw: "Libre",
    design: "Canva",
    advanced: "Experta",
    slides: "Presentación",
    panels: "Paneles del editor",
    openPanel: "Abrir el panel",
    showPanels: "Mostrar paneles",
    hidePanels: "Ocultar paneles",
    frameTool: "Marco",
    findOnCanvas: "Buscar en el lienzo",
    excalidrawHint: "Lo mínimo a la vista: herramientas y la página.",
    designHint: "Paneles con nombre a la izquierda, opciones arriba.",
    advancedHint: "Todo acoplado, con las capas siempre a mano.",
    slidesHint: "Diapositivas en fila, notas y botón Presentar.",
    slidesTight: "Necesita más ancho: agranda la ventana.",
    theme: "Tema del lienzo",
    themeApp: "Como la app",
    themeLight: "Claro",
    themeDark: "Oscuro"
  },
  library: {
    title: "Biblioteca",
    close: "Cerrar"
  },
  components: {
    title: "Componentes",
    empty: "Aún no hay componentes en este proyecto. Guarda una página como componente desde el menú.",
    insert: "Insertar como página nueva",
    inserted: "Componente insertado",
    insertFailed: "No se pudo insertar el componente",
    save: "Guardar página como componente",
    saved: "Página guardada como componente",
    saveFailed: "No se pudo guardar el componente"
  },
  menu: {
    background: "Fondo de la página",
    backgroundOther: "Otro color…",
    backgroundRemove: "Quitar fondo",
    size: "Tamaño de la página",
    width: "Ancho",
    height: "Alto",
    apply: "Aplicar",
    scaleContent: "Escalar el contenido",
    scaleContentHint: "Lo que hay en la página crece o encoge con ella.",
    customSize: "A medida",
    insertText: "Insertar texto",
    export: "Exportar",
    exporting: "Exportando…",
    exportFailed: "Exportar · falló",
    exportShort: { png: "PNG", "png-all": "PNG · todas", svg: "SVG", pdf: "PDF", pptx: "PowerPoint", potx: "Plantilla" },
    exportPngPage: "PNG · página actual",
    exportPngAll: "PNG · todas las páginas",
    exportSvg: "SVG · página actual",
    exportPdf: "PDF · todas las páginas",
    exportPptx: "PowerPoint (.pptx)",
    exportPotx: "Plantilla de PowerPoint (.potx)",
    toPages: "Convertir en páginas",
    toPagesHint: (count) => `${count} suelto${count === 1 ? "" : "s"}`,
    toPagesDone: (count) => `${count} página${count === 1 ? "" : "s"} creada${count === 1 ? "" : "s"}`,
    exportName: "diseño"
  },
  video: {
    pickFrame: "Elegir fotograma",
    loading: "Cargando vídeo…",
    useFrame: "Usar este",
    saving: "Guardando…",
    cancel: "Cancelar",
    failed: "No se pudo capturar el fotograma",
    unavailable: "El selector de fotograma no está disponible aquí"
  },
  loose: {
    warning: (count) => count === 1 ? "Hay 1 elemento fuera de toda página: no saldrá al exportar ni en la miniatura." : `Hay ${count} elementos fuera de toda página: no saldrán al exportar ni en la miniatura.`,
    adopt: "Meter en esta página",
    dismiss: "Descartar aviso"
  },
  pages: {
    add: "Agregar página después",
    addAtEnd: "Añadir página",
    addShort: "Añadir",
    insertHere: "Insertar página aquí",
    addFailed: "No se pudo crear la página",
    duplicate: "Duplicar página",
    rename: "Renombrar página",
    lock: "Bloquear página",
    unlock: "Desbloquear página",
    delete: "Eliminar página",
    confirmDelete: "¿Eliminar?",
    moveLeft: "Mover a la izquierda",
    moveRight: "Mover a la derecha",
    lastPage: "Es la única página: un diseño no puede quedarse sin ninguna",
    fitAll: "Ver todas las páginas",
    defaultName: (n) => `Página ${n}`,
    untitled: "Página",
    copyName: (name) => `${name} (copia)`
  },
  layers: {
    empty: "Esta página está vacía.",
    image: "Imagen",
    rectangle: "Rectángulo",
    ellipse: "Elipse",
    diamond: "Rombo",
    line: "Línea",
    arrow: "Flecha",
    freedraw: "Trazo",
    text: "Texto",
    textWith: (excerpt) => `Texto: ${excerpt}`,
    group: "Grupo",
    expandGroup: "Ver lo que hay dentro",
    collapseGroup: "Plegar el grupo",
    groupCount: (n) => n === 1 ? "1 capa" : `${n} capas`,
    useAsBackground: "Usar como fondo",
    extendToPage: "Extender a la página",
    show: "Mostrar",
    hide: "Ocultar",
    lock: "Bloquear",
    unlock: "Desbloquear",
    delete: "Eliminar",
    renameHint: "Doble clic para renombrar la página",
    alignHeading: "Alinear"
  },
  align: {
    left: "Alinear a la izquierda",
    centerX: "Centrar horizontalmente",
    right: "Alinear a la derecha",
    top: "Alinear arriba",
    centerY: "Centrar verticalmente",
    bottom: "Alinear abajo"
  },
  text: {
    heading: "Título",
    subheading: "Subtítulo",
    body: "Cuerpo de texto",
    headingText: "Título",
    subheadingText: "Subtítulo",
    bodyText: "Escribe algo…"
  },
  dock: {
    design: "Diseño",
    layers: "Capas",
    components: "Componentes",
    agent: "Agente",
    page: "Página",
    brand: "Marca",
    collapse: "Contraer",
    expand: "Desplegar"
  },
  brand: {
    title: "Marca",
    empty: "La marca de este proyecto aún no tiene colores ni logos.",
    defaultColor: "color por defecto",
    applyToSelection: (color2) => `Aplicar ${color2} a la selección`,
    applied: (count) => `${count} elemento${count === 1 ? "" : "s"}`,
    insertLogo: (label) => `Insertar ${label.toLowerCase()}`,
    logoInserted: "logo insertado",
    logo: "Logo",
    black: "Negro",
    white: "Blanco",
    insertFailed: "no se pudo insertar",
    imageTimeout: "La imagen tardó demasiado en cargar",
    imageNoSize: "La imagen no tiene dimensiones utilizables",
    imageUnreachable: "No se pudo cargar la imagen"
  },
  sizes: {
    "ig-post": "Post 4:5",
    square: "Cuadrado 1:1",
    story: "Story / Reel 9:16",
    landscape: "Horizontal 16:9",
    "yt-thumb": "Miniatura YouTube",
    a4: "A4",
    default: "Lienzo clásico"
  },
  slides: SLIDES_ES,
  mode: {
    group: "Modo del lienzo",
    view: "Ver",
    comment: "Comentar",
    edit: "Editar",
    done: "Listo"
  }
};
const EN_LABELS = {
  workspace: {
    elements: "Elements",
    text: "Text",
    brand: "Brand",
    page: "Page",
    files: "Files",
    searchElements: "Search elements",
    noResults: "No elements found.",
    rectangle: "Rectangle",
    ellipse: "Circle",
    diamond: "Diamond",
    arrow: "Arrow",
    draw: "Draw",
    line: "Line",
    image: "Image",
    eraser: "Eraser",
    shapes: "Shapes",
    lines: "Lines and drawing",
    more: "More",
    done: "Done",
    hand: "Move the canvas",
    insertGroup: "Insert",
    designGroup: "Design",
    panelsButton: "Panels",
    nothingSelected: "Nothing selected",
    collapsePanel: "Collapse",
    expandPanel: "Expand",
    pageOf: (index, total) => `Page ${index} of ${total}`,
    label: "Workspace",
    excalidraw: "Free",
    design: "Design",
    advanced: "Advanced",
    slides: "Presentation",
    panels: "Editor panels",
    openPanel: "Open the panel",
    showPanels: "Show panels",
    hidePanels: "Hide panels",
    frameTool: "Frame tool",
    findOnCanvas: "Find on canvas",
    excalidrawHint: "The bare minimum: tools and the page.",
    designHint: "Named panels on the left, options on top.",
    advancedHint: "Everything docked, layers always at hand.",
    slidesHint: "Slides in a row, notes and a Present button.",
    slidesTight: "Needs more width: enlarge the window.",
    theme: "Canvas theme",
    themeApp: "Same as the app",
    themeLight: "Light",
    themeDark: "Dark"
  },
  library: {
    title: "Library",
    close: "Close"
  },
  components: {
    title: "Components",
    empty: "No components in this project yet. Save a page as a component from the menu.",
    insert: "Insert as a new page",
    inserted: "Component inserted",
    insertFailed: "Could not insert the component",
    save: "Save page as component",
    saved: "Page saved as a component",
    saveFailed: "Could not save the component"
  },
  menu: {
    background: "Page background",
    backgroundOther: "Other colour…",
    backgroundRemove: "Remove background",
    size: "Page size",
    width: "Width",
    height: "Height",
    apply: "Apply",
    scaleContent: "Scale contents",
    scaleContentHint: "What is on the page grows or shrinks with it.",
    customSize: "Custom",
    insertText: "Insert text",
    export: "Export",
    exporting: "Exporting…",
    exportFailed: "Export · failed",
    exportShort: { png: "PNG", "png-all": "PNG · all", svg: "SVG", pdf: "PDF", pptx: "PowerPoint", potx: "Template" },
    exportPngPage: "PNG · current page",
    exportPngAll: "PNG · all pages",
    exportSvg: "SVG · current page",
    exportPdf: "PDF · all pages",
    exportPptx: "PowerPoint (.pptx)",
    exportPotx: "PowerPoint template (.potx)",
    toPages: "Turn into pages",
    toPagesHint: (count) => `${count} loose`,
    toPagesDone: (count) => `${count} page${count === 1 ? "" : "s"} created`,
    exportName: "design"
  },
  video: {
    pickFrame: "Pick a frame",
    loading: "Loading video…",
    useFrame: "Use this one",
    saving: "Saving…",
    cancel: "Cancel",
    failed: "Could not capture the frame",
    unavailable: "The frame picker is not available here"
  },
  loose: {
    warning: (count) => count === 1 ? "There is 1 element outside every page: it will not be exported or shown in the thumbnail." : `There are ${count} elements outside every page: they will not be exported or shown in the thumbnail.`,
    adopt: "Move into this page",
    dismiss: "Dismiss warning"
  },
  pages: {
    add: "Add page after",
    addAtEnd: "Add page",
    addShort: "Add",
    insertHere: "Insert a page here",
    addFailed: "Couldn't create the page",
    duplicate: "Duplicate page",
    rename: "Rename page",
    lock: "Lock page",
    unlock: "Unlock page",
    delete: "Delete page",
    confirmDelete: "Delete?",
    moveLeft: "Move left",
    moveRight: "Move right",
    lastPage: "This is the only page: a design cannot be left without one",
    fitAll: "See all pages",
    // «Page» es una de las palabras que reconoce `core/pageNames.ts`: una
    // página nueva en inglés se sigue renumerando como las de siempre.
    defaultName: (n) => `Page ${n}`,
    untitled: "Page",
    copyName: (name) => `${name} (copy)`
  },
  layers: {
    empty: "This page is empty.",
    image: "Image",
    rectangle: "Rectangle",
    ellipse: "Ellipse",
    diamond: "Diamond",
    line: "Line",
    arrow: "Arrow",
    freedraw: "Stroke",
    text: "Text",
    textWith: (excerpt) => `Text: ${excerpt}`,
    group: "Group",
    expandGroup: "Show what is inside",
    collapseGroup: "Collapse the group",
    groupCount: (n) => n === 1 ? "1 layer" : `${n} layers`,
    useAsBackground: "Use as background",
    extendToPage: "Extend to page",
    show: "Show",
    hide: "Hide",
    lock: "Lock",
    unlock: "Unlock",
    delete: "Delete",
    renameHint: "Double-click to rename the page",
    alignHeading: "Align"
  },
  align: {
    left: "Align left",
    centerX: "Centre horizontally",
    right: "Align right",
    top: "Align top",
    centerY: "Centre vertically",
    bottom: "Align bottom"
  },
  text: {
    heading: "Heading",
    subheading: "Subheading",
    body: "Body text",
    headingText: "Heading",
    subheadingText: "Subheading",
    bodyText: "Write something…"
  },
  dock: {
    design: "Design",
    layers: "Layers",
    components: "Components",
    agent: "Agent",
    page: "Page",
    brand: "Brand",
    collapse: "Collapse",
    expand: "Expand"
  },
  brand: {
    title: "Brand",
    empty: "This project’s brand has no colours or logos yet.",
    defaultColor: "default colour",
    applyToSelection: (color2) => `Apply ${color2} to selection`,
    applied: (count) => `${count} element${count === 1 ? "" : "s"}`,
    insertLogo: (label) => `Insert ${label.toLowerCase()}`,
    logoInserted: "logo inserted",
    logo: "Logo",
    black: "Black",
    white: "White",
    insertFailed: "could not insert it",
    imageTimeout: "The image took too long to load",
    imageNoSize: "The image has no usable dimensions",
    imageUnreachable: "Could not load the image"
  },
  sizes: {
    "ig-post": "Post 4:5",
    square: "Square 1:1",
    story: "Story / Reel 9:16",
    landscape: "Landscape 16:9",
    "yt-thumb": "YouTube thumbnail",
    a4: "A4",
    default: "Classic canvas"
  },
  slides: SLIDES_EN,
  mode: {
    group: "Canvas mode",
    view: "View",
    comment: "Comment",
    edit: "Edit",
    done: "Done"
  }
};
function labelsFor(langCode) {
  return /^en(?:-|$)/i.test(langCode ?? "") ? EN_LABELS : DEFAULT_LABELS;
}
function textPresetLabel(labels, key) {
  return labels.sizes[key] ?? labels.text[key];
}
function mergeLabels(custom, langCode) {
  const defaults = labelsFor(langCode);
  if (!custom) return defaults;
  const out = {};
  for (const key of Object.keys(defaults)) {
    const base = defaults[key];
    const over = custom[key] ?? {};
    const merged = { ...base };
    for (const k of Object.keys(over)) {
      const v = over[k];
      if (v === void 0 || v === null || v === "") continue;
      merged[k] = v;
    }
    out[key] = merged;
  }
  return out;
}
let transparentDragImage = null;
function hideNativeDragImage(e) {
  if (typeof document === "undefined") return;
  if (!transparentDragImage) {
    const el = document.createElement("div");
    el.setAttribute("aria-hidden", "true");
    el.style.cssText = "position:fixed;top:0;left:0;width:1px;height:1px;opacity:0;pointer-events:none;";
    document.body.appendChild(el);
    transparentDragImage = el;
  }
  try {
    e.dataTransfer.setDragImage(transparentDragImage, 0, 0);
  } catch {
  }
}
function DragPreview({ active, grab, children, radius = 8 }) {
  const [mounted, setMounted] = useState(false);
  const cardRef = useRef(null);
  useEffect(() => setMounted(true), []);
  useEffect(() => {
    if (!active || !grab) return;
    const move = (ev) => {
      const card = cardRef.current;
      if (!card || ev.clientX === 0 && ev.clientY === 0) return;
      card.style.transform = `translate3d(${ev.clientX - grab.x}px, ${ev.clientY - grab.y}px, 0) scale(1.06)`;
    };
    document.addEventListener("dragover", move);
    document.addEventListener("pointermove", move);
    return () => {
      document.removeEventListener("dragover", move);
      document.removeEventListener("pointermove", move);
    };
  }, [active, grab]);
  if (!mounted || !active || !grab) return null;
  return createPortal(
    /* @__PURE__ */ jsx(
      "div",
      {
        "aria-hidden": true,
        ref: cardRef,
        style: {
          position: "fixed",
          top: 0,
          left: 0,
          zIndex: 2e3,
          width: grab.width,
          height: grab.height,
          borderRadius: radius,
          overflow: "hidden",
          pointerEvents: "none",
          boxShadow: "0 10px 24px rgba(0,0,0,0.28)",
          transition: "none",
          willChange: "transform"
        },
        children
      }
    ),
    document.body
  );
}
const UMBRAL = 5;
const UMBRAL_DEL_DEDO = 10;
const PULSACION_LARGA = 300;
const LEJOS = 60;
function startPointerDrag(e, handlers) {
  if (e.button !== 0 || typeof window === "undefined") return;
  const pointerId = e.pointerId;
  const x0 = e.clientX;
  const y0 = e.clientY;
  const touch = e.pointerType === "touch";
  let started = false;
  let userSelect = "";
  const start = () => {
    started = true;
    userSelect = document.body.style.userSelect;
    document.body.style.userSelect = "none";
    handlers.onStart(x0, y0);
  };
  const hold = touch ? window.setTimeout(start, PULSACION_LARGA) : 0;
  const keep = (ev) => {
    if (started) ev.preventDefault();
  };
  const finish = () => {
    window.clearTimeout(hold);
    window.removeEventListener("touchmove", keep, true);
    window.removeEventListener("contextmenu", keep, true);
    window.removeEventListener("pointermove", move, true);
    window.removeEventListener("pointerup", up, true);
    window.removeEventListener("pointercancel", cancel, true);
    window.removeEventListener("keydown", key, true);
    if (started) document.body.style.userSelect = userSelect;
  };
  const move = (ev) => {
    if (ev.pointerId !== pointerId) return;
    if (!started) {
      if (Math.hypot(ev.clientX - x0, ev.clientY - y0) < (touch ? UMBRAL_DEL_DEDO : UMBRAL)) return;
      if (touch) return finish();
      start();
    }
    ev.preventDefault();
    handlers.onMove(ev.clientX, ev.clientY);
  };
  const up = (ev) => {
    if (ev.pointerId !== pointerId) return;
    const wasDragging = started;
    finish();
    if (!wasDragging) return;
    const swallow = (c) => {
      c.stopPropagation();
      c.preventDefault();
    };
    window.addEventListener("click", swallow, { capture: true, once: true });
    window.setTimeout(() => window.removeEventListener("click", swallow, true), 0);
    handlers.onDrop(ev.clientX, ev.clientY);
  };
  const cancel = (ev) => {
    if (ev.pointerId !== pointerId) return;
    const wasDragging = started;
    finish();
    if (wasDragging) handlers.onCancel();
  };
  const key = (ev) => {
    if (ev.key !== "Escape" || !started) return;
    ev.preventDefault();
    ev.stopPropagation();
    finish();
    handlers.onCancel();
  };
  if (touch) {
    window.addEventListener("touchmove", keep, { capture: true, passive: false });
    window.addEventListener("contextmenu", keep, true);
  }
  window.addEventListener("pointermove", move, true);
  window.addEventListener("pointerup", up, true);
  window.addEventListener("pointercancel", cancel, true);
  window.addEventListener("keydown", key, true);
}
function isComposing(e) {
  return e.nativeEvent.isComposing || e.nativeEvent.keyCode === 229;
}
function pagesSignature(pages) {
  return pages.map((p) => `${p.id}:${p.name}:${p.width}x${p.height}:${p.locked ? 1 : 0}`).join("|");
}
const THUMB_BOX = 28;
const thumbSize = (page) => {
  const k = THUMB_BOX / Math.max(1, page.width, page.height);
  return { width: Math.max(8, Math.round(page.width * k)), height: Math.max(8, Math.round(page.height * k)) };
};
const CHIP_W = 38;
const THUMB_SHADOW = {
  light: "0 1px 3px rgba(17,17,17,0.14), 0 0 1px rgba(17,17,17,0.10)",
  dark: "0 1px 3px rgba(0,0,0,0.5), 0 0 1px rgba(0,0,0,0.4)"
};
function PageNavigator({
  api,
  theme = "light",
  viewMode = false,
  activeId: controlledActiveId,
  onActiveChange,
  labels: labelsProp,
  thumbnails = false,
  thumbnailFiles,
  hydrateThumbnailFiles,
  pageSize
}) {
  const c = palette[theme];
  const L = mergeLabels(labelsProp);
  const pageNames = useRef(L.pages);
  pageNames.current = L.pages;
  const [pages, setPages] = useState(() => listPages(api, L.pages));
  const [localActiveId, setLocalActiveId] = useState(
    () => {
      var _a;
      return ((_a = listPages(api)[0]) == null ? void 0 : _a.id) ?? null;
    }
  );
  const activeId = controlledActiveId !== void 0 ? controlledActiveId : localActiveId;
  const [renaming, setRenaming] = useState(null);
  const [draggingId, setDraggingId] = useState(null);
  const [dropIndex, setDropIndex] = useState(null);
  const slotsRef = useRef([]);
  const [grabThumb, setGrabThumb] = useState(null);
  const [grab, setGrab] = useState(null);
  const [addFailed, setAddFailed] = useState(false);
  const chipRefs = useRef(/* @__PURE__ */ new Map());
  const pageThumbs = usePageThumbnails(api, {
    enabled: thumbnails,
    files: thumbnailFiles,
    hydrate: hydrateThumbnailFiles
  });
  const lastElementsRef = useRef(null);
  useEffect(() => {
    const refresh = () => {
      const elements = api.getSceneElements();
      if (elements === lastElementsRef.current) return;
      lastElementsRef.current = elements;
      setPages((prev) => {
        const next = listPages(api, pageNames.current);
        return pagesSignature(prev) === pagesSignature(next) ? prev : next;
      });
    };
    lastElementsRef.current = null;
    refresh();
    const unsubscribe = api.onChange(refresh);
    return unsubscribe;
  }, [api]);
  useEffect(() => {
    if (!activeId) return;
    const frame = requestAnimationFrame(() => {
      var _a;
      (_a = chipRefs.current.get(activeId)) == null ? void 0 : _a.scrollIntoView({ inline: "nearest", block: "nearest" });
    });
    return () => cancelAnimationFrame(frame);
  }, [activeId]);
  const select = (id) => {
    setLocalActiveId(id);
    onActiveChange == null ? void 0 : onActiveChange(id);
    goToPage(api, id);
  };
  const createPage = (size, opts) => {
    try {
      setAddFailed(false);
      select(addPage(api, size, { ...opts, names: L.pages }));
    } catch (err) {
      console.error("[canvas2] no se ha podido crear la página", err);
      setAddFailed(true);
    }
  };
  const startRename = (page) => setRenaming({ id: page.id, value: page.name });
  const commitRename = () => {
    if (renaming && renaming.value.trim()) renamePage(api, renaming.id, renaming.value.trim());
    setRenaming(null);
  };
  const dragIndex = draggingId ? pages.findIndex((p) => p.id === draggingId) : -1;
  const indexAt = (clientX, from) => {
    let j = 0;
    slotsRef.current.forEach((slot, k) => {
      if (k !== from && slot.center < clientX) j++;
    });
    return j;
  };
  const shiftFor = (k) => {
    const slots = slotsRef.current;
    if (dragIndex < 0 || dropIndex === null || !slots[k]) return 0;
    let target;
    if (k === dragIndex) target = dropIndex;
    else {
      const rest = k - (k > dragIndex ? 1 : 0);
      target = rest + (rest >= dropIndex ? 1 : 0);
    }
    return slots[target] ? slots[target].left - slots[k].left : 0;
  };
  const endDrag = () => {
    setDraggingId(null);
    setDropIndex(null);
    setGrab(null);
    setGrabThumb(null);
  };
  const inputStyle = {
    width: 64,
    padding: "4px 6px",
    borderRadius: 6,
    border: `1px solid ${c.border}`,
    background: "transparent",
    color: c.fg,
    fontSize: 12,
    fontFamily: PANEL_FONT
  };
  return /* @__PURE__ */ jsxs(
    "div",
    {
      "data-canvas2-pages": "",
      style: {
        "--strip-hover": c.hover,
        position: "absolute",
        // Dónde va (centrada en el hueco libre, o encima de la barra del móvil) lo
        // pone canvas2.css.
        zIndex: 100,
        display: "flex",
        alignItems: "center",
        gap: 4,
        padding: 4,
        borderRadius: 18,
        background: c.bg,
        color: c.fg,
        boxShadow: ISLAND_SHADOW[theme],
        fontFamily: PANEL_FONT
      },
      children: [
        /* @__PURE__ */ jsx(
          "div",
          {
            style: {
              display: "flex",
              alignItems: "center",
              // Sin hueco propio: la separación entre páginas la pone el insertor
              // (10px): las fichas no llevan relleno a los lados. Con `gap` además, dos páginas
              // acababan a 24px una de otra y la tira se leía como una lista suelta.
              gap: 0,
              minWidth: 0,
              overflowX: "auto",
              scrollbarWidth: "none",
              borderRadius: 12
            },
            children: pages.map((page, index) => {
              const isActive = page.id === activeId;
              const isRenaming = (renaming == null ? void 0 : renaming.id) === page.id;
              const thumb = pageThumbs[page.id];
              const gap = !viewMode ? (
                // Juntura ANTES de esta página: en reposo es un hueco de 12px y al
                // pasar el ratón enseña el "+". Es el camino para insertar EN MEDIO,
                // que antes obligaba a crear al final y arrastrar hasta su sitio.
                /* @__PURE__ */ jsx(
                  "button",
                  {
                    type: "button",
                    className: "canvas2-page-insert",
                    "data-testid": "canvas2-insert-page",
                    "aria-label": L.pages.insertHere,
                    title: L.pages.insertHere,
                    onClick: () => createPage({ width: page.width, height: page.height }, { beforePageId: page.id }),
                    style: {
                      all: "unset",
                      alignSelf: "stretch",
                      flexShrink: 0,
                      width: index === 0 ? 0 : 8,
                      cursor: "pointer",
                      display: "grid",
                      placeContent: "center",
                      position: "relative"
                    },
                    children: /* @__PURE__ */ jsx(
                      "span",
                      {
                        "aria-hidden": "true",
                        style: {
                          width: 15,
                          height: 15,
                          borderRadius: "50%",
                          background: c.active,
                          color: c.activeFg,
                          display: "grid",
                          placeContent: "center",
                          fontSize: 12,
                          fontWeight: 700,
                          lineHeight: 1,
                          // Invisible en reposo: la tira tiene que leerse como una fila de
                          // páginas, no como una fila de botones entre páginas.
                          opacity: 0,
                          transform: "scale(0.6)",
                          transition: "opacity 120ms ease, transform 120ms ease"
                        },
                        children: "+"
                      }
                    )
                  },
                  `gap-${page.id}`
                )
              ) : null;
              const size = thumbSize(page);
              const shift2 = shiftFor(index);
              return /* @__PURE__ */ jsxs(Fragment, { children: [
                gap,
                /* @__PURE__ */ jsxs(
                  "div",
                  {
                    ref: (el) => {
                      if (el) chipRefs.current.set(page.id, el);
                      else chipRefs.current.delete(page.id);
                    },
                    role: "button",
                    tabIndex: 0,
                    className: "canvas2-page-chip",
                    title: displayPageName(page.name, L.pages),
                    onPointerDown: (e) => {
                      if (viewMode || isRenaming) return;
                      const chip = e.currentTarget;
                      const strip = chip.parentElement.getBoundingClientRect();
                      let over = index;
                      startPointerDrag(e, {
                        onStart: (x, y) => {
                          var _a;
                          setDraggingId(page.id);
                          slotsRef.current = pages.map((p) => {
                            var _a2;
                            const r = (_a2 = chipRefs.current.get(p.id)) == null ? void 0 : _a2.getBoundingClientRect();
                            return r ? { left: r.left, center: r.left + r.width / 2 } : { left: 0, center: 0 };
                          });
                          setDropIndex(index);
                          const img = chip.querySelector("img");
                          let snap = null;
                          if (img && img.complete && img.naturalWidth > 0) {
                            try {
                              const canvas = document.createElement("canvas");
                              canvas.width = size.width * 2;
                              canvas.height = Math.round(canvas.width * (img.naturalHeight / img.naturalWidth));
                              (_a = canvas.getContext("2d")) == null ? void 0 : _a.drawImage(img, 0, 0, canvas.width, canvas.height);
                              snap = canvas.toDataURL("image/png");
                            } catch {
                              snap = null;
                            }
                          }
                          setGrabThumb(snap);
                          const box = chip.getBoundingClientRect();
                          setGrab({ x: x - box.left, y: y - box.top, width: box.width, height: box.height });
                        },
                        // El destino se decide en el carril entero (no ficha a ficha): sirve
                        // también soltar en el hueco entre dos o más allá de la última.
                        onMove: (x, y) => {
                          over = y < strip.top - LEJOS || y > strip.bottom + LEJOS ? index : indexAt(x, index);
                          setDropIndex((prev) => prev === over ? prev : over);
                        },
                        onDrop: () => {
                          endDrag();
                          if (over !== index) {
                            movePageTo(api, page.id, over);
                            select(page.id);
                          }
                        },
                        onCancel: endDrag
                      });
                    },
                    onClick: () => select(page.id),
                    onDoubleClick: (e) => {
                      if (viewMode) return;
                      e.stopPropagation();
                      startRename(page);
                    },
                    onKeyDown: (e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        select(page.id);
                      }
                    },
                    style: {
                      display: "flex",
                      flexDirection: "column",
                      alignItems: "center",
                      gap: 3,
                      cursor: draggingId === page.id ? "grabbing" : "pointer",
                      justifyContent: "center",
                      boxSizing: "border-box",
                      minWidth: CHIP_W,
                      height: 44,
                      borderRadius: 11,
                      fontSize: 9.5,
                      lineHeight: 1,
                      fontWeight: 700,
                      flexShrink: 0,
                      color: isActive ? c.fg : c.sub,
                      background: isActive ? c.hover : "transparent",
                      // La activa, sobre gris; todas a plena vista.
                      // La que se arrastra deja su hueco tenue en el puesto donde caería.
                      opacity: draggingId === page.id ? 0.25 : 1,
                      // Mientras arrastras, las demás se deslizan al puesto que les
                      // quedaría al soltar: se ve el orden antes de soltar. El destino
                      // sale de las posiciones del principio (`slotsRef`), así que
                      // deslizarse no cambia a dónde apuntas y la tira no baila.
                      transform: shift2 ? `translateX(${shift2}px)` : void 0,
                      transition: draggingId ? "transform 180ms cubic-bezier(0.2, 0, 0, 1), opacity 120ms ease" : "opacity 120ms ease"
                    },
                    children: [
                      isRenaming ? null : /* @__PURE__ */ jsxs(
                        "div",
                        {
                          style: {
                            position: "relative",
                            ...size,
                            // El contenido casi recto: la miniatura es la pieza.
                            borderRadius: 2,
                            background: c.hover,
                            overflow: "hidden",
                            flexShrink: 0,
                            boxShadow: THUMB_SHADOW[theme]
                          },
                          children: [
                            thumb ? (
                              // Es un <img> a secas y no next/image a propósito: el paquete no
                              // depende de Next, y la fuente es un blob URL local.
                              /* @__PURE__ */ jsx(
                                "img",
                                {
                                  src: thumb,
                                  alt: "",
                                  draggable: false,
                                  style: { width: "100%", height: "100%", objectFit: "cover", display: "block" }
                                }
                              )
                            ) : null,
                            page.locked && // El candado va sobre la miniatura: es ESTADO de la página y hay
                            // que verlo sin tener que activarla primero.
                            /* @__PURE__ */ jsx(
                              "span",
                              {
                                style: {
                                  position: "absolute",
                                  right: 1,
                                  bottom: 1,
                                  display: "inline-flex",
                                  color: c.fg,
                                  background: c.bg,
                                  borderRadius: 3,
                                  padding: 1,
                                  lineHeight: 0
                                },
                                children: /* @__PURE__ */ jsx(LockIcon, {})
                              }
                            )
                          ]
                        }
                      ),
                      isRenaming ? /* @__PURE__ */ jsx(
                        "input",
                        {
                          autoFocus: true,
                          value: renaming.value,
                          onClick: (e) => e.stopPropagation(),
                          onChange: (e) => setRenaming({ id: page.id, value: e.target.value }),
                          onKeyDown: (e) => {
                            e.stopPropagation();
                            if (e.key === "Enter" && !isComposing(e)) commitRename();
                            if (e.key === "Escape") setRenaming(null);
                          },
                          onBlur: commitRename,
                          style: { ...inputStyle, width: CHIP_W + 40 }
                        }
                      ) : /* @__PURE__ */ jsx("span", { children: page.index + 1 })
                    ]
                  }
                )
              ] }, page.id);
            })
          }
        ),
        !viewMode && /* @__PURE__ */ jsx(
          "button",
          {
            type: "button",
            className: "canvas2-strip-button",
            "data-testid": "canvas2-add-page",
            "aria-label": L.pages.addAtEnd,
            title: L.pages.addAtEnd,
            onClick: () => {
              const last = pages[pages.length - 1];
              createPage(last ? { width: last.width, height: last.height } : pageSize);
            },
            children: /* @__PURE__ */ jsx(PlusIcon, {})
          }
        ),
        pages.length > 1 && /* @__PURE__ */ jsx(
          "button",
          {
            type: "button",
            className: "canvas2-strip-button",
            "aria-label": L.pages.fitAll,
            title: L.pages.fitAll,
            onClick: () => fitAllPages(api),
            children: /* @__PURE__ */ jsx(FitAllIcon, {})
          }
        ),
        addFailed && /* @__PURE__ */ jsx(
          "div",
          {
            role: "status",
            "data-testid": "canvas2-add-page-failed",
            style: {
              position: "absolute",
              bottom: "100%",
              left: "50%",
              transform: "translateX(-50%)",
              marginBottom: 6,
              whiteSpace: "nowrap",
              padding: "4px 8px",
              borderRadius: 6,
              fontSize: 11,
              fontWeight: 600,
              color: c.dangerFg,
              background: c.danger
            },
            children: L.pages.addFailed
          }
        ),
        /* @__PURE__ */ jsx(DragPreview, { active: Boolean(draggingId), grab, radius: 8, children: (() => {
          const page = pages.find((p) => p.id === draggingId);
          if (!page) return null;
          const thumb = grabThumb;
          return /* @__PURE__ */ jsxs(
            "div",
            {
              style: {
                width: "100%",
                height: "100%",
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                gap: 2,
                padding: 4,
                background: c.bg,
                color: c.fg,
                borderRadius: 8,
                fontSize: 11,
                fontWeight: 600,
                fontFamily: PANEL_FONT,
                boxSizing: "border-box"
              },
              children: [
                /* @__PURE__ */ jsx(
                  "div",
                  {
                    style: {
                      ...thumbSize(page),
                      borderRadius: 2,
                      background: c.hover,
                      overflow: "hidden",
                      boxShadow: THUMB_SHADOW[theme]
                    },
                    children: thumb ? /* @__PURE__ */ jsx(
                      "img",
                      {
                        src: thumb,
                        alt: "",
                        draggable: false,
                        style: { width: "100%", height: "100%", objectFit: "cover", display: "block" }
                      }
                    ) : null
                  }
                ),
                /* @__PURE__ */ jsx("span", { children: page.index + 1 })
              ]
            }
          );
        })() })
      ]
    }
  );
}
function isInlineDataUrl(value) {
  return typeof value === "string" && value.startsWith("data:");
}
function createFileId() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `file_${Math.random().toString(36).slice(2)}${Math.random().toString(36).slice(2)}`;
}
const handledByUpload = /* @__PURE__ */ new Set();
const uploadsInFlight = /* @__PURE__ */ new Set();
function hasUploadsInFlight() {
  return uploadsInFlight.size > 0;
}
function frames$1(api) {
  return api.getSceneElements().filter((e) => e.type === "frame").slice().sort((a, b) => a.x - b.x);
}
const IMAGE_LOAD_TIMEOUT_MS = 2e4;
class ImageLoadError extends Error {
  constructor(code, message) {
    super(message);
    this.name = "ImageLoadError";
    this.code = code;
  }
}
function loadImageSize(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const stop = () => {
      clearTimeout(timer);
      img.onload = null;
      img.onerror = null;
    };
    const timer = setTimeout(() => {
      stop();
      img.src = "";
      reject(new ImageLoadError("timeout", "La imagen tardó demasiado en cargar"));
    }, IMAGE_LOAD_TIMEOUT_MS);
    img.onload = () => {
      stop();
      if (!img.naturalWidth || !img.naturalHeight) {
        reject(new ImageLoadError("no-size", "La imagen no tiene dimensiones utilizables"));
        return;
      }
      resolve({ width: img.naturalWidth, height: img.naturalHeight });
    };
    img.onerror = () => {
      stop();
      reject(new ImageLoadError("unreachable", "No se pudo cargar la imagen"));
    };
    img.src = src;
  });
}
function pageAtPoint(pages, at) {
  return pages.find(
    (f) => at.x >= f.x && at.x <= f.x + f.width && at.y >= f.y && at.y <= f.y + f.height
  ) ?? null;
}
function resolvePage(api, opts) {
  const pages = frames$1(api);
  return ((opts == null ? void 0 : opts.at) ? pageAtPoint(pages, opts.at) : null) || ((opts == null ? void 0 : opts.pageId) ? pages.find((f) => f.id === opts.pageId) : null) || pages[0] || null;
}
function resolveInsertPageId(api, opts) {
  var _a;
  return ((_a = resolvePage(api, opts)) == null ? void 0 : _a.id) ?? null;
}
const clamp = (value, min, max) => Math.min(Math.max(value, min), Math.max(min, max));
function cascadePoints(api, at, count) {
  if (count <= 1) return [at];
  const page = resolvePage(api, { at });
  const box = page ? { x: page.x, y: page.y, w: page.width, h: page.height } : { x: at.x - 400, y: at.y - 300, w: 800, h: 600 };
  const step = Math.min(box.w, box.h) * 0.04;
  const dx = at.x > box.x + box.w / 2 ? -step : step;
  const dy = at.y > box.y + box.h / 2 ? -step : step;
  return Array.from({ length: count }, (_, i) => ({ x: at.x + dx * i, y: at.y + dy * i }));
}
function imageAtScenePoint(api, at) {
  const elements = api.getSceneElements();
  for (let i = elements.length - 1; i >= 0; i -= 1) {
    const el = elements[i];
    if (el.type !== "image" || el.isDeleted || !el.fileId) continue;
    if (at.x >= el.x && at.x <= el.x + el.width && at.y >= el.y && at.y <= el.y + el.height) {
      return { id: el.id, x: el.x, y: el.y, width: el.width, height: el.height };
    }
  }
  return null;
}
function dataUrlToBlob(dataUrl) {
  var _a;
  const [header, payload] = dataUrl.split(",");
  const mime = ((_a = /data:([^;]+)/.exec(header)) == null ? void 0 : _a[1]) ?? "application/octet-stream";
  if (!/;base64/i.test(header)) {
    return new Blob([decodeURIComponent(payload ?? "")], { type: mime });
  }
  const binary = atob(payload ?? "");
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return new Blob([bytes], { type: mime });
}
function insertImageByReference(api, file, opts) {
  var _a, _b;
  const fileId = file.id ?? createFileId();
  (_a = opts == null ? void 0 : opts.onFileId) == null ? void 0 : _a.call(opts, fileId);
  const mimeType = ((_b = file.mimeType) == null ? void 0 : _b.startsWith("image/")) ? file.mimeType : "image/png";
  api.addFiles([
    { id: fileId, dataURL: file.url, mimeType, created: Date.now() }
  ]);
  const target = resolvePage(api, opts);
  const box = target ? { x: target.x, y: target.y, w: target.width, h: target.height } : { x: 0, y: 0, w: 800, h: 600 };
  const fit = Math.min(box.w * 0.9 / file.width, box.h * 0.9 / file.height, 1);
  const w = Math.max(1, file.width * fit);
  const h = Math.max(1, file.height * fit);
  const x = (opts == null ? void 0 : opts.at) ? clamp(opts.at.x - w / 2, box.x, box.x + box.w - w) : box.x + (box.w - w) / 2;
  const y = (opts == null ? void 0 : opts.at) ? clamp(opts.at.y - h / 2, box.y, box.y + box.h - h) : box.y + (box.h - h) / 2;
  const skeleton = [
    { type: "image", fileId, x, y, width: w, height: h, status: "saved" }
  ];
  const created = convertToExcalidrawElements(skeleton, { regenerateIds: false }).map(
    (el) => target ? { ...el, frameId: target.id } : el
  );
  const elementId = created[0].id;
  commitElements(
    api,
    [...api.getSceneElements(), ...created],
    "undoable",
    // Seleccionada al entrar: lo que se acaba de insertar es justo lo que se va
    // a mover o redimensionar, y sin selección hay que ir a cazarla con el ratón
    // (y en una página llena, encontrarla).
    { selectedElementIds: { [elementId]: true } }
  );
  return elementId;
}
async function insertImageFromUrl(api, url2, opts) {
  if (isInlineDataUrl(url2)) {
    throw new Error(
      "insertImageFromUrl recibió un data: URL. Los bytes van a MediaMonster; usa insertImageFromBlob."
    );
  }
  const { width, height } = await loadImageSize(url2);
  const mimeType = url2.endsWith(".webp") ? "image/webp" : url2.endsWith(".png") ? "image/png" : "image/jpeg";
  return insertImageByReference(api, { url: url2, mimeType, width, height }, opts);
}
async function insertImageFromBlob(api, blob, uploader, opts) {
  if (typeof uploader !== "function") {
    throw new Error("insertImageFromBlob requiere un MediaUploader: las imágenes van a MediaMonster.");
  }
  const url2 = await uploader(blob, (opts == null ? void 0 : opts.filename) ?? `canvas-${Date.now()}.png`);
  if (isInlineDataUrl(url2)) {
    throw new Error("El MediaUploader devolvió un data: URL en vez de una URL de MediaMonster.");
  }
  return insertImageFromUrl(api, url2, opts);
}
async function replaceImageFromUrl(api, elementId, url2) {
  if (isInlineDataUrl(url2)) {
    throw new Error(
      "replaceImageFromUrl recibió un data: URL. Los bytes van a MediaMonster; sube primero."
    );
  }
  const previo = api.getSceneElements().find((e) => e.id === elementId);
  if (!previo || previo.type !== "image") return false;
  const { width, height } = await loadImageSize(url2);
  const mimeType = url2.endsWith(".webp") ? "image/webp" : url2.endsWith(".png") ? "image/png" : "image/jpeg";
  const fileId = createFileId();
  api.addFiles([
    { id: fileId, dataURL: url2, mimeType, created: Date.now() }
  ]);
  const fit = Math.min(previo.width / width, previo.height / height);
  const w = Math.max(1, width * fit);
  const h = Math.max(1, height * fit);
  const x = previo.x + (previo.width - w) / 2;
  const y = previo.y + (previo.height - h) / 2;
  commitElements(
    api,
    api.getSceneElements().map(
      (el) => el.id === elementId ? patchElement(el, { fileId, x, y, width: w, height: h, crop: null }) : el
    ),
    "undoable",
    { selectedElementIds: { [elementId]: true } }
  );
  return true;
}
function blobToDataUrl$1(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("No se pudo leer el archivo"));
    reader.readAsDataURL(blob);
  });
}
async function insertImageWithPreview(api, blob, uploader, opts) {
  if (typeof uploader !== "function") {
    throw new Error("insertImageWithPreview requiere un MediaUploader: las imágenes van a MediaMonster.");
  }
  const filename = (opts == null ? void 0 : opts.filename) ?? `canvas-${Date.now()}.png`;
  const local2 = await blobToDataUrl$1(blob);
  const { width, height } = await loadImageSize(local2);
  let pendingFileId = null;
  const elementId = insertImageByReference(
    api,
    { url: local2, mimeType: blob.type || "image/png", width, height },
    {
      ...opts,
      // Anotado ANTES de que la subida empiece: el `addFiles` de ahí dentro ya
      // dispara el `onChange` de la escena, así que un guardado puede entrar
      // antes de la siguiente línea de esta función.
      onFileId: (id) => {
        pendingFileId = id;
        uploadsInFlight.add(id);
        handledByUpload.add(id);
      }
    }
  );
  let url2;
  try {
    url2 = await uploader(blob, filename);
    if (isInlineDataUrl(url2)) {
      throw new Error("El MediaUploader devolvió un data: URL en vez de una URL de MediaMonster.");
    }
  } catch (e) {
    commitElements(
      api,
      api.getSceneElements().filter((el) => el.id !== elementId),
      "never"
    );
    if (pendingFileId) {
      uploadsInFlight.delete(pendingFileId);
      handledByUpload.delete(pendingFileId);
    }
    throw e;
  }
  const fileId = createFileId();
  api.addFiles([
    { id: fileId, dataURL: url2, mimeType: blob.type || "image/png", created: Date.now() }
  ]);
  commitElements(
    api,
    api.getSceneElements().map(
      (el) => el.id === elementId ? patchElement(el, { fileId }) : el
    ),
    "never"
  );
  if (pendingFileId) uploadsInFlight.delete(pendingFileId);
  return elementId;
}
function findInlineImageIds(files) {
  return Object.values(files ?? {}).filter((f) => f && isInlineDataUrl(f.dataURL)).map((f) => f.id);
}
async function externalizeInlineImages(api, uploader) {
  var _a;
  const files = api.getFiles() ?? {};
  const all = Object.values(files).filter((f) => f && isInlineDataUrl(f.dataURL));
  const skipped = all.filter((f) => uploadsInFlight.has(f.id)).map((f) => f.id);
  const inline = all.filter((f) => !handledByUpload.has(f.id));
  if (inline.length === 0) return { externalized: 0, failed: [], skipped };
  const remap = /* @__PURE__ */ new Map();
  const failed = [];
  for (const file of inline) {
    try {
      const blob = dataUrlToBlob(file.dataURL);
      const ext = (((_a = file.mimeType) == null ? void 0 : _a.split("/")[1]) ?? "png").replace(/[^a-z0-9]/gi, "");
      const url2 = await uploader(blob, `canvas-${file.id}.${ext}`);
      if (isInlineDataUrl(url2)) throw new Error("el uploader devolvió un data: URL");
      const newId = createFileId();
      api.addFiles([
        { id: newId, dataURL: url2, mimeType: file.mimeType, created: Date.now() }
      ]);
      remap.set(file.id, newId);
    } catch {
      failed.push(file.id);
    }
  }
  if (remap.size > 0) {
    const next = api.getSceneElements().map((el) => {
      const current = el.fileId;
      const replacement = current ? remap.get(current) : void 0;
      return replacement ? patchElement(el, { fileId: replacement }) : el;
    });
    commitElements(api, next, "never");
  }
  return { externalized: remap.size, failed, skipped };
}
function buildPersistableFiles(elements, files) {
  const source = files ?? {};
  const referenced = /* @__PURE__ */ new Set();
  for (const el of elements) {
    if (el.isDeleted) continue;
    const fileId = el.fileId;
    if (typeof fileId === "string" && fileId) referenced.add(fileId);
  }
  const out = {};
  const inline = [];
  for (const id of referenced) {
    const file = source[id];
    if (!file) continue;
    out[id] = file;
    if (isInlineDataUrl(file.dataURL)) inline.push(id);
  }
  return { files: out, inline };
}
const VIDEO_MARKER = "video";
function readMeta(el) {
  const data = el.customData;
  if (!data || typeof data !== "object") return null;
  const meta = data;
  if (meta.c2 !== VIDEO_MARKER || typeof meta.src !== "string" || !meta.src) return null;
  return meta;
}
function isVideoElement(el) {
  return readMeta(el) !== null;
}
function getVideoMeta(api, elementId) {
  const el = api.getSceneElements().find((e) => e.id === elementId);
  return el ? readMeta(el) : null;
}
function getSelectedVideo(api) {
  if (!api) return null;
  const seleccion = Object.keys(
    api.getAppState().selectedElementIds ?? {}
  );
  if (seleccion.length !== 1) return null;
  const el = api.getSceneElements().find((e) => e.id === seleccion[0]);
  if (!el) return null;
  const meta = readMeta(el);
  return meta ? { id: el.id, meta } : null;
}
async function insertVideo(api, posterUrl, videoSrc, opts = {}) {
  const id = await insertImageFromUrl(api, posterUrl, opts);
  const meta = {
    c2: VIDEO_MARKER,
    src: videoSrc,
    mediaFileId: opts.mediaFileId ?? null,
    posterTime: opts.posterTime ?? 0,
    durationSec: opts.durationSec ?? null,
    name: opts.name ?? null
  };
  const elements = api.getSceneElements();
  commitElements(
    api,
    elements.map(
      (e) => e.id === id ? { ...e, customData: meta, version: e.version + 1 } : e
    )
  );
  return id;
}
function setVideoPoster(api, elementId, poster) {
  const elements = api.getSceneElements();
  const el = elements.find((e) => e.id === elementId);
  const meta = el ? readMeta(el) : null;
  if (!el || !meta) return false;
  const ms = Math.round(Number(poster.timeSec) * 1e3);
  const stamp = Number.isFinite(ms) ? String(ms) : `t${Date.now()}`;
  const fileId = `c2v_${elementId}_${stamp}`;
  api.addFiles([
    {
      id: fileId,
      mimeType: poster.mimeType ?? "image/webp",
      dataURL: poster.url,
      created: 0,
      lastRetrieved: 0
    }
  ]);
  commitElements(
    api,
    elements.map(
      (e) => e.id === elementId ? {
        ...e,
        fileId,
        status: "saved",
        customData: { ...meta, posterTime: poster.timeSec },
        version: e.version + 1
        // Vía `unknown`: `fileId` solo existe en el elemento imagen y el
        // tipo unión de Excalidraw no lo admite en un literal, aunque en
        // ejecución el elemento SEA una imagen (lo garantiza `readMeta`).
      } : e
    )
  );
  return true;
}
function formatTime(sec) {
  if (!Number.isFinite(sec) || sec < 0) return "0:00";
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}
function VideoFramePicker({
  api,
  theme,
  viewMode,
  labels,
  resolveVideoSrc,
  releaseVideoSrc,
  onPickFrame
}) {
  const L = mergeLabels(labels);
  const c = palette[theme ?? "light"];
  const videoRef = useRef(null);
  const [selected, setSelected] = useState(null);
  const [abierto, setAbierto] = useState(false);
  const [duracion, setDuracion] = useState(0);
  const [tiempo, setTiempo] = useState(0);
  const [guardando, setGuardando] = useState(false);
  const [fallo, setFallo] = useState(false);
  const [src, setSrc] = useState(null);
  const [cargando, setCargando] = useState(false);
  useEffect(() => {
    if (!api) return;
    const refresh = () => setSelected(getSelectedVideo(api));
    refresh();
    return api.onChange(refresh);
  }, [api]);
  useEffect(() => {
    setAbierto(false);
    setFallo(false);
    setTiempo((selected == null ? void 0 : selected.meta.posterTime) ?? 0);
  }, [selected == null ? void 0 : selected.id]);
  const videoSrcOrigen = (selected == null ? void 0 : selected.meta.src) ?? null;
  useEffect(() => {
    if (!abierto || !videoSrcOrigen || !resolveVideoSrc) return;
    const ctrl = new AbortController();
    let resuelto = null;
    let vivo = true;
    setCargando(true);
    setFallo(false);
    resolveVideoSrc(videoSrcOrigen, ctrl.signal).then((url2) => {
      resuelto = url2;
      if (vivo) setSrc(url2);
      else releaseVideoSrc == null ? void 0 : releaseVideoSrc(url2);
    }).catch(() => {
      if (vivo) setFallo(true);
    }).finally(() => {
      if (vivo) setCargando(false);
    });
    return () => {
      vivo = false;
      ctrl.abort();
      setSrc(null);
      if (resuelto) releaseVideoSrc == null ? void 0 : releaseVideoSrc(resuelto);
    };
  }, [abierto, videoSrcOrigen, resolveVideoSrc, releaseVideoSrc]);
  if (!api || viewMode || !selected) return null;
  const puedeElegir = Boolean(onPickFrame && resolveVideoSrc);
  const confirmar = async () => {
    const video = videoRef.current;
    if (!video || !onPickFrame) return;
    setGuardando(true);
    setFallo(false);
    try {
      const poster = await onPickFrame(video, video.currentTime);
      if (!poster) {
        setFallo(true);
        return;
      }
      setVideoPoster(api, selected.id, {
        url: poster.url,
        timeSec: video.currentTime,
        mimeType: poster.mimeType
      });
      setAbierto(false);
    } finally {
      setGuardando(false);
    }
  };
  return /* @__PURE__ */ jsx(
    "div",
    {
      "data-testid": "canvas2-video-frame",
      className: "canvas2-video-frame",
      style: {
        position: "absolute",
        zIndex: 7,
        width: abierto ? 280 : void 0,
        padding: abierto ? 10 : "6px 10px",
        borderRadius: 10,
        background: c.bg,
        color: c.fg,
        border: `1px solid ${c.border}`,
        boxShadow: "0 4px 16px rgba(0,0,0,0.18)",
        fontFamily: PANEL_FONT,
        fontSize: 12
      },
      children: !abierto ? /* @__PURE__ */ jsx(
        "button",
        {
          type: "button",
          onClick: () => setAbierto(true),
          disabled: !puedeElegir,
          title: puedeElegir ? L.video.pickFrame : L.video.unavailable,
          style: {
            all: "unset",
            cursor: puedeElegir ? "pointer" : "not-allowed",
            opacity: puedeElegir ? 1 : 0.5,
            fontWeight: 600
          },
          children: L.video.pickFrame
        }
      ) : /* @__PURE__ */ jsxs("div", { style: { display: "flex", flexDirection: "column", gap: 8 }, children: [
        cargando && /* @__PURE__ */ jsx("span", { style: { color: c.sub }, children: L.video.loading }),
        src && /* @__PURE__ */ jsx(
          "video",
          {
            ref: videoRef,
            src,
            crossOrigin: "anonymous",
            muted: true,
            playsInline: true,
            preload: "auto",
            onLoadedMetadata: (e) => {
              const v = e.currentTarget;
              setDuracion(Number.isFinite(v.duration) ? v.duration : 0);
              const inicio = selected.meta.posterTime ?? 0;
              if (inicio > 0) v.currentTime = inicio;
            },
            onTimeUpdate: (e) => setTiempo(e.currentTarget.currentTime),
            onError: () => setFallo(true),
            style: { width: "100%", borderRadius: 0, background: "#000", display: "block" }
          }
        ),
        src && /* @__PURE__ */ jsxs(Fragment$1, { children: [
          /* @__PURE__ */ jsx(
            "input",
            {
              type: "range",
              min: 0,
              max: Math.max(0.1, duracion),
              step: 0.05,
              value: Math.min(tiempo, duracion || tiempo),
              onChange: (e) => {
                const v = Number(e.target.value);
                setTiempo(v);
                if (videoRef.current) videoRef.current.currentTime = v;
              },
              style: { width: "100%" }
            }
          ),
          /* @__PURE__ */ jsxs("div", { style: { display: "flex", alignItems: "center", gap: 8 }, children: [
            /* @__PURE__ */ jsxs("span", { style: { color: c.sub, fontVariantNumeric: "tabular-nums" }, children: [
              formatTime(tiempo),
              " / ",
              formatTime(duracion)
            ] }),
            /* @__PURE__ */ jsx(
              "button",
              {
                type: "button",
                onClick: () => void confirmar(),
                disabled: guardando,
                style: {
                  all: "unset",
                  marginLeft: "auto",
                  cursor: guardando ? "progress" : "pointer",
                  padding: "4px 9px",
                  borderRadius: 6,
                  background: c.active,
                  color: c.activeFg,
                  fontWeight: 600
                },
                children: guardando ? L.video.saving : L.video.useFrame
              }
            ),
            /* @__PURE__ */ jsx(
              "button",
              {
                type: "button",
                onClick: () => setAbierto(false),
                style: { all: "unset", cursor: "pointer", color: c.sub },
                children: L.video.cancel
              }
            )
          ] })
        ] }),
        fallo && /* @__PURE__ */ jsx("span", { style: { color: c.danger }, children: L.video.failed })
      ] })
    }
  );
}
function boxOf$1(el) {
  const [x, y, right, bottom] = elementsBounds([el]);
  return { x, y, width: right - x, height: bottom - y };
}
function unionBox(boxes) {
  const x = Math.min(...boxes.map((b) => b.x));
  const y = Math.min(...boxes.map((b) => b.y));
  const right = Math.max(...boxes.map((b) => b.x + b.width));
  const bottom = Math.max(...boxes.map((b) => b.y + b.height));
  return { x, y, width: right - x, height: bottom - y };
}
function overlaps(a, b) {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
}
function gapBetween(a, b) {
  const x = Math.max(0, a.x - b.x - b.width, b.x - a.x - a.width);
  const y = Math.max(0, a.y - b.y - b.height, b.y - a.y - a.height);
  return Math.hypot(x, y);
}
function looseElements(elements) {
  return elements.filter((e) => e.type !== "frame" && !e.frameId);
}
const SATELLITE_REACH = 0.25;
const SATELLITE_MAX_AREA = 0.15;
function absorbSatellites(groups, boxes) {
  if (groups.size < 2) return;
  const entries = [...groups.entries()].map(([root, indices]) => ({
    root,
    indices,
    box: unionBox(indices.map((i) => boxes[i]))
  }));
  const areas = entries.map((e) => e.box.width * e.box.height);
  const maxArea = Math.max(...areas);
  if (maxArea <= 0) return;
  const anfitriones = entries.filter((_, i) => areas[i] >= maxArea * SATELLITE_MAX_AREA);
  const satelites = entries.filter((_, i) => areas[i] < maxArea * SATELLITE_MAX_AREA);
  if (anfitriones.length === 0 || satelites.length === 0) return;
  const centro = (b) => ({ x: b.x + b.width / 2, y: b.y + b.height / 2 });
  for (const satelite of satelites) {
    const c = centro(satelite.box);
    let elegido = null;
    let mejor = Infinity;
    for (const anfitrion of anfitriones) {
      const { box } = anfitrion;
      const margenX = box.width * SATELLITE_REACH;
      const margenY = box.height * SATELLITE_REACH;
      const alcanza = c.x >= box.x - margenX && c.x <= box.x + box.width + margenX && c.y >= box.y - margenY && c.y <= box.y + box.height + margenY;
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
const isStroke = (e) => e.type === "arrow" || e.type === "line" || e.type === "freedraw";
const SLIDE_PIECES = 3;
function joinDrawings(groups, boxes, loose, find) {
  const boxOfGroup = (root) => unionBox(groups.get(root).map((i) => boxes[i]));
  const slides = new Set([...groups].filter(
    ([, indices]) => indices.filter((i) => !isStroke(loose[i]) && !loose[i].containerId).length >= SLIDE_PIECES
  ).map(([root]) => root));
  const joined = /* @__PURE__ */ new Map();
  const home = (root) => joined.has(root) ? home(joined.get(root)) : root;
  const join = (from, to) => {
    groups.get(to).push(...groups.get(from));
    groups.delete(from);
    joined.set(from, to);
    if (slides.has(from)) slides.add(to);
  };
  const indexById = new Map(loose.map((e, i) => [e.id, i]));
  const diagrams = /* @__PURE__ */ new Set();
  loose.forEach((el, i) => {
    const { startBinding, endBinding } = el;
    for (const end of [startBinding, endBinding]) {
      const j = end ? indexById.get(end.elementId) : void 0;
      if (j === void 0) continue;
      const [a, b] = [home(find(i)), home(find(j))];
      if (a === b || slides.has(a) && slides.has(b)) continue;
      join(a, b);
      if (diagrams.delete(a) || !isStroke(loose[a])) diagrams.add(b);
    }
  });
  for (const root of [...groups.keys()]) {
    if (!groups.has(root) || !groups.get(root).every((i) => isStroke(loose[i]))) continue;
    const box = boxOfGroup(root);
    const others = [...groups.keys()].filter((r) => r !== root);
    if (others.length) join(root, others.reduce((x, y) => gapBetween(box, boxOfGroup(y)) < gapBetween(box, boxOfGroup(x)) ? y : x));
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
function clusterLooseElements(loose) {
  if (loose.length === 0) return [];
  const parent = loose.map((_, i) => i);
  const find = (i) => {
    let root = i;
    while (parent[root] !== root) root = parent[root];
    let cur = i;
    while (parent[cur] !== root) {
      const next = parent[cur];
      parent[cur] = root;
      cur = next;
    }
    return root;
  };
  const union = (a, b) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent[rb] = ra;
  };
  const indexById = new Map(loose.map((e, i) => [e.id, i]));
  const byGroup = /* @__PURE__ */ new Map();
  loose.forEach((el, i) => {
    const container = el.containerId;
    if (container) {
      const j = indexById.get(container);
      if (j !== void 0) union(i, j);
    }
    for (const gid of el.groupIds ?? []) {
      const bucket = byGroup.get(gid);
      if (bucket) bucket.push(i);
      else byGroup.set(gid, [i]);
    }
  });
  for (const bucket of byGroup.values()) {
    for (let k = 1; k < bucket.length; k += 1) union(bucket[0], bucket[k]);
  }
  const boxes = loose.map(boxOf$1);
  for (let i = 0; i < loose.length; i += 1) {
    for (let j = i + 1; j < loose.length; j += 1) {
      if (find(i) !== find(j) && overlaps(boxes[i], boxes[j])) union(i, j);
    }
  }
  const groups = /* @__PURE__ */ new Map();
  loose.forEach((_, i) => {
    const root = find(i);
    const bucket = groups.get(root);
    if (bucket) bucket.push(i);
    else groups.set(root, [i]);
  });
  joinDrawings(groups, boxes, loose, find);
  absorbSatellites(groups, boxes);
  const clusters = [...groups.values()].map((indices) => ({
    elements: indices.map((i) => loose[i]),
    box: unionBox(indices.map((i) => boxes[i]))
  }));
  clusters.sort((a, b) => a.box.y - b.box.y);
  const rows = [];
  for (const cluster of clusters) {
    const row = rows[rows.length - 1];
    if (row && cluster.box.y < row.bottom) {
      row.items.push(cluster);
      row.bottom = Math.max(row.bottom, cluster.box.y + cluster.box.height);
    } else {
      rows.push({ bottom: cluster.box.y + cluster.box.height, items: [cluster] });
    }
  }
  return rows.flatMap(
    (row) => row.items.sort((a, b) => a.box.x - b.box.x).map((c) => c.elements)
  );
}
const PAPER_COLOR = "#ffffff";
function paginateSceneInArray(elements, opts = {}) {
  var _a;
  const existingFrames = elements.filter((e) => e.type === "frame").slice().sort((a, b) => a.x - b.x);
  const loose = looseElements(elements);
  const clusters = clusterLooseElements(loose);
  if (clusters.length === 0) {
    const order2 = existingFrames.map((f) => f.id);
    let next2 = packPagesInArray(elements, order2);
    next2 = renumberPagesInArray(next2, order2);
    return { elements: next2, created: 0, total: existingFrames.length, first: null };
  }
  const boxes = clusters.map((c) => unionBox(c.map(boxOf$1)));
  const pageSize = opts.pageSize ?? {
    width: Math.round(Math.max(...boxes.map((b) => b.width))),
    height: Math.round(Math.max(...boxes.map((b) => b.height)))
  };
  const y = ((_a = existingFrames[0]) == null ? void 0 : _a.y) ?? 0;
  let cursor = existingFrames.length ? Math.max(...existingFrames.map((f) => f.x + f.width)) + PAGE_GAP : 0;
  const looseIds = new Set(loose.map((e) => e.id));
  const out = elements.filter((e) => !looseIds.has(e.id));
  const newFrameIds = [];
  const { defaultName } = resolvePageNames(opts.names);
  const [only] = existingFrames;
  const inOnly = existingFrames.length === 1 ? elements.filter((e) => e.frameId === only.id) : [];
  const blank = inOnly.length > 0 && inOnly.every((e) => {
    var _a2;
    return ((_a2 = e.customData) == null ? void 0 : _a2.c2) === "pageBackground";
  }) && only.width === pageSize.width && only.height === pageSize.height ? only : null;
  clusters.forEach((cluster, index) => {
    const box = boxes[index];
    const encaje = Math.min(pageSize.width / Math.max(1, box.width), pageSize.height / Math.max(1, box.height));
    const k = opts.scaleUp ? encaje : Math.min(1, encaje);
    const placedIn = (page) => cluster.map((el) => patchElement(el, {
      ...k !== 1 ? scaled(el, k) : {},
      frameId: page.id,
      x: page.x + (pageSize.width - box.width * k) / 2 + (el.x - box.x) * k,
      y: page.y + (pageSize.height - box.height * k) / 2 + (el.y - box.y) * k
    }));
    if (index === 0 && blank) {
      out.push(...placedIn(blank));
      return;
    }
    const x = cursor;
    cursor += pageSize.width + PAGE_GAP;
    const skeleton = [
      {
        type: "frame",
        name: defaultName(existingFrames.length + newFrameIds.length + 1),
        x,
        y,
        width: pageSize.width,
        height: pageSize.height,
        children: []
      }
    ];
    const [creado] = convertToExcalidrawElements(skeleton, {
      regenerateIds: true
    });
    const frame = { ...creado, x, y, width: pageSize.width, height: pageSize.height };
    newFrameIds.push(frame.id);
    out.push(
      frame,
      ...buildPageBackground(frame.id, { x, y, ...pageSize }, opts.paperColor ?? PAPER_COLOR),
      ...placedIn(frame)
    );
  });
  const order = [...existingFrames.map((f) => f.id), ...newFrameIds];
  let next = packPagesInArray(out, order);
  next = renumberPagesInArray(next, order);
  return { elements: next, created: newFrameIds.length, total: order.length, first: (blank == null ? void 0 : blank.id) ?? newFrameIds[0] };
}
function convertToPages(api, opts = {}) {
  const elements = api.getSceneElements();
  const { elements: next, ...result } = paginateSceneInArray(elements, opts);
  if (next !== elements) commitElements(api, next, opts.capture ?? "undoable");
  return result;
}
function adoptLooseIntoPage(api, pageId, opts = {}) {
  const elements = api.getSceneElements();
  if (!elements.some((e) => e.id === pageId && e.type === "frame")) return 0;
  const filtro = opts.only ? new Set(opts.only) : null;
  const objetivo = new Set(
    looseElements(elements).filter((e) => !filtro || filtro.has(e.id)).map((e) => e.id)
  );
  if (!objetivo.size) return 0;
  for (const e of elements) {
    const contenedor = e.containerId;
    if (contenedor && objetivo.has(contenedor)) objetivo.add(e.id);
  }
  let movidos = 0;
  const siguiente = elements.map((e) => {
    if (!objetivo.has(e.id) || e.type === "frame") return e;
    movidos += 1;
    return { ...e, frameId: pageId, version: e.version + 1 };
  });
  if (!movidos) return 0;
  commitElements(api, siguiente, opts.capture ?? "undoable");
  return movidos;
}
function recortesALaImagen(elements, tamanos) {
  return elements.map((e) => {
    const crop = e.crop;
    if (e.type !== "image" || !crop || typeof e.fileId !== "string") return e;
    const tamano = tamanos.get(e.fileId);
    if (!tamano || tamano.width <= 0 || tamano.height <= 0) return e;
    if (!(crop.naturalWidth > 0) || !(crop.naturalHeight > 0)) return e;
    if (tamano.width === crop.naturalWidth && tamano.height === crop.naturalHeight) return e;
    const sx = tamano.width / crop.naturalWidth;
    const sy = tamano.height / crop.naturalHeight;
    return {
      ...e,
      crop: {
        ...crop,
        x: crop.x * sx,
        y: crop.y * sy,
        width: crop.width * sx,
        height: crop.height * sy,
        naturalWidth: tamano.width,
        naturalHeight: tamano.height
      }
    };
  });
}
function medir(src) {
  return new Promise((listo) => {
    if (typeof Image === "undefined") return listo(null);
    const img = new Image();
    img.onload = () => listo(img.naturalWidth > 0 ? { width: img.naturalWidth, height: img.naturalHeight } : null);
    img.onerror = () => listo(null);
    img.src = src;
  });
}
async function elementosParaExportar(elements, files, medirImagen = medir) {
  const ids = /* @__PURE__ */ new Set();
  for (const e of elements) {
    if (e.type === "image" && e.crop && typeof e.fileId === "string") ids.add(e.fileId);
  }
  if (ids.size === 0) return [...elements];
  const tamanos = /* @__PURE__ */ new Map();
  await Promise.all(
    [...ids].map(async (id) => {
      var _a;
      const src = (_a = files[id]) == null ? void 0 : _a.dataURL;
      if (typeof src !== "string" || !src) return;
      const tamano = await medirImagen(src).catch(() => null);
      if (tamano) tamanos.set(id, tamano);
    })
  );
  return recortesALaImagen(elements, tamanos);
}
const registradas = /* @__PURE__ */ new Map();
function registerCustomFont(name) {
  var _a;
  const alias = fontFamilyAlias(name);
  if (!alias) return null;
  const yaEsta = registradas.get(alias);
  if (yaEsta !== void 0) return { alias, id: yaEsta };
  const id = customFontFamilyId(alias);
  const tabla = FONT_FAMILY;
  const clave = fontFamilyCss(alias);
  const ocupante = (_a = Object.entries(tabla).find(([, valor]) => valor === id)) == null ? void 0 : _a[0];
  if (ocupante !== void 0 && ocupante !== clave) {
    console.error(
      `[canvas2] la tipografía "${alias}" colisiona con "${ocupante}" (id ${id}); se usará la fuente por defecto. Renombra la familia en el brand kit.`
    );
    return null;
  }
  tabla[clave] = id;
  registradas.set(alias, id);
  return { alias, id };
}
function registerCustomFonts(faces) {
  const ids = /* @__PURE__ */ new Map();
  const salida = [];
  for (const face of faces) {
    const reg = registerCustomFont(face.family);
    if (!reg) continue;
    ids.set(reg.alias, reg.id);
    salida.push({ ...face, family: reg.alias });
  }
  return { faces: salida, ids };
}
function fontFamilyId(name) {
  const alias = fontFamilyAlias(name);
  const tabla = FONT_FAMILY;
  return tabla[fontFamilyCss(alias)] ?? tabla[name] ?? null;
}
function fontFamilyName(id) {
  var _a;
  const tabla = FONT_FAMILY;
  const clave = (_a = Object.entries(tabla).find(([, valor]) => valor === id)) == null ? void 0 : _a[0];
  return clave == null ? void 0 : clave.replace(/^"(.*)"$/, "$1").replace(/\\(.)/g, "$1");
}
const OFFICE_IMAGES = /* @__PURE__ */ new Set(["image/png", "image/jpeg", "image/jpg", "image/gif", "image/bmp"]);
function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}
async function rasterToPng(dataURL) {
  var _a;
  const img = new Image();
  img.decoding = "async";
  img.src = dataURL;
  try {
    await img.decode();
  } catch {
    return null;
  }
  const w = img.naturalWidth || 1, h = img.naturalHeight || 1;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  (_a = canvas.getContext("2d")) == null ? void 0 : _a.drawImage(img, 0, 0, w, h);
  return canvas.toDataURL("image/png");
}
async function officeFiles(source) {
  const out = {};
  await Promise.all(Object.entries(source).map(async ([id, file]) => {
    var _a, _b, _c;
    let dataURL = file.dataURL;
    try {
      if (dataURL && !dataURL.startsWith("data:")) dataURL = await blobToDataUrl(await (await fetch(dataURL)).blob());
      const mime = (_b = (_a = /^data:([^;,]+)/.exec(dataURL ?? "")) == null ? void 0 : _a[1]) == null ? void 0 : _b.toLowerCase();
      if (dataURL && mime && !OFFICE_IMAGES.has(mime)) dataURL = await rasterToPng(dataURL) ?? void 0;
    } catch (err) {
      console.warn("[canvas2] PowerPoint: imagen sin traer", id, err);
      dataURL = void 0;
    }
    out[id] = { ...file, dataURL, mimeType: dataURL ? (_c = /^data:([^;,]+)/.exec(dataURL)) == null ? void 0 : _c[1] : file.mimeType };
  }));
  return out;
}
function safeFilename(name, fallback) {
  return (name || fallback).replace(/[\\/:*?"<>|]+/g, "-").trim() || fallback;
}
function exportBaseName(page, pageCount, ctx) {
  var _a, _b;
  const title = (_a = ctx.title) == null ? void 0 : _a.trim();
  const pageName = (_b = page == null ? void 0 : page.name) == null ? void 0 : _b.trim();
  if (!title) return safeFilename(pageName, ctx.fallbackName);
  if (!pageName || pageCount < 2 && isDefaultPageName(pageName)) return safeFilename(title, ctx.fallbackName);
  return safeFilename(`${title} - ${pageName}`, ctx.fallbackName);
}
async function runCanvasExport(api, kind, ctx) {
  var _a, _b, _c, _d, _e;
  const saved = [];
  let saveFile = ctx.saveFile ?? downloadBlob;
  const save = async (blob, name) => {
    const done = await saveFile(blob, name) !== false;
    if (done) saved.push(name);
    return done;
  };
  const pages = listPages(api, ctx.pageNames);
  const activePage = pages.find((p) => p.id === ctx.activePageId) ?? null;
  const base = exportBaseName(activePage, pages.length, ctx);
  if (kind === "png-all" && pages.length > 1 && ctx.saveFolder) {
    const inFolder = await ctx.saveFolder(safeFilename((_a = ctx.title) == null ? void 0 : _a.trim(), ctx.fallbackName));
    if (inFolder === null) return saved;
    if (inFolder) saveFile = inFolder;
  }
  const office = kind === "pptx" || kind === "potx";
  const files = ctx.hydrateFiles ? await ctx.hydrateFiles(kind === "svg" || office ? { output: "dataurl" } : void 0) : void 0;
  const elements = files ? await elementosParaExportar(api.getSceneElements(), files) : void 0;
  const pageId = ctx.activePageId ?? void 0;
  if (kind === "png") {
    await save(await exportScenePng(api, { pageId, files, elements }), `${base}.png`);
  } else if (kind === "png-all") {
    for (const page of pages) {
      const done = await save(
        await exportScenePng(api, { pageId: page.id, files, elements }),
        `${exportBaseName(page, pages.length, ctx)}.png`
      );
      if (!done) break;
    }
  } else if (kind === "svg") {
    const svg = await exportSceneSvg(api, {
      pageId,
      files,
      elements,
      fontFaces: ctx.fontFaces,
      // Google sirve las fuentes con CORS abierto, así que un `fetch` normal
      // basta. Si falla, la fuente se queda por URL y el SVG se sigue viendo
      // bien donde haya red.
      fontFetcher: (url2) => fetch(url2).then((r) => r.blob())
    });
    const blob = new Blob([new XMLSerializer().serializeToString(svg)], { type: "image/svg+xml" });
    await save(blob, `${base}.svg`);
  } else if (office) {
    const sceneFiles = await officeFiles(files ?? api.getFiles());
    const doc = sceneToDocument(elements ?? api.getSceneElements(), sceneFiles, { fontName: fontFamilyName });
    const title = ((_b = ctx.title) == null ? void 0 : _b.trim()) || ((_c = pages[0]) == null ? void 0 : _c.name) || ctx.fallbackName;
    const out = documentToPptx(doc, { template: kind === "potx", title, lang: ctx.lang });
    if (out.warnings.length) console.info("[canvas2] PowerPoint: avisos", out.warnings);
    await save(new Blob([out.bytes.slice()], { type: out.mimeType }), `${safeFilename(title, ctx.fallbackName)}.${out.extension}`);
  } else {
    await save(
      await exportScenePdf(api, { files, elements }),
      `${safeFilename(((_d = ctx.title) == null ? void 0 : _d.trim()) || ((_e = pages[0]) == null ? void 0 : _e.name), ctx.fallbackName)}.pdf`
    );
  }
  return saved;
}
const CANVAS_WORKSPACES = ["excalidraw", "design", "advanced", "slides"];
const DRAWINGS = {
  excalidraw: /* @__PURE__ */ jsxs(Fragment$1, { children: [
    /* @__PURE__ */ jsx("rect", { x: "4.5", y: "5", width: "3.6", height: "18", rx: "1.8" }),
    /* @__PURE__ */ jsx("rect", { x: "32", y: "5", width: "3.6", height: "9", rx: "1.8", opacity: ".45" }),
    /* @__PURE__ */ jsx("rect", { x: "15.5", y: "7.5", width: "10", height: "13", rx: "1", "data-page": "" })
  ] }),
  design: /* @__PURE__ */ jsxs(Fragment$1, { children: [
    /* @__PURE__ */ jsx("rect", { x: "4.5", y: "5", width: "10", height: "18", rx: "2" }),
    /* @__PURE__ */ jsx("rect", { x: "20", y: "4.6", width: "13", height: "2.6", rx: "1.3", opacity: ".45" }),
    /* @__PURE__ */ jsx("rect", { x: "21.5", y: "10", width: "10", height: "13", rx: "1", "data-page": "" })
  ] }),
  advanced: /* @__PURE__ */ jsxs(Fragment$1, { children: [
    /* @__PURE__ */ jsx("rect", { x: "25.5", y: "5", width: "10", height: "8.4", rx: "2" }),
    /* @__PURE__ */ jsx("rect", { x: "25.5", y: "14.6", width: "10", height: "8.4", rx: "2" }),
    /* @__PURE__ */ jsx("rect", { x: "4.5", y: "5", width: "3", height: "12", rx: "1.2", opacity: ".45" }),
    /* @__PURE__ */ jsx("rect", { x: "11.5", y: "7.5", width: "10", height: "13", rx: "1", "data-page": "" })
  ] }),
  slides: /* @__PURE__ */ jsxs(Fragment$1, { children: [
    /* @__PURE__ */ jsx("rect", { x: "4.5", y: "4.6", width: "31", height: "2.8", rx: "1.4", opacity: ".45" }),
    /* @__PURE__ */ jsx("rect", { x: "4.5", y: "10", width: "7", height: "5.4", rx: "1.2" }),
    /* @__PURE__ */ jsx("rect", { x: "4.5", y: "17", width: "7", height: "5.4", rx: "1.2", opacity: ".45" }),
    /* @__PURE__ */ jsx("rect", { x: "16", y: "10", width: "17", height: "12.4", rx: "1", "data-page": "" })
  ] })
};
function WorkspaceThumb({ workspace }) {
  return /* @__PURE__ */ jsxs("svg", { className: "canvas2-menu-thumb", viewBox: "0 0 40 28", width: "40", height: "28", fill: "currentColor", "aria-hidden": "true", children: [
    /* @__PURE__ */ jsx("rect", { x: "1", y: "1", width: "38", height: "26", rx: "5", "data-page": "" }),
    DRAWINGS[workspace]
  ] });
}
function CanvasMenu({
  pages: pageMode = true,
  workspace = "excalidraw",
  onWorkspaceChange,
  api,
  activePageId,
  viewMode = false,
  hydrateFiles,
  fontFaces,
  onSaveComponent,
  onImportSlides,
  slidesTight = false,
  themeChoice,
  title,
  onExporting,
  onExported,
  onExportError,
  saveFile,
  saveFolder,
  labels: labelsProp,
  lang
}) {
  const L = mergeLabels(labelsProp);
  const themeItems = themeChoice ? /* @__PURE__ */ jsx(MainMenu.ItemCustom, { className: "canvas2-menu-theme", children: /* @__PURE__ */ jsxs("label", { children: [
    /* @__PURE__ */ jsx("span", { children: L.workspace.theme }),
    /* @__PURE__ */ jsxs("select", { value: themeChoice.value, onChange: (e) => themeChoice.onChange(e.target.value), children: [
      /* @__PURE__ */ jsx("option", { value: "app", children: L.workspace.themeApp }),
      /* @__PURE__ */ jsx("option", { value: "light", children: L.workspace.themeLight }),
      /* @__PURE__ */ jsx("option", { value: "dark", children: L.workspace.themeDark })
    ] })
  ] }) }) : null;
  const hints = {
    excalidraw: L.workspace.excalidrawHint,
    design: L.workspace.designHint,
    advanced: L.workspace.advancedHint,
    slides: slidesTight ? L.workspace.slidesTight : L.workspace.slidesHint
  };
  const workspaceItems = onWorkspaceChange ? /* @__PURE__ */ jsx(MainMenu.Group, { title: L.workspace.label, className: "canvas2-menu-group", children: CANVAS_WORKSPACES.map((value) => /* @__PURE__ */ jsxs(
    MainMenu.Item,
    {
      className: "canvas2-menu-workspace",
      role: "menuitemradio",
      "aria-checked": workspace === value,
      "aria-label": L.workspace[value],
      "aria-description": hints[value],
      selected: workspace === value,
      onSelect: () => onWorkspaceChange(value),
      children: [
        /* @__PURE__ */ jsx(WorkspaceThumb, { workspace: value }),
        /* @__PURE__ */ jsxs("span", { className: "canvas2-menu-workspace-text", children: [
          /* @__PURE__ */ jsx("b", { children: L.workspace[value] }),
          /* @__PURE__ */ jsx("small", { children: hints[value] })
        ] }),
        /* @__PURE__ */ jsx("i", { className: "canvas2-menu-dot", "aria-hidden": "true" })
      ]
    },
    value
  )) }) : null;
  const pageNames = useRef(L.pages);
  pageNames.current = L.pages;
  const [pages, setPages] = useState(() => api ? listPages(api, L.pages) : []);
  const [loose, setLoose] = useState(0);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState(false);
  const activePage = pages.find((p) => p.id === activePageId) ?? null;
  useEffect(() => {
    if (!api) return;
    const refresh = () => {
      setPages(listPages(api, pageNames.current));
      setLoose(looseElements(api.getSceneElements()).length);
    };
    refresh();
    return api.onChange(refresh);
  }, [api]);
  const runExport = async (kind) => {
    if (!api || exporting) return;
    setExporting(true);
    setExportError(false);
    onExporting == null ? void 0 : onExporting(true);
    try {
      const files = await runCanvasExport(api, kind, {
        activePageId,
        hydrateFiles,
        fontFaces,
        fallbackName: L.menu.exportName,
        pageNames: pageNames.current,
        title,
        lang,
        saveFile: saveFile ?? void 0,
        saveFolder
      });
      if (files.length) onExported == null ? void 0 : onExported(files);
    } catch (err) {
      console.error("[canvas2] export failed", err);
      onExportError == null ? void 0 : onExportError(err);
      setExportError(true);
      setTimeout(() => setExportError(false), 4e3);
    } finally {
      onExporting == null ? void 0 : onExporting(false);
      setExporting(false);
    }
  };
  if (!api || !pageMode) {
    return /* @__PURE__ */ jsxs(MainMenu, { children: [
      workspaceItems,
      !pageMode && /* @__PURE__ */ jsxs(Fragment$1, { children: [
        !viewMode && /* @__PURE__ */ jsx(MainMenu.DefaultItems.LoadScene, {}),
        saveFile !== null && /* @__PURE__ */ jsxs(Fragment$1, { children: [
          /* @__PURE__ */ jsx(MainMenu.DefaultItems.SaveToActiveFile, {}),
          /* @__PURE__ */ jsx(MainMenu.DefaultItems.Export, {}),
          /* @__PURE__ */ jsx(MainMenu.DefaultItems.SaveAsImage, {})
        ] }),
        !viewMode && /* @__PURE__ */ jsx(MainMenu.DefaultItems.ClearCanvas, {})
      ] }),
      themeItems,
      /* @__PURE__ */ jsx(MainMenu.DefaultItems.ToggleTheme, {})
    ] });
  }
  const exports = [
    ["png", L.menu.exportPngPage],
    ["png-all", L.menu.exportPngAll],
    ["svg", L.menu.exportSvg],
    ["pdf", L.menu.exportPdf],
    ["pptx", L.menu.exportPptx],
    ["potx", L.menu.exportPotx]
  ];
  return /* @__PURE__ */ jsxs(MainMenu, { children: [
    saveFile !== null && /* @__PURE__ */ jsx(
      MainMenu.Group,
      {
        className: "canvas2-menu-group",
        title: exporting ? L.menu.exporting : exportError ? L.menu.exportFailed : L.menu.export,
        children: /* @__PURE__ */ jsx("div", { className: "canvas2-menu-exports", children: exports.map(([kind, name]) => /* @__PURE__ */ jsx(
          MainMenu.Item,
          {
            className: "canvas2-menu-export",
            "aria-label": name,
            onSelect: () => void runExport(kind),
            children: L.menu.exportShort[kind]
          },
          kind
        )) })
      }
    ),
    !viewMode && loose > 0 && /* @__PURE__ */ jsx(
      MainMenu.Item,
      {
        shortcut: L.menu.toPagesHint(loose),
        onSelect: () => {
          const { first } = convertToPages(api, {
            // Hereda el tamaño de la página activa cuando el documento ya
            // tiene alguna; si no, lo decide el grupo más grande.
            pageSize: activePage ? { width: activePage.width, height: activePage.height } : void 0,
            // Con un tamaño heredado la intención es llenar ESE lienzo, así
            // que el contenido se escala en los dos sentidos. Un guion de
            // carrusel dibujado en miniatura sale a tamaño real, no como
            // sellos centrados en una página gigante.
            scaleUp: Boolean(activePage),
            names: L.pages
          });
          if (first) goToPage(api, first);
        },
        children: L.menu.toPages
      }
    ),
    !viewMode && onSaveComponent && /* @__PURE__ */ jsx(MainMenu.Item, { onSelect: onSaveComponent, children: L.components.save }),
    !viewMode && onImportSlides && /* @__PURE__ */ jsx(MainMenu.Item, { onSelect: onImportSlides, children: L.slides.importSlides }),
    workspaceItems,
    themeItems,
    /* @__PURE__ */ jsx(MainMenu.DefaultItems.ToggleTheme, {})
  ] });
}
const PAGE_SIZE_MIN = 100;
const PAGE_SIZE_MAX = 8e3;
const GLYPH = 18;
function PageSizePicker({
  api,
  page,
  theme = "light",
  labels: L,
  compact = false,
  allPages = false,
  onResized
}) {
  var _a;
  const c = palette[theme];
  const [scaleContent, setScaleContent] = useState(true);
  const [customW, setCustomW] = useState("");
  const [customH, setCustomH] = useState("");
  useEffect(() => {
    setCustomW(String(page.width));
    setCustomH(String(page.height));
  }, [page.id, page.width, page.height]);
  const apply = (size) => {
    resizePages(api, allPages ? listPages(api).map((p) => p.id) : [page.id], size, { scaleContent });
    onResized == null ? void 0 : onResized(size);
  };
  const customSize = (() => {
    const w = Number.parseInt(customW, 10);
    const h = Number.parseInt(customH, 10);
    const ok = Number.isInteger(w) && Number.isInteger(h) && w >= PAGE_SIZE_MIN && w <= PAGE_SIZE_MAX && h >= PAGE_SIZE_MIN && h <= PAGE_SIZE_MAX;
    return ok && (w !== page.width || h !== page.height) ? { width: w, height: h } : null;
  })();
  const onFieldKey = (e) => {
    if (e.key === "Enter" && customSize) apply(customSize);
  };
  const field = (label, value, onChange) => /* @__PURE__ */ jsxs("label", { className: "canvas2-size-field", children: [
    /* @__PURE__ */ jsx("span", { "aria-hidden": "true", children: label }),
    /* @__PURE__ */ jsx(
      "input",
      {
        value,
        onChange: (e) => onChange(e.target.value),
        onKeyDown: onFieldKey,
        inputMode: "numeric",
        "aria-label": label
      }
    )
  ] });
  return /* @__PURE__ */ jsxs(
    "div",
    {
      "data-testid": "canvas2-page-size",
      className: "canvas2-size",
      "data-compact": compact ? "" : void 0,
      style: {
        "--size-fg": c.fg,
        "--size-sub": c.sub,
        "--size-hover": c.hover,
        "--size-ink": c.active,
        "--size-ink-fg": c.activeFg,
        "--size-bg": c.bg,
        fontFamily: PANEL_FONT
      },
      children: [
        compact ? /* @__PURE__ */ jsxs(
          "select",
          {
            className: "canvas2-size-select",
            "aria-label": L.menu.size,
            value: ((_a = PAGE_SIZE_PRESETS.find((p) => p.width === page.width && p.height === page.height)) == null ? void 0 : _a.key) ?? "",
            onChange: (e) => {
              const preset = PAGE_SIZE_PRESETS.find((p) => p.key === e.target.value);
              if (preset) apply(preset);
            },
            children: [
              /* @__PURE__ */ jsx("option", { value: "", disabled: true, children: L.menu.customSize }),
              PAGE_SIZE_PRESETS.map((preset) => /* @__PURE__ */ jsx("option", { value: preset.key, children: L.sizes[preset.key] ?? preset.label }, preset.key))
            ]
          }
        ) : /* @__PURE__ */ jsxs(Fragment$1, { children: [
          /* @__PURE__ */ jsx("div", { className: "canvas2-size-list", children: PAGE_SIZE_PRESETS.map((preset) => {
            const scale = GLYPH / Math.max(preset.width, preset.height);
            return /* @__PURE__ */ jsxs(
              "button",
              {
                type: "button",
                className: "canvas2-size-row",
                onClick: () => apply(preset),
                "aria-pressed": page.width === preset.width && page.height === preset.height,
                children: [
                  /* @__PURE__ */ jsx("span", { className: "canvas2-size-glyph", "aria-hidden": "true", children: /* @__PURE__ */ jsx("i", { style: { width: Math.round(preset.width * scale), height: Math.round(preset.height * scale) } }) }),
                  /* @__PURE__ */ jsx("span", { className: "canvas2-size-name", children: L.sizes[preset.key] ?? preset.label }),
                  /* @__PURE__ */ jsxs("span", { className: "canvas2-size-dims", children: [
                    preset.width,
                    " × ",
                    preset.height
                  ] })
                ]
              },
              preset.key
            );
          }) }),
          /* @__PURE__ */ jsx("div", { className: "canvas2-size-heading", children: L.menu.customSize })
        ] }),
        /* @__PURE__ */ jsxs("div", { className: "canvas2-size-custom", children: [
          field(L.menu.width, customW, setCustomW),
          /* @__PURE__ */ jsx("span", { "aria-hidden": "true", children: "×" }),
          field(L.menu.height, customH, setCustomH),
          /* @__PURE__ */ jsx(
            "button",
            {
              type: "button",
              className: "canvas2-size-apply",
              disabled: !customSize,
              onClick: () => customSize && apply(customSize),
              children: L.menu.apply
            }
          )
        ] }),
        /* @__PURE__ */ jsxs("label", { className: "canvas2-size-switch", children: [
          /* @__PURE__ */ jsxs("span", { children: [
            /* @__PURE__ */ jsx("b", { children: L.menu.scaleContent }),
            !compact && /* @__PURE__ */ jsx("small", { children: L.menu.scaleContentHint })
          ] }),
          /* @__PURE__ */ jsx("input", { type: "checkbox", checked: scaleContent, onChange: (e) => setScaleContent(e.target.checked) }),
          /* @__PURE__ */ jsx("i", { "aria-hidden": "true" })
        ] })
      ]
    }
  );
}
const OFFSET_Y = 30;
const ACTIONS_W = 172;
const SIZE_TEXT_W = 84;
const NAME_W = 64;
const ROOM_FOR_SIZE_TEXT = 340;
const POPOVER_W = 296;
const POPOVER_GAP = 12;
function withoutNumber(name) {
  return name.replace(/^\s*\d+\s*[.)·:-]\s*/, "").trim() || name;
}
function PageActions({
  api,
  activePageId,
  theme = "light",
  onActiveChange,
  narrow = false,
  labels: labelsProp
}) {
  const L = mergeLabels(labelsProp);
  const c = palette[theme];
  const [placed, setPlaced] = useState([]);
  const [armedDelete, setArmedDelete] = useState(false);
  const [sizeOpen, setSizeOpen] = useState(false);
  const sizeRef = useRef(null);
  const popoverRef = useRef(null);
  const [popoverAt, setPopoverAt] = useState(null);
  const [renaming, setRenaming] = useState(null);
  const renameDone = useRef(false);
  const confirmRef = useRef(null);
  const placedKey = useRef("");
  useEffect(() => {
    const recompute = () => {
      const pages = listPages(api, L.pages);
      const { scrollX, scrollY, zoom } = api.getAppState();
      const z = (zoom == null ? void 0 : zoom.value) ?? 1;
      const next = pages.map((page) => ({
        left: (page.x + scrollX) * z,
        top: (page.y + scrollY) * z - OFFSET_Y,
        width: page.width * z,
        page
      }));
      const key = next.map((p) => `${p.page.id}:${p.page.name}:${p.page.locked ? 1 : 0}:${Math.round(p.left)}:${Math.round(p.top)}:${Math.round(p.width)}`).join("|");
      if (key === placedKey.current) return;
      placedKey.current = key;
      setPlaced(next);
    };
    recompute();
    return api.onChange(recompute);
  }, [api]);
  useEffect(() => {
    var _a;
    if (!armedDelete) return;
    (_a = confirmRef.current) == null ? void 0 : _a.focus();
    const t = setTimeout(() => setArmedDelete(false), 2500);
    return () => clearTimeout(t);
  }, [armedDelete]);
  useEffect(() => {
    setArmedDelete(false);
    setSizeOpen(false);
  }, [activePageId]);
  useEffect(() => {
    if (!sizeOpen) return;
    const onDown = (e) => {
      var _a, _b;
      const target = e.target;
      if (!((_a = sizeRef.current) == null ? void 0 : _a.contains(target)) && !((_b = popoverRef.current) == null ? void 0 : _b.contains(target))) setSizeOpen(false);
    };
    const onKey = (e) => {
      if (e.key === "Escape") setSizeOpen(false);
    };
    window.addEventListener("pointerdown", onDown, true);
    window.addEventListener("keydown", onKey, true);
    return () => {
      window.removeEventListener("pointerdown", onDown, true);
      window.removeEventListener("keydown", onKey, true);
    };
  }, [sizeOpen]);
  const hidden = (p) => narrow && p.top < MOBILE_TOOLBAR_HEIGHT;
  const renamingHidden = Boolean(renaming && placed.some((p) => p.page.id === renaming.id && hidden(p)));
  useEffect(() => {
    if (!renamingHidden) return;
    renameDone.current = true;
    setRenaming(null);
  }, [renamingHidden]);
  const visible = placed.filter((p) => !hidden(p));
  const active = visible.find((p) => p.page.id === activePageId) ?? null;
  const right = active ? active.left + active.width : 0;
  const under2 = active ? active.top + OFFSET_Y + 4 : 0;
  useLayoutEffect(() => {
    const box = popoverRef.current;
    const area = box == null ? void 0 : box.offsetParent;
    if (!sizeOpen || narrow || !box) return;
    const maxLeft = area ? area.clientWidth - POPOVER_W - POPOVER_GAP : Infinity;
    const maxTop = area ? area.clientHeight - box.offsetHeight - POPOVER_GAP : Infinity;
    const next = {
      left: Math.max(POPOVER_GAP, Math.min(right - POPOVER_W, maxLeft)),
      top: Math.max(POPOVER_GAP, Math.min(under2, maxTop))
    };
    setPopoverAt((prev) => prev && prev.left === next.left && prev.top === next.top ? prev : next);
  }, [sizeOpen, narrow, right, under2]);
  if (placed.length === 0) return null;
  const pageCount = placed.length;
  const sizeText = Boolean(active && active.width >= ROOM_FOR_SIZE_TEXT);
  const raised = Boolean(active && active.width < ACTIONS_W + NAME_W && (!narrow || active.top - 28 >= MOBILE_TOOLBAR_HEIGHT));
  const select = (id) => {
    onActiveChange == null ? void 0 : onActiveChange(id);
    goToPage(api, id);
  };
  const commitRename = () => {
    if (!renaming || renameDone.current) return;
    renameDone.current = true;
    const name = renaming.value.trim();
    if (name && name !== renaming.original) renamePage(api, renaming.id, name);
    setRenaming(null);
  };
  const cancelRename = () => {
    renameDone.current = true;
    setRenaming(null);
  };
  const iconButton = (label, onClick, icon2, danger = false) => /* @__PURE__ */ jsx(
    "button",
    {
      type: "button",
      "aria-label": label,
      title: label,
      disabled: !onClick,
      onClick: onClick ?? void 0,
      className: "canvas2-page-action",
      style: {
        all: "unset",
        cursor: onClick ? "pointer" : "not-allowed",
        display: "inline-grid",
        placeItems: "center",
        width: 26,
        height: 26,
        borderRadius: 7,
        color: danger ? c.danger : c.sub,
        opacity: onClick ? 1 : 0.35
      },
      children: icon2
    }
  );
  return /* @__PURE__ */ jsxs(Fragment$1, { children: [
    /* @__PURE__ */ jsx("div", { "data-testid": "canvas2-page-labels", style: { position: "absolute", inset: 0, pointerEvents: "none", zIndex: 3 }, children: visible.map(({ left, top, width, page }) => {
      const isActive = page.id === activePageId;
      const custom = !isDefaultPageName(page.name);
      const editing = (renaming == null ? void 0 : renaming.id) === page.id;
      const maxWidth = Math.max(28, width - (isActive && !raised ? ACTIONS_W + (sizeText ? SIZE_TEXT_W : 0) : 0));
      return /* @__PURE__ */ jsxs(
        "div",
        {
          "data-testid": "canvas2-page-label",
          "data-active": isActive ? "" : void 0,
          title: editing || page.locked ? void 0 : L.layers.renameHint,
          onClick: () => {
            if (!isActive) onActiveChange == null ? void 0 : onActiveChange(page.id);
          },
          onDoubleClick: () => {
            if (!page.locked) {
              renameDone.current = false;
              setRenaming({ id: page.id, value: page.name, original: page.name });
            }
          },
          style: {
            position: "absolute",
            left,
            top,
            maxWidth,
            height: 24,
            display: "flex",
            alignItems: "center",
            gap: 7,
            pointerEvents: "auto",
            cursor: "default",
            fontFamily: PANEL_FONT,
            color: isActive ? c.fg : c.sub,
            userSelect: "none"
          },
          children: [
            custom && /* @__PURE__ */ jsx(
              "span",
              {
                style: {
                  flexShrink: 0,
                  minWidth: 18,
                  height: 18,
                  padding: "0 5px",
                  boxSizing: "border-box",
                  display: "inline-grid",
                  placeItems: "center",
                  borderRadius: 5,
                  fontSize: 11,
                  fontWeight: 600,
                  fontVariantNumeric: "tabular-nums",
                  // Sin ficha negra en la activa (pesaba demasiado sobre la
                  // mesa): la misma ficha clara, y el número en tinta.
                  background: c.border,
                  color: isActive ? c.fg : c.sub
                },
                children: page.index + 1
              }
            ),
            editing ? /* @__PURE__ */ jsx(
              "input",
              {
                autoFocus: true,
                "aria-label": L.pages.rename,
                value: renaming.value,
                onChange: (e) => setRenaming({ id: page.id, value: e.target.value, original: (renaming == null ? void 0 : renaming.original) ?? page.name }),
                onKeyDown: (e) => {
                  e.stopPropagation();
                  if (e.key === "Enter") commitRename();
                  if (e.key === "Escape") cancelRename();
                },
                onBlur: commitRename,
                onFocus: (e) => e.currentTarget.select(),
                style: {
                  font: "inherit",
                  fontSize: 12.5,
                  color: c.fg,
                  height: 22,
                  width: Math.max(120, maxWidth - 30),
                  padding: "0 6px",
                  border: 0,
                  borderRadius: 6,
                  outline: `1.5px solid ${c.active}`,
                  background: c.bg
                }
              }
            ) : /* @__PURE__ */ jsx(
              "span",
              {
                style: {
                  minWidth: 0,
                  fontSize: 12.5,
                  fontWeight: isActive ? 500 : 400,
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                  textOverflow: "ellipsis"
                },
                children: custom ? withoutNumber(page.name) : displayPageName(page.name, L.pages)
              }
            ),
            page.locked && // Adorno: en la activa lo dice el botón de desbloquear.
            /* @__PURE__ */ jsx("span", { "aria-hidden": "true", style: { display: "inline-flex", color: c.sub, flexShrink: 0 }, children: /* @__PURE__ */ jsx(LockIcon, {}) })
          ]
        },
        page.id
      );
    }) }),
    active && /* @__PURE__ */ jsxs(
      "div",
      {
        ref: sizeRef,
        "data-testid": "canvas2-page-actions",
        style: {
          position: "absolute",
          left: active.left + active.width,
          top: active.top - (raised ? 28 : 1),
          // Anclada por su borde derecho al del marco, para que crecer o
          // encoger no la despegue de la esquina.
          transform: "translateX(-100%)",
          zIndex: 3,
          display: "flex",
          alignItems: "center",
          gap: 2,
          color: c.sub,
          fontFamily: PANEL_FONT
        },
        children: [
          active.page.index > 0 && iconButton(L.pages.moveLeft, () => movePage(api, active.page.id, -1), /* @__PURE__ */ jsx(ChevronLeftIcon, {})),
          active.page.index < pageCount - 1 && iconButton(L.pages.moveRight, () => movePage(api, active.page.id, 1), /* @__PURE__ */ jsx(ChevronRightIcon, {})),
          sizeText ? /* @__PURE__ */ jsxs(
            "button",
            {
              type: "button",
              className: "canvas2-page-size-button",
              "aria-label": L.menu.size,
              title: L.menu.size,
              "aria-expanded": sizeOpen,
              disabled: active.page.locked,
              onClick: () => setSizeOpen((open) => !open),
              style: { background: c.bg, color: c.fg, boxShadow: ISLAND_SHADOW[theme] },
              children: [
                Math.round(active.page.width),
                " × ",
                Math.round(active.page.height),
                /* @__PURE__ */ jsx(
                  "svg",
                  {
                    viewBox: "0 0 24 24",
                    width: "12",
                    height: "12",
                    fill: "none",
                    stroke: "currentColor",
                    strokeWidth: "2.2",
                    strokeLinecap: "round",
                    strokeLinejoin: "round",
                    "aria-hidden": "true",
                    children: /* @__PURE__ */ jsx("path", { d: "M6 9l6 6 6-6" })
                  }
                )
              ]
            }
          ) : iconButton(L.menu.size, active.page.locked ? null : () => setSizeOpen((open) => !open), /* @__PURE__ */ jsx(ResizeIcon, {})),
          iconButton(L.pages.duplicate, () => {
            const id = duplicatePage(api, active.page.id, L.pages);
            if (id) select(id);
          }, /* @__PURE__ */ jsx(DuplicateIcon, {})),
          iconButton(
            active.page.locked ? L.pages.unlock : L.pages.lock,
            () => setPageLocked(api, active.page.id, !active.page.locked),
            active.page.locked ? /* @__PURE__ */ jsx(LockIcon, {}) : /* @__PURE__ */ jsx(UnlockIcon, {})
          ),
          pageCount <= 1 && !active.page.locked && iconButton(L.pages.lastPage, null, /* @__PURE__ */ jsx(TrashIcon, {})),
          pageCount > 1 && !active.page.locked && (armedDelete ? (
            // La papelera desaparece al armar: sin llevar el foco a la
            // confirmación, un lector de pantalla se quedaba sin nada
            // enfocado y no anunciaba «¿Eliminar?» ni que era un botón.
            /* @__PURE__ */ jsx(
              "button",
              {
                type: "button",
                "aria-label": L.pages.confirmDelete,
                title: L.pages.delete,
                ref: confirmRef,
                onClick: () => {
                  setArmedDelete(false);
                  deletePage(api, active.page.id);
                  const fallback = listPages(api).find((p) => p.id !== active.page.id);
                  if (fallback) select(fallback.id);
                },
                style: {
                  all: "unset",
                  cursor: "pointer",
                  padding: "3px 8px",
                  borderRadius: 7,
                  fontSize: 11,
                  fontWeight: 700,
                  color: c.dangerFg,
                  background: c.danger
                },
                children: L.pages.confirmDelete
              }
            )
          ) : iconButton(L.pages.delete, () => setArmedDelete(true), /* @__PURE__ */ jsx(TrashIcon, {}), true))
        ]
      }
    ),
    active && sizeOpen && !active.page.locked && /* @__PURE__ */ jsxs(
      "div",
      {
        ref: popoverRef,
        role: "dialog",
        "aria-label": L.menu.size,
        "data-testid": "canvas2-page-size-popover",
        className: "canvas2-size-popover",
        "data-sheet": narrow ? "" : void 0,
        style: {
          // En móvil, una hoja abajo a todo el ancho: colgada de la página se
          // salía por la izquierda. La coloca canvas2.css.
          ...narrow ? null : { width: POPOVER_W, left: (popoverAt == null ? void 0 : popoverAt.left) ?? right - POPOVER_W, top: (popoverAt == null ? void 0 : popoverAt.top) ?? under2 },
          background: c.bg,
          boxShadow: POPOVER_SHADOW[theme],
          color: c.fg,
          fontFamily: PANEL_FONT
        },
        children: [
          /* @__PURE__ */ jsx("div", { className: "canvas2-size-popover-title", children: L.menu.size }),
          /* @__PURE__ */ jsx(
            PageSizePicker,
            {
              api,
              page: active.page,
              theme,
              labels: L,
              onResized: () => goToPage(api, active.page.id)
            }
          )
        ]
      }
    )
  ] });
}
function frameIn(elements, pageId) {
  return elements.find((e) => e.id === pageId && e.type === "frame");
}
function setSlideMetaInArray(elements, pageId, key, value) {
  const index = elements.findIndex((e) => e.id === pageId && e.type === "frame");
  if (index < 0) return elements;
  const frame = elements[index];
  const current = { ...frame.customData ?? {} };
  if (current[key] === value || value === void 0 && !(key in current)) return elements;
  if (value === void 0) delete current[key];
  else current[key] = value;
  const next = elements.slice();
  next[index] = patchElement(frame, { customData: current });
  return next;
}
function commitMeta(api, pageId, key, value, capture) {
  const elements = api.getSceneElements();
  const next = setSlideMetaInArray(elements, pageId, key, value);
  if (next === elements) return false;
  commitElements(api, next, capture);
  return true;
}
function getPageNotes(api, pageId) {
  return notesOf(frameIn(api.getSceneElements(), pageId));
}
function setPageNotes(api, pageId, text, capture = "undoable") {
  const value = text.replace(/\s+$/, "");
  return commitMeta(api, pageId, SLIDE_NOTES_KEY, value || void 0, capture);
}
function isPageSkipped(api, pageId) {
  return isSkippedFrame(frameIn(api.getSceneElements(), pageId));
}
function setPageSkipped(api, pageId, skipped) {
  return commitMeta(api, pageId, SLIDE_SKIP_KEY, skipped || void 0, "undoable");
}
function getPageTransition(api, pageId) {
  return transitionOf(frameIn(api.getSceneElements(), pageId));
}
function setPageTransition(api, pageId, transition) {
  const value = transition === "none" ? void 0 : transition;
  const elements = api.getSceneElements();
  const ids = pageId ? [pageId] : elements.filter((e) => e.type === "frame").map((e) => e.id);
  let next = elements;
  for (const id of ids) next = setSlideMetaInArray(next, id, SLIDE_TRANSITION_KEY, value);
  if (next === elements) return false;
  commitElements(api, next, "undoable");
  return true;
}
const CONTROL_KEYS = /* @__PURE__ */ new Set([
  "Enter",
  " ",
  "Spacebar",
  "Escape",
  "Tab",
  "ArrowLeft",
  "ArrowRight",
  "ArrowUp",
  "ArrowDown",
  "Delete",
  "Backspace",
  "Home",
  "End",
  "PageUp",
  "PageDown"
]);
const MODIFIERS = /* @__PURE__ */ new Set(["Shift", "Control", "Alt", "Meta", "AltGraph", "CapsLock"]);
function isTypingTarget(target) {
  if (!(target instanceof Element)) return false;
  const tag = target.tagName;
  if (tag === "TEXTAREA" || tag === "SELECT") return true;
  if (tag === "INPUT") {
    const type = target.type;
    return !["button", "checkbox", "radio", "range", "color", "submit", "reset", "file", "image"].includes(type);
  }
  return target.isContentEditable === true;
}
function shouldForwardKey(event, canvas, scope) {
  if (!canvas || event.defaultPrevented || event.isComposing) return false;
  if (MODIFIERS.has(event.key)) return false;
  if (event.key === "PageUp" || event.key === "PageDown") return false;
  const target = event.target;
  const doc = canvas.ownerDocument;
  const nowhere = target === doc.body || target === doc.documentElement || target === doc || target === doc.defaultView;
  if (!nowhere) {
    if (!(target instanceof Node)) return false;
    if (canvas.contains(target)) return false;
    if (!scope || !scope.contains(target)) return false;
  }
  if (isTypingTarget(target)) return false;
  if (event.key === "Tab") return false;
  if (!nowhere && CONTROL_KEYS.has(event.key) && !event.ctrlKey && !event.metaKey) return false;
  return true;
}
function isRetiredShortcut(event) {
  if (isTypingTarget(event.target)) return false;
  const command = event.ctrlKey || event.metaKey;
  if (command) return !event.altKey && !event.shiftKey && event.key.toLowerCase() === "f";
  return event.key === "?";
}
function placeZoomKey(event) {
  if (!(event.ctrlKey || event.metaKey) || event.altKey || event.code.startsWith("Numpad")) return;
  const code = event.key === "+" ? "Equal" : event.key === "-" ? "Minus" : null;
  if (code) Object.defineProperty(event, "code", { value: code });
}
function isClearCanvas(event) {
  return (event.ctrlKey || event.metaKey) && (event.key === "Delete" || event.key === "Backspace") && !isTypingTarget(event.target);
}
function forwardKey(event, canvas) {
  var _a;
  const doc = canvas.ownerDocument;
  const View = ((_a = doc.defaultView) == null ? void 0 : _a.KeyboardEvent) ?? KeyboardEvent;
  const copy = new View("keydown", {
    key: event.key,
    code: event.code,
    location: event.location,
    repeat: event.repeat,
    ctrlKey: event.ctrlKey,
    shiftKey: event.shiftKey,
    altKey: event.altKey,
    metaKey: event.metaKey,
    bubbles: true,
    cancelable: true
  });
  canvas.focus({ preventScroll: true });
  const body = doc.body;
  const stop = (e) => {
    if (e === copy) e.stopImmediatePropagation();
  };
  body == null ? void 0 : body.addEventListener("keydown", stop);
  try {
    canvas.dispatchEvent(copy);
  } finally {
    body == null ? void 0 : body.removeEventListener("keydown", stop);
  }
  if (copy.defaultPrevented) event.preventDefault();
}
function installPasteRouting(win, getCanvas, getBox) {
  let last = { x: 0, y: 0 };
  const onMove = (event) => {
    last = { x: event.clientX, y: event.clientY };
  };
  const onPaste = (event) => {
    const canvas = getCanvas();
    if (!(canvas == null ? void 0 : canvas.contains(event.target)) || isTypingTarget(event.target)) return;
    const doc = canvas.ownerDocument;
    const onCanvas = (x2, y2) => {
      var _a;
      return ((_a = doc.elementFromPoint(x2, y2)) == null ? void 0 : _a.tagName) === "CANVAS";
    };
    if (onCanvas(last.x, last.y)) return;
    const box = getBox();
    const x = box.x + box.width / 2;
    const y = [0.5, 0.35, 0.65, 0.2, 0.8].map((f) => box.y + box.height * f).find((y2) => onCanvas(x, y2));
    if (y !== void 0) doc.dispatchEvent(new PointerEvent("pointermove", { clientX: x, clientY: y }));
  };
  win.addEventListener("pointermove", onMove, { capture: true, passive: true });
  win.addEventListener("paste", onPaste, true);
  return () => {
    win.removeEventListener("pointermove", onMove, true);
    win.removeEventListener("paste", onPaste, true);
  };
}
function installKeyRouting(win, getCanvas, getScope) {
  const onKey = (event) => {
    const canvas = getCanvas();
    if (!canvas || !shouldForwardKey(event, canvas, getScope())) return;
    forwardKey(event, canvas);
  };
  win.addEventListener("keydown", onKey);
  return () => win.removeEventListener("keydown", onKey);
}
function newSlide(api, afterId, size, names, activate) {
  const id = addPage(api, size, { ...afterId ? { afterPageId: afterId } : {}, names });
  activate(id);
}
function duplicateSlide(api, id, names, activate) {
  const copy = duplicatePage(api, id, names);
  if (copy) activate(copy);
}
function deleteSlide(api, id, activate) {
  const before = listPages(api);
  if (before.length < 2) return;
  const index = before.findIndex((p) => p.id === id);
  if (!deletePage(api, id)) return;
  const after = listPages(api);
  const next = after[Math.min(Math.max(0, index), after.length - 1)];
  if (next) activate(next.id);
}
function moveSlide(api, id, where) {
  if (where === "up" || where === "down") {
    movePage(api, id, where === "up" ? -1 : 1);
    return;
  }
  const count = listPages(api).length;
  movePageTo(api, id, where === "start" ? 0 : count - 1);
}
function toggleSkip(api, id) {
  setPageSkipped(api, id, !isPageSkipped(api, id));
}
function resizeAllSlides(api, size) {
  const ids = listPages(api).filter((page) => page.width !== size.width || page.height !== size.height).map((page) => page.id);
  if (ids.length) resizePages(api, ids, size);
}
function selectAllInSlide(api, pageId) {
  if (!pageId) return;
  const ids = api.getSceneElements().filter((e) => e.frameId === pageId && !e.locked && !isPageBackground(e)).map((e) => [e.id, true]);
  api.updateScene({
    appState: { selectedElementIds: Object.fromEntries(ids), selectedGroupIds: {} },
    captureUpdate: CaptureUpdateAction.NEVER
  });
}
function selectionWithoutFrames(selected, elements) {
  const ids = Object.keys(selected).filter((id) => selected[id]);
  if (!ids.length) return null;
  const frames2 = new Set(elements.filter((e) => e.type === "frame").map((e) => e.id));
  if (!ids.some((id) => frames2.has(id))) return null;
  const next = {};
  for (const id of ids) if (!frames2.has(id)) next[id] = true;
  return next;
}
function canDeleteSlide(pages) {
  return pages.length > 1;
}
function sendCanvasKey(root, key, mods = {}, code) {
  var _a;
  const canvas = root == null ? void 0 : root.querySelector(".excalidraw");
  if (!canvas) return;
  const isMac2 = IS_MAC;
  const View = ((_a = canvas.ownerDocument.defaultView) == null ? void 0 : _a.KeyboardEvent) ?? KeyboardEvent;
  const event = new View("keydown", {
    key,
    code: code ?? (key.length === 1 && /[a-z]/i.test(key) ? `Key${key.toUpperCase()}` : key),
    ctrlKey: Boolean(mods.ctrl) && !isMac2,
    metaKey: Boolean(mods.ctrl) && isMac2,
    shiftKey: Boolean(mods.shift),
    altKey: Boolean(mods.alt),
    bubbles: true,
    cancelable: true
  });
  forwardKey(event, canvas);
}
const IS_MAC = typeof navigator !== "undefined" && /Mac|iPod|iPhone|iPad/.test(navigator.platform);
const CANVAS_KEYS = {
  undo: ["z", { ctrl: true }],
  redo: ["z", { ctrl: true, shift: true }],
  duplicate: ["d", { ctrl: true }],
  delete: ["Delete", {}],
  group: ["g", { ctrl: true }],
  ungroup: ["g", { ctrl: true, shift: true }],
  bringToFront: ["]", IS_MAC ? { ctrl: true, alt: true } : { ctrl: true, shift: true }],
  bringForward: ["]", { ctrl: true }],
  sendBackward: ["[", { ctrl: true }],
  sendToBack: ["[", IS_MAC ? { ctrl: true, alt: true } : { ctrl: true, shift: true }],
  zoomIn: ["=", { ctrl: true }],
  zoomOut: ["-", { ctrl: true }]
};
const KEY_CODES = { "]": "BracketRight", "[": "BracketLeft", "=": "Equal", "-": "Minus" };
function runCanvasKey(root, name) {
  const [key, mods] = CANVAS_KEYS[name];
  sendCanvasKey(root, key, mods, KEY_CODES[key]);
}
function shortcutLabel(name, words) {
  const ctrl = IS_MAC ? "⌘" : "Ctrl+";
  const shift2 = IS_MAC ? "⇧" : `${words.shift}+`;
  const alt = IS_MAC ? "⌥" : "Alt+";
  if (name === "newSlide") return `${ctrl}M`;
  if (name === "selectAll") return `${ctrl}A`;
  if (name === "present") return `${ctrl}${IS_MAC ? "↩" : words.enter}`;
  if (name === "moveUp") return `${ctrl}${shift2}↑`;
  if (name === "moveDown") return `${ctrl}${shift2}↓`;
  const [key, mods] = CANVAS_KEYS[name];
  const shown = key === "Delete" ? words.del : key.length === 1 ? key.toUpperCase() : key;
  return `${mods.ctrl ? ctrl : ""}${mods.alt ? alt : ""}${mods.shift ? shift2 : ""}${shown}`;
}
const stroke = (d) => /* @__PURE__ */ jsx(
  "svg",
  {
    viewBox: "0 0 24 24",
    width: "16",
    height: "16",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: "1.7",
    strokeLinecap: "round",
    strokeLinejoin: "round",
    "aria-hidden": "true",
    children: /* @__PURE__ */ jsx("path", { d })
  }
);
const HEIGHT = 40;
function measure(api) {
  var _a, _b;
  const state = api.getAppState();
  if (state.viewModeEnabled || state.cursorButton === "down" || state.editingTextElement || ((_a = state.activeTool) == null ? void 0 : _a.type) !== "selection" || state.openDialog || state.contextMenu) return null;
  const ids = state.selectedElementIds;
  const chosen = api.getSceneElements().filter((e) => ids[e.id]);
  if (!chosen.length || chosen.some((e) => e.type === "frame")) return null;
  const z = ((_b = state.zoom) == null ? void 0 : _b.value) ?? 1;
  const [x1, y1, x2, y2] = elementsBounds(chosen);
  const inset = getPageInsets(api);
  const top = (y1 + state.scrollY) * z;
  const bottom = (y2 + state.scrollY) * z;
  const center = ((x1 + x2) / 2 + state.scrollX) * z;
  if (bottom < 0 || top > state.height || center < 0 || center > state.width) return null;
  const groups = chosen[0].groupIds ?? [];
  return {
    left: Math.round(center),
    top: Math.round(top),
    bottom: Math.round(bottom),
    many: chosen.length > 1,
    grouped: groups.length > 0 && chosen.every((e) => (e.groupIds ?? []).includes(groups[groups.length - 1])),
    low: state.height - ((inset == null ? void 0 : inset.bottom) ?? 16),
    ceil: (inset == null ? void 0 : inset.top) ?? 60,
    min: (inset == null ? void 0 : inset.left) ?? 8,
    max: state.width - ((inset == null ? void 0 : inset.right) ?? 8)
  };
}
function ObjectActions({ api, root, labels }) {
  const L = labels.slides;
  const [box, setBox] = useState(null);
  const ref = useRef(null);
  const [width, setWidth] = useState(240);
  useEffect(() => {
    const read = () => {
      const next = measure(api);
      setBox((prev) => JSON.stringify(prev) === JSON.stringify(next) ? prev : next);
    };
    read();
    return api.onChange(read);
  }, [api]);
  useLayoutEffect(() => {
    if (ref.current) setWidth(ref.current.offsetWidth);
  }, [box == null ? void 0 : box.many, box == null ? void 0 : box.grouped]);
  if (!box) return null;
  const below = box.bottom + 14;
  const above = box.top - 34 - HEIGHT;
  const top = below + HEIGHT <= box.low ? below : above >= box.ceil ? above : Math.max(box.ceil, box.low - HEIGHT);
  const left = Math.max(box.min, Math.min(box.left - width / 2, box.max - width));
  const button = (key, label, icon2, danger = false) => /* @__PURE__ */ jsx(
    "button",
    {
      type: "button",
      "aria-label": label,
      title: label,
      "data-danger": danger ? "" : void 0,
      onClick: () => runCanvasKey(root.current, key),
      children: icon2
    }
  );
  return /* @__PURE__ */ jsxs("div", { ref, className: "canvas2-object-actions", role: "toolbar", "aria-label": L.arrange, style: { left, top }, children: [
    button("sendToBack", L.sendToBack, stroke("M12 4v11M7 10l5 5 5-5M5 20h14")),
    button("sendBackward", L.sendBackward, stroke("M12 5v14M6 13l6 6 6-6")),
    button("bringForward", L.bringForward, stroke("M12 19V5M6 11l6-6 6 6")),
    button("bringToFront", L.bringToFront, stroke("M12 20V9M7 14l5-5 5 5M5 4h14")),
    /* @__PURE__ */ jsx("i", { "aria-hidden": "true" }),
    box.many && !box.grouped && button("group", L.group, /* @__PURE__ */ jsx(GroupIcon, {})),
    box.grouped && button("ungroup", L.ungroup, /* @__PURE__ */ jsx(GroupIcon, {})),
    button("duplicate", L.duplicate, /* @__PURE__ */ jsx(DuplicateIcon, {})),
    button("delete", L.delete, /* @__PURE__ */ jsx(TrashIcon, {}), true)
  ] });
}
function useActiveTool(api) {
  const [tool, setTool] = useState(() => {
    var _a;
    return ((_a = api.getAppState().activeTool) == null ? void 0 : _a.type) ?? "selection";
  });
  useEffect(() => api.onChange(() => {
    var _a;
    return setTool(((_a = api.getAppState().activeTool) == null ? void 0 : _a.type) ?? "selection");
  }), [api]);
  return tool;
}
function HandButton({ api, labels }) {
  const on = useActiveTool(api) === "hand";
  const label = labels.workspace.hand;
  return /* @__PURE__ */ jsx(
    "button",
    {
      type: "button",
      className: "canvas2-hand-button",
      "aria-label": label,
      title: label,
      "aria-pressed": on,
      onClick: () => api.setActiveTool({ type: on ? "selection" : "hand" }),
      children: /* @__PURE__ */ jsx("svg", { viewBox: "0 0 24 24", width: "18", height: "18", fill: "none", stroke: "currentColor", strokeWidth: "1.6", strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": "true", children: /* @__PURE__ */ jsx("path", { d: "M8 12.5V6.2a1.5 1.5 0 013 0V11M11 11V4.8a1.5 1.5 0 013 0V11M14 11V6.2a1.5 1.5 0 013 0v7.3M17 9.5a1.5 1.5 0 013 0V15a6 6 0 01-6 6h-1.6a6 6 0 01-4.9-2.6L4.6 14a1.5 1.5 0 012.4-1.8l1 1.3" }) })
    }
  );
}
function DrawingDone({ api, labels }) {
  const tool = useActiveTool(api);
  if (tool === "selection" || tool === "hand") return null;
  return /* @__PURE__ */ jsx("button", { type: "button", className: "canvas2-drawing-done", onClick: () => api.setActiveTool({ type: "selection" }), children: labels.workspace.done });
}
const ORDER$1 = ["view", "comment", "edit"];
const ICONS = {
  view: "M247.31,124.76c-.35-.79-8.82-19.58-27.65-38.41C194.57,61.26,162.88,48,128,48S61.43,61.26,36.34,86.35C17.51,105.18,9,124,8.69,124.76a8,8,0,0,0,0,6.5c.35.79,8.82,19.57,27.65,38.4C61.43,194.74,93.12,208,128,208s66.57-13.26,91.66-38.34c18.83-18.83,27.3-37.61,27.65-38.4A8,8,0,0,0,247.31,124.76ZM128,192c-30.78,0-57.67-11.19-79.93-33.25A133.47,133.47,0,0,1,25,128,133.33,133.33,0,0,1,48.07,97.25C70.33,75.19,97.22,64,128,64s57.67,11.19,79.93,33.25A133.46,133.46,0,0,1,231.05,128C223.84,141.46,192.43,192,128,192Zm0-112a48,48,0,1,0,48,48A48.05,48.05,0,0,0,128,80Zm0,80a32,32,0,1,1,32-32A32,32,0,0,1,128,160Z",
  comment: "M216,48H40A16,16,0,0,0,24,64V224a15.84,15.84,0,0,0,9.25,14.5A16.05,16.05,0,0,0,40,240a15.89,15.89,0,0,0,10.25-3.78l.09-.07L83,208H216a16,16,0,0,0,16-16V64A16,16,0,0,0,216,48ZM40,224h0ZM216,192H80a8,8,0,0,0-5.23,1.95L40,224V64H216Z",
  edit: "M227.31,73.37,182.63,28.68a16,16,0,0,0-22.63,0L36.69,152A15.86,15.86,0,0,0,32,163.31V208a16,16,0,0,0,16,16H92.69A15.86,15.86,0,0,0,104,219.31L227.31,96a16,16,0,0,0,0-22.63ZM92.69,208H48V163.31l88-88L180.69,120ZM192,108.68,147.31,64l24-24L216,84.68Z"
};
function ModeSwitch({ mode, onChange, modes, theme = "light", narrow = false, labels }) {
  const available = ORDER$1.filter((m) => modes.includes(m));
  if (available.length < 2) return null;
  return /* @__PURE__ */ jsx(
    "div",
    {
      className: "canvas2-mode-tools",
      role: "toolbar",
      "aria-label": labels.group,
      "data-theme": theme,
      "data-narrow": narrow ? "" : void 0,
      children: available.map((m) => /* @__PURE__ */ jsxs(
        "button",
        {
          type: "button",
          title: labels[m],
          "aria-label": labels[m],
          "aria-pressed": mode === m,
          onClick: () => {
            if (m !== mode) onChange(m);
          },
          children: [
            /* @__PURE__ */ jsx("svg", { viewBox: "0 0 256 256", fill: "currentColor", "aria-hidden": "true", children: /* @__PURE__ */ jsx("path", { d: ICONS[m] }) }),
            mode === m ? /* @__PURE__ */ jsx("span", { "aria-hidden": "true", children: labels[m] }) : null
          ]
        },
        m
      ))
    }
  );
}
const HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
function color(value) {
  if (typeof value !== "string") return null;
  const v = value.trim();
  return HEX.test(v) ? v.toLowerCase() : null;
}
function url(value) {
  if (typeof value !== "string") return null;
  const v = value.trim();
  return /^https?:\/\//i.test(v) ? v : null;
}
function fuente(value) {
  if (typeof value === "string") {
    const name = value.trim();
    return name ? { name, src: null } : null;
  }
  if (value && typeof value === "object") {
    const o = value;
    const name = typeof o.name === "string" && o.name.trim() ? o.name.trim() : null;
    const family = typeof o.family === "string" && o.family.trim() ? o.family.trim() : null;
    const etiqueta = name ?? family;
    if (!etiqueta) return null;
    return {
      name: etiqueta,
      src: url(o.url),
      style: typeof o.style === "string" && o.style !== "regular" ? o.style : void 0
    };
  }
  return null;
}
const EMPTY_BRAND = {
  mainColor: null,
  palette: [],
  headingFamily: null,
  bodyFamily: null,
  fontOverrides: [],
  logos: { small: null, black: null, white: null },
  notes: []
};
function resolveBrandKit(raw) {
  if (!raw || typeof raw !== "object") return EMPTY_BRAND;
  const bk = raw;
  const notes = [];
  const mainColor = color(bk.mainColor);
  if (bk.mainColor && !mainColor) notes.push(`color principal descartado: "${String(bk.mainColor)}" no es hex`);
  const palette2 = [];
  const push = (c) => {
    if (c && !palette2.includes(c)) palette2.push(c);
  };
  push(mainColor);
  if (Array.isArray(bk.colorPalette)) {
    for (const c of bk.colorPalette) {
      const parsed = color(c);
      if (parsed) push(parsed);
      else if (c) notes.push(`color de paleta descartado: "${String(c)}" no es hex`);
    }
  }
  const fontOverrides = [];
  let headingFamily = null;
  let bodyFamily = null;
  for (const [rol, valor] of [
    ["heading", bk.headingFont],
    ["body", bk.bodyFont]
  ]) {
    const f = fuente(valor);
    if (!f) continue;
    if (!f.src) {
      notes.push(`"${f.name}" (${rol === "heading" ? "titulares" : "texto"}) no tiene fichero en el brand kit; se usa la tipografía por defecto`);
      continue;
    }
    const family = fontFamilyAlias(f.name);
    if (!family) continue;
    fontOverrides.push({ family, src: normalizeFontSrc(f.src), style: f.style });
    if (rol === "heading") headingFamily = family;
    else bodyFamily = family;
  }
  return {
    mainColor,
    palette: palette2,
    headingFamily,
    bodyFamily,
    fontOverrides,
    logos: { small: url(bk.smallLogo), black: url(bk.logoBlack), white: url(bk.logoWhite) },
    notes
  };
}
const RELLENABLES = /* @__PURE__ */ new Set(["rectangle", "ellipse", "diamond"]);
const ETIQUETA_DEL_MOTIVO = {
  timeout: "imageTimeout",
  "no-size": "imageNoSize",
  unreachable: "imageUnreachable"
};
function motivoDeCarga(error) {
  const fallo = error;
  if ((fallo == null ? void 0 : fallo.name) !== "ImageLoadError" || typeof fallo.code !== "string") return null;
  return Object.prototype.hasOwnProperty.call(ETIQUETA_DEL_MOTIVO, fallo.code) ? fallo.code : null;
}
function BrandGallery({
  api,
  brandKit,
  theme = "light",
  activePageId,
  viewMode,
  embedded = false,
  labels: labelsProp
}) {
  const L = mergeLabels(labelsProp);
  const c = palette[theme];
  const brand = useMemo(() => resolveBrandKit(brandKit), [brandKit]);
  const [seleccion, setSeleccion] = useState([]);
  const [aviso, setAviso] = useState(null);
  const [abierta, setAbierta] = useState(true);
  useEffect(() => {
    if (!api) return;
    return api.onChange(() => {
      const state = api.getAppState();
      const ids = Object.keys(state.selectedElementIds ?? {}).filter(
        (id) => state.selectedElementIds[id]
      );
      setSeleccion(
        (prev) => prev.length === ids.length && prev.every((id, i) => id === ids[i]) ? prev : ids
      );
    });
  }, [api]);
  useEffect(() => {
    if (!aviso) return;
    const t = setTimeout(() => setAviso(null), 1800);
    return () => clearTimeout(t);
  }, [aviso]);
  const aplicarColor = useCallback(
    (color2) => {
      if (!api) return;
      const ids = new Set(seleccion);
      if (!ids.size) {
        api.updateScene({
          appState: { currentItemStrokeColor: color2, currentItemBackgroundColor: color2 },
          captureUpdate: CaptureUpdateAction.EVENTUALLY
        });
        setAviso(L.brand.defaultColor);
        return;
      }
      const elements = api.getSceneElements();
      const siguiente = elements.map(
        (el) => ids.has(el.id) ? patchElement(
          el,
          RELLENABLES.has(el.type) ? { backgroundColor: color2 } : { strokeColor: color2 }
        ) : el
      );
      commitElements(api, siguiente, "undoable");
      setAviso(L.brand.applied(ids.size));
    },
    [api, seleccion]
  );
  const insertarLogo = useCallback(
    async (url2) => {
      if (!api) return;
      try {
        await insertImageFromUrl(api, url2, { pageId: activePageId ?? void 0 });
        setAviso(L.brand.logoInserted);
      } catch (e) {
        const motivo = motivoDeCarga(e);
        setAviso(
          motivo ? L.brand[ETIQUETA_DEL_MOTIVO[motivo]] : e instanceof Error ? e.message : L.brand.insertFailed
        );
      }
    },
    [api, activePageId]
  );
  const logos = [
    { url: brand.logos.small, label: L.brand.logo },
    { url: brand.logos.black, label: L.brand.black },
    { url: brand.logos.white, label: L.brand.white }
  ].filter((l) => Boolean(l.url));
  if (viewMode || !api) return null;
  if (!brand.palette.length && !logos.length)
    return embedded ? /* @__PURE__ */ jsx("p", { style: { margin: 0, color: c.sub, font: `12px ${PANEL_FONT}` }, children: L.brand.empty }) : null;
  return /* @__PURE__ */ jsxs(
    "div",
    {
      "data-testid": "canvas2-brand-gallery",
      style: {
        // Empotrada en el dock no flota ni trae marco: eso lo pone el dock.
        ...embedded ? { position: "relative", width: "100%", overflowY: "auto" } : {
          position: "absolute",
          right: 12,
          bottom: 16,
          zIndex: 95,
          width: abierta ? 168 : "auto",
          borderRadius: 12,
          border: `1px solid ${c.border}`,
          boxShadow: "0 4px 16px rgba(0,0,0,0.18)"
        },
        padding: embedded ? 0 : 6,
        background: embedded ? "transparent" : c.bg,
        color: c.fg,
        font: `12px ${PANEL_FONT}`
      },
      children: [
        !embedded && /* @__PURE__ */ jsxs(
          "button",
          {
            type: "button",
            onClick: () => setAbierta((v) => !v),
            title: abierta ? L.dock.collapse : L.brand.title,
            style: {
              all: "unset",
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              gap: 6,
              width: "100%",
              padding: "2px 4px",
              color: c.sub,
              fontWeight: 600
            },
            children: [
              L.brand.title,
              /* @__PURE__ */ jsx("span", { style: { marginLeft: "auto", fontWeight: 400, opacity: 0.9 }, children: aviso ?? (abierta ? "▾" : "▸") })
            ]
          }
        ),
        embedded && aviso && /* @__PURE__ */ jsx("div", { style: { padding: "2px 4px", color: c.sub }, children: aviso }),
        (embedded || abierta) && /* @__PURE__ */ jsxs(Fragment$1, { children: [
          brand.palette.length > 0 && /* @__PURE__ */ jsx("div", { style: { display: "flex", flexWrap: "wrap", gap: embedded ? 8 : 5, padding: embedded ? "0 0 14px" : "6px 4px 2px" }, children: brand.palette.map((color2) => /* @__PURE__ */ jsx(
            "button",
            {
              type: "button",
              onClick: () => aplicarColor(color2),
              title: seleccion.length ? L.brand.applyToSelection(color2) : `${color2} · ${L.brand.defaultColor}`,
              "aria-label": color2,
              style: {
                width: embedded ? 32 : 24,
                height: embedded ? 32 : 24,
                borderRadius: 999,
                background: color2,
                // Filo interior en vez de borde: un blanco de marca sigue viéndose.
                border: "none",
                boxShadow: "inset 0 0 0 1px rgba(0,0,0,0.1)",
                cursor: "pointer",
                padding: 0
              }
            },
            color2
          )) }),
          logos.length > 0 && /* @__PURE__ */ jsx(
            "div",
            {
              style: {
                display: "grid",
                gridTemplateColumns: embedded ? "repeat(2, 1fr)" : "repeat(3, 1fr)",
                gap: embedded ? 8 : 4,
                padding: embedded ? 0 : "4px 4px 2px"
              },
              children: logos.map((logo) => /* @__PURE__ */ jsxs(
                "button",
                {
                  type: "button",
                  onClick: () => void insertarLogo(logo.url),
                  title: L.brand.insertLogo(logo.label),
                  style: {
                    all: "unset",
                    cursor: "pointer",
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    gap: embedded ? 6 : 2,
                    padding: embedded ? 8 : 3,
                    borderRadius: embedded ? 14 : 6,
                    background: c.hover
                  },
                  children: [
                    /* @__PURE__ */ jsx(
                      "span",
                      {
                        style: {
                          width: "100%",
                          height: embedded ? 56 : 26,
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          // Tablero de ajedrez: sin él un logo blanco sobre panel
                          // blanco parece un hueco vacío.
                          backgroundImage: "linear-gradient(45deg,rgba(128,128,128,.25) 25%,transparent 25%,transparent 75%,rgba(128,128,128,.25) 75%),linear-gradient(45deg,rgba(128,128,128,.25) 25%,transparent 25%,transparent 75%,rgba(128,128,128,.25) 75%)",
                          backgroundSize: "8px 8px",
                          backgroundPosition: "0 0, 4px 4px",
                          borderRadius: 0
                        },
                        children: /* @__PURE__ */ jsx(
                          "img",
                          {
                            src: logo.url,
                            alt: "",
                            style: { maxWidth: "100%", maxHeight: "100%", objectFit: "contain" },
                            onError: (e) => {
                              e.currentTarget.style.visibility = "hidden";
                            }
                          }
                        )
                      }
                    ),
                    /* @__PURE__ */ jsx("span", { style: { fontSize: embedded ? 11 : 10, color: c.sub }, children: logo.label })
                  ]
                },
                logo.url
              ))
            }
          )
        ] })
      ]
    }
  );
}
const BG_NEUTROS = ["#ffffff", "#1e1e1e"];
function DesignPanel({
  api,
  activePageId,
  theme = "light",
  viewMode = false,
  brandKit,
  brand = true,
  compact = false,
  allPages = false,
  labels: labelsProp
}) {
  const L = mergeLabels(labelsProp);
  const c = palette[theme];
  const [pages, setPages] = useState(() => listPages(api));
  const activePage = pages.find((p) => p.id === activePageId) ?? null;
  const colorInput = useRef(null);
  const colorBefore = useRef(null);
  useEffect(() => {
    const input = colorInput.current;
    if (!input || !activePageId) return;
    const commit = () => {
      if (!colorBefore.current) return;
      setPageBackgroundColor(api, activePageId, colorBefore.current, { capture: "never" });
      colorBefore.current = null;
      setPageBackgroundColor(api, activePageId, input.value);
    };
    input.addEventListener("change", commit);
    return () => input.removeEventListener("change", commit);
  });
  const bgSwatches = useMemo(() => {
    const out = [];
    for (const color2 of [...resolveBrandKit(brandKit).palette, ...BG_NEUTROS]) {
      if (!out.includes(color2)) out.push(color2);
    }
    return out;
  }, [brandKit]);
  useEffect(() => {
    const refresh = () => setPages(listPages(api));
    refresh();
    return api.onChange(refresh);
  }, [api]);
  const rotulo = {
    fontSize: 10,
    fontWeight: 700,
    letterSpacing: "0.06em",
    textTransform: "uppercase",
    color: c.sub
  };
  return /* @__PURE__ */ jsxs(
    "div",
    {
      "data-testid": "canvas2-design-panel",
      style: {
        width: "100%",
        overflowY: "auto",
        padding: brand ? "8px 10px 12px" : 0,
        display: "flex",
        flexDirection: "column",
        gap: 12,
        font: `12px ${PANEL_FONT}`,
        color: c.fg
      },
      children: [
        brand && /* @__PURE__ */ jsx(
          BrandGallery,
          {
            api,
            brandKit,
            theme,
            activePageId,
            viewMode,
            embedded: true,
            labels: labelsProp
          }
        ),
        !viewMode && activePage && /* @__PURE__ */ jsxs("div", { style: { display: "flex", flexDirection: "column", gap: 7 }, children: [
          !compact && /* @__PURE__ */ jsx("div", { style: rotulo, children: brand ? L.dock.page : L.menu.size }),
          /* @__PURE__ */ jsx(
            PageSizePicker,
            {
              api,
              page: activePage,
              theme,
              labels: L,
              compact,
              allPages,
              onResized: () => goToPage(api, activePage.id)
            }
          ),
          /* @__PURE__ */ jsx("div", { style: { ...rotulo, marginTop: 3 }, children: L.menu.background }),
          /* @__PURE__ */ jsxs("div", { style: { display: "flex", alignItems: "center", flexWrap: "wrap", gap: 5 }, children: [
            bgSwatches.map((color2) => /* @__PURE__ */ jsx(
              "button",
              {
                type: "button",
                title: color2,
                "aria-label": `${L.menu.background} ${color2}`,
                onClick: () => setPageBackgroundColor(api, activePage.id, color2),
                style: {
                  all: "unset",
                  cursor: "pointer",
                  width: 20,
                  height: 20,
                  borderRadius: 999,
                  background: color2,
                  // Con el contraste alto de Windows, el color sigue siendo el que es.
                  forcedColorAdjust: "none",
                  // Filo interior en vez de borde: el blanco sigue viéndose.
                  boxShadow: "inset 0 0 0 1px rgba(0,0,0,0.1)"
                }
              },
              color2
            )),
            /* @__PURE__ */ jsx(
              "input",
              {
                ref: colorInput,
                type: "color",
                "aria-label": L.menu.backgroundOther,
                title: L.menu.backgroundOther,
                value: getPageBackground(api, activePage.id) || "#ffffff",
                onChange: (e) => {
                  colorBefore.current ?? (colorBefore.current = getPageBackground(api, activePage.id) || "#ffffff");
                  setPageBackgroundColor(api, activePage.id, e.target.value, { capture: "never" });
                },
                style: {
                  width: 24,
                  height: 20,
                  border: "none",
                  background: "none",
                  cursor: "pointer",
                  padding: 0
                }
              }
            ),
            /* @__PURE__ */ jsx(
              "button",
              {
                type: "button",
                onClick: () => setPageBackgroundColor(api, activePage.id, null),
                style: {
                  all: "unset",
                  cursor: "pointer",
                  marginLeft: "auto",
                  padding: "5px 10px",
                  borderRadius: 999,
                  fontSize: 11,
                  fontWeight: 600,
                  color: c.sub,
                  background: c.hover
                },
                children: L.menu.backgroundRemove
              }
            )
          ] })
        ] })
      ]
    }
  );
}
const TEXT_PRESETS = [
  { key: "heading", label: "Título", text: "Título", fontSize: 64, anchorY: 0.24 },
  { key: "subheading", label: "Subtítulo", text: "Subtítulo", fontSize: 40, anchorY: 0.38 },
  { key: "body", label: "Cuerpo de texto", text: "Escribe algo…", fontSize: 24, anchorY: 0.52 }
];
function frames(api) {
  return api.getSceneElements().filter((e) => e.type === "frame").slice().sort((a, b) => a.x - b.x);
}
function luminance(hex) {
  const match = /^#?([0-9a-f]{6})$/i.exec(hex ?? "");
  if (!match) return 1;
  const n = parseInt(match[1], 16);
  const r = n >> 16 & 255;
  const g = n >> 8 & 255;
  const b = n & 255;
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
}
function contrastTextColor(background) {
  return luminance(background) > 0.5 ? "#1e1e1e" : "#ffffff";
}
function insertTextPreset(api, preset, opts) {
  var _a;
  const def = TEXT_PRESETS.find((p) => p.key === preset) ?? TEXT_PRESETS[0];
  const pages = frames(api);
  const target = (opts == null ? void 0 : opts.pageId) && pages.find((f) => f.id === opts.pageId) || pages[0] || null;
  const scale = target ? target.width / 1080 : 1;
  const fontSize = Math.max(8, def.fontSize * scale);
  const anchorX = target ? target.x + target.width / 2 : 0;
  const anchorY = target ? target.y + target.height * def.anchorY : 0;
  const strokeColor = contrastTextColor(
    target ? getPageBackground(api, target.id) ?? "#ffffff" : "#ffffff"
  );
  const skeleton = [
    {
      type: "text",
      text: (opts == null ? void 0 : opts.text) || def.text,
      fontSize,
      // 2 = Excalidraw's built-in "normal" (non hand-drawn) family; the brand
      // font wins when the project has one with a real file.
      fontFamily: ((opts == null ? void 0 : opts.fontFamily) ? fontFamilyId(opts.fontFamily) : null) ?? 2,
      strokeColor,
      x: anchorX,
      y: anchorY
    }
  ];
  const created = convertToExcalidrawElements(skeleton, { regenerateIds: false }).map((el) => ({
    ...el,
    // Center on the anchor now that the converter measured the text box.
    x: anchorX - el.width / 2,
    y: anchorY - el.height / 2,
    ...target ? { frameId: target.id } : {}
  }));
  const id = (_a = created[0]) == null ? void 0 : _a.id;
  if (!id) return null;
  commitElements(
    api,
    [...api.getSceneElements(), ...created],
    "undoable",
    { selectedElementIds: { [id]: true } }
  );
  return id;
}
function keepPastedTextInPage(api, pageId) {
  const before = new Set(api.getSceneElements().map((e) => e.id));
  setTimeout(() => {
    const elements = api.getSceneElements();
    const pasted = elements.filter((e) => e.type === "text" && !before.has(e.id));
    if (!pasted.length) return;
    const [x1, y1, x2, y2] = elementsBounds(pasted);
    const at = { x: (x1 + x2) / 2, y: y1 + pasted[0].height / 2 };
    const target = resolveInsertPageId(api, { at, pageId: pageId ?? void 0 });
    const page = elements.find((e) => e.id === target);
    if (!page) return;
    const dx = clamp(x1, page.x, page.x + page.width - (x2 - x1)) - x1;
    const dy = clamp(y1, page.y, page.y + page.height - (y2 - y1)) - y1;
    const moved = new Set(pasted);
    commitElements(
      api,
      elements.map((e) => moved.has(e) ? patchElement(e, { x: e.x + dx, y: e.y + dy, frameId: page.id }) : e),
      "never"
    );
  });
}
function InsertPanel({ api, pageId, text = false, tools = false, onInsertImage, labels, families }) {
  const [query, setQuery] = useState("");
  const L = mergeLabels(labels);
  const shapes = [
    { type: "rectangle", label: L.workspace.rectangle },
    { type: "ellipse", label: L.workspace.ellipse },
    { type: "diamond", label: L.workspace.diamond }
  ];
  const addShape = (type) => {
    const page = listPages(api).find((p) => p.id === pageId);
    const state = api.getAppState();
    const size = page ? Math.min(page.width, page.height) * 0.25 : 160;
    const x = page ? page.x + (page.width - size) / 2 : -state.scrollX + state.width / state.zoom.value / 2 - size / 2;
    const y = page ? page.y + (page.height - size) / 2 : -state.scrollY + state.height / state.zoom.value / 2 - size / 2;
    const created = convertToExcalidrawElements([{
      type,
      x,
      y,
      width: size,
      height: size,
      backgroundColor: "#3a39f5",
      fillStyle: "solid",
      strokeColor: "transparent",
      roughness: 0,
      ...page ? { frameId: page.id } : {}
    }]);
    commitElements(api, [...api.getSceneElements(), ...created], "undoable", {
      selectedElementIds: Object.fromEntries(created.map((el) => [el.id, true]))
    });
    api.setActiveTool({ type: "selection" });
  };
  if (text) return /* @__PURE__ */ jsx("div", { className: "canvas2-text-presets", children: TEXT_PRESETS.map((preset) => /* @__PURE__ */ jsx(
    "button",
    {
      type: "button",
      "data-preset": preset.key,
      onClick: () => insertTextPreset(api, preset.key, {
        pageId: pageId ?? void 0,
        fontFamily: preset.key === "body" ? (families == null ? void 0 : families.body) ?? (families == null ? void 0 : families.heading) : (families == null ? void 0 : families.heading) ?? (families == null ? void 0 : families.body),
        text: L.text[`${preset.key}Text`]
      }),
      children: textPresetLabel(L, preset.key)
    },
    preset.key
  )) });
  const plain = (text2) => text2.normalize("NFD").replace(new RegExp("\\p{M}", "gu"), "").toLocaleLowerCase();
  const matches = (label) => plain(label).includes(plain(query.trim()));
  const visible = shapes.filter((shape) => matches(shape.label));
  const drawing = !tools ? [] : [
    { title: L.workspace.lines, items: [
      { type: "line", label: L.workspace.line, icon: LineIcon },
      { type: "arrow", label: L.workspace.arrow, icon: ArrowIcon },
      { type: "freedraw", label: L.workspace.draw, icon: DrawIcon }
    ] },
    { title: L.workspace.more, items: [
      { type: "image", label: L.workspace.image, icon: ImageIcon },
      { type: "eraser", label: L.workspace.eraser, icon: EraserIcon },
      { type: "frame", label: L.workspace.frameTool, icon: FrameIcon }
    ] }
  ].map((group) => ({ ...group, items: group.items.filter((item) => matches(item.label)) }));
  return /* @__PURE__ */ jsxs(Fragment$1, { children: [
    /* @__PURE__ */ jsx(
      "input",
      {
        className: "canvas2-resource-search",
        type: "search",
        "aria-label": L.workspace.searchElements,
        placeholder: L.workspace.searchElements,
        value: query,
        onChange: (event) => setQuery(event.target.value)
      }
    ),
    tools && visible.length > 0 && /* @__PURE__ */ jsx("h4", { className: "canvas2-resource-title", children: L.workspace.shapes }),
    /* @__PURE__ */ jsx("div", { className: "canvas2-element-grid", children: visible.map((shape) => /* @__PURE__ */ jsxs("button", { type: "button", onClick: () => addShape(shape.type), children: [
      /* @__PURE__ */ jsx("span", { className: "canvas2-shape-preview", "data-shape": shape.type }),
      /* @__PURE__ */ jsx("span", { children: shape.label })
    ] }, shape.type)) }),
    !visible.length && !drawing.some((group) => group.items.length) && /* @__PURE__ */ jsx("p", { className: "canvas2-resource-empty", children: L.workspace.noResults }),
    tools ? drawing.filter((group) => group.items.length).map((group) => /* @__PURE__ */ jsxs("div", { children: [
      /* @__PURE__ */ jsx("h4", { className: "canvas2-resource-title", children: group.title }),
      /* @__PURE__ */ jsx("div", { className: "canvas2-element-grid", children: group.items.map((item) => /* @__PURE__ */ jsxs(
        "button",
        {
          type: "button",
          onClick: () => item.type === "image" && onInsertImage ? onInsertImage() : api.setActiveTool({ type: item.type }),
          children: [
            /* @__PURE__ */ jsx(item.icon, {}),
            /* @__PURE__ */ jsx("span", { children: item.label })
          ]
        },
        item.type
      )) })
    ] }, group.title)) : /* @__PURE__ */ jsxs("div", { className: "canvas2-drawing-tools", children: [
      /* @__PURE__ */ jsx("button", { type: "button", onClick: () => api.setActiveTool({ type: "arrow" }), children: L.workspace.arrow }),
      /* @__PURE__ */ jsx("button", { type: "button", onClick: () => api.setActiveTool({ type: "freedraw" }), children: L.workspace.draw })
    ] })
  ] });
}
const ALIASES = {
  assist: "agent",
  assistant: "agent",
  ai: "agent",
  ia: "agent",
  chat: "agent",
  comment: "comments",
  review: "comments"
};
function WorkspaceIcon({ name }) {
  const paths = {
    elements: "M3 3h7v7H3z M17 3l4 7h-8z M6.5 14a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7 M14 14h7v7h-7z",
    text: "M4 5h16 M12 5v15 M8 20h8",
    brand: "M5 4h14v16l-7-4-7 4z M9 8h6",
    design: "M6 3h9l4 4v14H6z M14 3v5h5",
    layers: "M3 7l9-4 9 4-9 4z M3 12l9 4 9-4 M3 17l9 4 9-4",
    library: "M3 6h7l2 2h9v12H3z M3 6V4h7l2 2",
    components: "M3 3h8v11H3z M15 3h6v6h-6z M3 18h8v3H3z M15 13h6v8h-6z",
    comments: "M4 5h16v11H10l-4 4v-4H4z M8 9.5h8 M8 12.5h5",
    agent: "M12 3l2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5z"
  };
  const id = ALIASES[name] ?? name;
  return /* @__PURE__ */ jsx(
    "svg",
    {
      width: "23",
      height: "23",
      viewBox: "0 0 24 24",
      fill: "none",
      stroke: "currentColor",
      strokeWidth: "1.6",
      strokeLinecap: "round",
      strokeLinejoin: "round",
      "aria-hidden": "true",
      children: /* @__PURE__ */ jsx("path", { d: paths[id] ?? paths.components })
    }
  );
}
function frameFor(els, el, pageId) {
  const frames2 = els.filter((e) => e.type === "frame");
  return (pageId ? frames2.find((f) => f.id === pageId) : void 0) ?? frames2.find((f) => f.id === el.frameId) ?? frames2[0] ?? null;
}
function fitToPage(api, elementId, pageId, lock) {
  const els = api.getSceneElements();
  const el = els.find((e) => e.id === elementId);
  if (!el) return;
  const frame = frameFor(els, el, pageId);
  if (!frame) return;
  const scale = Math.max(frame.width / el.width, frame.height / el.height);
  const width = el.width * scale;
  const height = el.height * scale;
  const x = frame.x + (frame.width - width) / 2;
  const y = frame.y + (frame.height - height) / 2;
  const updated = els.map(
    (e) => e.id === elementId ? patchElement(e, {
      x,
      y,
      width,
      height,
      frameId: frame.id,
      ...lock ? { locked: true } : {}
    }) : e
  );
  const reordered = reorderMembersInArray(updated, frame.id, [elementId]);
  commitElements(api, reordered);
}
function extendToPage(api, elementId, pageId) {
  fitToPage(api, elementId, pageId, false);
}
function setAsBackground(api, elementId, pageId) {
  fitToPage(api, elementId, pageId, true);
}
const PAGE_ALIGNMENTS = [
  { key: "left", label: "Alinear a la izquierda", glyph: "⇤" },
  { key: "centerX", label: "Centrar horizontalmente", glyph: "⇹" },
  { key: "right", label: "Alinear a la derecha", glyph: "⇥" },
  { key: "top", label: "Alinear arriba", glyph: "⤒" },
  { key: "centerY", label: "Centrar verticalmente", glyph: "⇳" },
  { key: "bottom", label: "Alinear abajo", glyph: "⤓" }
];
function shift(frame, box, alignment) {
  const [x1, y1, x2, y2] = box;
  switch (alignment) {
    case "left":
      return { dx: frame.x - x1, dy: 0 };
    case "centerX":
      return { dx: frame.x + (frame.width - x1 - x2) / 2, dy: 0 };
    case "right":
      return { dx: frame.x + frame.width - x2, dy: 0 };
    case "top":
      return { dx: 0, dy: frame.y - y1 };
    case "centerY":
      return { dx: 0, dy: frame.y + (frame.height - y1 - y2) / 2 };
    case "bottom":
      return { dx: 0, dy: frame.y + frame.height - y2 };
  }
}
function alignToPage(api, pageId, alignment, elementIds) {
  var _a;
  const elements = api.getSceneElements();
  const frame = elements.find(
    (e) => e.id === pageId && e.type === "frame"
  );
  if (!frame) return 0;
  const { selectedElementIds: selected, selectedGroupIds: groups } = api.getAppState();
  const targets = new Set(
    elementIds ?? Object.keys(selected).filter((id) => selected[id])
  );
  const pieces = /* @__PURE__ */ new Map();
  for (const e of elements) {
    const container = e.containerId ?? e.id;
    if (!(targets.has(e.id) || targets.has(container)) || e.frameId !== pageId || e.locked) continue;
    const key = ((_a = e.groupIds) == null ? void 0 : _a.find((g) => groups == null ? void 0 : groups[g])) ?? container;
    pieces.set(key, [...pieces.get(key) ?? [], e]);
  }
  if (pieces.size === 0) return 0;
  const moved = /* @__PURE__ */ new Map();
  for (const piece of pieces.values()) {
    const { dx, dy } = shift(frame, elementsBounds(piece), alignment);
    for (const e of piece) moved.set(e.id, patchElement(e, { x: e.x + dx, y: e.y + dy }));
  }
  commitElements(api, elements.map((e) => moved.get(e.id) ?? e));
  return moved.size;
}
const TYPE_ICON = {
  image: ImageIcon,
  text: TextIcon,
  rectangle: SquareIcon,
  ellipse: CircleIcon,
  diamond: DiamondIcon,
  line: LineIcon,
  arrow: ArrowIcon,
  freedraw: DrawIcon,
  frame: FrameIcon
};
const ALIGN_ICON = {
  left: AlignLeftIcon,
  centerX: AlignCenterHIcon,
  right: AlignRightIcon,
  top: AlignTopIcon,
  centerY: AlignCenterVIcon,
  bottom: AlignBottomIcon
};
function typeIcon(type) {
  const Icon2 = TYPE_ICON[type] ?? SquareIcon;
  return /* @__PURE__ */ jsx(Icon2, {});
}
function displayName(el, L) {
  if (el.type === "text") {
    const t = (el.text ?? "").replace(/\s+/g, " ").trim();
    return t ? L.textWith(t.slice(0, 60)) : L.text;
  }
  const typeName = {
    image: L.image,
    rectangle: L.rectangle,
    ellipse: L.ellipse,
    diamond: L.diamond,
    line: L.line,
    arrow: L.arrow,
    freedraw: L.freedraw
  };
  return typeName[el.type] ?? el.type;
}
function outerGroup$1(el) {
  const ids = el.groupIds;
  return ids && ids.length ? ids[ids.length - 1] : null;
}
function layerItems(rows, open) {
  const items = [];
  const seen = /* @__PURE__ */ new Set();
  for (const el of rows) {
    const group = outerGroup$1(el);
    if (!group) {
      items.push({ kind: "element", el, depth: 0 });
      continue;
    }
    if (seen.has(group)) continue;
    seen.add(group);
    const members = rows.filter((r) => outerGroup$1(r) === group);
    if (members.length < 2) {
      items.push({ kind: "element", el, depth: 0 });
      continue;
    }
    items.push({ kind: "group", id: group, members });
    if (open.has(group)) for (const m of members) items.push({ kind: "element", el: m, depth: 1 });
  }
  return items;
}
function groupName(members, L) {
  for (const el of members) {
    if (el.type !== "text") continue;
    const t = (el.text ?? "").replace(/\s+/g, " ").trim();
    if (t) return t.slice(0, 60);
  }
  return L.group;
}
function sceneSignature(api, pageId) {
  if (!pageId) return "";
  const els = api.getSceneElements();
  const members = els.filter((e) => e.frameId === pageId && !isPageBackground(e));
  const sel = api.getAppState().selectedElementIds;
  const selKeys = Object.keys(sel).filter((k) => sel[k]).join(",");
  const frame = els.find((e) => e.id === pageId);
  const frameName = frame && frame.type === "frame" ? frame.name ?? "" : "";
  return members.map((e) => `${e.id}:${e.version}:${e.locked ? 1 : 0}:${e.opacity}`).join("|") + "#" + selKeys + "#" + frameName;
}
const kindOf = (node) => {
  const type = isValidElement(node) ? node.type : null;
  if (type === EyeIcon || type === EyeOffIcon) return "eye";
  return type === LockIcon || type === UnlockIcon ? "lock" : void 0;
};
function LayersPanel({
  api,
  activePageId,
  theme = "light",
  viewMode = false,
  embedded = false,
  labels: labelsProp
}) {
  const L = mergeLabels(labelsProp);
  const c = palette[theme];
  const [, setTick] = useState(0);
  const sigRef = useRef("");
  const dragId = useRef(null);
  const priorOpacity = useRef(/* @__PURE__ */ new Map());
  const lastSceneRef = useRef({
    elements: null,
    selection: null
  });
  const [renamingPage, setRenamingPage] = useState(null);
  const [openGroups, setOpenGroups] = useState(() => /* @__PURE__ */ new Set());
  useEffect(() => {
    const refresh = () => {
      const elements = api.getSceneElements();
      const selection = api.getAppState().selectedElementIds;
      if (elements === lastSceneRef.current.elements && selection === lastSceneRef.current.selection) {
        return;
      }
      lastSceneRef.current = { elements, selection };
      const next = sceneSignature(api, activePageId);
      if (next !== sigRef.current) {
        sigRef.current = next;
        setTick((t) => t + 1);
      }
    };
    lastSceneRef.current = { elements: null, selection: null };
    refresh();
    return api.onChange(refresh);
  }, [api, activePageId]);
  if (!activePageId) return null;
  const els = api.getSceneElements();
  const frame = els.find((e) => e.id === activePageId);
  const members = els.filter((e) => e.frameId === activePageId && !isPageBackground(e));
  const rows = [...members].reverse();
  const selected = api.getAppState().selectedElementIds;
  const items = layerItems(rows, openGroups);
  const files = api.getFiles();
  const thumb = (el) => {
    var _a;
    if (el.type !== "image") return void 0;
    const fileId = el.fileId;
    return fileId ? (_a = files[fileId]) == null ? void 0 : _a.dataURL : void 0;
  };
  const patch = (id, changes) => {
    const next = api.getSceneElements().map((e) => e.id === id ? patchElement(e, changes) : e);
    commitElements(api, next);
  };
  const remove = (id) => {
    const next = api.getSceneElements().filter((e) => e.id !== id && e.containerId !== id);
    commitElements(api, next);
  };
  const selectOnCanvas = (id) => {
    api.updateScene({
      appState: { selectedElementIds: { [id]: true } },
      captureUpdate: CaptureUpdateAction.NEVER
    });
  };
  const toggleVisibility = (el) => {
    if (el.opacity === 0) {
      patch(el.id, { opacity: priorOpacity.current.get(el.id) ?? 100 });
    } else {
      priorOpacity.current.set(el.id, el.opacity);
      patch(el.id, { opacity: 0 });
    }
  };
  const patchMany = (ids, changes) => {
    const next = api.getSceneElements().map((e) => ids.has(e.id) ? patchElement(e, changes(e)) : e);
    commitElements(api, next);
  };
  const selectGroup = (id, members2) => {
    api.updateScene({
      appState: {
        selectedElementIds: Object.fromEntries(members2.map((m) => [m.id, true])),
        selectedGroupIds: { [id]: true }
      },
      captureUpdate: CaptureUpdateAction.NEVER
    });
  };
  const toggleGroupVisibility = (members2) => {
    const ids = new Set(members2.map((m) => m.id));
    const allHidden = members2.every((m) => m.opacity === 0);
    if (!allHidden) {
      for (const m of members2) if (m.opacity !== 0) priorOpacity.current.set(m.id, m.opacity);
    }
    patchMany(ids, (e) => ({ opacity: allHidden ? priorOpacity.current.get(e.id) ?? 100 : 0 }));
  };
  const toggleGroupLock = (members2) => {
    const lock = !members2.every((m) => m.locked);
    patchMany(new Set(members2.map((m) => m.id)), () => ({ locked: lock }));
  };
  const removeGroup = (members2) => {
    const ids = new Set(members2.map((m) => m.id));
    const next = api.getSceneElements().filter((e) => !ids.has(e.id) && !ids.has(e.containerId ?? ""));
    commitElements(api, next);
  };
  const toggleOpen = (id) => setOpenGroups((prev) => {
    const next = new Set(prev);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    return next;
  });
  const handleDrop = (targetId) => {
    const fromId = dragId.current;
    dragId.current = null;
    if (!fromId || fromId === targetId) return;
    const topFirst = rows.map((r) => r.id);
    const from = topFirst.indexOf(fromId);
    const to = topFirst.indexOf(targetId);
    if (from < 0 || to < 0) return;
    topFirst.splice(to, 0, topFirst.splice(from, 1)[0]);
    commitElements(api, reorderPageMembers(api, activePageId, [...topFirst].reverse()));
  };
  const iconBtn = (label, onClick, node, danger = false) => /* @__PURE__ */ jsx(
    "button",
    {
      type: "button",
      "aria-label": label,
      title: label,
      onClick: (e) => {
        e.stopPropagation();
        onClick();
      },
      style: {
        all: "unset",
        cursor: "pointer",
        display: "inline-grid",
        placeItems: "center",
        lineHeight: 1,
        width: 26,
        height: 26,
        borderRadius: 999,
        // Gris como las demás; el rojo solo al apuntar (ver workspaces.css).
        color: c.sub,
        ["--layer-danger"]: c.danger
      },
      "data-danger": danger ? "" : void 0,
      "data-kind": kindOf(node),
      className: "canvas2-layer-btn",
      children: node
    }
  );
  return /* @__PURE__ */ jsxs(
    "div",
    {
      className: "canvas2-layers",
      style: {
        // Empotrado dentro de una pestaña de la barra lateral, el panel no debe
        // flotar ni traer marco propio: la barra ya pone el suyo, y un panel
        // absoluto se saldría de la pestaña.
        // `height: '100%'` NO servía. El panel es hijo de un contenedor flex
        // cuya altura la reparte el propio flex (el dock solo declara un
        // `max-height`), y un porcentaje contra una altura `auto` no resuelve:
        // el panel crecía hasta el alto de su contenido —1313 px con una escena
        // de 45 capas—, el dock lo recortaba con su `overflow: hidden` y la
        // lista NUNCA llegaba a desbordar, así que no aparecía la barra de
        // scroll y las capas de abajo eran inalcanzables. Medido con Playwright
        // sobre una escena real, no supuesto.
        //
        // Con `flex` + `minHeight: 0` el panel se queda exactamente con el alto
        // que le da el dock y el desbordamiento cae donde toca: en la lista.
        ...embedded ? { position: "relative", width: "100%", flex: 1, minHeight: 0, maxHeight: "100%" } : {
          position: "absolute",
          top: 56,
          right: 12,
          bottom: 76,
          zIndex: 4,
          width: 240,
          borderRadius: 12,
          border: `1px solid ${c.border}`,
          boxShadow: "0 4px 16px rgba(0,0,0,0.18)"
        },
        display: "flex",
        flexDirection: "column",
        background: embedded ? "transparent" : c.bg,
        color: c.fg,
        fontFamily: PANEL_FONT,
        overflow: "hidden"
      },
      children: [
        (!embedded || !viewMode) && /* @__PURE__ */ jsxs(
          "div",
          {
            style: {
              display: "flex",
              alignItems: "center",
              gap: 8,
              padding: embedded ? "0 0 12px" : "8px 12px",
              fontSize: 11,
              fontWeight: 600,
              color: c.sub
            },
            children: [
              /* @__PURE__ */ jsx("span", { style: { flex: 1 }, children: embedded ? L.layers.alignHeading : L.dock.layers }),
              !viewMode && // Una píldora de seis botones, como un control segmentado.
              /* @__PURE__ */ jsx("span", { style: { display: "inline-flex", gap: 0, padding: 2, borderRadius: 999, background: c.hover }, children: PAGE_ALIGNMENTS.map((a) => {
                const Icon2 = ALIGN_ICON[a.key];
                return /* @__PURE__ */ jsx(
                  "button",
                  {
                    type: "button",
                    title: L.align[a.key],
                    onClick: () => alignToPage(api, activePageId, a.key),
                    style: {
                      all: "unset",
                      cursor: "pointer",
                      display: "inline-grid",
                      placeItems: "center",
                      lineHeight: 1,
                      width: 28,
                      height: 26,
                      borderRadius: 999,
                      color: c.fg
                    },
                    className: "canvas2-layer-btn",
                    children: /* @__PURE__ */ jsx(Icon2, {})
                  },
                  a.key
                );
              }) })
            ]
          }
        ),
        /* @__PURE__ */ jsxs("div", { style: { flex: 1, minHeight: 0, overflowY: "auto", padding: embedded ? 0 : 4, display: "flex", flexDirection: "column", gap: 2 }, children: [
          rows.length === 0 && /* @__PURE__ */ jsx("div", { style: { padding: "28px 12px", fontSize: 12, color: c.sub, textAlign: "center", borderRadius: 14, background: c.hover }, children: L.layers.empty }),
          items.map((item) => {
            if (item.kind === "group") {
              const { id, members: members2 } = item;
              const open = openGroups.has(id);
              const isSel2 = members2.every((m) => selected[m.id]);
              const hidden2 = members2.every((m) => m.opacity === 0);
              const locked = members2.every((m) => m.locked);
              return /* @__PURE__ */ jsxs(
                "div",
                {
                  onClick: () => selectGroup(id, members2),
                  className: "canvas2-layer-row",
                  "data-selected": isSel2 ? "" : void 0,
                  "data-group": "",
                  style: {
                    display: "flex",
                    alignItems: "center",
                    gap: 6,
                    padding: "5px 6px 5px 2px",
                    borderRadius: 12,
                    cursor: "pointer",
                    background: isSel2 ? c.hover : "transparent",
                    color: c.fg,
                    opacity: hidden2 ? 0.45 : 1
                  },
                  children: [
                    /* @__PURE__ */ jsx(
                      "button",
                      {
                        type: "button",
                        "aria-label": open ? L.layers.collapseGroup : L.layers.expandGroup,
                        title: open ? L.layers.collapseGroup : L.layers.expandGroup,
                        "aria-expanded": open,
                        onClick: (e) => {
                          e.stopPropagation();
                          toggleOpen(id);
                        },
                        className: "canvas2-layer-btn",
                        style: { all: "unset", cursor: "pointer", display: "inline-grid", placeItems: "center", width: 18, height: 26, borderRadius: 6, color: c.sub },
                        children: open ? /* @__PURE__ */ jsx(ChevronDownIcon, {}) : /* @__PURE__ */ jsx(ChevronRightIcon, {})
                      }
                    ),
                    /* @__PURE__ */ jsx("span", { className: "canvas2-layer-thumb", style: { width: 32, height: 32, flexShrink: 0, display: "inline-grid", placeItems: "center", borderRadius: 6, background: c.hover, color: c.sub }, children: /* @__PURE__ */ jsx(GroupIcon, {}) }),
                    /* @__PURE__ */ jsx(
                      "span",
                      {
                        style: {
                          flex: 1,
                          minWidth: 0,
                          fontSize: 13,
                          fontWeight: isSel2 ? 600 : 500,
                          whiteSpace: "nowrap",
                          overflow: "hidden",
                          textOverflow: "ellipsis"
                        },
                        children: groupName(members2, L.layers)
                      }
                    ),
                    /* @__PURE__ */ jsx("span", { className: "canvas2-layer-count", style: { flexShrink: 0, fontSize: 12, color: c.sub, paddingRight: 4 }, children: L.layers.groupCount(members2.length) }),
                    !viewMode && /* @__PURE__ */ jsxs("span", { className: "canvas2-layer-actions", style: { display: "inline-flex", flexShrink: 0 }, children: [
                      iconBtn(hidden2 ? L.layers.show : L.layers.hide, () => toggleGroupVisibility(members2), hidden2 ? /* @__PURE__ */ jsx(EyeOffIcon, {}) : /* @__PURE__ */ jsx(EyeIcon, {})),
                      iconBtn(locked ? L.layers.unlock : L.layers.lock, () => toggleGroupLock(members2), locked ? /* @__PURE__ */ jsx(LockIcon, {}) : /* @__PURE__ */ jsx(UnlockIcon, {})),
                      iconBtn(L.layers.delete, () => removeGroup(members2), /* @__PURE__ */ jsx(TrashIcon, {}), true)
                    ] })
                  ]
                },
                `group:${id}`
              );
            }
            const { el, depth } = item;
            const isSel = !!selected[el.id];
            const hidden = el.opacity === 0;
            return /* @__PURE__ */ jsxs(
              "div",
              {
                draggable: !viewMode,
                onDragStart: () => {
                  if (!viewMode) dragId.current = el.id;
                },
                onDragOver: (e) => e.preventDefault(),
                onDrop: () => {
                  if (!viewMode) handleDrop(el.id);
                },
                onClick: () => selectOnCanvas(el.id),
                className: "canvas2-layer-row",
                "data-selected": isSel ? "" : void 0,
                style: {
                  display: "flex",
                  alignItems: "center",
                  gap: 10,
                  // Dentro de un grupo desplegado, sangrada bajo él.
                  padding: depth ? "5px 6px 5px 30px" : "5px 6px",
                  borderRadius: 12,
                  cursor: "pointer",
                  // Seleccionada = relleno cálido y peso, no una losa de tinta:
                  // la lista se lee de un vistazo sin que una fila grite.
                  background: isSel ? c.hover : "transparent",
                  color: c.fg,
                  opacity: hidden ? 0.45 : 1
                },
                children: [
                  /* @__PURE__ */ jsx("span", { className: "canvas2-layer-thumb", style: { width: 32, height: 32, flexShrink: 0, display: "inline-grid", placeItems: "center", borderRadius: 0, overflow: "hidden", background: c.hover, color: c.sub }, children: thumb(el) ? /* @__PURE__ */ jsx(
                    "img",
                    {
                      src: thumb(el),
                      alt: "",
                      draggable: false,
                      style: { width: 32, height: 32, objectFit: "cover", display: "block" }
                    }
                  ) : typeIcon(el.type) }),
                  /* @__PURE__ */ jsx(
                    "span",
                    {
                      style: {
                        flex: 1,
                        minWidth: 0,
                        fontSize: 13,
                        fontWeight: isSel ? 600 : 400,
                        whiteSpace: "nowrap",
                        overflow: "hidden",
                        textOverflow: "ellipsis"
                      },
                      children: displayName(el, L.layers)
                    }
                  ),
                  !viewMode && // Las acciones salen al pasar por la fila (o si está elegida):
                  // cinco iconos en cada fila, siempre, eran el ruido del panel.
                  /* @__PURE__ */ jsxs("span", { className: "canvas2-layer-actions", style: { display: "inline-flex", flexShrink: 0 }, children: [
                    el.type === "image" && iconBtn(L.layers.useAsBackground, () => setAsBackground(api, el.id, activePageId), /* @__PURE__ */ jsx(CoverIcon, {})),
                    el.type === "image" && iconBtn(L.layers.extendToPage, () => extendToPage(api, el.id, activePageId), /* @__PURE__ */ jsx(StretchIcon, {})),
                    iconBtn(
                      hidden ? L.layers.show : L.layers.hide,
                      () => toggleVisibility(el),
                      hidden ? /* @__PURE__ */ jsx(EyeOffIcon, {}) : /* @__PURE__ */ jsx(EyeIcon, {})
                    ),
                    iconBtn(
                      el.locked ? L.layers.unlock : L.layers.lock,
                      () => patch(el.id, { locked: !el.locked }),
                      el.locked ? /* @__PURE__ */ jsx(LockIcon, {}) : /* @__PURE__ */ jsx(UnlockIcon, {})
                    ),
                    iconBtn(L.layers.delete, () => remove(el.id), /* @__PURE__ */ jsx(TrashIcon, {}), true)
                  ] })
                ]
              },
              el.id
            );
          })
        ] }),
        /* @__PURE__ */ jsxs(
          "div",
          {
            onDoubleClick: () => {
              if (viewMode || !frame || frame.type !== "frame") return;
              setRenamingPage(frame.name ?? "");
            },
            title: viewMode ? void 0 : L.layers.renameHint,
            className: "canvas2-layer-page",
            style: {
              display: "flex",
              alignItems: "center",
              gap: 10,
              marginTop: 10,
              padding: "8px 12px",
              borderRadius: 999,
              background: c.hover,
              fontSize: 12,
              color: c.sub,
              cursor: "default"
            },
            children: [
              /* @__PURE__ */ jsx("span", { style: { width: 16, display: "inline-flex", justifyContent: "center" }, children: /* @__PURE__ */ jsx(FrameIcon, {}) }),
              renamingPage !== null ? /* @__PURE__ */ jsx(
                "input",
                {
                  autoFocus: true,
                  value: renamingPage,
                  onChange: (e) => setRenamingPage(e.target.value),
                  onKeyDown: (e) => {
                    if (e.key === "Enter" && !isComposing(e)) {
                      if (renamingPage.trim()) renamePage(api, activePageId, renamingPage.trim());
                      setRenamingPage(null);
                    }
                    if (e.key === "Escape") setRenamingPage(null);
                  },
                  onBlur: () => {
                    if (renamingPage.trim()) renamePage(api, activePageId, renamingPage.trim());
                    setRenamingPage(null);
                  },
                  style: {
                    flex: 1,
                    minWidth: 0,
                    padding: "2px 8px",
                    borderRadius: 999,
                    border: "none",
                    background: c.bg,
                    color: c.fg,
                    fontSize: 12,
                    fontFamily: PANEL_FONT
                  }
                }
              ) : /* @__PURE__ */ jsx("span", { style: { flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis" }, children: frame && frame.type === "frame" ? displayPageName(frame.name, L.pages) : L.pages.untitled })
            ]
          }
        )
      ]
    }
  );
}
function CloseButton({ label, onClick }) {
  return /* @__PURE__ */ jsx("button", { type: "button", className: "canvas2-resource-close", "aria-label": label, title: label, onClick, children: /* @__PURE__ */ jsx("svg", { viewBox: "0 0 24 24", width: "16", height: "16", fill: "none", stroke: "currentColor", strokeWidth: "1.8", strokeLinecap: "round", "aria-hidden": "true", children: /* @__PURE__ */ jsx("path", { d: "M6 6l12 12M18 6L6 18" }) }) });
}
function PanelFrame({ id, panel, heading, closeLabel, onClose }) {
  return /* @__PURE__ */ jsxs("section", { id, className: "canvas2-resource-panel", role: "region", "aria-label": panel.title, children: [
    /* @__PURE__ */ jsxs("header", { className: "canvas2-resource-heading", children: [
      heading ?? /* @__PURE__ */ jsx("span", { children: panel.title }),
      /* @__PURE__ */ jsx(CloseButton, { label: closeLabel, onClick: onClose })
    ] }),
    /* @__PURE__ */ jsx("div", { className: "canvas2-workspace-panel", "data-bleed": panel.bleed ? "" : void 0, children: panel.content })
  ] });
}
const ORDER = ["design", "elements", "text", "brand", "components", "library", "layers"];
function DesignWorkspace({ panels, actions = [], openPanel, onOpenPanelChange, closeLabel = "Cerrar", label }) {
  const id = useId();
  const active = panels.find((panel) => panel.id === openPanel);
  const main = ORDER.map((key) => panels.find((panel) => panel.id === key)).filter((p) => Boolean(p));
  const rest = panels.filter((panel) => !ORDER.includes(panel.id));
  const button = (panel) => /* @__PURE__ */ jsxs(
    "button",
    {
      type: "button",
      "aria-pressed": panel.id === (active == null ? void 0 : active.id),
      "aria-controls": panel.id === (active == null ? void 0 : active.id) ? id : void 0,
      onClick: () => onOpenPanelChange(panel.id === (active == null ? void 0 : active.id) ? null : panel.id),
      children: [
        panel.icon,
        /* @__PURE__ */ jsx("span", { children: panel.title })
      ]
    },
    panel.id
  );
  return /* @__PURE__ */ jsxs(Fragment$1, { children: [
    /* @__PURE__ */ jsxs("div", { className: "canvas2-workspace-tabs", role: "toolbar", "aria-orientation": "vertical", "aria-label": label, children: [
      main.map(button),
      actions.map((action) => /* @__PURE__ */ jsxs("button", { type: "button", "aria-pressed": action.pressed ?? void 0, onClick: action.onSelect, children: [
        action.icon,
        /* @__PURE__ */ jsx("span", { children: action.label })
      ] }, action.id)),
      main.length > 0 && rest.length > 0 && /* @__PURE__ */ jsx("i", { className: "canvas2-rail-space", "aria-hidden": "true" }),
      rest.map(button)
    ] }),
    active && /* @__PURE__ */ jsx(PanelFrame, { id, panel: active, closeLabel, onClose: () => onOpenPanelChange(null) })
  ] });
}
const WORKSPACE_STORAGE_KEY = "pm-canvas-workspace-v2";
function readWorkspace(fallback = "excalidraw") {
  try {
    const saved = localStorage.getItem(WORKSPACE_STORAGE_KEY);
    if (CANVAS_WORKSPACES.includes(saved ?? "")) return saved;
  } catch {
  }
  return fallback;
}
const FOLDED_STORAGE_KEY = "pm-canvas-dock-plegado";
function readFolded() {
  try {
    return JSON.parse(localStorage.getItem(FOLDED_STORAGE_KEY) ?? "") || {};
  } catch {
    return {};
  }
}
function saveFolded(folded) {
  try {
    localStorage.setItem(FOLDED_STORAGE_KEY, JSON.stringify(folded));
  } catch {
  }
}
function saveWorkspace(workspace) {
  try {
    localStorage.setItem(WORKSPACE_STORAGE_KEY, workspace);
  } catch {
  }
}
const GROUPS = [["design", "brand", "text"], ["components", "library", "elements"]];
function AdvancedWorkspace({ panels, actions = [], openPanel, onOpenPanelChange, collapseLabel = "Plegar", expandLabel = "Desplegar" }) {
  const [chosen, setChosen] = useState({});
  const [shut, setShut] = useState(readFolded);
  useEffect(() => saveFolded(shut), [shut]);
  const known = GROUPS.flat();
  const groups = [
    ...GROUPS.map((ids) => ids.map((id) => panels.find((panel) => panel.id === id)).filter((p) => Boolean(p))),
    [...panels.filter((panel) => panel.id === "layers"), ...panels.filter((panel) => panel.id !== "layers" && !known.includes(panel.id))]
  ];
  const wanted = openPanel ? groups.findIndex((group) => group.some((panel) => panel.id === openPanel)) : -1;
  useEffect(() => {
    if (wanted < 0 || !openPanel) return;
    setChosen((prev) => prev[wanted] === openPanel ? prev : { ...prev, [wanted]: openPanel });
    setShut((prev) => prev[wanted] ? { ...prev, [wanted]: false } : prev);
  }, [wanted, openPanel]);
  return /* @__PURE__ */ jsx("div", { className: "canvas2-advanced-panels", children: groups.map((group, index) => {
    const extra = index === 1 ? actions : [];
    if (!group.length && !extra.length) return null;
    const active = group.find((panel) => panel.id === chosen[index]) ?? group[0];
    const closed = Boolean(shut[index]);
    return /* @__PURE__ */ jsxs("section", { className: "canvas2-dock-group", "data-grow": index === 2 ? "" : void 0, "data-shut": closed ? "" : void 0, children: [
      /* @__PURE__ */ jsxs("div", { className: "canvas2-dock-tabs", children: [
        /* @__PURE__ */ jsxs("div", { children: [
          group.map((panel) => /* @__PURE__ */ jsx(
            "button",
            {
              type: "button",
              "aria-pressed": !closed && (active == null ? void 0 : active.id) === panel.id,
              onClick: () => {
                setChosen((prev) => ({ ...prev, [index]: panel.id }));
                setShut((prev) => ({ ...prev, [index]: false }));
                onOpenPanelChange == null ? void 0 : onOpenPanelChange(panel.id);
              },
              children: panel.title
            },
            panel.id
          )),
          extra.map((action) => /* @__PURE__ */ jsx(
            "button",
            {
              type: "button",
              "aria-pressed": action.pressed ?? void 0,
              onClick: action.onSelect,
              children: action.label
            },
            action.id
          ))
        ] }),
        active && /* @__PURE__ */ jsx(
          "button",
          {
            type: "button",
            className: "canvas2-dock-fold",
            "aria-expanded": !closed,
            "aria-label": `${closed ? expandLabel : collapseLabel}: ${active.title}`,
            title: closed ? expandLabel : collapseLabel,
            onClick: () => setShut((prev) => ({ ...prev, [index]: !closed })),
            children: /* @__PURE__ */ jsx("svg", { viewBox: "0 0 24 24", width: "14", height: "14", fill: "none", stroke: "currentColor", strokeWidth: "1.8", strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": "true", children: /* @__PURE__ */ jsx("path", { d: "M6 9l6 6 6-6" }) })
          }
        )
      ] }),
      active && !closed && /* @__PURE__ */ jsx(
        "div",
        {
          className: "canvas2-workspace-panel",
          role: "region",
          "aria-label": active.title,
          "data-bleed": active.bleed ? "" : void 0,
          children: active.content
        }
      )
    ] }, index);
  }) });
}
const INSERT = ["components", "library"];
const DESIGN = ["design", "brand", "layers"];
function ExcalidrawWorkspace({ panels, actions = [], openPanel, onOpenPanelChange, onWidth, closeLabel = "Cerrar", label, insertLabel = "Insertar", designLabel = "Diseño" }) {
  const id = useId();
  const pillRef = useRef(null);
  const last = useRef({});
  const pick = (ids) => ids.map((key) => panels.find((panel) => panel.id === key)).filter((p) => Boolean(p));
  const insert = pick(INSERT);
  const design = pick(DESIGN);
  const known = [...INSERT, ...DESIGN];
  const groups = [
    ...insert.length ? [{ id: "insert", title: insert.length + actions.length > 1 ? insertLabel : insert[0].title, panels: insert, actions }] : [],
    ...design.length ? [{ id: "design", title: design.length > 1 ? designLabel : design[0].title, panels: design, actions: [] }] : [],
    ...panels.filter((panel) => !known.includes(panel.id)).map((panel) => ({ id: panel.id, title: panel.title, panels: [panel], actions: [] }))
  ];
  const active = panels.find((panel) => panel.id === openPanel);
  const group = active && groups.find((g) => g.panels.includes(active));
  if (active && group) last.current[group.id] = active.id;
  useLayoutEffect(() => {
    const el = pillRef.current;
    if (!el || !onWidth) return;
    const report = () => onWidth(el.offsetWidth);
    report();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(report);
    observer.observe(el);
    return () => observer.disconnect();
  }, [onWidth]);
  const open = (g) => {
    if (g === group) {
      onOpenPanelChange(null);
      return;
    }
    onOpenPanelChange((g.panels.find((panel) => panel.id === last.current[g.id]) ?? g.panels[0]).id);
  };
  return /* @__PURE__ */ jsxs(Fragment$1, { children: [
    /* @__PURE__ */ jsxs("div", { ref: pillRef, className: "canvas2-panel-pill", role: "toolbar", "aria-label": label, children: [
      groups.map((g) => /* @__PURE__ */ jsx(
        "button",
        {
          type: "button",
          "aria-pressed": g === group,
          "aria-controls": g === group ? id : void 0,
          onClick: () => open(g),
          children: g.title
        },
        g.id
      )),
      !insert.length && actions.map((action) => /* @__PURE__ */ jsx(
        "button",
        {
          type: "button",
          "aria-pressed": action.pressed ?? void 0,
          onClick: action.onSelect,
          children: action.label
        },
        action.id
      ))
    ] }),
    active && group && /* @__PURE__ */ jsx(
      PanelFrame,
      {
        id,
        panel: active,
        closeLabel,
        onClose: () => onOpenPanelChange(null),
        heading: group.panels.length + group.actions.length > 1 ? /* @__PURE__ */ jsxs("div", { className: "canvas2-resource-tabs", children: [
          group.panels.map((panel) => /* @__PURE__ */ jsx(
            "button",
            {
              type: "button",
              "aria-pressed": panel.id === active.id,
              onClick: () => onOpenPanelChange(panel.id),
              children: panel.title
            },
            panel.id
          )),
          group.actions.map((action) => /* @__PURE__ */ jsx(
            "button",
            {
              type: "button",
              "aria-pressed": action.pressed ?? void 0,
              onClick: action.onSelect,
              children: action.label
            },
            action.id
          ))
        ] }) : void 0
      }
    )
  ] });
}
function MobilePanels({ panels, actions = [], openPanel, onOpenPanelChange, closeLabel = "Cerrar" }) {
  const id = useId();
  const active = panels.find((panel) => panel.id === openPanel);
  const sheet = useRef(null);
  const close = useRef(onOpenPanelChange);
  close.current = onOpenPanelChange;
  const open = Boolean(active);
  useEffect(() => {
    const el = sheet.current;
    const canvas = el == null ? void 0 : el.closest(".canvas2-workspace");
    if (!open || !el || !canvas) return;
    const hidden = () => getComputedStyle(el).visibility === "hidden";
    const onKey = (e) => {
      const target = e.target;
      if (e.key !== "Escape" || isTypingTarget(e.target) || hidden()) return;
      if (target !== document.body && !canvas.contains(target)) return;
      e.preventDefault();
      e.stopPropagation();
      close.current(null);
    };
    let outside = false;
    const onDown = (e) => {
      const target = e.target;
      outside = canvas.contains(target) && !el.contains(target) && !target.closest(".canvas2-panels-button") && !hidden();
    };
    const onUp = () => {
      if (outside) close.current(null);
    };
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("pointerdown", onDown, true);
    window.addEventListener("pointerup", onUp);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("pointerdown", onDown, true);
      window.removeEventListener("pointerup", onUp);
    };
  }, [open]);
  if (!active) return null;
  return /* @__PURE__ */ jsxs("section", { ref: sheet, className: "canvas2-mobile-sheet", role: "region", "aria-label": active.title, children: [
    /* @__PURE__ */ jsxs("header", { children: [
      /* @__PURE__ */ jsxs("div", { className: "canvas2-mobile-tabs", children: [
        panels.map((panel) => /* @__PURE__ */ jsx(
          "button",
          {
            type: "button",
            "aria-pressed": panel.id === active.id,
            "aria-controls": id,
            ref: (el) => {
              var _a;
              if (el && panel.id === active.id) (_a = el.scrollIntoView) == null ? void 0 : _a.call(el, { inline: "nearest", block: "nearest" });
            },
            onClick: () => onOpenPanelChange(panel.id),
            children: panel.title
          },
          panel.id
        )),
        actions.map((action) => /* @__PURE__ */ jsx("button", { type: "button", onClick: () => {
          onOpenPanelChange(null);
          action.onSelect();
        }, children: action.label }, action.id))
      ] }),
      /* @__PURE__ */ jsx(CloseButton, { label: closeLabel, onClick: () => onOpenPanelChange(null) })
    ] }),
    /* @__PURE__ */ jsx("div", { id, className: "canvas2-workspace-panel", "data-bleed": active.bleed ? "" : void 0, children: active.content })
  ] });
}
function WorkspaceLayout({
  children,
  className,
  workspace,
  panels,
  theme = "light",
  labels,
  narrow = false,
  actions = [],
  chrome,
  openPanel,
  onOpenPanelChange
}) {
  const all = mergeLabels(labels);
  const L = all.workspace;
  const c = palette[theme];
  const [pill, setPill] = useState(0);
  const open = { openPanel, onOpenPanelChange };
  const sheet = narrow && panels.some((panel) => panel.id === openPanel);
  return /* @__PURE__ */ jsx(
    "div",
    {
      className: `canvas2-workspace ${className ?? ""}`,
      "data-workspace": workspace,
      "data-theme": theme,
      "data-panel-collapsed": !panels.length ? "" : void 0,
      "data-narrow": narrow ? "" : void 0,
      "data-panel-sheet": sheet ? "" : void 0,
      style: {
        "--workspace-bg": c.bg,
        "--workspace-fg": c.fg,
        "--workspace-border": c.border,
        "--workspace-hover": c.hover,
        "--workspace-accent": c.active,
        "--workspace-accent-fg": c.activeFg,
        "--workspace-sub": c.sub,
        "--workspace-shadow": ISLAND_SHADOW[theme],
        "--workspace-pop-shadow": POPOVER_SHADOW[theme],
        "--c2-panel": `${(chrome == null ? void 0 : chrome.panel) ?? 320}px`,
        "--c2-left": `${(chrome == null ? void 0 : chrome.left) ?? 0}px`,
        "--c2-right": `${(chrome == null ? void 0 : chrome.right) ?? 0}px`,
        "--c2-pill": `${workspace === "excalidraw" && !narrow && panels.length ? pill : 0}px`,
        colorScheme: theme,
        fontFamily: PANEL_FONT
      },
      children: /* @__PURE__ */ jsxs("div", { className: "canvas2-workspace-body", children: [
        /* @__PURE__ */ jsx(
          "aside",
          {
            className: "canvas2-workspace-sidebar",
            "aria-label": L.panels,
            hidden: workspace === "slides" || (narrow ? !sheet : !actions.length && !panels.length),
            children: workspace === "slides" ? null : narrow ? /* @__PURE__ */ jsx(MobilePanels, { panels, actions, ...open, closeLabel: all.library.close }) : workspace === "excalidraw" ? /* @__PURE__ */ jsx(
              ExcalidrawWorkspace,
              {
                panels,
                actions,
                ...open,
                onWidth: setPill,
                label: L.panels,
                insertLabel: L.insertGroup,
                designLabel: L.designGroup,
                closeLabel: all.library.close
              }
            ) : workspace === "design" ? /* @__PURE__ */ jsx(DesignWorkspace, { panels, actions, ...open, label: L.panels, closeLabel: all.library.close }) : /* @__PURE__ */ jsx(AdvancedWorkspace, { panels, actions, ...open, collapseLabel: L.collapsePanel, expandLabel: L.expandPanel })
          }
        ),
        /* @__PURE__ */ jsx("div", { className: "canvas2-workspace-surface", children })
      ] })
    }
  );
}
const icon = (d) => /* @__PURE__ */ jsx(
  "svg",
  {
    viewBox: "0 0 24 24",
    width: "16",
    height: "16",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: "1.7",
    strokeLinecap: "round",
    strokeLinejoin: "round",
    "aria-hidden": "true",
    children: /* @__PURE__ */ jsx("path", { d })
  }
);
function AdvancedChrome({ api, root, labels, pages: withPages, pageSize, activePageId, onActiveChange, viewMode }) {
  const L = labels;
  const names = useRef(L.pages);
  names.current = L.pages;
  const [{ pages, zoom }, setSnapshot] = useState(() => {
    var _a;
    return { pages: withPages ? listPages(api, L.pages) : [], zoom: ((_a = api.getAppState().zoom) == null ? void 0 : _a.value) ?? 1 };
  });
  const [renaming, setRenaming] = useState(null);
  const tabsRef = useRef(null);
  useEffect(() => {
    let last2 = null;
    const read = () => {
      var _a;
      const elements = api.getSceneElements();
      const nextZoom = ((_a = api.getAppState().zoom) == null ? void 0 : _a.value) ?? 1;
      const changed = elements !== last2;
      last2 = elements;
      setSnapshot((prev) => {
        const next = changed && withPages ? listPages(api, names.current) : prev.pages;
        const same = next === prev.pages || JSON.stringify(next) === JSON.stringify(prev.pages);
        return same && nextZoom === prev.zoom ? prev : { pages: same ? prev.pages : next, zoom: nextZoom };
      });
    };
    read();
    return api.onChange(read);
  }, [api, withPages]);
  useEffect(() => {
    var _a, _b, _c;
    (_c = (_b = (_a = tabsRef.current) == null ? void 0 : _a.querySelector('[aria-pressed="true"]')) == null ? void 0 : _b.scrollIntoView) == null ? void 0 : _c.call(_b, { inline: "nearest", block: "nearest" });
  }, [activePageId, pages.length]);
  const select = (id) => {
    onActiveChange(id);
    goToPage(api, id);
  };
  const commit = () => {
    if (renaming == null ? void 0 : renaming.value.trim()) renamePage(api, renaming.id, renaming.value.trim());
    setRenaming(null);
  };
  const index = pages.findIndex((page) => page.id === activePageId);
  const active = index < 0 ? null : pages[index];
  const last = pages[pages.length - 1];
  const button = (label, path, onClick) => /* @__PURE__ */ jsx("button", { type: "button", "aria-label": label, title: label, onClick, children: icon(path) });
  return /* @__PURE__ */ jsxs("div", { className: "canvas2-adv", "data-readonly": viewMode ? "" : void 0, children: [
    /* @__PURE__ */ jsx("div", { className: "canvas2-adv-bar", children: !viewMode && /* @__PURE__ */ jsxs(Fragment$1, { children: [
      /* @__PURE__ */ jsx("span", { className: "canvas2-adv-idle", children: L.workspace.nothingSelected }),
      /* @__PURE__ */ jsxs("span", { className: "canvas2-adv-undo", children: [
        button(L.slides.undo, "M9 14L4 9l5-5M4 9h10a6 6 0 010 12h-3", () => runCanvasKey(root.current, "undo")),
        button(L.slides.redo, "M15 14l5-5-5-5M20 9H10a6 6 0 000 12h3", () => runCanvasKey(root.current, "redo"))
      ] })
    ] }) }),
    !viewMode && /* @__PURE__ */ jsx("div", { className: "canvas2-adv-tools" }),
    withPages && /* @__PURE__ */ jsxs("div", { className: "canvas2-adv-tabs", children: [
      /* @__PURE__ */ jsx("div", { ref: tabsRef, role: "toolbar", "aria-label": L.slides.panels, children: pages.map((page) => (renaming == null ? void 0 : renaming.id) === page.id ? /* @__PURE__ */ jsx(
        "input",
        {
          autoFocus: true,
          "aria-label": L.pages.rename,
          value: renaming.value,
          onFocus: (e) => e.currentTarget.select(),
          onChange: (e) => setRenaming({ id: page.id, value: e.target.value }),
          onKeyDown: (e) => {
            e.stopPropagation();
            if (e.key === "Enter" && !isComposing(e)) commit();
            if (e.key === "Escape") setRenaming(null);
          },
          onBlur: commit
        },
        page.id
      ) : /* @__PURE__ */ jsxs(
        "button",
        {
          type: "button",
          "aria-pressed": page.id === activePageId,
          title: viewMode || page.locked ? void 0 : L.layers.renameHint,
          onClick: () => select(page.id),
          onDoubleClick: () => {
            if (!viewMode && !page.locked) setRenaming({ id: page.id, value: displayPageName(page.name, L.pages) });
          },
          children: [
            displayPageName(page.name, L.pages),
            page.locked && /* @__PURE__ */ jsx(LockIcon, {})
          ]
        },
        page.id
      )) }),
      !viewMode && /* @__PURE__ */ jsx(
        "button",
        {
          type: "button",
          className: "canvas2-adv-add",
          "aria-label": L.pages.addAtEnd,
          title: L.pages.addAtEnd,
          onClick: () => select(addPage(api, last ? { width: last.width, height: last.height } : pageSize, { names: L.pages })),
          children: /* @__PURE__ */ jsx(PlusIcon, {})
        }
      )
    ] }),
    /* @__PURE__ */ jsxs("div", { className: "canvas2-adv-status", children: [
      button(L.slides.zoomOut, "M6 12h12", () => runCanvasKey(root.current, "zoomOut")),
      /* @__PURE__ */ jsxs(
        "button",
        {
          type: "button",
          className: "canvas2-adv-zoom",
          title: L.slides.zoomFit,
          onClick: () => {
            if (activePageId) goToPage(api, activePageId);
          },
          children: [
            Math.round(zoom * 100),
            " %"
          ]
        }
      ),
      button(L.slides.zoomIn, "M12 6v12M6 12h12", () => runCanvasKey(root.current, "zoomIn")),
      active && /* @__PURE__ */ jsx(Fragment$1, { children: /* @__PURE__ */ jsxs("span", { children: [
        L.workspace.pageOf(index + 1, pages.length),
        ": ",
        Math.round(active.width),
        " × ",
        Math.round(active.height),
        " px"
      ] }) }),
      pages.length > 1 && /* @__PURE__ */ jsxs("button", { type: "button", className: "canvas2-adv-all", onClick: () => fitAllPages(api), children: [
        /* @__PURE__ */ jsx(FitAllIcon, {}),
        L.pages.fitAll
      ] })
    ] })
  ] });
}
const RAIL = 84;
const GAP = 12;
const TOOLS = 42;
const OPTIONS_BAR = 42;
const PAGE_TABS = 32;
const STATUS_BAR = 28;
const PAGE_LABEL = 34;
const isCompactWidth = (width) => width < 1100;
const isWideWidth = (width) => width >= 1800;
const SHEET = 0.46;
function workspaceChrome(s) {
  if (s.narrow) {
    if (s.height < 500) return { panel: 0, left: 0, right: 0, insets: null };
    const bottom = s.panelOpen ? Math.round(s.height * SHEET) + GAP : s.viewMode ? 84 : 156;
    const top = s.viewMode ? 60 : s.panelOpen ? 62 + PAGE_LABEL : 112 + PAGE_LABEL;
    return { panel: 0, left: 0, right: 0, insets: { top, right: GAP, bottom, left: GAP } };
  }
  const label = s.viewMode ? 0 : PAGE_LABEL;
  const strip = s.compact && s.panelOpen ? 128 : 76;
  if (s.workspace === "design") {
    const panel2 = s.compact ? 296 : s.wide ? 340 : 320;
    const left = s.hasPanels ? RAIL + (s.panelOpen ? panel2 : 0) : 0;
    return { panel: panel2, left, right: 0, insets: { top: 60 + label, right: 16, bottom: strip, left: left + 16 } };
  }
  if (s.workspace === "advanced") {
    const panel2 = s.compact ? 272 : 300;
    const left = s.viewMode ? 0 : TOOLS;
    const right2 = s.hasPanels ? panel2 + 2 : 0;
    return {
      panel: panel2,
      left,
      right: right2,
      insets: { top: OPTIONS_BAR + PAGE_TABS + label + 8, right: right2 + 16, bottom: STATUS_BAR + 16, left: left + 16 }
    };
  }
  const panel = s.compact ? 316 : 340;
  const right = s.panelOpen ? panel + GAP : 0;
  return {
    panel,
    left: 0,
    right,
    insets: { top: 60 + label, right: right + 16, bottom: strip, left: s.viewMode ? 16 : 76 }
  };
}
const MIN_ZOOM = 0.1;
const MAX_ZOOM = 30;
const SLIDE_COVERAGE = 0.94;
function fitBoxInRect(box, rect, coverage = SLIDE_COVERAGE) {
  const zoomRaw = Math.min(
    rect.width * coverage / Math.max(1, box.width),
    rect.height * coverage / Math.max(1, box.height)
  );
  const zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoomRaw));
  return {
    zoom,
    scrollX: (rect.left + rect.width / 2) / zoom - (box.x + box.width / 2),
    scrollY: (rect.top + rect.height / 2) / zoom - (box.y + box.height / 2)
  };
}
function boxOnScreen(box, view) {
  return {
    left: (box.x + view.scrollX) * view.zoom,
    top: (box.y + view.scrollY) * view.zoom,
    width: box.width * view.zoom,
    height: box.height * view.zoom
  };
}
function currentViewport(api) {
  var _a;
  const s = api.getAppState();
  return { scrollX: s.scrollX ?? 0, scrollY: s.scrollY ?? 0, zoom: ((_a = s.zoom) == null ? void 0 : _a.value) ?? 1 };
}
function pageBox(api, pageId) {
  const f = api.getSceneElements().find((e) => e.id === pageId && e.type === "frame");
  return f ? { x: f.x, y: f.y, width: f.width, height: f.height } : null;
}
function fitPageInRect(api, pageId, rect, coverage = SLIDE_COVERAGE) {
  const box = pageBox(api, pageId);
  if (!box || rect.width <= 0 || rect.height <= 0) return false;
  const view = fitBoxInRect(box, rect, coverage);
  api.updateScene({
    appState: {
      scrollX: view.scrollX,
      scrollY: view.scrollY,
      zoom: { value: view.zoom }
    },
    captureUpdate: CaptureUpdateAction.NEVER
  });
  return true;
}
const EMPTY = { slides: [], hasSelection: false, activeTool: "selection", zoom: 1 };
function useDeck(api, names) {
  const [state, setState] = useState(EMPTY);
  const namesRef = useRef(names);
  namesRef.current = names;
  const keyRef = useRef("");
  useEffect(() => {
    var _a;
    if (!api) return;
    let lastElements = null;
    let frameList = [];
    let lastFrameVersions = -1;
    let slides = [];
    let slidesKey = "";
    const refresh = () => {
      var _a2, _b;
      const elements = api.getSceneElements();
      const frameVersions = elements === lastElements ? frameList.reduce((sum, f) => sum + f.version, 0) : -2;
      if (elements !== lastElements || frameVersions !== lastFrameVersions) {
        lastElements = elements;
        const frameElements = elements.filter((e) => e.type === "frame");
        frameList = frameElements;
        lastFrameVersions = frameList.reduce((sum, f) => sum + f.version, 0);
        const frames2 = new Map(frameElements.map((f) => [f.id, f]));
        slides = listPages(api, namesRef.current).map((p) => ({
          ...p,
          skipped: isSkippedFrame(frames2.get(p.id))
        }));
        slidesKey = slides.map((s) => `${s.id}:${s.name}:${s.width}x${s.height}@${Math.round(s.x)},${Math.round(s.y)}:${s.skipped ? 1 : 0}`).join("|");
      }
      const appState = api.getAppState();
      const hasSelection = Object.values(appState.selectedElementIds ?? {}).some(Boolean);
      const activeTool = String(((_a2 = appState.activeTool) == null ? void 0 : _a2.type) ?? "selection");
      const zoom = ((_b = appState.zoom) == null ? void 0 : _b.value) ?? 1;
      const key = [slidesKey, hasSelection, activeTool, Math.round(zoom * 100)].join("#");
      if (key === keyRef.current) return;
      keyRef.current = key;
      setState({ slides, hasSelection, activeTool, zoom });
    };
    refresh();
    const offChange = api.onChange(refresh);
    const offScroll = (_a = api.onScrollChange) == null ? void 0 : _a.call(api, refresh);
    return () => {
      offChange();
      offScroll == null ? void 0 : offScroll();
    };
  }, [api]);
  return state;
}
function Icon({ children, size = 18, fill = "none", stroke: stroke2 = 1.7 }) {
  return /* @__PURE__ */ jsx(
    "svg",
    {
      width: size,
      height: size,
      viewBox: "0 0 24 24",
      fill,
      stroke: "currentColor",
      strokeWidth: stroke2,
      strokeLinecap: "round",
      strokeLinejoin: "round",
      "aria-hidden": "true",
      focusable: "false",
      style: { display: "block", flexShrink: 0 },
      children
    }
  );
}
const P = (d) => /* @__PURE__ */ jsx("path", { d });
const SlidesIcon = {
  search: () => /* @__PURE__ */ jsxs(Icon, { children: [
    /* @__PURE__ */ jsx("circle", { cx: "11", cy: "11", r: "7" }),
    P("M20 20l-3.5-3.5")
  ] }),
  plus: () => /* @__PURE__ */ jsx(Icon, { stroke: 1.8, children: P("M12 5v14M5 12h14") }),
  caret: () => /* @__PURE__ */ jsx(Icon, { size: 12, stroke: 2.2, children: P("M6 9l6 6 6-6") }),
  chevronUp: () => /* @__PURE__ */ jsx(Icon, { size: 16, stroke: 2, children: P("M18 15l-6-6-6 6") }),
  chevronDown: () => /* @__PURE__ */ jsx(Icon, { size: 16, stroke: 2, children: P("M6 9l6 6 6-6") }),
  chevronLeft: () => /* @__PURE__ */ jsx(Icon, { size: 16, stroke: 2, children: P("M15 18l-6-6 6-6") }),
  chevronRight: () => /* @__PURE__ */ jsx(Icon, { size: 16, stroke: 2, children: P("M9 18l6-6-6-6") }),
  submenu: () => /* @__PURE__ */ jsx(Icon, { size: 14, stroke: 2, children: P("M9 18l6-6-6-6") }),
  undo: () => /* @__PURE__ */ jsxs(Icon, { children: [
    P("M9 14L4 9l5-5"),
    P("M4 9h10.5a5.5 5.5 0 010 11H11")
  ] }),
  redo: () => /* @__PURE__ */ jsxs(Icon, { children: [
    P("M15 14l5-5-5-5"),
    P("M20 9H9.5a5.5 5.5 0 000 11H13")
  ] }),
  zoom: () => /* @__PURE__ */ jsxs(Icon, { children: [
    /* @__PURE__ */ jsx("circle", { cx: "11", cy: "11", r: "7" }),
    P("M20 20l-3.5-3.5M11 8v6M8 11h6")
  ] }),
  cursor: () => /* @__PURE__ */ jsx(Icon, { size: 16, fill: "currentColor", stroke: 0, children: P("M5 3l14 8-6 2-2 6z") }),
  text: () => /* @__PURE__ */ jsx(Icon, { children: P("M5 6V4h14v2M12 4v16M9 20h6") }),
  image: () => /* @__PURE__ */ jsxs(Icon, { children: [
    /* @__PURE__ */ jsx("rect", { x: "3", y: "4", width: "18", height: "16", rx: "2" }),
    /* @__PURE__ */ jsx("circle", { cx: "9", cy: "10", r: "2" }),
    P("M21 17l-5-5-9 8")
  ] }),
  shape: () => /* @__PURE__ */ jsxs(Icon, { children: [
    /* @__PURE__ */ jsx("rect", { x: "3", y: "3", width: "10", height: "10", rx: "1" }),
    /* @__PURE__ */ jsx("circle", { cx: "15.5", cy: "15.5", r: "5.5" })
  ] }),
  rectangle: () => /* @__PURE__ */ jsx(Icon, { children: /* @__PURE__ */ jsx("rect", { x: "4", y: "5", width: "16", height: "14", rx: "1" }) }),
  ellipse: () => /* @__PURE__ */ jsx(Icon, { children: /* @__PURE__ */ jsx("circle", { cx: "12", cy: "12", r: "8" }) }),
  diamond: () => /* @__PURE__ */ jsx(Icon, { children: P("M12 3l9 9-9 9-9-9z") }),
  line: () => /* @__PURE__ */ jsx(Icon, { stroke: 1.8, children: P("M5 19L19 5") }),
  arrow: () => /* @__PURE__ */ jsx(Icon, { stroke: 1.8, children: P("M5 19L19 5M10 5h9v9") }),
  comment: () => /* @__PURE__ */ jsxs(Icon, { children: [
    P("M4 5h16v11H9l-5 4z"),
    P("M12 8v5M9.5 10.5h5")
  ] }),
  grid: () => /* @__PURE__ */ jsxs(Icon, { children: [
    /* @__PURE__ */ jsx("rect", { x: "4", y: "4", width: "6.5", height: "6.5", rx: "1" }),
    /* @__PURE__ */ jsx("rect", { x: "13.5", y: "4", width: "6.5", height: "6.5", rx: "1" }),
    /* @__PURE__ */ jsx("rect", { x: "4", y: "13.5", width: "6.5", height: "6.5", rx: "1" }),
    /* @__PURE__ */ jsx("rect", { x: "13.5", y: "13.5", width: "6.5", height: "6.5", rx: "1" })
  ] }),
  close: () => /* @__PURE__ */ jsx(Icon, { stroke: 1.8, children: P("M6 6l12 12M18 6L6 18") }),
  play: () => /* @__PURE__ */ jsx(Icon, { size: 14, fill: "currentColor", stroke: 0, children: P("M7 4.5l13 7.5-13 7.5z") }),
  duplicate: () => /* @__PURE__ */ jsxs(Icon, { children: [
    /* @__PURE__ */ jsx("rect", { x: "8", y: "8", width: "12", height: "12", rx: "2" }),
    P("M14 11v6M11 14h6"),
    P("M16 8V4H4v12h4")
  ] }),
  copy: () => /* @__PURE__ */ jsxs(Icon, { children: [
    /* @__PURE__ */ jsx("rect", { x: "8", y: "8", width: "12", height: "12", rx: "2" }),
    P("M16 8V4H4v12h4")
  ] }),
  trash: () => /* @__PURE__ */ jsx(Icon, { children: P("M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3") }),
  eye: () => /* @__PURE__ */ jsxs(Icon, { children: [
    P("M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"),
    /* @__PURE__ */ jsx("circle", { cx: "12", cy: "12", r: "3" })
  ] }),
  eyeOff: () => /* @__PURE__ */ jsx(Icon, { children: P("M3 3l18 18M10.6 5.1A10 10 0 0112 5c6.5 0 10 7 10 7a17 17 0 01-3.2 4.1M6.6 6.6C3.7 8.4 2 12 2 12s3.5 7 10 7a9.7 9.7 0 005.4-1.6") }),
  move: () => /* @__PURE__ */ jsx(Icon, { children: P("M8 4v16M4 8l4-4 4 4M16 20V4M12 16l4 4 4-4") }),
  toStart: () => /* @__PURE__ */ jsx(Icon, { children: P("M5 4h14M12 20V9M7 13l5-5 5 5") }),
  toEnd: () => /* @__PURE__ */ jsx(Icon, { children: P("M5 20h14M12 4v11M7 11l5 5 5-5") }),
  background: () => /* @__PURE__ */ jsx(Icon, { children: P("M12 3s6 6.5 6 11a6 6 0 01-12 0c0-4.5 6-11 6-11z") }),
  layout: () => /* @__PURE__ */ jsxs(Icon, { children: [
    /* @__PURE__ */ jsx("rect", { x: "3", y: "4", width: "18", height: "16", rx: "1" }),
    P("M3 10h18M10 10v10")
  ] }),
  transition: () => /* @__PURE__ */ jsxs(Icon, { children: [
    /* @__PURE__ */ jsx("circle", { cx: "9", cy: "12", r: "6" }),
    P("M15 6.5a6 6 0 010 11")
  ] }),
  size: () => /* @__PURE__ */ jsx(Icon, { children: /* @__PURE__ */ jsx("rect", { x: "3", y: "6", width: "18", height: "12", rx: "1" }) }),
  brand: () => /* @__PURE__ */ jsx(Icon, { children: P("M6 3h12v18l-6-4-6 4z") }),
  components: () => /* @__PURE__ */ jsxs(Icon, { stroke: 1.6, children: [
    /* @__PURE__ */ jsx("rect", { x: "3", y: "3", width: "8", height: "8" }),
    /* @__PURE__ */ jsx("rect", { x: "13", y: "3", width: "8", height: "5" }),
    /* @__PURE__ */ jsx("rect", { x: "13", y: "10", width: "8", height: "11" }),
    /* @__PURE__ */ jsx("rect", { x: "3", y: "13", width: "8", height: "8" })
  ] }),
  elements: () => /* @__PURE__ */ jsxs(Icon, { stroke: 1.6, children: [
    /* @__PURE__ */ jsx("rect", { x: "4", y: "4", width: "7", height: "7" }),
    /* @__PURE__ */ jsx("circle", { cx: "17.5", cy: "7.5", r: "3.5" }),
    P("M7.5 13.5L11 20H4z"),
    /* @__PURE__ */ jsx("rect", { x: "14", y: "14", width: "7", height: "7", rx: "3.5" })
  ] }),
  layers: () => /* @__PURE__ */ jsxs(Icon, { stroke: 1.6, children: [
    P("M12 3l9 5-9 5-9-5z"),
    P("M3 13l9 5 9-5")
  ] }),
  library: () => /* @__PURE__ */ jsx(Icon, { stroke: 1.6, children: P("M3 6h7l2 2h9v12H3z") }),
  page: () => /* @__PURE__ */ jsxs(Icon, { stroke: 1.6, children: [
    P("M6 3h8l4 4v14H6z"),
    P("M14 3v4h4")
  ] }),
  agent: () => /* @__PURE__ */ jsx(Icon, { stroke: 1.6, children: P("M12 3l2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5z") }),
  details: () => /* @__PURE__ */ jsxs(Icon, { stroke: 1.6, children: [
    /* @__PURE__ */ jsx("rect", { x: "3", y: "4", width: "18", height: "16", rx: "2" }),
    P("M15 4v16")
  ] }),
  notes: () => /* @__PURE__ */ jsxs(Icon, { children: [
    P("M5 4h14v16H5z"),
    P("M8 9h8M8 13h8M8 17h5")
  ] }),
  presenter: () => /* @__PURE__ */ jsxs(Icon, { children: [
    /* @__PURE__ */ jsx("rect", { x: "3", y: "4", width: "18", height: "12", rx: "1.5" }),
    P("M8 20h8M12 16v4")
  ] }),
  check: () => /* @__PURE__ */ jsx(Icon, { size: 16, stroke: 2, children: P("M5 12l5 5 9-10") }),
  upload: () => /* @__PURE__ */ jsxs(Icon, { children: [
    P("M12 16V4M7 9l5-5 5 5"),
    P("M4 16v3a1 1 0 001 1h14a1 1 0 001-1v-3")
  ] })
};
function panelIcon(id) {
  const map = {
    components: SlidesIcon.components,
    elements: SlidesIcon.elements,
    text: SlidesIcon.text,
    brand: SlidesIcon.brand,
    layers: SlidesIcon.layers,
    library: SlidesIcon.library,
    design: SlidesIcon.page,
    agent: SlidesIcon.agent
  };
  return (map[id] ?? SlidesIcon.components)();
}
const slideSelector = (id) => `[data-slide-id="${typeof CSS !== "undefined" && CSS.escape ? CSS.escape(id) : id.replace(/"/g, '\\"')}"]`;
function Filmstrip({
  slides,
  activeId,
  thumbs,
  labels,
  viewMode,
  onSelect,
  onContextMenu,
  onMove,
  onNewAfter,
  onDuplicate,
  onDelete,
  onMoveBy,
  onGrid,
  onCollapse
}) {
  const L = labels.slides;
  const listRef = useRef(null);
  const [drag, setDrag] = useState(null);
  const followUntil = useRef(0);
  useEffect(() => {
    var _a, _b;
    if (!activeId) return;
    (_b = (_a = listRef.current) == null ? void 0 : _a.querySelector(slideSelector(activeId))) == null ? void 0 : _b.scrollIntoView({ block: "nearest" });
  }, [activeId]);
  const focusSlide = (id) => {
    var _a;
    const thumb = (_a = listRef.current) == null ? void 0 : _a.querySelector(`${slideSelector(id)} button`);
    thumb == null ? void 0 : thumb.focus({ preventScroll: true });
    return Boolean(thumb);
  };
  useEffect(() => {
    var _a;
    if ((_a = listRef.current) == null ? void 0 : _a.contains(document.activeElement)) followUntil.current = Date.now() + 600;
  }, [activeId]);
  useEffect(() => {
    if (!activeId || Date.now() > followUntil.current) return;
    if (focusSlide(activeId)) followUntil.current = 0;
  }, [activeId, slides]);
  const onKeyDown = (e, slide, index) => {
    const ctrl = e.ctrlKey || e.metaKey;
    const go = (i) => {
      const target = slides[Math.min(slides.length - 1, Math.max(0, i))];
      if (target && target.id !== slide.id) {
        onSelect(target.id);
        focusSlide(target.id);
      }
    };
    let handled = true;
    const follow = () => {
      followUntil.current = Date.now() + 600;
    };
    const first = index === 0, last = index === slides.length - 1;
    if (ctrl && e.shiftKey && e.key === "ArrowUp") {
      if (!viewMode && !first) {
        follow();
        onMoveBy(slide.id, "up");
      }
    } else if (ctrl && e.shiftKey && e.key === "ArrowDown") {
      if (!viewMode && !last) {
        follow();
        onMoveBy(slide.id, "down");
      }
    } else if (e.key === "ArrowUp" || e.key === "ArrowLeft") go(index - 1);
    else if (e.key === "ArrowDown" || e.key === "ArrowRight") go(index + 1);
    else if (e.key === "Home") go(0);
    else if (e.key === "End") go(slides.length - 1);
    else if (ctrl && e.key.toLowerCase() === "d") {
      if (!viewMode) {
        follow();
        onDuplicate(slide.id);
      }
    } else if (ctrl && e.key.toLowerCase() === "m") {
      if (!viewMode) {
        follow();
        onNewAfter(slide.id);
      }
    } else if (e.key === "Delete" || e.key === "Backspace") {
      if (!viewMode && slides.length > 1) {
        follow();
        onDelete(slide.id);
      }
    } else if (e.key === "ContextMenu" || e.shiftKey && e.key === "F10") {
      const r = e.currentTarget.getBoundingClientRect();
      onContextMenu(slide.id, { x: r.right - 8, y: r.top + 12 });
    } else handled = false;
    if (handled) {
      e.preventDefault();
      e.stopPropagation();
    }
  };
  const dropIndexAt = (clientY) => {
    var _a;
    const items = Array.from(((_a = listRef.current) == null ? void 0 : _a.querySelectorAll("[data-slide-id]")) ?? []);
    for (let i = 0; i < items.length; i++) {
      const r = items[i].getBoundingClientRect();
      if (clientY < r.top + r.height / 2) return i;
    }
    return items.length;
  };
  return /* @__PURE__ */ jsxs("aside", { className: "canvas2-slides-filmstrip", "aria-label": L.slides, children: [
    /* @__PURE__ */ jsx("ol", { ref: listRef, className: "canvas2-slides-filmstrip-list", children: slides.map((slide, index) => {
      const active = slide.id === activeId;
      const thumb = thumbs[slide.id];
      return /* @__PURE__ */ jsxs(
        "li",
        {
          "data-slide-id": slide.id,
          className: "canvas2-slides-filmstrip-item",
          "data-drop-before": drag && drag.over === index && drag.id !== slide.id ? "" : void 0,
          "data-drop-after": drag && drag.over === slides.length && index === slides.length - 1 ? "" : void 0,
          children: [
            /* @__PURE__ */ jsx("span", { className: "canvas2-slides-filmstrip-number", "aria-hidden": "true", children: index + 1 }),
            /* @__PURE__ */ jsxs(
              "button",
              {
                type: "button",
                className: "canvas2-slides-thumb",
                "aria-label": slide.skipped ? `${L.slideN(index + 1)} · ${L.skipped}` : L.slideN(index + 1),
                "aria-current": active ? "true" : void 0,
                "data-skipped": slide.skipped ? "" : void 0,
                style: { aspectRatio: `${slide.width} / ${slide.height}` },
                onPointerDown: (e) => {
                  if (viewMode) return;
                  let over = index;
                  const strip = listRef.current.getBoundingClientRect();
                  startPointerDrag(e, {
                    onStart: () => setDrag({ id: slide.id, over }),
                    onMove: (x, y) => {
                      over = x < strip.left - LEJOS || x > strip.right + LEJOS ? index : dropIndexAt(y);
                      setDrag((d) => d && d.over !== over ? { ...d, over } : d);
                    },
                    onDrop: () => {
                      setDrag(null);
                      const from = slides.findIndex((s) => s.id === slide.id);
                      const to = over > from ? over - 1 : over;
                      if (from >= 0 && to !== from) onMove(slide.id, to);
                    },
                    onCancel: () => setDrag(null)
                  });
                },
                onClick: () => onSelect(slide.id),
                onContextMenu: (e) => {
                  if (viewMode) return;
                  e.preventDefault();
                  onSelect(slide.id);
                  onContextMenu(slide.id, { x: e.clientX, y: e.clientY });
                },
                onKeyDown: (e) => onKeyDown(e, slide, index),
                children: [
                  thumb ? /* @__PURE__ */ jsx("img", { src: thumb, alt: "", draggable: false }) : null,
                  slide.skipped && /* @__PURE__ */ jsx("span", { className: "canvas2-slides-thumb-skip", children: /* @__PURE__ */ jsx(SlidesIcon.eyeOff, {}) })
                ]
              }
            )
          ]
        },
        slide.id
      );
    }) }),
    /* @__PURE__ */ jsxs("div", { className: "canvas2-slides-filmstrip-foot", children: [
      /* @__PURE__ */ jsx("button", { type: "button", className: "canvas2-slides-icon-btn", "aria-label": L.gridView, title: L.gridView, onClick: onGrid, children: /* @__PURE__ */ jsx(SlidesIcon.grid, {}) }),
      /* @__PURE__ */ jsx("button", { type: "button", className: "canvas2-slides-icon-btn", "aria-label": L.hideFilmstrip, title: L.hideFilmstrip, onClick: onCollapse, children: /* @__PURE__ */ jsx(SlidesIcon.chevronLeft, {}) })
    ] })
  ] });
}
const ITEMS = ':scope > [role^="menuitem"]:not([disabled]), :scope > .canvas2-slides-menu-subwrap > [role^="menuitem"]:not([disabled])';
function SlidesMenu({ label, items, onClose, style, autoFocus = true, keepOpenWithin, focusRequest }) {
  const ref = useRef(null);
  const [openSub, setOpenSub] = useState(null);
  const [fitStyle, setFitStyle] = useState({});
  useLayoutEffect(() => {
    var _a;
    const el = ref.current;
    const box = (_a = (el == null ? void 0 : el.closest(".canvas2-slides")) ?? (el == null ? void 0 : el.offsetParent)) == null ? void 0 : _a.getBoundingClientRect();
    if (!el || !box) return;
    const r = el.getBoundingClientRect();
    const up = Math.max(0, Math.min(r.bottom - box.bottom + 8, r.top - box.top - 8));
    const left = Math.max(0, r.right - box.right + 8);
    if (up || left) setFitStyle({ transform: `translate(-${left}px, -${up}px)` });
  }, []);
  useEffect(() => {
    var _a;
    const opener = document.activeElement;
    const host = (_a = ref.current) == null ? void 0 : _a.closest("[data-canvas2]");
    const count = Number((host == null ? void 0 : host.dataset.slidesMenu) ?? 0) + 1;
    if (host) host.dataset.slidesMenu = String(count);
    const menu = ref.current;
    return () => {
      if (host) {
        const left = Number(host.dataset.slidesMenu ?? 1) - 1;
        if (left > 0) host.dataset.slidesMenu = String(left);
        else delete host.dataset.slidesMenu;
      }
      const focusLost = !document.activeElement || document.activeElement === document.body || (menu == null ? void 0 : menu.contains(document.activeElement));
      if (focusLost && (opener == null ? void 0 : opener.isConnected) && opener !== document.body) opener.focus({ preventScroll: true });
    };
  }, []);
  useEffect(() => {
    var _a, _b;
    if (autoFocus || focusRequest) (_b = (_a = ref.current) == null ? void 0 : _a.querySelector(ITEMS)) == null ? void 0 : _b.focus();
  }, [focusRequest]);
  useEffect(() => {
    const onDown = (e) => {
      var _a;
      const target = e.target;
      if (!ref.current || ref.current.contains(target)) return;
      if ((_a = keepOpenWithin == null ? void 0 : keepOpenWithin()) == null ? void 0 : _a.contains(target)) return;
      onClose();
    };
    document.addEventListener("pointerdown", onDown, true);
    return () => document.removeEventListener("pointerdown", onDown, true);
  }, [onClose, keepOpenWithin]);
  const onKeyDown = (e) => {
    var _a, _b, _c;
    const list = Array.from(((_a = ref.current) == null ? void 0 : _a.querySelectorAll(ITEMS)) ?? []);
    const at = list.indexOf(document.activeElement);
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      onClose();
    } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      e.stopPropagation();
      const step = e.key === "ArrowDown" ? 1 : -1;
      (_b = list[(at + step + list.length) % list.length]) == null ? void 0 : _b.focus();
    } else if (e.key === "Home" || e.key === "End") {
      e.preventDefault();
      e.stopPropagation();
      (_c = list[e.key === "Home" ? 0 : list.length - 1]) == null ? void 0 : _c.focus();
    }
  };
  return /* @__PURE__ */ jsx(
    "div",
    {
      ref,
      className: "canvas2-slides-menu",
      role: "menu",
      "aria-label": label,
      style: { ...style, ...fitStyle },
      onKeyDown,
      children: items.map((entry, i) => {
        if (entry.kind === "separator") return /* @__PURE__ */ jsx("div", { className: "canvas2-slides-menu-sep", role: "separator" }, i);
        if (entry.kind === "submenu") {
          return /* @__PURE__ */ jsxs(
            "div",
            {
              className: "canvas2-slides-menu-subwrap",
              onPointerEnter: () => setOpenSub(i),
              onPointerLeave: () => setOpenSub((s) => s === i ? null : s),
              children: [
                /* @__PURE__ */ jsxs(
                  "button",
                  {
                    type: "button",
                    role: "menuitem",
                    "aria-haspopup": "menu",
                    "aria-expanded": openSub === i,
                    disabled: entry.disabled,
                    onClick: () => setOpenSub(i),
                    onKeyDown: (e) => {
                      if (e.key === "ArrowRight" || e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        e.stopPropagation();
                        setOpenSub(i);
                      }
                    },
                    children: [
                      /* @__PURE__ */ jsx("span", { className: "canvas2-slides-menu-icon", children: entry.icon }),
                      /* @__PURE__ */ jsx("span", { className: "canvas2-slides-menu-label", children: entry.label }),
                      /* @__PURE__ */ jsx("span", { className: "canvas2-slides-menu-end", children: /* @__PURE__ */ jsx(SlidesIcon.submenu, {}) })
                    ]
                  }
                ),
                openSub === i && /* @__PURE__ */ jsx(
                  SubMenu,
                  {
                    label: entry.label,
                    items: entry.items,
                    onClose,
                    onBack: () => setOpenSub(null)
                  }
                )
              ]
            },
            i
          );
        }
        return /* @__PURE__ */ jsx(MenuItem, { entry, onClose }, i);
      })
    }
  );
}
function MenuItem({ entry, onClose }) {
  return /* @__PURE__ */ jsxs(
    "button",
    {
      type: "button",
      role: entry.checked === void 0 ? "menuitem" : "menuitemcheckbox",
      "aria-checked": entry.checked,
      disabled: entry.disabled,
      onClick: () => {
        onClose();
        entry.onSelect();
      },
      children: [
        /* @__PURE__ */ jsx("span", { className: "canvas2-slides-menu-icon", children: entry.checked ? /* @__PURE__ */ jsx(SlidesIcon.check, {}) : entry.icon }),
        /* @__PURE__ */ jsx("span", { className: "canvas2-slides-menu-label", children: entry.label }),
        entry.shortcut && /* @__PURE__ */ jsx("span", { className: "canvas2-slides-menu-end", children: entry.shortcut })
      ]
    }
  );
}
function SubMenu({ label, items, onClose, onBack }) {
  const ref = useRef(null);
  const [flip, setFlip] = useState(false);
  const [up, setUp] = useState(0);
  useLayoutEffect(() => {
    var _a;
    const el = ref.current;
    const box = (_a = el == null ? void 0 : el.closest(".canvas2-slides")) == null ? void 0 : _a.getBoundingClientRect();
    if (!el || !box) return;
    const r = el.getBoundingClientRect();
    setFlip(r.right > box.right - 4);
    setUp(Math.max(0, r.bottom - box.bottom + 8));
  }, []);
  useEffect(() => {
    var _a, _b, _c;
    const row = (_a = ref.current) == null ? void 0 : _a.previousElementSibling;
    (_c = (_b = ref.current) == null ? void 0 : _b.querySelector('[role^="menuitem"]:not([disabled])')) == null ? void 0 : _c.focus({ preventScroll: true });
    return () => {
      if (document.activeElement === document.body) row == null ? void 0 : row.focus({ preventScroll: true });
    };
  }, []);
  return /* @__PURE__ */ jsx(
    "div",
    {
      ref,
      className: "canvas2-slides-menu canvas2-slides-submenu",
      role: "menu",
      "aria-label": label,
      "data-flip": flip ? "" : void 0,
      style: up ? { transform: `translateY(-${up}px)` } : void 0,
      onKeyDown: (e) => {
        var _a, _b;
        const list = Array.from(((_a = ref.current) == null ? void 0 : _a.querySelectorAll(':scope > [role^="menuitem"]:not([disabled])')) ?? []);
        const at = list.indexOf(document.activeElement);
        if (e.key === "ArrowLeft" || e.key === "Escape") {
          e.preventDefault();
          e.stopPropagation();
          onBack();
        } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
          e.preventDefault();
          e.stopPropagation();
          (_b = list[(at + (e.key === "ArrowDown" ? 1 : -1) + list.length) % list.length]) == null ? void 0 : _b.focus();
        }
      },
      children: items.map(
        (entry, i) => entry.kind === "separator" ? /* @__PURE__ */ jsx("div", { className: "canvas2-slides-menu-sep", role: "separator" }, i) : entry.kind === "submenu" ? null : /* @__PURE__ */ jsx(MenuItem, { entry, onClose }, i)
      )
    }
  );
}
const SHAPES = ["rectangle", "ellipse", "diamond"];
const LINES = ["line", "arrow"];
function SlidesToolbar(props) {
  const { labels, activeTool, formatting, zoom, openPanel, available, menusHidden, viewMode } = props;
  const L = labels.slides;
  const imageLabel = props.imageFromHost ? labels.workspace.image : L.image;
  const fixedRef = useRef(null);
  const [dropdown, setDropdown] = useState(null);
  const [lastShape, setLastShape] = useState("rectangle");
  const [lastLine, setLastLine] = useState("line");
  const pillRef = useRef(null);
  const closeDropdown = useCallback(() => setDropdown(null), []);
  const pillElement = useCallback(() => pillRef.current, []);
  useLayoutEffect(() => {
    const el = fixedRef.current;
    if (!el) return;
    const report = () => props.onFixedWidth(el.getBoundingClientRect().width);
    report();
    const ro = new ResizeObserver(report);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const open = (id, button) => {
    var _a;
    const bar = (_a = button.closest(".canvas2-slides-toolbar")) == null ? void 0 : _a.getBoundingClientRect();
    const r = button.getBoundingClientRect();
    setDropdown((d) => (d == null ? void 0 : d.id) === id ? null : { id, left: r.left - ((bar == null ? void 0 : bar.left) ?? 0) });
  };
  const toolButton = (tool, label, icon2) => /* @__PURE__ */ jsx(
    "button",
    {
      type: "button",
      className: "canvas2-slides-icon-btn",
      "aria-label": label,
      title: label,
      "aria-pressed": activeTool === tool,
      disabled: viewMode,
      onClick: () => props.onTool(tool),
      children: icon2
    }
  );
  const shapeIcon = (tool) => tool === "ellipse" ? /* @__PURE__ */ jsx(SlidesIcon.ellipse, {}) : tool === "diamond" ? /* @__PURE__ */ jsx(SlidesIcon.diamond, {}) : /* @__PURE__ */ jsx(SlidesIcon.shape, {});
  const shapeLabel = (tool) => tool === "ellipse" ? L.ellipse : tool === "diamond" ? L.diamond : L.rectangle;
  const dropdownItems = {
    new: [
      { label: L.newSlide, icon: /* @__PURE__ */ jsx(SlidesIcon.plus, {}), onSelect: props.onNewSlide },
      ...available.components ? [{ label: L.applyComponent, icon: /* @__PURE__ */ jsx(SlidesIcon.layout, {}), onSelect: () => props.onPanel("components") }] : []
    ],
    zoom: [
      { label: L.zoomFit, onSelect: props.onZoomFit },
      { kind: "separator" },
      ...[0.5, 1, 2].map((z) => ({ label: `${z * 100} %`, checked: Math.abs(zoom - z) < 5e-3, onSelect: () => props.onZoomTo(z) })),
      { kind: "separator" },
      { label: L.zoomIn, onSelect: () => props.onZoomStep(1) },
      { label: L.zoomOut, onSelect: () => props.onZoomStep(-1) }
    ],
    shape: SHAPES.map((tool) => ({
      label: shapeLabel(tool),
      icon: shapeIcon(tool),
      checked: activeTool === tool,
      onSelect: () => {
        setLastShape(tool);
        props.onTool(tool);
      }
    })),
    line: LINES.map((tool) => ({
      label: tool === "arrow" ? L.arrow : L.line,
      icon: tool === "arrow" ? /* @__PURE__ */ jsx(SlidesIcon.arrow, {}) : /* @__PURE__ */ jsx(SlidesIcon.line, {}),
      checked: activeTool === tool,
      onSelect: () => {
        setLastLine(tool);
        props.onTool(tool);
      }
    }))
  };
  const panelButton = (panel, label) => available[panel] ? /* @__PURE__ */ jsx(
    "button",
    {
      type: "button",
      className: "canvas2-slides-text-btn",
      "aria-pressed": openPanel === panel,
      disabled: viewMode,
      onClick: () => props.onPanel(panel),
      children: label
    },
    panel
  ) : null;
  const rightGroup = [
    panelButton("design", L.background),
    panelButton("components", L.components),
    panelButton("brand", labels.workspace.brand),
    panelButton("transition", L.transition)
  ].filter(Boolean);
  return /* @__PURE__ */ jsxs("div", { className: "canvas2-slides-toolbar", "data-menus-hidden": menusHidden ? "" : void 0, children: [
    /* @__PURE__ */ jsxs("div", { ref: pillRef, className: "canvas2-slides-pill", role: "toolbar", "aria-label": L.toolbar, children: [
      /* @__PURE__ */ jsxs("div", { ref: fixedRef, className: "canvas2-slides-pill-fixed", children: [
        available.search && /* @__PURE__ */ jsx("button", { type: "button", className: "canvas2-slides-icon-btn", "aria-label": L.search, title: L.search, onClick: props.onSearch, children: /* @__PURE__ */ jsx(SlidesIcon.search, {}) }),
        /* @__PURE__ */ jsxs("span", { className: "canvas2-slides-split", children: [
          /* @__PURE__ */ jsx(
            "button",
            {
              type: "button",
              className: "canvas2-slides-icon-btn",
              "aria-label": L.newSlide,
              title: L.newSlide,
              disabled: viewMode,
              onClick: props.onNewSlide,
              children: /* @__PURE__ */ jsx(SlidesIcon.plus, {})
            }
          ),
          /* @__PURE__ */ jsx(
            "button",
            {
              type: "button",
              className: "canvas2-slides-caret-btn",
              "aria-label": L.newSlide,
              "aria-haspopup": "menu",
              "aria-expanded": (dropdown == null ? void 0 : dropdown.id) === "new",
              disabled: viewMode,
              onClick: (e) => open("new", e.currentTarget),
              children: /* @__PURE__ */ jsx(SlidesIcon.caret, {})
            }
          )
        ] }),
        /* @__PURE__ */ jsx(
          "button",
          {
            type: "button",
            className: "canvas2-slides-icon-btn",
            "aria-label": L.undo,
            title: L.undo,
            disabled: viewMode,
            onClick: props.onUndo,
            children: /* @__PURE__ */ jsx(SlidesIcon.undo, {})
          }
        ),
        /* @__PURE__ */ jsx(
          "button",
          {
            type: "button",
            className: "canvas2-slides-icon-btn",
            "aria-label": L.redo,
            title: L.redo,
            disabled: viewMode,
            onClick: props.onRedo,
            children: /* @__PURE__ */ jsx(SlidesIcon.redo, {})
          }
        ),
        /* @__PURE__ */ jsx("span", { className: "canvas2-slides-divider", "aria-hidden": "true" }),
        /* @__PURE__ */ jsxs(
          "button",
          {
            type: "button",
            className: "canvas2-slides-zoom-btn",
            "aria-haspopup": "menu",
            "aria-label": L.zoomFit,
            "aria-expanded": (dropdown == null ? void 0 : dropdown.id) === "zoom",
            onClick: (e) => open("zoom", e.currentTarget),
            children: [
              /* @__PURE__ */ jsx(SlidesIcon.zoom, {}),
              /* @__PURE__ */ jsx("span", { className: "canvas2-slides-zoom-text", children: L.zoomFit }),
              /* @__PURE__ */ jsx(SlidesIcon.caret, {})
            ]
          }
        ),
        /* @__PURE__ */ jsxs(Fragment$1, { children: [
          /* @__PURE__ */ jsx("span", { className: "canvas2-slides-divider", "aria-hidden": "true" }),
          /* @__PURE__ */ jsx(
            "button",
            {
              type: "button",
              className: "canvas2-slides-icon-btn canvas2-slides-tool-select",
              "aria-label": L.select,
              title: L.select,
              "aria-pressed": activeTool === "selection",
              disabled: viewMode,
              onClick: () => props.onTool("selection"),
              children: /* @__PURE__ */ jsx(SlidesIcon.cursor, {})
            }
          ),
          toolButton("text", L.textBox, /* @__PURE__ */ jsx(SlidesIcon.text, {})),
          available.library && /* @__PURE__ */ jsx(
            "button",
            {
              type: "button",
              className: "canvas2-slides-icon-btn",
              "aria-label": imageLabel,
              title: imageLabel,
              "aria-pressed": props.imageFromHost ? void 0 : openPanel === "library",
              disabled: viewMode,
              onClick: props.onImage,
              children: /* @__PURE__ */ jsx(SlidesIcon.image, {})
            }
          ),
          /* @__PURE__ */ jsxs("span", { className: "canvas2-slides-split", children: [
            toolButton(lastShape, shapeLabel(lastShape), shapeIcon(lastShape)),
            /* @__PURE__ */ jsx(
              "button",
              {
                type: "button",
                className: "canvas2-slides-caret-btn",
                "aria-label": L.shape,
                "aria-haspopup": "menu",
                "aria-expanded": (dropdown == null ? void 0 : dropdown.id) === "shape",
                disabled: viewMode,
                onClick: (e) => open("shape", e.currentTarget),
                children: /* @__PURE__ */ jsx(SlidesIcon.caret, {})
              }
            )
          ] }),
          /* @__PURE__ */ jsxs("span", { className: "canvas2-slides-split", children: [
            toolButton(lastLine, lastLine === "arrow" ? L.arrow : L.line, lastLine === "arrow" ? /* @__PURE__ */ jsx(SlidesIcon.arrow, {}) : /* @__PURE__ */ jsx(SlidesIcon.line, {})),
            /* @__PURE__ */ jsx(
              "button",
              {
                type: "button",
                className: "canvas2-slides-caret-btn",
                "aria-label": L.line,
                "aria-haspopup": "menu",
                "aria-expanded": (dropdown == null ? void 0 : dropdown.id) === "line",
                disabled: viewMode,
                onClick: (e) => open("line", e.currentTarget),
                children: /* @__PURE__ */ jsx(SlidesIcon.caret, {})
              }
            )
          ] }),
          available.comment && props.onComment && /* @__PURE__ */ jsxs(Fragment$1, { children: [
            /* @__PURE__ */ jsx("span", { className: "canvas2-slides-divider", "aria-hidden": "true" }),
            /* @__PURE__ */ jsx("button", { type: "button", className: "canvas2-slides-icon-btn", "aria-label": L.comment, title: L.comment, onClick: props.onComment, children: /* @__PURE__ */ jsx(SlidesIcon.comment, {}) })
          ] }),
          /* @__PURE__ */ jsx("span", { className: "canvas2-slides-divider", "aria-hidden": "true" })
        ] })
      ] }),
      !formatting && rightGroup.length > 0 && /* @__PURE__ */ jsx("div", { className: "canvas2-slides-pill-context", children: rightGroup.map((button, i) => /* @__PURE__ */ jsxs("span", { className: "canvas2-slides-pill-context-item", children: [
        i > 0 && /* @__PURE__ */ jsx("span", { className: "canvas2-slides-divider canvas2-slides-divider--tight", "aria-hidden": "true" }),
        button
      ] }, i)) }),
      /* @__PURE__ */ jsx(
        "button",
        {
          type: "button",
          className: "canvas2-slides-icon-btn canvas2-slides-pill-end",
          "aria-label": menusHidden ? L.showMenus : L.hideMenus,
          title: menusHidden ? L.showMenus : L.hideMenus,
          onClick: props.onToggleMenus,
          children: menusHidden ? /* @__PURE__ */ jsx(SlidesIcon.chevronDown, {}) : /* @__PURE__ */ jsx(SlidesIcon.chevronUp, {})
        }
      )
    ] }),
    dropdown && /* @__PURE__ */ jsx(
      SlidesMenu,
      {
        label: { new: L.newSlide, zoom: L.zoomFit, shape: L.shape, line: L.line }[dropdown.id],
        items: dropdownItems[dropdown.id],
        onClose: closeDropdown,
        keepOpenWithin: pillElement,
        style: { position: "absolute", top: 44, left: dropdown.left }
      }
    )
  ] });
}
function SlidesMenuBar({ title, menus, label, status, end }) {
  const [open, setOpen] = useState(null);
  const barRef = useRef(null);
  const openAt = (id, byKey = false) => {
    var _a, _b;
    const button = (_a = barRef.current) == null ? void 0 : _a.querySelector(`[data-menu-id="${id}"]`);
    const bar = (_b = barRef.current) == null ? void 0 : _b.getBoundingClientRect();
    const r = button == null ? void 0 : button.getBoundingClientRect();
    setOpen((prev) => ({ id, left: r && bar ? r.left - bar.left : 0, byKey, focus: byKey ? ((prev == null ? void 0 : prev.focus) ?? 0) + 1 : 0 }));
  };
  const step = (from, dir) => {
    var _a, _b;
    const i = menus.findIndex((m) => m.id === from);
    const next = menus[(i + dir + menus.length) % menus.length];
    (_b = (_a = barRef.current) == null ? void 0 : _a.querySelector(`[data-menu-id="${next.id}"]`)) == null ? void 0 : _b.focus();
    openAt(next.id, true);
  };
  const current = open ? menus.find((m) => m.id === open.id) : null;
  const closeMenu = useCallback(() => setOpen(null), []);
  const barElement = useCallback(() => barRef.current, []);
  return /* @__PURE__ */ jsxs(
    "div",
    {
      ref: barRef,
      className: "canvas2-slides-menubar",
      role: "menubar",
      "aria-label": label,
      onKeyDown: (e) => {
        if (!open) return;
        if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
          e.preventDefault();
          step(open.id, e.key === "ArrowRight" ? 1 : -1);
        } else if (e.key === "Escape") closeMenu();
      },
      children: [
        title && /* @__PURE__ */ jsx("span", { className: "canvas2-slides-title", children: title }),
        menus.map((menu) => /* @__PURE__ */ jsx(
          "button",
          {
            type: "button",
            role: "menuitem",
            "data-menu-id": menu.id,
            "aria-haspopup": "menu",
            "aria-expanded": (open == null ? void 0 : open.id) === menu.id,
            onClick: () => (open == null ? void 0 : open.id) === menu.id ? setOpen(null) : openAt(menu.id),
            onPointerEnter: () => {
              if (open && open.id !== menu.id) openAt(menu.id);
            },
            onKeyDown: (e) => {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                openAt(menu.id, true);
              }
            },
            children: menu.label
          },
          menu.id
        )),
        /* @__PURE__ */ jsx("span", { className: "canvas2-slides-status", "aria-live": "polite", children: status }),
        end,
        current && open && /* @__PURE__ */ jsx(
          SlidesMenu,
          {
            label: current.label,
            items: current.items,
            onClose: closeMenu,
            autoFocus: open.byKey,
            keepOpenWithin: barElement,
            focusRequest: open.focus,
            style: { position: "absolute", top: 32, left: open.left }
          },
          current.id
        )
      ]
    }
  );
}
const RAIL_ORDER = ["components", "elements", "text", "library", "brand", "layers", "agent"];
function SlidesPanels({
  api,
  activePageId,
  panels,
  openPanel,
  onOpenPanel,
  labels,
  onDetails,
  detailsOpen,
  onImportTheme
}) {
  const L = labels.slides;
  const rail = [
    ...RAIL_ORDER.map((id) => panels.find((p) => p.id === id)).filter((p) => Boolean(p)),
    ...panels.filter((p) => !RAIL_ORDER.includes(p.id) && p.id !== "design")
  ];
  const titleOf = (id, fallback) => id === "brand" ? labels.workspace.brand : id === "design" ? L.background : id === "transition" ? L.transition : fallback;
  let open = null;
  if (openPanel === "transition") {
    open = { id: "transition", title: L.transition, content: /* @__PURE__ */ jsx(TransitionPanel, { api, pageId: activePageId, labels }) };
  } else if (openPanel) {
    const panel = panels.find((p) => p.id === openPanel);
    if (panel) open = { id: panel.id, title: titleOf(panel.id, panel.title), content: panel.content };
  }
  return /* @__PURE__ */ jsxs(Fragment$1, { children: [
    open && /* @__PURE__ */ jsxs("section", { className: "canvas2-slides-panel", "aria-label": open.title, children: [
      /* @__PURE__ */ jsxs("header", { className: "canvas2-slides-panel-head", children: [
        /* @__PURE__ */ jsx("span", { className: "canvas2-slides-panel-icon", children: open.id === "transition" ? /* @__PURE__ */ jsx(SlidesIcon.transition, {}) : open.id === "design" ? /* @__PURE__ */ jsx(SlidesIcon.background, {}) : panelIcon(open.id) }),
        /* @__PURE__ */ jsx("h2", { children: open.title }),
        /* @__PURE__ */ jsx(
          "button",
          {
            type: "button",
            className: "canvas2-slides-icon-btn",
            "aria-label": L.closePanel,
            title: L.closePanel,
            onClick: () => onOpenPanel(null),
            children: /* @__PURE__ */ jsx(SlidesIcon.close, {})
          }
        )
      ] }),
      /* @__PURE__ */ jsx("div", { className: "canvas2-slides-panel-body", children: open.content }),
      open.id === "brand" && onImportTheme && /* @__PURE__ */ jsxs("footer", { className: "canvas2-slides-panel-foot", children: [
        /* @__PURE__ */ jsx("button", { type: "button", className: "canvas2-slides-primary", onClick: onImportTheme, children: L.importTheme }),
        /* @__PURE__ */ jsx("span", { children: L.importThemeHint })
      ] })
    ] }),
    /* @__PURE__ */ jsxs("nav", { className: "canvas2-slides-rail", "aria-label": L.panels, children: [
      rail.map((panel) => /* @__PURE__ */ jsxs(
        "button",
        {
          type: "button",
          "aria-pressed": openPanel === panel.id,
          disabled: panel.locked,
          onClick: () => onOpenPanel(openPanel === panel.id ? null : panel.id),
          children: [
            RAIL_ORDER.includes(panel.id) ? panelIcon(panel.id) : panel.icon ?? panelIcon(panel.id),
            /* @__PURE__ */ jsx("span", { children: panel.id === "brand" ? labels.workspace.brand : panel.title })
          ]
        },
        panel.id
      )),
      onDetails && /* @__PURE__ */ jsxs("button", { type: "button", className: "canvas2-slides-rail-end", "aria-pressed": detailsOpen ?? void 0, onClick: onDetails, children: [
        /* @__PURE__ */ jsx(SlidesIcon.details, {}),
        /* @__PURE__ */ jsx("span", { children: L.details })
      ] })
    ] })
  ] });
}
function TransitionPanel({ api, pageId, labels }) {
  const L = labels.slides;
  const grupo = `canvas2-slide-transition-${useId()}`;
  const [value, setValue] = useState(() => pageId ? getPageTransition(api, pageId) : "none");
  useEffect(() => {
    if (!pageId) return;
    let lastElements = null;
    const read = () => {
      const elements = api.getSceneElements();
      if (elements === lastElements) return;
      lastElements = elements;
      setValue(getPageTransition(api, pageId));
    };
    read();
    return api.onChange(read);
  }, [api, pageId]);
  const names = { none: L.transitionNone, fade: L.transitionFade };
  return /* @__PURE__ */ jsxs("div", { className: "canvas2-slides-transition", children: [
    /* @__PURE__ */ jsx("div", { role: "radiogroup", "aria-label": L.transition, children: SLIDE_TRANSITIONS.map((t) => /* @__PURE__ */ jsxs("label", { className: "canvas2-slides-radio", children: [
      /* @__PURE__ */ jsx(
        "input",
        {
          type: "radio",
          name: grupo,
          checked: value === t,
          disabled: !pageId,
          onChange: () => {
            if (pageId) setPageTransition(api, pageId, t);
          }
        }
      ),
      /* @__PURE__ */ jsx("span", { children: names[t] })
    ] }, t)) }),
    /* @__PURE__ */ jsx("button", { type: "button", className: "canvas2-slides-secondary", onClick: () => setPageTransition(api, null, value), children: L.transitionApplyAll })
  ] });
}
function SlidesGrid({ slides, activeId, thumbs, labels, onOpen, onSelect, onContextMenu, onBack }) {
  const L = labels.slides;
  const ref = useRef(null);
  useEffect(() => {
    var _a, _b;
    (_b = (_a = ref.current) == null ? void 0 : _a.querySelector('[aria-current="true"]')) == null ? void 0 : _b.focus({ preventScroll: false });
  }, []);
  return /* @__PURE__ */ jsxs(
    "div",
    {
      ref,
      className: "canvas2-slides-grid",
      role: "region",
      "aria-label": L.gridView,
      onKeyDown: (e) => {
        if (e.key === "Escape") {
          e.preventDefault();
          e.stopPropagation();
          onBack();
        }
      },
      children: [
        /* @__PURE__ */ jsxs("div", { className: "canvas2-slides-grid-head", children: [
          /* @__PURE__ */ jsx("h2", { children: L.slideCount(slides.length) }),
          /* @__PURE__ */ jsx("button", { type: "button", className: "canvas2-slides-secondary", onClick: onBack, children: L.backToSlide })
        ] }),
        /* @__PURE__ */ jsx("ol", { className: "canvas2-slides-grid-list", children: slides.map((slide, i) => /* @__PURE__ */ jsxs("li", { children: [
          /* @__PURE__ */ jsxs(
            "button",
            {
              type: "button",
              className: "canvas2-slides-thumb",
              "aria-label": slide.skipped ? `${L.slideN(i + 1)} · ${L.skipped}` : L.slideN(i + 1),
              "aria-current": slide.id === activeId ? "true" : void 0,
              "data-skipped": slide.skipped ? "" : void 0,
              style: { aspectRatio: `${slide.width} / ${slide.height}` },
              onClick: () => onSelect(slide.id),
              onDoubleClick: () => onOpen(slide.id),
              onKeyDown: (e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  onOpen(slide.id);
                }
              },
              onContextMenu: (e) => {
                e.preventDefault();
                onSelect(slide.id);
                onContextMenu(slide.id, { x: e.clientX, y: e.clientY });
              },
              children: [
                thumbs[slide.id] ? /* @__PURE__ */ jsx("img", { src: thumbs[slide.id], alt: "", draggable: false }) : null,
                slide.skipped && /* @__PURE__ */ jsx("span", { className: "canvas2-slides-thumb-skip", children: /* @__PURE__ */ jsx(SlidesIcon.eyeOff, {}) })
              ]
            }
          ),
          /* @__PURE__ */ jsx("span", { className: "canvas2-slides-grid-number", children: i + 1 })
        ] }, slide.id)) })
      ]
    }
  );
}
function SpeakerNotes({ api, pageId, label, placeholder, readOnly, style }) {
  const [text, setText] = useState(() => pageId ? getPageNotes(api, pageId) : "");
  const focused = useRef(false);
  const dirty = useRef(null);
  const timer = useRef(void 0);
  const flush = () => {
    clearTimeout(timer.current);
    const pending = dirty.current;
    dirty.current = null;
    if (pending) setPageNotes(api, pending.pageId, pending.text);
  };
  useEffect(() => {
    flush();
    setText(pageId ? getPageNotes(api, pageId) : "");
  }, [api, pageId]);
  useEffect(() => {
    if (!pageId) return;
    let lastElements = api.getSceneElements();
    return api.onChange(() => {
      const elements = api.getSceneElements();
      if (focused.current || elements === lastElements) return;
      lastElements = elements;
      const live = getPageNotes(api, pageId);
      setText((current) => current === live ? current : live);
    });
  }, [api, pageId]);
  useEffect(() => () => flush(), []);
  return /* @__PURE__ */ jsxs("label", { className: "canvas2-slides-notes", style, children: [
    /* @__PURE__ */ jsx("span", { className: "canvas2-slides-visually-hidden", children: label }),
    /* @__PURE__ */ jsx(
      "textarea",
      {
        value: text,
        placeholder: readOnly ? "" : placeholder,
        readOnly: readOnly || !pageId,
        onFocus: () => {
          focused.current = true;
        },
        onBlur: () => {
          focused.current = false;
          flush();
        },
        onChange: (e) => {
          setText(e.target.value);
          if (pageId) dirty.current = { pageId, text: e.target.value };
          clearTimeout(timer.current);
          timer.current = setTimeout(flush, 500);
        },
        onKeyDown: (e) => {
          if (e.key === "Escape") e.currentTarget.blur();
        }
      }
    )
  ] });
}
const IDLE_MS = 2500;
function PresentMode({ api, slides, startId, labels, onExit, presenter: presenterAtStart, presenterView = true }) {
  var _a;
  const L = labels.slides;
  const shown = useMemo(() => slides.filter((s) => !s.skipped), [slides]);
  const [index, setIndex] = useState(() => {
    const from = Math.max(0, slides.findIndex((s) => s.id === startId));
    const next = slides.slice(from).find((s) => !s.skipped) ?? null;
    const at = next ? shown.indexOf(next) : -1;
    return at >= 0 ? at : 0;
  });
  const [svgs, setSvgs] = useState({});
  const [idle, setIdle] = useState(false);
  const [showNotes, setShowNotes] = useState(false);
  const [presenterWin, setPresenterWin] = useState(null);
  const [blocked, setBlocked] = useState(false);
  const [startedAt] = useState(() => Date.now());
  const rootRef = useRef(null);
  const idleTimer = useRef(void 0);
  const wasFull = useRef(false);
  const current = shown[index] ?? null;
  const nextSlide = shown[index + 1] ?? null;
  const total = shown.length;
  const requested = useRef(/* @__PURE__ */ new Set());
  const render = useCallback(async (id) => {
    if (requested.current.has(id)) return;
    requested.current.add(id);
    try {
      const svg = await exportSceneSvg(api, { pageId: id });
      svg.setAttribute("width", "100%");
      svg.setAttribute("height", "100%");
      svg.setAttribute("preserveAspectRatio", "xMidYMid meet");
      const markup = new XMLSerializer().serializeToString(svg);
      setSvgs((m) => m[id] ? m : { ...m, [id]: markup });
    } catch (err) {
      requested.current.delete(id);
      console.error("[canvas2] presentar: no se pudo pintar la diapositiva", err);
    }
  }, [api]);
  useEffect(() => {
    if (current) void render(current.id);
    if (nextSlide) void render(nextSlide.id);
  }, [current == null ? void 0 : current.id, nextSlide == null ? void 0 : nextSlide.id, render]);
  useEffect(() => {
    if (index > total) setIndex(total);
  }, [total, index]);
  const prevId = (_a = shown[index - 1]) == null ? void 0 : _a.id;
  useEffect(() => {
    const keep = new Set([prevId, current == null ? void 0 : current.id, nextSlide == null ? void 0 : nextSlide.id].filter((id) => Boolean(id)));
    for (const id of [...requested.current]) if (!keep.has(id)) requested.current.delete(id);
    setSvgs((m) => {
      const ids = Object.keys(m);
      if (ids.every((id) => keep.has(id))) return m;
      return Object.fromEntries(ids.filter((id) => keep.has(id)).map((id) => [id, m[id]]));
    });
  }, [prevId, current == null ? void 0 : current.id, nextSlide == null ? void 0 : nextSlide.id]);
  const presenterRef = useRef(null);
  presenterRef.current = presenterWin;
  const exited = useRef(false);
  const exit = useCallback(() => {
    var _a2, _b;
    if (exited.current) return;
    exited.current = true;
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => {
    });
    (_a2 = presenterRef.current) == null ? void 0 : _a2.close();
    onExit((current == null ? void 0 : current.id) ?? null);
    if ((_b = opener.current) == null ? void 0 : _b.isConnected) opener.current.focus({ preventScroll: true });
  }, [onExit, current == null ? void 0 : current.id]);
  const exitRef = useRef(exit);
  exitRef.current = exit;
  const go = useCallback((step) => {
    setIndex((i) => Math.min(total, Math.max(0, i + step)));
  }, [total]);
  const opener = useRef(typeof document !== "undefined" ? document.activeElement : null);
  useEffect(() => {
    var _a2;
    if (presenterAtStart) openPresenter();
    const el = rootRef.current;
    (_a2 = el == null ? void 0 : el.requestFullscreen) == null ? void 0 : _a2.call(el).catch(() => {
    });
    el == null ? void 0 : el.focus();
    const onChange = () => {
      if (!document.fullscreenElement && wasFull.current) exitRef.current();
      wasFull.current = Boolean(document.fullscreenElement);
    };
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);
  useEffect(() => {
    const onKey = (e) => {
      const k = e.key;
      e.stopPropagation();
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target;
      if ((k === "Enter" || k === " ") && (target == null ? void 0 : target.closest(".canvas2-slides-present-bar, button[data-presenter]"))) return;
      if (["ArrowRight", "ArrowDown", "PageDown", " ", "Enter", "n", "N"].includes(k)) go(1);
      else if (["ArrowLeft", "ArrowUp", "PageUp", "Backspace", "p", "P"].includes(k)) go(-1);
      else if (k === "Home") setIndex(0);
      else if (k === "End") setIndex(Math.max(0, total - 1));
      else if (k === "Escape") exit();
      else if (k === "s" || k === "S") setShowNotes((v) => !v);
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey, true);
    presenterWin == null ? void 0 : presenterWin.addEventListener("keydown", onKey, true);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      presenterWin == null ? void 0 : presenterWin.removeEventListener("keydown", onKey, true);
    };
  }, [go, exit, total, presenterWin]);
  const wake = () => {
    setIdle(false);
    clearTimeout(idleTimer.current);
    idleTimer.current = setTimeout(() => setIdle(true), IDLE_MS);
  };
  useEffect(() => {
    wake();
    return () => clearTimeout(idleTimer.current);
  }, []);
  const openPresenter = () => {
    if (presenterWin && !presenterWin.closed) {
      presenterWin.focus();
      return;
    }
    const win = window.open("", "canvas2-presenter", "width=1100,height=720");
    if (!win) {
      setBlocked(true);
      return;
    }
    win.document.title = L.presenterView;
    win.document.body.style.margin = "0";
    for (const sheet of document.querySelectorAll('style, link[rel="stylesheet"]')) {
      win.document.head.appendChild(sheet.cloneNode(true));
    }
    win.addEventListener("beforeunload", () => setPresenterWin(null));
    setPresenterWin(win);
  };
  useEffect(() => () => {
    var _a2;
    return (_a2 = presenterRef.current) == null ? void 0 : _a2.close();
  }, []);
  const transition = current ? getPageTransition(api, current.id) : "none";
  const notes = current ? getPageNotes(api, current.id) : "";
  const finished = index >= total;
  return createPortal(
    /* @__PURE__ */ jsxs(
      "div",
      {
        ref: rootRef,
        className: "canvas2-slides-present",
        tabIndex: -1,
        role: "dialog",
        "aria-modal": "true",
        "aria-label": L.presenting,
        "data-idle": idle ? "" : void 0,
        onPointerMove: wake,
        children: [
          finished ? /* @__PURE__ */ jsx("button", { type: "button", className: "canvas2-slides-present-end", onClick: exit, children: L.presenterEnd }) : /* @__PURE__ */ jsx("button", { type: "button", className: "canvas2-slides-present-stage", "aria-label": L.next, onClick: () => go(1), children: current && svgs[current.id] ? /* @__PURE__ */ jsx(
            "span",
            {
              className: "canvas2-slides-present-slide",
              "data-transition": transition,
              dangerouslySetInnerHTML: { __html: svgs[current.id] }
            },
            current.id
          ) : null }),
          /* @__PURE__ */ jsx("span", { className: "canvas2-slides-present-hint", "aria-hidden": "true", children: L.escToExit }),
          showNotes && !finished && /* @__PURE__ */ jsxs("div", { className: "canvas2-slides-present-notes", children: [
            /* @__PURE__ */ jsxs("span", { children: [
              L.notes,
              " · ",
              L.slideN(index + 1)
            ] }),
            /* @__PURE__ */ jsx("p", { children: notes })
          ] }),
          blocked && /* @__PURE__ */ jsx("p", { className: "canvas2-slides-present-blocked", role: "alert", children: L.presenterBlocked }),
          /* @__PURE__ */ jsxs("div", { className: "canvas2-slides-present-bar", role: "toolbar", "aria-label": L.presenting, children: [
            /* @__PURE__ */ jsx("button", { type: "button", "aria-label": L.previous, title: L.previous, onClick: () => go(-1), disabled: index === 0, children: /* @__PURE__ */ jsx(SlidesIcon.chevronLeft, {}) }),
            /* @__PURE__ */ jsx("span", { className: "canvas2-slides-present-count", children: L.counter(Math.min(index + 1, total), total) }),
            /* @__PURE__ */ jsx("button", { type: "button", "aria-label": L.next, title: L.next, onClick: () => go(1), disabled: finished, children: /* @__PURE__ */ jsx(SlidesIcon.chevronRight, {}) }),
            /* @__PURE__ */ jsx("span", { className: "canvas2-slides-present-sep", "aria-hidden": "true" }),
            /* @__PURE__ */ jsxs("button", { type: "button", "aria-pressed": showNotes, onClick: () => setShowNotes((v) => !v), children: [
              /* @__PURE__ */ jsx(SlidesIcon.notes, {}),
              /* @__PURE__ */ jsx("span", { children: L.notes })
            ] }),
            presenterView && /* @__PURE__ */ jsxs("button", { type: "button", "aria-pressed": Boolean(presenterWin), onClick: openPresenter, children: [
              /* @__PURE__ */ jsx(SlidesIcon.presenter, {}),
              /* @__PURE__ */ jsx("span", { children: L.presenterView })
            ] }),
            /* @__PURE__ */ jsx("span", { className: "canvas2-slides-present-sep", "aria-hidden": "true" }),
            /* @__PURE__ */ jsxs("button", { type: "button", onClick: exit, children: [
              /* @__PURE__ */ jsx(SlidesIcon.close, {}),
              /* @__PURE__ */ jsx("span", { children: L.exit })
            ] })
          ] }),
          presenterWin && createPortal(
            /* @__PURE__ */ jsx(
              PresenterView,
              {
                labels,
                index,
                total,
                startedAt,
                currentSvg: current ? svgs[current.id] : void 0,
                nextSvg: nextSlide ? svgs[nextSlide.id] : void 0,
                notes,
                onPrev: () => go(-1),
                onNext: () => go(1)
              }
            ),
            presenterWin.document.body
          )
        ]
      }
    ),
    document.body
  );
}
function PresenterView({ labels, index, total, startedAt, currentSvg, nextSvg, notes, onPrev, onNext }) {
  const L = labels.slides;
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1e3);
    return () => clearInterval(t);
  }, []);
  const secs = Math.floor((now - startedAt) / 1e3);
  const clock = `${String(Math.floor(secs / 60)).padStart(2, "0")}:${String(secs % 60).padStart(2, "0")}`;
  const ink = "#f7f4ed";
  const box = { background: "#000", borderRadius: 3, overflow: "hidden", aspectRatio: "16 / 9" };
  const btn = {
    height: 36,
    padding: "0 14px",
    border: 0,
    borderRadius: 8,
    background: "#3a3833",
    color: ink,
    font: "500 14px system-ui, sans-serif",
    cursor: "pointer"
  };
  return /* @__PURE__ */ jsxs("div", { style: {
    boxSizing: "border-box",
    minHeight: "100vh",
    padding: 24,
    background: "#1c1b19",
    color: ink,
    font: "400 14px system-ui, sans-serif",
    display: "grid",
    gridTemplateColumns: "2fr 1fr",
    gap: 20
  }, children: [
    /* @__PURE__ */ jsxs("div", { style: { display: "flex", flexDirection: "column", gap: 12 }, children: [
      /* @__PURE__ */ jsx("div", { style: box, dangerouslySetInnerHTML: currentSvg ? { __html: currentSvg } : void 0 }),
      /* @__PURE__ */ jsxs("div", { style: { display: "flex", alignItems: "center", gap: 8 }, children: [
        /* @__PURE__ */ jsx("button", { type: "button", "data-presenter": "", style: btn, onClick: onPrev, children: L.previous }),
        /* @__PURE__ */ jsx("span", { style: { minWidth: 64, textAlign: "center" }, children: L.counter(Math.min(index + 1, total), total) }),
        /* @__PURE__ */ jsx("button", { type: "button", "data-presenter": "", style: btn, onClick: onNext, children: L.next }),
        /* @__PURE__ */ jsxs("span", { style: { marginLeft: "auto", fontVariantNumeric: "tabular-nums" }, children: [
          L.presenterTimer,
          " ",
          clock
        ] })
      ] }),
      /* @__PURE__ */ jsxs("div", { style: {
        flex: 1,
        background: "#28261f",
        borderRadius: 12,
        padding: "16px 20px",
        whiteSpace: "pre-wrap",
        fontSize: 18,
        lineHeight: 1.5,
        overflow: "auto"
      }, children: [
        /* @__PURE__ */ jsx("div", { style: { fontSize: 12, letterSpacing: ".06em", textTransform: "uppercase", color: "#a39e96", marginBottom: 8 }, children: L.notes }),
        notes
      ] })
    ] }),
    /* @__PURE__ */ jsxs("div", { style: { display: "flex", flexDirection: "column", gap: 8 }, children: [
      /* @__PURE__ */ jsx("span", { style: { fontSize: 12, letterSpacing: ".06em", textTransform: "uppercase", color: "#a39e96" }, children: L.presenterNext }),
      nextSvg ? /* @__PURE__ */ jsx("div", { style: box, dangerouslySetInnerHTML: { __html: nextSvg } }) : /* @__PURE__ */ jsx("div", { style: { ...box, display: "grid", placeItems: "center", color: "#a39e96" }, children: L.presenterEnd })
    ] })
  ] });
}
function PresentButton({ labels, shortcut, presenterView = true, onPresent }) {
  const L = labels.slides;
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const close = useCallback(() => setOpen(false), []);
  const within = useCallback(() => ref.current, []);
  return /* @__PURE__ */ jsxs("div", { ref, className: "canvas2-slides-present-btn", children: [
    /* @__PURE__ */ jsxs(
      "button",
      {
        type: "button",
        className: "canvas2-slides-present-main",
        title: `${L.present} (${shortcut})`,
        onClick: () => onPresent({ fromStart: false, presenter: false }),
        children: [
          /* @__PURE__ */ jsx(SlidesIcon.play, {}),
          /* @__PURE__ */ jsx("span", { children: L.present })
        ]
      }
    ),
    /* @__PURE__ */ jsx("span", { className: "canvas2-slides-present-split", "aria-hidden": "true" }),
    /* @__PURE__ */ jsx(
      "button",
      {
        type: "button",
        className: "canvas2-slides-present-caret",
        "aria-label": L.presentOptions,
        "aria-haspopup": "menu",
        "aria-expanded": open,
        onClick: () => setOpen((v) => !v),
        children: /* @__PURE__ */ jsx(SlidesIcon.caret, {})
      }
    ),
    open && /* @__PURE__ */ jsx(
      SlidesMenu,
      {
        label: L.presentOptions,
        onClose: close,
        keepOpenWithin: within,
        style: { position: "absolute", top: 34, right: 0 },
        items: [
          { label: L.present, icon: /* @__PURE__ */ jsx(SlidesIcon.play, {}), shortcut, onSelect: () => onPresent({ fromStart: false, presenter: false }) },
          { label: L.presentFromStart, onSelect: () => onPresent({ fromStart: true, presenter: false }) },
          ...presenterView ? [{ label: L.presenterView, icon: /* @__PURE__ */ jsx(SlidesIcon.presenter, {}), onSelect: () => onPresent({ fromStart: false, presenter: true }) }] : []
        ]
      }
    )
  ] });
}
function elementSceneBounds(el) {
  const points = el.points;
  if (points && points.length) {
    const xs2 = points.map((p) => el.x + p[0]);
    const ys2 = points.map((p) => el.y + p[1]);
    const x2 = Math.min(...xs2);
    const y2 = Math.min(...ys2);
    return { x: x2, y: y2, width: Math.max(...xs2) - x2, height: Math.max(...ys2) - y2 };
  }
  const angle = el.angle ?? 0;
  if (!angle) return { x: el.x, y: el.y, width: el.width, height: el.height };
  const cx = el.x + el.width / 2;
  const cy = el.y + el.height / 2;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const corners = [
    [el.x, el.y],
    [el.x + el.width, el.y],
    [el.x, el.y + el.height],
    [el.x + el.width, el.y + el.height]
  ].map(([px, py]) => [cx + (px - cx) * cos - (py - cy) * sin, cy + (px - cx) * sin + (py - cy) * cos]);
  const xs = corners.map((c) => c[0]);
  const ys = corners.map((c) => c[1]);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
}
function inside$1(inner, outer) {
  return inner.x >= outer.x && inner.y >= outer.y && inner.x + inner.width <= outer.x + outer.width && inner.y + inner.height <= outer.y + outer.height;
}
function selectInBox(elements, pageId, box, previous) {
  var _a, _b;
  const members = elements.filter((e) => !e.isDeleted && e.frameId === pageId);
  const selectedElementIds = { ...(previous == null ? void 0 : previous.selectedElementIds) ?? {} };
  const selectedGroupIds = { ...(previous == null ? void 0 : previous.selectedGroupIds) ?? {} };
  for (const el of members) {
    if (el.locked || isPageBackground(el)) continue;
    if (el.containerId) continue;
    if (!inside$1(elementSceneBounds(el), box)) continue;
    const outer = ((_a = el.groupIds) == null ? void 0 : _a.length) ? el.groupIds[el.groupIds.length - 1] : null;
    if (!outer) {
      selectedElementIds[el.id] = true;
      continue;
    }
    selectedGroupIds[outer] = true;
    for (const mate of members) {
      if (((_b = mate.groupIds) == null ? void 0 : _b.includes(outer)) && !mate.containerId) {
        selectedElementIds[mate.id] = true;
      }
    }
  }
  return { selectedElementIds, selectedGroupIds };
}
const MARQUEE_THRESHOLD = 4;
function SlideMask({ api, rootRef, activePageId, stage, limits }) {
  var _a;
  const [slide, setSlide] = useState(null);
  const layer = useRef(null);
  const drag = useRef(null);
  const [marquee, setMarquee] = useState(null);
  useEffect(() => {
    let lastElements = null;
    let box = activePageId ? pageBox(api, activePageId) : null;
    const track = (fromChange) => {
      if (fromChange) {
        const elements = api.getSceneElements();
        if (elements !== lastElements) {
          lastElements = elements;
          box = activePageId ? pageBox(api, activePageId) : null;
        }
      }
      const next = box ? boxOnScreen(box, currentViewport(api)) : null;
      setSlide(
        (prev) => prev && next && Math.abs(prev.left - next.left) < 0.5 && Math.abs(prev.top - next.top) < 0.5 && Math.abs(prev.width - next.width) < 0.5 ? prev : next
      );
    };
    track(true);
    const offScroll = api.onScrollChange(() => track(false));
    const offChange = api.onChange(() => track(true));
    return () => {
      offScroll();
      offChange();
    };
  }, [api, activePageId]);
  useEffect(() => {
    const el = layer.current;
    if (!el) return;
    const onWheel = (e) => {
      var _a2, _b;
      if (!((_b = (_a2 = e.target) == null ? void 0 : _a2.closest) == null ? void 0 : _b.call(_a2, ".canvas2-slides-mask"))) return;
      e.preventDefault();
      forwardWheel(rootRef.current, e);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [rootRef]);
  const onPointerDown = (e) => {
    var _a2, _b;
    if (e.button !== 0) return;
    (_b = (_a2 = e.currentTarget).setPointerCapture) == null ? void 0 : _b.call(_a2, e.pointerId);
    drag.current = { pointerId: e.pointerId, x0: e.clientX, y0: e.clientY, x1: e.clientX, y1: e.clientY, shift: e.shiftKey, moved: false };
    if (!e.shiftKey) {
      api.updateScene({ appState: { selectedElementIds: {}, selectedGroupIds: {} }, captureUpdate: CaptureUpdateAction.NEVER });
    }
  };
  const onPointerMove = (e) => {
    const d = drag.current;
    if (!d || d.pointerId !== e.pointerId) return;
    d.x1 = e.clientX;
    d.y1 = e.clientY;
    if (!d.moved && Math.hypot(d.x1 - d.x0, d.y1 - d.y0) < MARQUEE_THRESHOLD) return;
    d.moved = true;
    setMarquee({ ...d });
  };
  const onPointerUp = (e) => {
    const d = drag.current;
    if (!d || d.pointerId !== e.pointerId) return;
    drag.current = null;
    setMarquee(null);
    if (!d.moved || !activePageId) return;
    const state = api.getAppState();
    const a = viewportCoordsToSceneCoords({ clientX: d.x0, clientY: d.y0 }, state);
    const b = viewportCoordsToSceneCoords({ clientX: e.clientX, clientY: e.clientY }, state);
    const box = { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), width: Math.abs(a.x - b.x), height: Math.abs(a.y - b.y) };
    const previous = d.shift ? { selectedElementIds: { ...state.selectedElementIds }, selectedGroupIds: { ...state.selectedGroupIds } } : void 0;
    const next = selectInBox(api.getSceneElements(), activePageId, box, previous);
    api.updateScene({ appState: { ...next, editingGroupId: null }, captureUpdate: CaptureUpdateAction.NEVER });
  };
  const onPointerCancel = () => {
    drag.current = null;
    setMarquee(null);
  };
  const bands = slide ? maskBands(stage, slide, limits) : [];
  const origin = marquee ? (_a = layer.current) == null ? void 0 : _a.getBoundingClientRect() : null;
  return /* @__PURE__ */ jsxs("div", { ref: layer, className: "canvas2-slides-mask-layer", "aria-hidden": "true", children: [
    bands.map((band, i) => /* @__PURE__ */ jsx(
      "div",
      {
        className: "canvas2-slides-mask",
        style: band,
        onPointerDown,
        onPointerMove,
        onPointerUp,
        onPointerCancel
      },
      i
    )),
    marquee && origin ? /* @__PURE__ */ jsx("div", { className: "canvas2-slides-marquee", style: {
      left: Math.min(marquee.x0, marquee.x1) - origin.left,
      top: Math.min(marquee.y0, marquee.y1) - origin.top,
      width: Math.abs(marquee.x1 - marquee.x0),
      height: Math.abs(marquee.y1 - marquee.y0)
    } }) : null
  ] });
}
function maskBands(stage, slide, limits) {
  const right = stage.left + stage.width;
  const bottom = stage.top + stage.height;
  const sTop = Math.max(stage.top, slide.top);
  const sBottom = Math.min(bottom, slide.top + slide.height);
  const sLeft = Math.max(stage.left, slide.left);
  const sRight = Math.min(right, slide.left + slide.width);
  const bands = [
    // Arriba y abajo, a lo ancho del hueco: desde las barras hasta el borde
    // del editor (las notas van encima de la de abajo).
    { left: stage.left, top: limits.top, width: stage.width, height: Math.max(0, sTop - limits.top) },
    { left: stage.left, top: sBottom, width: stage.width, height: Math.max(0, limits.bottom - sBottom) },
    // Izquierda y derecha, a la altura de la diapositiva.
    { left: stage.left, top: sTop, width: Math.max(0, sLeft - stage.left), height: Math.max(0, sBottom - sTop) },
    { left: sRight, top: sTop, width: Math.max(0, right - sRight), height: Math.max(0, sBottom - sTop) }
  ];
  return bands.filter((b) => b.width > 0 && b.height > 0);
}
function forwardWheel(root, e) {
  var _a;
  const target = (root == null ? void 0 : root.querySelector(".excalidraw__canvas.interactive")) ?? (root == null ? void 0 : root.querySelector("canvas"));
  if (!target) return;
  const View = ((_a = target.ownerDocument.defaultView) == null ? void 0 : _a.WheelEvent) ?? WheelEvent;
  target.dispatchEvent(new View("wheel", e));
}
const SECOND_PASS_MS = 400;
function useRepaintImagesOnLoad(api) {
  useEffect(() => {
    const seen = /* @__PURE__ */ new Set();
    const timers = /* @__PURE__ */ new Set();
    let alive = true;
    const repaint = (fileId) => {
      if (!alive) return;
      const elements = api.getSceneElements();
      if (!elements.some((el) => el.type === "image" && el.fileId === fileId && !el.isDeleted)) return;
      commitElements(
        api,
        elements.map((el) => el.type === "image" && el.fileId === fileId ? { ...el } : el),
        "never"
      );
    };
    const check = () => {
      const files = api.getFiles();
      for (const [fileId, file] of Object.entries(files)) {
        if (seen.has(fileId) || !(file == null ? void 0 : file.dataURL)) continue;
        seen.add(fileId);
        const image = new Image();
        image.src = file.dataURL;
        image.decode().then(() => {
          repaint(fileId);
          const later = setTimeout(() => {
            timers.delete(later);
            repaint(fileId);
          }, SECOND_PASS_MS);
          timers.add(later);
        }).catch(() => {
        });
      }
    };
    check();
    const off = api.onChange(check);
    return () => {
      alive = false;
      off();
      for (const timer of timers) clearTimeout(timer);
    };
  }, [api]);
}
const MENUBAR_H = 34;
const TOOLBAR_H = 52;
const FILMSTRIP_W = 224;
const RAIL_W = 80;
const PANEL_W = 336;
const NOTES_H = 96;
const STAGE_PAD = 16;
const NO_PROPS_TOOLS = /* @__PURE__ */ new Set(["selection", "hand", "eraser", "laser"]);
const PILL_INSET = 16 + 8;
function SlidesWorkspace(props) {
  const {
    api,
    rootRef,
    activePageId,
    onActiveChange,
    hostPages,
    panels,
    labels,
    pageSize,
    thumbnailFiles,
    hydrateFiles,
    fontFaces,
    viewMode,
    workspace,
    onWorkspaceChange,
    workspaces,
    onSaveComponent,
    host,
    lang,
    mesa
  } = props;
  const L = labels.slides;
  const deck = useDeck(api, labels.pages);
  const thumbs = usePageThumbnails(api, { files: thumbnailFiles, width: 336, hydrate: hydrateFiles });
  useRepaintImagesOnLoad(api);
  const [transitionOpen, setTransitionOpen] = useState(false);
  const hostPanel = props.openPanel ?? null;
  useEffect(() => {
    if (hostPanel) setTransitionOpen(false);
  }, [hostPanel]);
  const openPanel = transitionOpen ? "transition" : hostPanel;
  const setOpenPanel = (next) => {
    var _a;
    const value = typeof next === "function" ? next(openPanel) : next;
    setTransitionOpen(value === "transition");
    (_a = props.onOpenPanelChange) == null ? void 0 : _a.call(props, value === "transition" ? null : value);
  };
  useEffect(() => {
    var _a;
    if (openPanel) (_a = api.toggleSidebar) == null ? void 0 : _a.call(api, { name: "default", force: false });
  }, [api, openPanel]);
  const [view, setView] = useState("slide");
  const [menusHidden, setMenusHidden] = useState(false);
  const [filmstripHidden, setFilmstripHidden] = useState(false);
  const [showNotes, setShowNotes] = useState(true);
  const [presenting, setPresenting] = useState(null);
  const [ctx, setCtx] = useState(null);
  const [notice, setNotice] = useState(null);
  const noticeTimer = useRef(void 0);
  const busy = useRef(false);
  const say = useCallback((text, ms = 0) => {
    clearTimeout(noticeTimer.current);
    setNotice(text);
    if (text && ms) noticeTimer.current = setTimeout(() => setNotice(null), ms);
  }, []);
  useEffect(() => () => clearTimeout(noticeTimer.current), []);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [fixedWidth, setFixedWidth] = useState(0);
  const activeIndex = deck.slides.findIndex((s) => s.id === activePageId);
  const active = deck.slides[activeIndex] ?? null;
  const lastIndex = useRef(0);
  if (activeIndex >= 0) lastIndex.current = activeIndex;
  const activate = (id) => id === activePageId ? fitRef.current() : onActiveChange(id);
  useEffect(() => {
    if (!deck.slides.length || activeIndex >= 0) return;
    if (activePageId && pageBox(api, activePageId)) return;
    const fallback = deck.slides[Math.min(lastIndex.current, deck.slides.length - 1)];
    if (fallback) onActiveChange(fallback.id);
  }, [api, deck.slides, activeIndex, activePageId, onActiveChange]);
  useEffect(() => api.onChange(() => {
    const next = selectionWithoutFrames(api.getAppState().selectedElementIds ?? {}, api.getSceneElements());
    if (next) api.updateScene({ appState: { selectedElementIds: next }, captureUpdate: CaptureUpdateAction.NEVER });
  }), [api]);
  useEffect(() => {
    const { selectedElementIds: ids } = api.getAppState();
    if (!api.getSceneElements().some((e) => ids[e.id] && e.frameId !== activePageId)) return;
    api.updateScene({
      appState: { selectedElementIds: {}, selectedGroupIds: {}, editingGroupId: null, selectedLinearElement: null },
      captureUpdate: CaptureUpdateAction.NEVER
    });
  }, [api, activePageId]);
  const newSize = active ? { width: active.width, height: active.height } : pageSize ?? DEFAULT_PAGE_SIZE;
  const root = () => rootRef.current;
  useLayoutEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const measure2 = () => setSize({ w: el.clientWidth, h: el.clientHeight });
    measure2();
    const ro = new ResizeObserver(measure2);
    ro.observe(el);
    return () => ro.disconnect();
  }, [rootRef]);
  const topH = (menusHidden ? 0 : MENUBAR_H) + TOOLBAR_H;
  const leftW = filmstripHidden ? 0 : FILMSTRIP_W;
  const rightW = RAIL_W + (openPanel ? PANEL_W : 0);
  const bottomH = showNotes ? NOTES_H : STAGE_PAD;
  const stage = useMemo(() => ({
    left: leftW,
    top: topH + STAGE_PAD,
    width: Math.max(0, size.w - leftW - rightW),
    height: Math.max(0, size.h - topH - STAGE_PAD - bottomH)
  }), [leftW, topH, rightW, bottomH, size.w, size.h]);
  const fit = useCallback(() => {
    if (activePageId && view === "slide") fitPageInRect(api, activePageId, stage);
  }, [api, activePageId, view, stage]);
  useEffect(() => {
    fit();
  }, [fit, active == null ? void 0 : active.width, active == null ? void 0 : active.height, active == null ? void 0 : active.x, active == null ? void 0 : active.y]);
  const fitRef = useRef(fit);
  fitRef.current = fit;
  const seenIds = useRef(null);
  useEffect(() => {
    const ids = deck.slides.map((s) => s.id);
    const before = seenIds.current;
    seenIds.current = new Set(ids);
    if (!(before == null ? void 0 : before.size)) return;
    const added = ids.filter((id) => !before.has(id) && !(hostPages == null ? void 0 : hostPages.current.delete(id)));
    if (!added.length) return;
    if (!activePageId || !added.includes(activePageId)) onActiveChange(added[0]);
    const later = setTimeout(() => fitRef.current(), 360);
    return () => clearTimeout(later);
  }, [deck.slides]);
  useEffect(() => {
    let found = -1;
    let later;
    const stop = api.onChange(() => {
      var _a;
      const matches = api.getAppState().searchMatches ?? [];
      const at = matches.findIndex((match) => match.focus);
      if (at === found) return;
      found = at;
      const slide = (_a = api.getSceneElements().find((e) => {
        var _a2;
        return e.id === ((_a2 = matches[at]) == null ? void 0 : _a2.id);
      })) == null ? void 0 : _a.frameId;
      if (!slide) return;
      onActiveChange(slide);
      clearTimeout(later);
      later = setTimeout(() => fitRef.current(), 360);
    });
    return () => {
      stop();
      clearTimeout(later);
    };
  }, [api, onActiveChange]);
  useEffect(() => {
    var _a;
    const el = rootRef.current;
    if (!el) return;
    const box = el.getBoundingClientRect();
    const side = (_a = el.querySelector(".FixedSideContainer_side_top")) == null ? void 0 : _a.getBoundingClientRect();
    const dx = side ? side.left - box.left : 16;
    const dy = side ? side.top - box.top : 16;
    const dr = side ? box.right - side.right : 16;
    el.style.setProperty("--slides-props-top", `${(menusHidden ? 0 : MENUBAR_H) + 4 - dy}px`);
    el.style.setProperty("--slides-props-left", `${PILL_INSET + fixedWidth - dx}px`);
    el.style.setProperty("--slides-props-right", `${PILL_INSET + 40 - dr}px`);
    el.style.setProperty("--slides-top", `${topH}px`);
    el.style.setProperty("--slides-left", `${leftW}px`);
    el.style.setProperty("--slides-right", `${rightW}px`);
    el.style.setProperty("--slides-bottom", `${bottomH}px`);
    return () => {
      for (const p of [
        "--slides-props-top",
        "--slides-props-left",
        "--slides-props-right",
        "--slides-top",
        "--slides-left",
        "--slides-right",
        "--slides-bottom"
      ]) {
        el.style.removeProperty(p);
      }
    };
  }, [rootRef, menusHidden, fixedWidth, size.w, topH, leftW, rightW, bottomH]);
  const setTool = (tool) => api.setActiveTool({ type: tool });
  const togglePanel = (id) => setOpenPanel((p) => p === id ? null : id);
  const has = (id) => panels.some((p) => p.id === id);
  const fitZoom = () => {
    setView("slide");
    fit();
  };
  const zoomTo = (z) => {
    const s = currentViewport(api);
    const cx = stage.left + stage.width / 2;
    const cy = stage.top + stage.height / 2;
    const sceneX = cx / s.zoom - s.scrollX;
    const sceneY = cy / s.zoom - s.scrollY;
    api.updateScene({
      appState: { zoom: { value: z }, scrollX: cx / z - sceneX, scrollY: cy / z - sceneY },
      captureUpdate: CaptureUpdateAction.NEVER
    });
  };
  const doExport = async (kind) => {
    var _a, _b;
    if (busy.current) return;
    busy.current = true;
    say(labels.menu.exporting);
    try {
      const files = await runCanvasExport(api, kind, {
        activePageId,
        hydrateFiles,
        fontFaces,
        fallbackName: labels.menu.exportName,
        pageNames: labels.pages,
        title: host == null ? void 0 : host.title,
        lang,
        saveFile: props.saveFile ?? void 0,
        saveFolder: props.saveFolder
      });
      say(null);
      if (files.length) (_a = props.onExported) == null ? void 0 : _a.call(props, files);
    } catch (err) {
      console.error("[canvas2] export failed", err);
      (_b = props.onExportError) == null ? void 0 : _b.call(props, err);
      say(labels.menu.exportFailed, 4e3);
    } finally {
      busy.current = false;
    }
  };
  const present = (fromStart, presenter = false) => {
    var _a;
    return setPresenting({ startId: fromStart ? ((_a = deck.slides[0]) == null ? void 0 : _a.id) ?? null : activePageId, presenter });
  };
  const keyWords = L.keys;
  const sizeLabel = (s) => {
    const preset = PAGE_SIZE_PRESETS.find((p) => p.width === s.width && p.height === s.height);
    return preset ? labels.sizes[preset.key] ?? preset.label : `${s.width} × ${s.height}`;
  };
  const currentSize = active ?? deck.slides[0] ?? null;
  const sizeItems = PAGE_SIZE_PRESETS.map((p) => ({
    label: sizeLabel(p),
    checked: Boolean(currentSize && currentSize.width === p.width && currentSize.height === p.height),
    onSelect: () => resizeAllSlides(api, { width: p.width, height: p.height })
  }));
  const slideItems = (id, withSize) => {
    const i = deck.slides.findIndex((s) => s.id === id);
    const slide = deck.slides[i];
    const panelItem = (panel, label, icon2) => panel === "transition" || has(panel) ? [{ label, icon: icon2, onSelect: () => {
      activate(id);
      setOpenPanel(panel);
    } }] : [];
    return [
      { label: L.newSlide, icon: /* @__PURE__ */ jsx(SlidesIcon.plus, {}), shortcut: shortcutLabel("newSlide", keyWords), onSelect: () => newSlide(api, id, newSize, labels.pages, activate) },
      { label: L.duplicateSlide, icon: /* @__PURE__ */ jsx(SlidesIcon.duplicate, {}), onSelect: () => duplicateSlide(api, id, labels.pages, activate) },
      { label: L.deleteSlide, icon: /* @__PURE__ */ jsx(SlidesIcon.trash, {}), disabled: !canDeleteSlide(deck.slides), onSelect: () => deleteSlide(api, id, activate) },
      { label: (slide == null ? void 0 : slide.skipped) ? L.unskipSlide : L.skipSlide, icon: (slide == null ? void 0 : slide.skipped) ? /* @__PURE__ */ jsx(SlidesIcon.eye, {}) : /* @__PURE__ */ jsx(SlidesIcon.eyeOff, {}), onSelect: () => toggleSkip(api, id) },
      {
        kind: "submenu",
        label: L.moveSlide,
        icon: /* @__PURE__ */ jsx(SlidesIcon.move, {}),
        items: [
          { label: L.moveToStart, icon: /* @__PURE__ */ jsx(SlidesIcon.toStart, {}), disabled: i <= 0, onSelect: () => moveSlide(api, id, "start") },
          { label: L.moveUp, shortcut: shortcutLabel("moveUp", keyWords), disabled: i <= 0, onSelect: () => moveSlide(api, id, "up") },
          { label: L.moveDown, shortcut: shortcutLabel("moveDown", keyWords), disabled: i >= deck.slides.length - 1, onSelect: () => moveSlide(api, id, "down") },
          { label: L.moveToEnd, icon: /* @__PURE__ */ jsx(SlidesIcon.toEnd, {}), disabled: i >= deck.slides.length - 1, onSelect: () => moveSlide(api, id, "end") }
        ]
      },
      { kind: "separator" },
      ...panelItem("design", L.changeBackground, /* @__PURE__ */ jsx(SlidesIcon.background, {})),
      ...panelItem("components", L.applyComponent, /* @__PURE__ */ jsx(SlidesIcon.layout, {})),
      ...panelItem("transition", L.transition, /* @__PURE__ */ jsx(SlidesIcon.transition, {})),
      ...withSize ? [{ kind: "separator" }, { kind: "submenu", label: L.pageSizeCurrent(currentSize ? sizeLabel(currentSize) : ""), icon: /* @__PURE__ */ jsx(SlidesIcon.size, {}), items: sizeItems }] : [],
      ...has("brand") ? [{ kind: "separator" }, ...panelItem("brand", L.changeTheme, /* @__PURE__ */ jsx(SlidesIcon.brand, {}))] : []
    ];
  };
  const keyItem = (label, name, extra = {}) => ({
    label,
    shortcut: shortcutLabel(name, keyWords),
    onSelect: () => runCanvasKey(root(), name),
    ...extra
  });
  const workspaceName = (w) => labels.workspace[w] ?? w;
  const exportEntries = exportItems();
  const editMenus = [
    {
      id: "file",
      label: L.file,
      items: [
        { label: L.newSlide, icon: /* @__PURE__ */ jsx(SlidesIcon.plus, {}), shortcut: shortcutLabel("newSlide", keyWords), onSelect: () => newSlide(api, activePageId, newSize, labels.pages, activate) },
        ...props.onImportSlides ? [{ label: L.importSlides, icon: /* @__PURE__ */ jsx(SlidesIcon.upload, {}), onSelect: props.onImportSlides }] : [],
        ...exportEntries.length ? [{ kind: "separator" }, ...exportEntries] : [],
        ...onSaveComponent ? [{ kind: "separator" }, { label: labels.components.save, onSelect: onSaveComponent }] : [],
        { kind: "separator" },
        { kind: "submenu", label: L.pageSize, icon: /* @__PURE__ */ jsx(SlidesIcon.size, {}), items: sizeItems }
      ]
    },
    {
      id: "edit",
      label: L.edit,
      items: [
        keyItem(L.undo, "undo", { icon: /* @__PURE__ */ jsx(SlidesIcon.undo, {}) }),
        keyItem(L.redo, "redo", { icon: /* @__PURE__ */ jsx(SlidesIcon.redo, {}) }),
        { kind: "separator" },
        keyItem(L.duplicate, "duplicate", { icon: /* @__PURE__ */ jsx(SlidesIcon.copy, {}), disabled: !deck.hasSelection }),
        keyItem(L.delete, "delete", { icon: /* @__PURE__ */ jsx(SlidesIcon.trash, {}), disabled: !deck.hasSelection }),
        { kind: "separator" },
        { label: L.selectAll, shortcut: shortcutLabel("selectAll", keyWords), onSelect: () => selectAllInSlide(api, activePageId) }
      ]
    },
    { id: "view", label: L.view, items: viewItems() },
    {
      id: "insert",
      label: L.insert,
      items: [
        { label: L.textBox, icon: /* @__PURE__ */ jsx(SlidesIcon.text, {}), onSelect: () => setTool("text") },
        ...(host == null ? void 0 : host.onInsertImage) || has("library") ? [{ label: (host == null ? void 0 : host.onInsertImage) ? labels.workspace.image : L.image, icon: /* @__PURE__ */ jsx(SlidesIcon.image, {}), onSelect: (host == null ? void 0 : host.onInsertImage) ?? (() => setOpenPanel("library")) }] : [],
        {
          kind: "submenu",
          label: L.shape,
          icon: /* @__PURE__ */ jsx(SlidesIcon.shape, {}),
          items: [
            { label: L.rectangle, icon: /* @__PURE__ */ jsx(SlidesIcon.rectangle, {}), onSelect: () => setTool("rectangle") },
            { label: L.ellipse, icon: /* @__PURE__ */ jsx(SlidesIcon.ellipse, {}), onSelect: () => setTool("ellipse") },
            { label: L.diamond, icon: /* @__PURE__ */ jsx(SlidesIcon.diamond, {}), onSelect: () => setTool("diamond") }
          ]
        },
        {
          kind: "submenu",
          label: L.line,
          icon: /* @__PURE__ */ jsx(SlidesIcon.line, {}),
          items: [
            { label: L.line, icon: /* @__PURE__ */ jsx(SlidesIcon.line, {}), onSelect: () => setTool("line") },
            { label: L.arrow, icon: /* @__PURE__ */ jsx(SlidesIcon.arrow, {}), onSelect: () => setTool("arrow") }
          ]
        },
        { kind: "separator" },
        { label: L.newSlide, icon: /* @__PURE__ */ jsx(SlidesIcon.plus, {}), shortcut: shortcutLabel("newSlide", keyWords), onSelect: () => newSlide(api, activePageId, newSize, labels.pages, activate) },
        ...has("components") ? [{ label: L.applyComponent, icon: /* @__PURE__ */ jsx(SlidesIcon.layout, {}), onSelect: () => setOpenPanel("components") }] : []
      ]
    },
    {
      id: "format",
      label: L.format,
      items: [
        ...has("design") ? [{ label: L.changeBackground, icon: /* @__PURE__ */ jsx(SlidesIcon.background, {}), onSelect: () => setOpenPanel("design") }] : [],
        ...has("brand") ? [{ label: L.changeTheme, icon: /* @__PURE__ */ jsx(SlidesIcon.brand, {}), onSelect: () => setOpenPanel("brand") }] : [],
        { label: L.transition, icon: /* @__PURE__ */ jsx(SlidesIcon.transition, {}), onSelect: () => setOpenPanel("transition") }
      ]
    },
    { id: "slide", label: L.slide, items: activePageId ? slideItems(activePageId, true) : [] },
    {
      id: "arrange",
      label: L.arrange,
      items: [
        {
          kind: "submenu",
          label: L.order,
          disabled: !deck.hasSelection,
          items: [
            keyItem(L.bringToFront, "bringToFront"),
            keyItem(L.bringForward, "bringForward"),
            keyItem(L.sendBackward, "sendBackward"),
            keyItem(L.sendToBack, "sendToBack")
          ]
        },
        {
          kind: "submenu",
          label: L.align,
          disabled: !deck.hasSelection || !activePageId,
          items: PAGE_ALIGNMENTS.map((a) => ({
            label: labels.align[a.key],
            onSelect: () => {
              if (activePageId) alignToPage(api, activePageId, a.key);
            }
          }))
        },
        { kind: "separator" },
        keyItem(L.group, "group", { disabled: !deck.hasSelection }),
        keyItem(L.ungroup, "ungroup", { disabled: !deck.hasSelection })
      ]
    }
  ];
  const menus = viewMode ? editMenus.map((menu) => menu.id === "view" ? menu : {
    ...menu,
    items: menu.items.map((entry) => exportEntries.includes(entry) ? entry : lockEntry(entry))
  }) : editMenus;
  function exportItems() {
    if (props.saveFile === null) return [];
    return [{
      kind: "submenu",
      label: labels.menu.export,
      items: [
        { label: labels.menu.exportPngPage, onSelect: () => void doExport("png") },
        { label: labels.menu.exportPngAll, onSelect: () => void doExport("png-all") },
        { label: labels.menu.exportSvg, onSelect: () => void doExport("svg") },
        { label: labels.menu.exportPdf, onSelect: () => void doExport("pdf") },
        { kind: "separator" },
        { label: labels.menu.exportPptx, onSelect: () => void doExport("pptx") },
        { label: labels.menu.exportPotx, onSelect: () => void doExport("potx") }
      ]
    }];
  }
  function viewItems() {
    return [
      { label: L.present, icon: /* @__PURE__ */ jsx(SlidesIcon.play, {}), shortcut: shortcutLabel("present", keyWords), onSelect: () => present(false) },
      { label: L.presentFromStart, onSelect: () => present(true) },
      ...(host == null ? void 0 : host.presenterView) !== false ? [{ label: L.presenterView, icon: /* @__PURE__ */ jsx(SlidesIcon.presenter, {}), onSelect: () => present(false, true) }] : [],
      { kind: "separator" },
      { label: L.gridView, checked: view === "grid", onSelect: () => setView((v) => v === "grid" ? "slide" : "grid") },
      { label: L.showNotes, checked: showNotes, onSelect: () => setShowNotes((v) => !v) },
      { label: L.showFilmstrip, checked: !filmstripHidden, onSelect: () => setFilmstripHidden((v) => !v) },
      { kind: "separator" },
      { label: L.zoomFit, onSelect: fitZoom },
      keyItem(L.zoomIn, "zoomIn"),
      keyItem(L.zoomOut, "zoomOut"),
      ...onWorkspaceChange ? [
        { kind: "separator" },
        {
          kind: "submenu",
          label: L.workspace,
          items: workspaces.map((w) => ({
            label: workspaceName(w),
            checked: w === workspace,
            onSelect: () => onWorkspaceChange(w)
          }))
        }
      ] : []
    ];
  }
  const shortcuts = useRef({ newSlide: () => {
  }, selectAll: () => {
  }, present: () => {
  }, presenting: false, viewMode: false });
  shortcuts.current = {
    newSlide: () => newSlide(api, activePageId, newSize, labels.pages, activate),
    selectAll: () => selectAllInSlide(api, activePageId),
    present: (fromStart) => present(fromStart),
    presenting: Boolean(presenting),
    viewMode: Boolean(viewMode)
  };
  useEffect(() => {
    const onKey = (e) => {
      var _a, _b;
      const now = shortcuts.current;
      if (now.presenting || e.defaultPrevented) return;
      const target = e.target;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)) return;
      const scope = (_a = rootRef.current) == null ? void 0 : _a.closest(".canvas2-workspace");
      if (!scope) return;
      if (target && target !== document.body && !scope.contains(target)) return;
      const ctrl = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();
      if (ctrl && key === "m" && ((_b = target == null ? void 0 : target.closest) == null ? void 0 : _b.call(target, ".canvas2-slides-filmstrip"))) return;
      if (ctrl && !e.altKey && e.key === "Enter") now.present(e.shiftKey);
      else if (now.viewMode) return;
      else if (ctrl && !e.shiftKey && !e.altKey && key === "m") now.newSlide();
      else if (ctrl && !e.shiftKey && !e.altKey && key === "a") now.selectAll();
      else return;
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [rootRef]);
  const status = notice ?? void 0;
  const fitted = active && stage.width > 0 ? boxOnScreen(
    { x: 0, y: 0, width: active.width, height: active.height },
    { ...fitBoxInRect({ x: 0, y: 0, width: active.width, height: active.height }, stage), scrollX: 0, scrollY: 0 }
  ) : null;
  const notesWidth = Math.round((fitted == null ? void 0 : fitted.width) ?? stage.width * 0.9);
  return /* @__PURE__ */ jsxs(
    "div",
    {
      className: "canvas2-slides",
      "data-menus-hidden": menusHidden ? "" : void 0,
      "data-filmstrip-hidden": filmstripHidden ? "" : void 0,
      style: {
        ["--slides-top"]: `${topH}px`,
        ["--slides-left"]: `${leftW}px`,
        ["--slides-right"]: `${rightW}px`,
        // La máscara y la cuadrícula, del color de la mesa que pinta el lienzo.
        ["--slides-stage"]: mesa ?? api.getAppState().viewBackgroundColor
      },
      children: [
        view === "slide" && /* @__PURE__ */ jsx(
          SlideMask,
          {
            api,
            rootRef,
            activePageId,
            stage,
            limits: { top: topH, bottom: size.h }
          }
        ),
        !menusHidden && /* @__PURE__ */ jsx(
          SlidesMenuBar,
          {
            title: host == null ? void 0 : host.title,
            menus,
            label: L.menubar,
            status,
            end: /* @__PURE__ */ jsxs(Fragment$1, { children: [
              props.modeSwitch,
              /* @__PURE__ */ jsx(
                PresentButton,
                {
                  labels,
                  shortcut: shortcutLabel("present", keyWords),
                  presenterView: host == null ? void 0 : host.presenterView,
                  onPresent: ({ fromStart, presenter }) => present(fromStart, presenter)
                }
              )
            ] })
          }
        ),
        /* @__PURE__ */ jsx(
          SlidesToolbar,
          {
            labels,
            activeTool: deck.activeTool,
            formatting: deck.hasSelection || !NO_PROPS_TOOLS.has(deck.activeTool),
            zoom: deck.zoom,
            openPanel,
            available: {
              design: has("design"),
              components: has("components"),
              brand: has("brand"),
              transition: true,
              library: Boolean(host == null ? void 0 : host.onInsertImage) || has("library"),
              search: typeof api.toggleSidebar === "function",
              comment: Boolean(host == null ? void 0 : host.onComment)
            },
            menusHidden,
            viewMode,
            onSearch: () => {
              setOpenPanel(null);
              api.toggleSidebar({ name: "default", tab: "search" });
            },
            onNewSlide: () => newSlide(api, activePageId, newSize, labels.pages, activate),
            onUndo: () => runCanvasKey(root(), "undo"),
            onRedo: () => runCanvasKey(root(), "redo"),
            onZoomFit: fitZoom,
            onZoomTo: zoomTo,
            onZoomStep: (dir) => runCanvasKey(root(), dir > 0 ? "zoomIn" : "zoomOut"),
            onTool: setTool,
            imageFromHost: Boolean(host == null ? void 0 : host.onInsertImage),
            onImage: (host == null ? void 0 : host.onInsertImage) ?? (() => togglePanel("library")),
            onComment: host == null ? void 0 : host.onComment,
            onPanel: (panel) => togglePanel(panel),
            onToggleMenus: () => setMenusHidden((v) => !v),
            onFixedWidth: setFixedWidth
          }
        ),
        view === "slide" && !filmstripHidden && /* @__PURE__ */ jsx(
          Filmstrip,
          {
            slides: deck.slides,
            activeId: activePageId,
            thumbs,
            labels,
            viewMode,
            onSelect: activate,
            onContextMenu: (id, at) => {
              var _a;
              const box = (_a = root()) == null ? void 0 : _a.getBoundingClientRect();
              setCtx({ id, left: at.x - ((box == null ? void 0 : box.left) ?? 0), top: at.y - ((box == null ? void 0 : box.top) ?? 0) });
            },
            onMove: (id, to) => movePageTo(api, id, to),
            onNewAfter: (id) => newSlide(api, id, newSize, labels.pages, activate),
            onDuplicate: (id) => duplicateSlide(api, id, labels.pages, activate),
            onDelete: (id) => deleteSlide(api, id, activate),
            onMoveBy: (id, where) => moveSlide(api, id, where),
            onGrid: () => setView("grid"),
            onCollapse: () => setFilmstripHidden(true)
          }
        ),
        view === "slide" && filmstripHidden && /* @__PURE__ */ jsx(
          "button",
          {
            type: "button",
            className: "canvas2-slides-icon-btn canvas2-slides-filmstrip-show",
            "aria-label": L.showFilmstrip,
            title: L.showFilmstrip,
            onClick: () => setFilmstripHidden(false),
            children: /* @__PURE__ */ jsx(SlidesIcon.chevronRight, {})
          }
        ),
        view === "slide" && showNotes && /* @__PURE__ */ jsxs("div", { className: "canvas2-slides-notes-wrap", style: { left: stage.left, width: stage.width, height: NOTES_H }, children: [
          /* @__PURE__ */ jsx("span", { className: "canvas2-slides-notes-handle", "aria-hidden": "true" }),
          /* @__PURE__ */ jsx(
            SpeakerNotes,
            {
              api,
              pageId: activePageId,
              label: L.notes,
              placeholder: L.notesPlaceholder,
              readOnly: viewMode,
              style: { width: notesWidth }
            }
          )
        ] }),
        view === "grid" && /* @__PURE__ */ jsx(
          SlidesGrid,
          {
            slides: deck.slides,
            activeId: activePageId,
            thumbs,
            labels,
            onSelect: activate,
            onOpen: (id) => {
              activate(id);
              setView("slide");
            },
            onContextMenu: (id, at) => {
              var _a;
              const box = (_a = root()) == null ? void 0 : _a.getBoundingClientRect();
              setCtx({ id, left: at.x - ((box == null ? void 0 : box.left) ?? 0), top: at.y - ((box == null ? void 0 : box.top) ?? 0) });
            },
            onBack: () => setView("slide")
          }
        ),
        /* @__PURE__ */ jsx(
          SlidesPanels,
          {
            api,
            activePageId,
            panels,
            openPanel,
            onOpenPanel: setOpenPanel,
            labels,
            onDetails: host == null ? void 0 : host.onDetails,
            detailsOpen: host == null ? void 0 : host.detailsOpen,
            onImportTheme: host == null ? void 0 : host.onImportTheme
          }
        ),
        ctx && /* @__PURE__ */ jsx(
          SlidesMenu,
          {
            label: L.slideN(deck.slides.findIndex((s) => s.id === ctx.id) + 1),
            items: viewMode ? slideItems(ctx.id, false).map(lockEntry) : slideItems(ctx.id, false),
            onClose: () => setCtx(null),
            style: { position: "absolute", left: ctx.left, top: ctx.top }
          }
        ),
        presenting && /* @__PURE__ */ jsx(
          PresentMode,
          {
            api,
            slides: deck.slides,
            startId: presenting.startId,
            labels,
            presenter: presenting.presenter,
            presenterView: host == null ? void 0 : host.presenterView,
            onExit: (lastId) => {
              setPresenting(null);
              if (lastId) activate(lastId);
            }
          }
        )
      ]
    }
  );
}
function lockEntry(entry) {
  return entry.kind === "separator" ? entry : { ...entry, disabled: true };
}
const SLIDES_WORKSPACE = "slides";
function sceneOpensInSlides(scene) {
  if (!scene || typeof scene !== "object") return false;
  return scene.workspace === SLIDES_WORKSPACE;
}
function withSceneWorkspace(scene, opensInSlides) {
  if (opensInSlides === void 0) return scene;
  const rest = { ...scene };
  delete rest.workspace;
  return opensInSlides ? { ...rest, workspace: SLIDES_WORKSPACE } : rest;
}
function useIsNarrow(ref, test = isExcalidrawMobile) {
  const [narrow, setNarrow] = useState(() => typeof window !== "undefined" && test(window.innerWidth, window.innerHeight));
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure2 = () => {
      const { width, height } = el.getBoundingClientRect();
      if (!width || !height) return;
      setNarrow(test(width, height));
    };
    measure2();
    const observer = new ResizeObserver(measure2);
    observer.observe(el);
    return () => observer.disconnect();
  }, [ref, test]);
  return narrow;
}
function ToolbarSlot({ root, selector, children }) {
  const [slot, setSlot] = useState(null);
  useEffect(() => {
    const host = root.current;
    if (!host) return;
    const find = () => setSlot(host.querySelector(selector));
    find();
    const observer = new MutationObserver(find);
    observer.observe(host, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [root, selector]);
  return slot ? createPortal(children, slot) : null;
}
function insertPagesIntoScene(api, incoming, { afterPageId } = {}) {
  var _a;
  const current = api.getSceneElements();
  const taken = new Set((((_a = api.getSceneElementsIncludingDeleted) == null ? void 0 : _a.call(api)) ?? current).map((e) => e.id));
  const rename = /* @__PURE__ */ new Map();
  const fresh = (id) => {
    if (!taken.has(id)) return id;
    let n = 2;
    while (taken.has(`${id}-${n}`)) n += 1;
    return `${id}-${n}`;
  };
  const source = incoming.elements;
  for (const el of source) {
    const id = fresh(el.id);
    taken.add(id);
    if (id !== el.id) rename.set(el.id, id);
  }
  const remap = (id) => typeof id === "string" ? rename.get(id) ?? id : id;
  const groupsTaken = new Set(current.flatMap((e) => e.groupIds ?? []));
  const groupRename = /* @__PURE__ */ new Map();
  const regroup = (ids) => Array.isArray(ids) ? ids.map((g) => {
    if (!groupsTaken.has(g)) return g;
    let renamed = groupRename.get(g);
    if (!renamed) {
      let n = 2;
      while (groupsTaken.has(`${g}-${n}`)) n += 1;
      renamed = `${g}-${n}`;
      groupRename.set(g, renamed);
    }
    return renamed;
  }) : ids;
  const existing = framesInDocumentOrder(current);
  const anchor = afterPageId && existing.find((f) => f.id === afterPageId) || existing[existing.length - 1] || null;
  const newFrames = source.filter((e) => e.type === "frame");
  if (!newFrames.length) return [];
  const minX = Math.min(...newFrames.map((f) => f.x));
  const minY = Math.min(...newFrames.map((f) => f.y));
  const dx = (anchor ? anchor.x + anchor.width + 1 : 0) - minX;
  const dy = (anchor ? anchor.y : 0) - minY;
  const moved = source.map((el) => ({
    ...el,
    id: remap(el.id),
    x: el.x + dx,
    y: el.y + dy,
    frameId: remap(el.frameId) ?? null,
    groupIds: regroup(el.groupIds) ?? [],
    containerId: el.containerId == null ? el.containerId : remap(el.containerId),
    boundElements: Array.isArray(el.boundElements) ? el.boundElements.map((b) => ({ ...b, id: remap(b.id) })) : el.boundElements
  }));
  const files = Object.values(incoming.files ?? {});
  if (files.length) api.addFiles(files);
  const newIds = framesInDocumentOrder(moved).map((f) => f.id);
  const order = existing.map((f) => f.id);
  const at = anchor ? order.indexOf(anchor.id) + 1 : order.length;
  order.splice(at, 0, ...newIds);
  let combined = [...current, ...moved];
  combined = packPagesInArray(combined, order);
  combined = renumberPagesInArray(combined, order);
  commitElements(api, combined, "undoable", { selectedElementIds: {} });
  return newIds;
}
function useImportSlides({ api, importer, labels, afterPageId, onImported }) {
  const L = labels.slides;
  const input = useRef(null);
  const busy = useRef(false);
  const [notice, setNotice] = useState(null);
  useEffect(() => {
    if (!notice || busy.current) return;
    const timer = setTimeout(() => setNotice(null), notice.error ? 1e4 : 4e3);
    return () => clearTimeout(timer);
  }, [notice]);
  if (!api || !importer) return { open: void 0, node: null };
  const run = async (file) => {
    if (busy.current) return;
    busy.current = true;
    setNotice({ text: L.importing });
    let result = null;
    try {
      const pages = await importer.load(file);
      if (pages) {
        const ids = insertPagesIntoScene(api, pages, { afterPageId });
        onImported(ids[0]);
        result = { text: L.imported(ids.length) };
      }
    } catch (err) {
      console.error("[canvas2] import failed", err);
      const reason = L.importReasons[(err == null ? void 0 : err.code) ?? ""];
      result = { text: reason ? `${L.importFailed}: ${reason}` : L.importFailed, error: true };
    }
    busy.current = false;
    setNotice(result);
  };
  return {
    open: () => {
      var _a;
      return (_a = input.current) == null ? void 0 : _a.click();
    },
    node: /* @__PURE__ */ jsxs(Fragment$1, { children: [
      /* @__PURE__ */ jsx(
        "input",
        {
          ref: input,
          type: "file",
          hidden: true,
          accept: importer.accept,
          onChange: (e) => {
            var _a;
            const file = (_a = e.currentTarget.files) == null ? void 0 : _a[0];
            e.currentTarget.value = "";
            if (file) void run(file);
          }
        }
      ),
      notice && /* @__PURE__ */ jsx("p", { className: "canvas2-import-notice", role: notice.error ? "alert" : "status", children: notice.text })
    ] })
  };
}
function indexDuplicates(next, prev) {
  var _a, _b;
  const before = new Set(prev.map((el) => el.id));
  const out = next;
  for (let i = 0; i < out.length; i++) {
    const el = out[i];
    if (before.has(el.id)) continue;
    const lower = ((_a = out[i - 1]) == null ? void 0 : _a.index) ?? null;
    if (lower === null) continue;
    let j = i + 1;
    while (j < out.length && !before.has(out[j].id)) j++;
    const following = ((_b = out[j]) == null ? void 0 : _b.index) ?? null;
    const upper = following !== null && following > lower ? following : null;
    if (el.index && lower < el.index && (upper === null || el.index < upper)) continue;
    el.index = keyAfter(lower, upper);
  }
  return out;
}
const DIGITS = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
function keyAfter(lower, upper) {
  const tail = upper !== null && upper.startsWith(lower) ? upper.slice(lower.length) : null;
  return lower + midpoint("", tail);
}
function midpoint(a, b) {
  const zero = DIGITS[0];
  if (b !== null) {
    let n = 0;
    while ((a[n] ?? zero) === b[n]) n++;
    if (n > 0) return b.slice(0, n) + midpoint(a.slice(n), b.slice(n));
  }
  const digitA = a ? DIGITS.indexOf(a[0]) : 0;
  const digitB = b !== null ? DIGITS.indexOf(b[0]) : DIGITS.length;
  if (digitB - digitA > 1) return DIGITS[Math.round(0.5 * (digitA + digitB))];
  if (b !== null && b.length > 1) return b.slice(0, 1);
  return DIGITS[digitA] + midpoint(a.slice(1), null);
}
function copyDropEffect(effectAllowed) {
  return effectAllowed === "move" || effectAllowed === "linkMove" ? "move" : "copy";
}
const SELECTION_KEYS = /* @__PURE__ */ new Set([
  "selectedElementIds",
  "selectedGroupIds",
  "editingGroupId",
  "selectedLinearElementId",
  "editingLinearElementId",
  "croppingElementId"
]);
function isSelectionOnlyEntry(entry) {
  var _a, _b, _c;
  if (!((_b = (_a = entry.elementsChange) == null ? void 0 : _a.isEmpty) == null ? void 0 : _b.call(_a))) return false;
  const delta = (_c = entry.appStateChange) == null ? void 0 : _c.delta;
  if (!delta) return false;
  const keys = [...Object.keys(delta.deleted ?? {}), ...Object.keys(delta.inserted ?? {})];
  return keys.every((key) => SELECTION_KEYS.has(key));
}
function dropSelectionOnlyTail(stack) {
  let dropped = 0;
  while (stack.length && isSelectionOnlyEntry(stack[stack.length - 1])) {
    stack.pop();
    dropped++;
  }
  return dropped;
}
function hasRealEntry(stack) {
  return !!(stack == null ? void 0 : stack.some((entry) => !isSelectionOnlyEntry(entry)));
}
function historyIsBusy(appState, app) {
  var _a;
  return !!(appState.multiElement || appState.resizingElement || appState.editingTextElement || appState.newElement || appState.selectedElementsAreBeingDragged || appState.selectionElement || ((_a = app == null ? void 0 : app.flowChartCreator) == null ? void 0 : _a.isCreatingChart));
}
function performHistory(direction, elements, appState, app) {
  const history = app == null ? void 0 : app.history;
  const store = app == null ? void 0 : app.store;
  if (!history || !store || historyIsBusy(appState, app)) return null;
  const stack = direction === "undo" ? history.undoStack : history.redoStack;
  let map = new Map(elements.map((el) => [el.id, el]));
  let state = appState;
  let applied = false;
  for (let guard = 0; guard < 4; guard++) {
    dropSelectionOnlyTail(stack);
    const result = history[direction](map, state, store.snapshot);
    if (!result) break;
    applied = true;
    const before = map;
    [map, state] = result;
    if (!leavesNewEmptyText(before, map) || !hasRealEntry(stack)) break;
  }
  if (!applied) return null;
  return { elements: Array.from(map.values()), appState: state };
}
const isEmptyLiveText = (el) => !!el && el.type === "text" && !el.isDeleted && el.text === "";
function leavesNewEmptyText(before, after) {
  for (const [id, el] of after) {
    if (isEmptyLiveText(el) && !isEmptyLiveText(before.get(id))) return true;
  }
  return false;
}
const SHIFT_NUDGE_PX = 10;
const ARROW_OFFSETS = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1]
};
function nudgeSelection(elements, selectedElementIds, dx, dy) {
  const selected = new Set(
    elements.filter((el) => !el.isDeleted && selectedElementIds[el.id]).map((el) => el.id)
  );
  if (!selected.size) return null;
  const frames2 = new Set(
    elements.filter((el) => selected.has(el.id) && (el.type === "frame" || el.type === "magicframe")).map((el) => el.id)
  );
  const moves = (el) => {
    if (el.isDeleted) return false;
    if (selected.has(el.id)) return true;
    const containerId = el.containerId;
    if (containerId && selected.has(containerId)) return true;
    return !!el.frameId && frames2.has(el.frameId);
  };
  return elements.map((el) => moves(el) ? newElementWith(el, { x: el.x + dx, y: el.y + dy }) : el);
}
const isMac$1 = typeof navigator !== "undefined" && /Mac|iPod|iPhone|iPad/.test(navigator.platform);
const ctrlOrCmd = (e) => isMac$1 ? e.metaKey : e.ctrlKey;
const matchLetter = (e, letter) => e.key.toLowerCase() === letter || !/^[a-z]$/i.test(e.key) && e.code === `Key${letter.toUpperCase()}`;
const isUndoKey = (e) => ctrlOrCmd(e) && !e.shiftKey && !e.altKey && matchLetter(e, "z");
const isRedoKey = (e) => ctrlOrCmd(e) && e.shiftKey && !e.altKey && matchLetter(e, "z") || !isMac$1 && e.ctrlKey && !e.shiftKey && !e.altKey && matchLetter(e, "y");
const ICON_PATH = {
  undo: "M7.5 10.833 4.167 7.5 7.5 4.167M4.167 7.5h9.166a3.333 3.333 0 0 1 0 6.667H12.5",
  redo: "M12.5 10.833 15.833 7.5 12.5 4.167M15.833 7.5H6.667a3.333 3.333 0 1 0 0 6.667H7.5"
};
function HistoryButton({ direction, app, updateData, size }) {
  var _a, _b;
  const [, rerender] = useReducer((n) => n + 1, 0);
  const { t } = useI18n();
  useEffect(() => {
    var _a2, _b2;
    return (_b2 = (_a2 = app == null ? void 0 : app.history) == null ? void 0 : _a2.onHistoryChangedEmitter) == null ? void 0 : _b2.on(rerender);
  }, [app]);
  const stack = direction === "undo" ? (_a = app == null ? void 0 : app.history) == null ? void 0 : _a.undoStack : (_b = app == null ? void 0 : app.history) == null ? void 0 : _b.redoStack;
  const disabled = !hasRealEntry(stack);
  const label = t(direction === "undo" ? "buttons.undo" : "buttons.redo");
  return /* @__PURE__ */ jsx(
    "button",
    {
      type: "button",
      className: `ToolIcon_type_button ToolIcon_size_${size ?? "medium"} ToolIcon_type_button--show ToolIcon`,
      "aria-label": label,
      title: label,
      "data-testid": `button-${direction}`,
      disabled,
      onClick: () => updateData(),
      children: /* @__PURE__ */ jsx("div", { className: "ToolIcon__icon", "aria-hidden": "true", "aria-disabled": disabled, children: /* @__PURE__ */ jsx(
        "svg",
        {
          "aria-hidden": "true",
          focusable: "false",
          role: "img",
          viewBox: "0 0 20 20",
          width: "20",
          height: "20",
          fill: "none",
          stroke: "currentColor",
          strokeLinecap: "round",
          strokeLinejoin: "round",
          children: /* @__PURE__ */ jsx("path", { d: ICON_PATH[direction], strokeWidth: "1.25" })
        }
      ) })
    }
  );
}
function historyAction(direction) {
  return {
    name: direction,
    label: direction === "undo" ? "buttons.undo" : "buttons.redo",
    viewMode: false,
    trackEvent: false,
    keyTest: (event) => direction === "undo" ? isUndoKey(event) : isRedoKey(event),
    perform: (elements, appState, _value, app) => {
      const result = performHistory(direction, elements, appState, app);
      if (!result) return { captureUpdate: CaptureUpdateAction.EVENTUALLY };
      return { ...result, captureUpdate: CaptureUpdateAction.NEVER };
    },
    PanelComponent: ({ updateData, data, app }) => /* @__PURE__ */ jsx(HistoryButton, { direction, app, updateData, size: data == null ? void 0 : data.size })
  };
}
function shiftNudgeAction(key) {
  const [ux, uy] = ARROW_OFFSETS[key];
  return {
    name: `canvas2:shiftNudge${key}`,
    label: "Mover 10 px",
    viewMode: false,
    trackEvent: false,
    keyTest: (event, appState, _elements, app) => {
      var _a;
      return event.key === key && event.shiftKey && !event.ctrlKey && !event.metaKey && !event.altKey && // Con la cuadrícula puesta manda su paso: eso lo sigue haciendo Excalidraw.
      !((_a = app == null ? void 0 : app.getEffectiveGridSize) == null ? void 0 : _a.call(app)) && !appState.editingLinearElement && !appState.editingTextElement && Object.values(appState.selectedElementIds ?? {}).some(Boolean);
    },
    perform: (elements, appState) => {
      const next = nudgeSelection(elements, appState.selectedElementIds ?? {}, ux * SHIFT_NUDGE_PX, uy * SHIFT_NUDGE_PX);
      if (!next) return { captureUpdate: CaptureUpdateAction.EVENTUALLY };
      return { elements: next, captureUpdate: CaptureUpdateAction.IMMEDIATELY };
    }
  };
}
function canvaGestureActions() {
  return [
    historyAction("undo"),
    historyAction("redo"),
    ...Object.keys(ARROW_OFFSETS).map(shiftNudgeAction)
  ];
}
function installCanvaGestures(api) {
  for (const action of canvaGestureActions()) api.registerAction(action);
}
const isMac = typeof navigator !== "undefined" && /Mac|iPod|iPhone|iPad/.test(navigator.platform);
function isDeleteKey(event) {
  return (event.key === "Delete" || event.key === "Backspace") && !(isMac ? event.metaKey : event.ctrlKey);
}
function isDeleteControl(target, deleteLabel) {
  if (!(target instanceof Element)) return false;
  if (target.closest('li[data-testid="deleteSelectedElements"]')) return true;
  const button = target.closest("button");
  return Boolean(
    button && deleteLabel && button.getAttribute("aria-label") === deleteLabel && button.closest(".selected-shape-actions")
  );
}
function editingSomething(api) {
  const state = api.getAppState();
  return Boolean(state.editingTextElement || state.editingLinearElement);
}
function PageDeleteGuard({ api, enabled }) {
  const { t } = useI18n();
  const deleteLabel = t("labels.delete");
  const anchor = useRef(null);
  useEffect(() => {
    var _a;
    if (!api || !enabled) return;
    const container = ((_a = anchor.current) == null ? void 0 : _a.closest(".excalidraw")) ?? null;
    if (!container) return;
    const inside2 = (target) => target instanceof Node && container.contains(target);
    const take = (event) => {
      event.preventDefault();
      event.stopImmediatePropagation();
    };
    const onKey = (event) => {
      if (!isDeleteKey(event) || event.defaultPrevented || event.isComposing) return;
      if (!inside2(event.target) || isTypingTarget(event.target) || editingSomething(api)) return;
      if (deleteSelectedPages(api)) take(event);
    };
    const onClick = (event) => {
      if (!inside2(event.target) || !isDeleteControl(event.target, deleteLabel)) return;
      if (deleteSelectedPages(api)) take(event);
    };
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("click", onClick, true);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("click", onClick, true);
    };
  }, [api, enabled, deleteLabel]);
  return /* @__PURE__ */ jsx("span", { ref: anchor, hidden: true });
}
const HANDLE_ZONE_PX = 16;
function boxOf(el) {
  const box = boxOfUnrotated(el);
  const angle = el.angle ?? 0;
  if (!angle) return box;
  const [x1, y1, x2, y2] = box;
  const cx = (x1 + x2) / 2;
  const cy = (y1 + y2) / 2;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const pts = [[x1, y1], [x2, y1], [x1, y2], [x2, y2]].map(([px, py]) => [
    cx + (px - cx) * cos - (py - cy) * sin,
    cy + (px - cx) * sin + (py - cy) * cos
  ]);
  return [
    Math.min(...pts.map((p) => p[0])),
    Math.min(...pts.map((p) => p[1])),
    Math.max(...pts.map((p) => p[0])),
    Math.max(...pts.map((p) => p[1]))
  ];
}
const inside = ([x1, y1, x2, y2], x, y) => x >= x1 && x <= x2 && y >= y1 && y <= y2;
const grabbable = (el) => !el.isDeleted && el.type !== "frame" && el.type !== "magicframe" && !el.locked && !isPageBackground(el) && !el.containerId;
function pickOverSelection(elements, selectedElementIds, point, zoom) {
  const selected = elements.filter((el) => !el.isDeleted && selectedElementIds[el.id]);
  if (!selected.length) return null;
  const boxes = selected.map(boxOf);
  const common = [
    Math.min(...boxes.map((b) => b[0])),
    Math.min(...boxes.map((b) => b[1])),
    Math.max(...boxes.map((b) => b[2])),
    Math.max(...boxes.map((b) => b[3]))
  ];
  if (!inside(common, point.x, point.y)) return null;
  const zone = HANDLE_ZONE_PX / (zoom || 1);
  for (const [cx, cy] of [[common[0], common[1]], [common[2], common[1]], [common[0], common[3]], [common[2], common[3]]]) {
    if (Math.abs(point.x - cx) <= zone && Math.abs(point.y - cy) <= zone) return null;
  }
  const top = topAt(elements, point, zoom);
  if (!top || selectedElementIds[top.id]) return null;
  const groups = new Set(selected.flatMap((el) => el.groupIds ?? []));
  if ((top.groupIds ?? []).some((g) => groups.has(g))) return null;
  return top.id;
}
const STROKE_SLACK_PX = 3;
const EXCALIDRAW_HIT_PX = 8;
function isTransparent(color2) {
  if (color2 === void 0 || color2 === null) return false;
  const c = String(color2).trim().toLowerCase();
  return c === "transparent" || c === "" || /^#[0-9a-f]{4}$/.test(c) && c.endsWith("0") || /^#[0-9a-f]{8}$/.test(c) && c.endsWith("00");
}
const pointsOf = (el) => {
  const pts = el.points;
  return Array.isArray(pts) && pts.length ? pts : null;
};
function boxOfUnrotated(el) {
  const pts = pointsOf(el);
  if (pts) {
    const xs = pts.map((p) => el.x + p[0]);
    const ys = pts.map((p) => el.y + p[1]);
    return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
  }
  const { x, y, width, height } = el;
  return [Math.min(x, x + width), Math.min(y, y + height), Math.max(x, x + width), Math.max(y, y + height)];
}
function local(el, x, y) {
  const box = boxOfUnrotated(el);
  const angle = el.angle ?? 0;
  if (!angle) return { x, y, box };
  const cx = (box[0] + box[2]) / 2;
  const cy = (box[1] + box[3]) / 2;
  const cos = Math.cos(-angle);
  const sin = Math.sin(-angle);
  return { x: cx + (x - cx) * cos - (y - cy) * sin, y: cy + (x - cx) * sin + (y - cy) * cos, box };
}
function distToSegment(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const len = dx * dx + dy * dy;
  const t = len ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len)) : 0;
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}
function insidePolygon(px, py, poly) {
  let inPoly = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    if (yi > py !== yj > py && px < (xj - xi) * (py - yi) / (yj - yi) + xi) inPoly = !inPoly;
  }
  return inPoly;
}
function under(el, x, y, zoom, byId) {
  const z = zoom || 1;
  const p = local(el, x, y);
  const [x1, y1, x2, y2] = p.box;
  const sw = Math.max(0, Number(el.strokeWidth) || 0);
  const tol = sw / 2 + STROKE_SLACK_PX / z;
  const filled = !isTransparent(el.backgroundColor);
  const pts = pointsOf(el);
  if (el.type === "line" || el.type === "arrow" || el.type === "freedraw" || pts) {
    if (!pts) return false;
    const abs = pts.map(([px, py]) => [el.x + px, el.y + py]);
    if (abs.length === 1) return Math.hypot(p.x - abs[0][0], p.y - abs[0][1]) <= tol;
    for (let i = 1; i < abs.length; i++) {
      if (distToSegment(p.x, p.y, abs[i - 1][0], abs[i - 1][1], abs[i][0], abs[i][1]) <= tol) return true;
    }
    const first = abs[0];
    const last = abs[abs.length - 1];
    const closed = Math.hypot(first[0] - last[0], first[1] - last[1]) < 1e-6;
    return closed && filled && insidePolygon(p.x, p.y, abs);
  }
  const shape = el.type === "ellipse" || el.type === "diamond" || el.type === "rectangle";
  const rx = (x2 - x1) / 2;
  const ry = (y2 - y1) / 2;
  const cx = x1 + rx;
  const cy = y1 + ry;
  if (!shape || filled) {
    if (p.x < x1 || p.x > x2 || p.y < y1 || p.y > y2) return false;
    if (!shape || el.type === "rectangle") return true;
    if (!rx || !ry) return false;
    if (el.type === "ellipse") return ((p.x - cx) / rx) ** 2 + ((p.y - cy) / ry) ** 2 <= 1;
    return Math.abs(p.x - cx) / rx + Math.abs(p.y - cy) / ry <= 1;
  }
  const bound = el.boundElements ?? [];
  for (const b of bound) {
    const t = b.type === "text" ? byId == null ? void 0 : byId.get(b.id) : void 0;
    if (t && !t.isDeleted && inside(boxOf(t), x, y)) return true;
  }
  if (el.type === "rectangle") {
    const out = p.x >= x1 - tol && p.x <= x2 + tol && p.y >= y1 - tol && p.y <= y2 + tol;
    const deep = p.x > x1 + tol && p.x < x2 - tol && p.y > y1 + tol && p.y < y2 - tol;
    return out && !deep;
  }
  if (!rx || !ry) return false;
  if (el.type === "ellipse") {
    const r = Math.hypot((p.x - cx) / rx, (p.y - cy) / ry);
    return Math.abs(r - 1) * Math.min(rx, ry) <= tol;
  }
  const d = Math.abs(p.x - cx) / rx + Math.abs(p.y - cy) / ry;
  return Math.abs(d - 1) * rx * ry / Math.hypot(rx, ry) <= tol;
}
const framesOf = (elements) => new Map(elements.filter((el) => (el.type === "frame" || el.type === "magicframe") && !el.isDeleted).map((el) => [el.id, boxOf(el)]));
function topAt(elements, point, zoom = 1) {
  const frames2 = framesOf(elements);
  const byId = new Map(elements.map((el) => [el.id, el]));
  let top = null;
  for (const el of elements) {
    if (!grabbable(el) || !under(el, point.x, point.y, zoom, byId)) continue;
    const frame = el.frameId ? frames2.get(el.frameId) : null;
    if (frame && !inside(frame, point.x, point.y)) continue;
    top = el;
  }
  return top;
}
const outerGroup = (el) => {
  const g = el.groupIds ?? [];
  return g.length ? g[g.length - 1] : null;
};
function onSelectionHandles(selected, point, zoom) {
  if (!selected.length) return false;
  const z = zoom || 1;
  const boxes = selected.map(boxOf);
  const x1 = Math.min(...boxes.map((b) => b[0]));
  const y1 = Math.min(...boxes.map((b) => b[1]));
  const x2 = Math.max(...boxes.map((b) => b[2]));
  const y2 = Math.max(...boxes.map((b) => b[3]));
  const { x, y } = point;
  const zone = HANDLE_ZONE_PX / z;
  for (const [cx, cy] of [[x1, y1], [x2, y1], [x1, y2], [x2, y2]]) {
    if (Math.abs(x - cx) <= zone && Math.abs(y - cy) <= zone) return true;
  }
  const reach = 10 / z;
  const inner = 5 / z;
  const near = x >= x1 - reach && x <= x2 + reach && y >= y1 - reach && y <= y2 + reach;
  const deep = x > x1 + inner && x < x2 - inner && y > y1 + inner && y < y2 - inner;
  if (near && !deep) return true;
  return Math.abs(x - (x1 + x2) / 2) <= 12 / z && y <= y1 && y >= y1 - 36 / z;
}
const trueOnly = (ids) => Object.fromEntries(Object.entries(ids).filter(([, v]) => v).map(([k]) => [k, true]));
function pickVisible(elements, state, point, zoom) {
  const z = zoom || 1;
  const selected = elements.filter((el) => !el.isDeleted && state.selectedElementIds[el.id]);
  if (selected.some((el) => el.type === "frame" || el.type === "magicframe")) return null;
  if (onSelectionHandles(selected, point, z)) return null;
  const top = topAt(elements, point, z);
  if (!top) return null;
  if (top.type === "image") {
    const p = local(top, point.x, point.y);
    const m = 5 / z;
    if (p.x < p.box[0] + m || p.x > p.box[2] - m || p.y < p.box[1] + m || p.y > p.box[3] - m) return null;
  }
  const frames2 = framesOf(elements);
  const reach = EXCALIDRAW_HIT_PX / z;
  const group = outerGroup(top);
  const grazed = elements.slice(elements.indexOf(top) + 1).some((el) => {
    if (el.isDeleted || el.locked || el.type === "frame" || el.type === "magicframe" || isPageBackground(el)) return false;
    if (el.containerId) return false;
    if (group && outerGroup(el) === group) return false;
    const [x1, y1, x2, y2] = boxOf(el);
    if (!(point.x >= x1 - reach && point.x <= x2 + reach && point.y >= y1 - reach && point.y <= y2 + reach)) return false;
    const frame = el.frameId ? frames2.get(el.frameId) : null;
    return !frame || inside(frame, point.x, point.y);
  });
  if (!grazed) return null;
  if (state.selectedElementIds[top.id]) {
    return { id: top.id, selectedElementIds: trueOnly(state.selectedElementIds), selectedGroupIds: trueOnly(state.selectedGroupIds ?? {}) };
  }
  const editing = state.editingGroupId ?? null;
  if (group && !(editing && (top.groupIds ?? []).includes(editing))) {
    const ids = {};
    for (const el of elements) if (!el.isDeleted && (el.groupIds ?? []).includes(group)) ids[el.id] = true;
    return { id: top.id, selectedElementIds: ids, selectedGroupIds: { [group]: true } };
  }
  return { id: top.id, selectedElementIds: { [top.id]: true }, selectedGroupIds: {} };
}
function textToEdit(elements, selectedElementIds, point, zoom) {
  const top = topAt(elements, point, zoom);
  if (!top || top.type !== "text") return null;
  const selected = Object.keys(selectedElementIds).filter((k) => selectedElementIds[k]);
  if (selected.length === 1 && selected[0] === top.id) return null;
  return top.id;
}
function pickOverPageEdge(elements, selectedElementIds, point, zoom) {
  const zone = HANDLE_ZONE_PX / (zoom || 1);
  const nearEdge = elements.some((el) => {
    if (el.isDeleted || el.type !== "frame" && el.type !== "magicframe") return false;
    const [x1, y1, x2, y2] = boxOf(el);
    const within = point.x >= x1 - zone && point.x <= x2 + zone && point.y >= y1 - zone && point.y <= y2 + zone;
    const deep = point.x > x1 + zone && point.x < x2 - zone && point.y > y1 + zone && point.y < y2 - zone;
    return within && !deep;
  });
  if (!nearEdge) return null;
  const selected = elements.filter((el) => !el.isDeleted && selectedElementIds[el.id]);
  if (onSelectionHandles(selected, point, zoom)) return null;
  const top = topAt(elements, point, zoom);
  if (!top || selectedElementIds[top.id]) return null;
  return top.id;
}
function leaveGroup(api) {
  const { editingGroupId: group } = api.getAppState();
  const inside2 = group ? api.getSceneElements().filter((e) => e.groupIds.includes(group)) : [];
  if (!group || !inside2.length) return false;
  const { groupIds } = inside2[0];
  api.updateScene({
    appState: {
      editingGroupId: groupIds[groupIds.indexOf(group) + 1] ?? null,
      selectedGroupIds: { [group]: true },
      selectedElementIds: Object.fromEntries(inside2.map((e) => [e.id, true]))
    },
    captureUpdate: CaptureUpdateAction.EVENTUALLY
  });
  return true;
}
function installCanvaPick(root, api, win = window) {
  let disarm = null;
  const drop = () => {
    disarm == null ? void 0 : disarm();
    disarm = null;
  };
  const select = (ids, groups, keepLinear) => {
    const s = api.getAppState();
    const stale = !!s.selectedLinearElement && s.selectedLinearElement.elementId !== keepLinear;
    flushSync(() => {
      if (stale) {
        api.updateScene({
          appState: { selectedElementIds: ids, selectedGroupIds: groups, selectedLinearElement: null },
          captureUpdate: CaptureUpdateAction.EVENTUALLY
        });
      } else {
        api.updateScene({
          appState: { selectedElementIds: ids, selectedGroupIds: groups },
          captureUpdate: CaptureUpdateAction.EVENTUALLY
        });
      }
    });
  };
  const arm = (down, id) => {
    const s = api.getAppState();
    const ids = { ...s.selectedElementIds };
    const groups = { ...s.selectedGroupIds };
    const want = Object.fromEntries(Object.keys(ids).filter((k) => ids[k]).map((k) => [k, true]));
    const wantGroups = Object.fromEntries(Object.keys(groups).filter((k) => groups[k]).map((k) => [k, true]));
    const onUp = () => {
      drop();
      queueMicrotask(() => {
        const now = api.getAppState();
        if (now.selectedElementIds[id] || now.editingTextElement || now.activeTool.type !== "selection") return;
        select(want, wantGroups, id);
      });
    };
    const afterDown = (ev) => {
      if (ev !== down) return;
      win.removeEventListener("pointerdown", afterDown);
      win.addEventListener("pointerup", onUp);
    };
    win.addEventListener("pointerdown", afterDown);
    win.addEventListener("pointercancel", drop);
    disarm = () => {
      win.removeEventListener("pointerdown", afterDown);
      win.removeEventListener("pointerup", onUp);
      win.removeEventListener("pointercancel", drop);
    };
  };
  const onDown = (ev) => {
    drop();
    if (ev.button !== 0 || ev.shiftKey || ev.ctrlKey || ev.metaKey || ev.altKey) return;
    const target = ev.target;
    if (!(target instanceof HTMLCanvasElement) || !target.classList.contains("interactive")) return;
    const s = api.getAppState();
    if (s.activeTool.type !== "selection" || s.editingTextElement || s.croppingElementId) return;
    const z = s.zoom.value;
    const point = { x: (ev.clientX - s.offsetLeft) / z - s.scrollX, y: (ev.clientY - s.offsetTop) / z - s.scrollY };
    const elements = api.getSceneElements();
    if (pickOverSelection(elements, s.selectedElementIds, point, z)) select({}, {}, null);
    const visible = pickVisible(elements, api.getAppState(), point, z);
    if (visible) {
      select(visible.selectedElementIds, visible.selectedGroupIds, visible.id);
      arm(ev, visible.id);
      return;
    }
    const edge = pickOverPageEdge(elements, api.getAppState().selectedElementIds, point, z);
    if (!edge) return;
    select({ [edge]: true }, {}, edge);
    arm(ev, edge);
  };
  const onDouble = (ev) => {
    if (ev.button !== 0 || ev.shiftKey || ev.ctrlKey || ev.metaKey || ev.altKey) return;
    const target = ev.target;
    if (!(target instanceof HTMLCanvasElement) || !target.classList.contains("interactive")) return;
    const s = api.getAppState();
    if (s.activeTool.type !== "selection" || s.editingTextElement || s.croppingElementId) return;
    const z = s.zoom.value;
    const point = { x: (ev.clientX - s.offsetLeft) / z - s.scrollX, y: (ev.clientY - s.offsetTop) / z - s.scrollY };
    const id = textToEdit(api.getSceneElements(), s.selectedElementIds, point, z);
    if (id) select({ [id]: true }, {}, null);
  };
  root.addEventListener("pointerdown", onDown, true);
  root.addEventListener("dblclick", onDouble, true);
  return () => {
    drop();
    root.removeEventListener("pointerdown", onDown, true);
    root.removeEventListener("dblclick", onDouble, true);
  };
}
const EDGE_ZONE_PX = 48;
const EDGE_MAX_SPEED = 0.9;
const EDGE_DELAY_MS = 150;
const MAX_FRAME_MS = 50;
const BOOKKEEPING = /* @__PURE__ */ new Set(["version", "versionNonce", "updated"]);
function sameElement(a, b) {
  const keys = /* @__PURE__ */ new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const k of keys) {
    if (BOOKKEEPING.has(k)) continue;
    const x = a[k];
    const y = b[k];
    if (x === y) continue;
    if (x && y && typeof x === "object" && typeof y === "object" && JSON.stringify(x) === JSON.stringify(y)) continue;
    return false;
  }
  return true;
}
function snapshotElements(elements) {
  return elements.map((e) => {
    const copy = { ...e };
    const points = e.points;
    if (Array.isArray(points)) copy.points = points.map((p) => Array.isArray(p) ? [...p] : p);
    return copy;
  });
}
function restoreElements(current, snapshot) {
  const now = new Map(current.map((e) => [e.id, e]));
  let changed = current.length !== snapshot.length;
  const next = snapshot.map((before) => {
    const live = now.get(before.id);
    if (!live) {
      changed = true;
      return before;
    }
    if (sameElement(live, before)) return live;
    changed = true;
    const props = Object.fromEntries(Object.entries(before).filter(([k]) => !BOOKKEEPING.has(k)));
    return patchElement(live, props);
  });
  if (!changed) {
    for (let i = 0; i < next.length; i++) if (next[i] !== current[i]) return next;
    return null;
  }
  return next;
}
function edgeVelocity(p, box, zone = EDGE_ZONE_PX, max = EDGE_MAX_SPEED) {
  const axis = (pos, start, size) => {
    const z = Math.min(zone, size / 4);
    if (z <= 0) return 0;
    const fromStart = pos - start;
    const fromEnd = start + size - pos;
    if (fromStart < z) return -max * Math.min(1, (z - fromStart) / z);
    if (fromEnd < z) return max * Math.min(1, (z - fromEnd) / z);
    return 0;
  };
  return { vx: axis(p.x, box.left, box.width), vy: axis(p.y, box.top, box.height) };
}
function contentBounds(elements, skip) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const e of elements) {
    if (e.isDeleted || skip[e.id]) continue;
    minX = Math.min(minX, e.x);
    minY = Math.min(minY, e.y);
    maxX = Math.max(maxX, e.x + e.width);
    maxY = Math.max(maxY, e.y + e.height);
  }
  return Number.isFinite(minX) ? { minX, minY, maxX, maxY } : null;
}
function installCanvaDrag(api, win = window) {
  var _a, _b;
  let gesture = null;
  const synthetic = /* @__PURE__ */ new WeakSet();
  const raf = ((_a = win.requestAnimationFrame) == null ? void 0 : _a.bind(win)) ?? ((cb) => win.setTimeout(() => cb(Date.now()), 16));
  const caf = ((_b = win.cancelAnimationFrame) == null ? void 0 : _b.bind(win)) ?? ((id) => win.clearTimeout(id));
  const end = () => {
    if (!gesture) return;
    if (gesture.frame !== null) caf(gesture.frame);
    gesture = null;
    win.removeEventListener("pointermove", onMove);
    win.removeEventListener("pointerup", end);
    win.removeEventListener("pointercancel", end);
    win.removeEventListener("blur", end);
    win.removeEventListener("keydown", onKey, true);
  };
  const view = win;
  const PointerCtor = view.PointerEvent ?? view.MouseEvent;
  const pointer = (type, x, y, mods) => new PointerCtor(type, {
    clientX: x,
    clientY: y,
    bubbles: true,
    cancelable: true,
    button: 0,
    buttons: type === "pointerup" ? 0 : 1,
    shiftKey: mods.shiftKey,
    altKey: mods.altKey,
    ctrlKey: mods.ctrlKey,
    metaKey: mods.metaKey,
    ...PointerCtor !== view.MouseEvent ? { pointerId: 1, pointerType: "mouse", isPrimary: true } : {}
  });
  const tick = (time) => {
    const g = gesture;
    if (!g) return;
    g.frame = null;
    const s = api.getAppState();
    const dt = g.lastTick === null ? 16 : Math.min(MAX_FRAME_MS, Math.max(0, time - g.lastTick));
    g.lastTick = time;
    if (!s.selectedElementsAreBeingDragged) {
      g.lastTick = null;
      g.edgeSince = null;
      return;
    }
    const { vx, vy } = edgeVelocity(g.last, { left: s.offsetLeft, top: s.offsetTop, width: s.width, height: s.height });
    const zoom = s.zoom.value;
    let dx = vx * dt;
    let dy = vy * dt;
    if (g.content) {
      const viewW = s.width / zoom;
      const viewH = s.height / zoom;
      const left = -s.scrollX;
      const top = -s.scrollY;
      if (dx > 0 && left + viewW >= g.content.maxX + viewW / 2) dx = 0;
      if (dx < 0 && left <= g.content.minX - viewW / 2) dx = 0;
      if (dy > 0 && top + viewH >= g.content.maxY + viewH / 2) dy = 0;
      if (dy < 0 && top <= g.content.minY - viewH / 2) dy = 0;
    }
    if (dx === 0 && dy === 0) {
      g.lastTick = null;
      g.edgeSince = null;
      return;
    }
    if (g.edgeSince === null) g.edgeSince = time;
    if (time - g.edgeSince < EDGE_DELAY_MS) {
      g.frame = raf(tick);
      return;
    }
    api.updateScene({
      appState: { scrollX: s.scrollX - dx / zoom, scrollY: s.scrollY - dy / zoom },
      captureUpdate: CaptureUpdateAction.EVENTUALLY
    });
    const target = g.last.target instanceof EventTarget ? g.last.target : win;
    const move = pointer("pointermove", g.last.x, g.last.y, g.last);
    synthetic.add(move);
    target.dispatchEvent(move);
    if (gesture === g) g.frame = raf(tick);
  };
  const schedule = () => {
    if (gesture && gesture.frame === null) gesture.frame = raf(tick);
  };
  function onMove(ev) {
    if (!gesture || synthetic.has(ev)) return;
    gesture.last = {
      x: ev.clientX,
      y: ev.clientY,
      target: ev.target,
      shiftKey: ev.shiftKey,
      altKey: ev.altKey,
      ctrlKey: ev.ctrlKey,
      metaKey: ev.metaKey
    };
    schedule();
  }
  function onKey(ev) {
    const g = gesture;
    if (!g || ev.key !== "Escape") return;
    const { pds } = g;
    if (!pds.drag.hasOccurred && !pds.resize.isResizing) return;
    const s = api.getAppState();
    if (s.editingTextElement || s.croppingElementId) return;
    ev.preventDefault();
    ev.stopImmediatePropagation();
    end();
    const zoom = s.zoom.value;
    const x = (pds.origin.x + s.scrollX) * zoom + s.offsetLeft;
    const y = (pds.origin.y + s.scrollY) * zoom + s.offsetTop;
    const known = new Set(g.snapshot.map((e) => e.id));
    const dragging = Object.keys(s.selectedElementIds).filter((k) => s.selectedElementIds[k]);
    const keep = dragging.length > 0 && dragging.every((id) => known.has(id));
    const selection = keep ? { selectedElementIds: Object.fromEntries(dragging.map((k) => [k, true])), selectedGroupIds: { ...s.selectedGroupIds } } : { selectedElementIds: g.selectedElementIds, selectedGroupIds: g.selectedGroupIds };
    const putBack = () => {
      const next = restoreElements(api.getSceneElementsIncludingDeleted(), g.snapshot);
      if (next) commitElements(api, next, "transient", selection);
      else api.updateScene({ appState: selection, captureUpdate: CaptureUpdateAction.EVENTUALLY });
    };
    flushSync(() => {
      var _a2, _b2, _c, _d;
      (_b2 = (_a2 = pds.eventListeners.onMove) == null ? void 0 : _a2.cancel) == null ? void 0 : _b2.call(_a2);
      putBack();
      (_d = (_c = pds.eventListeners).onUp) == null ? void 0 : _d.call(_c, pointer("pointerup", x, y, g.last));
      putBack();
    });
  }
  const unsubscribe = api.onPointerDown((tool, pds, event) => {
    end();
    if (tool.type !== "selection") return;
    const s = api.getAppState();
    if (s.viewModeEnabled || s.editingTextElement) return;
    const selected = Object.fromEntries(
      Object.entries(s.selectedElementIds).filter(([, v]) => v).map(([k]) => [k, true])
    );
    const elements = api.getSceneElementsIncludingDeleted();
    gesture = {
      pds,
      snapshot: snapshotElements(elements),
      selectedElementIds: selected,
      selectedGroupIds: { ...s.selectedGroupIds },
      last: {
        x: event.clientX,
        y: event.clientY,
        target: event.target,
        shiftKey: event.shiftKey,
        altKey: event.altKey,
        ctrlKey: event.ctrlKey,
        metaKey: event.metaKey
      },
      content: contentBounds(elements, selected),
      frame: null,
      lastTick: null,
      edgeSince: null
    };
    win.addEventListener("pointermove", onMove);
    win.addEventListener("pointerup", end);
    win.addEventListener("pointercancel", end);
    win.addEventListener("blur", end);
    win.addEventListener("keydown", onKey, true);
  });
  return () => {
    end();
    unsubscribe();
  };
}
const emptySceneGate = () => ({ elements: null, versions: null, bg: null });
function hashVersions(elements) {
  let hash = 5381;
  for (const e of elements) {
    hash = (hash << 5) + hash + (e.version ?? 0) | 0;
    hash = (hash << 5) + hash + (e.versionNonce ?? 0) | 0;
  }
  return hash >>> 0;
}
function sceneChange(previous, elements, bg) {
  const versions = hashVersions(elements);
  if (elements === previous.elements && versions === previous.versions && bg === previous.bg) {
    return null;
  }
  return { elements, versions, bg };
}
const MEDIA_DROP_TYPE = "application/x-canvas2-media";
function isOverCanvas(target) {
  return target instanceof Element && Boolean(target.closest(".excalidraw"));
}
function firstPageWidth(scene) {
  var _a;
  const page = (_a = scene == null ? void 0 : scene.elements) == null ? void 0 : _a.find((e) => e.type === "frame" && !e.isDeleted);
  return (page == null ? void 0 : page.width) ?? null;
}
function textDefaults(pageWidth) {
  return {
    // 2 = la recta de Excalidraw, la misma que pone el panel Texto: la de serie
    // es la dibujada a mano. La de la marca, si hay, va después y gana.
    currentItemFontFamily: 2,
    // Los 20 px de serie no se leen en una página de 1080. El cuerpo del
    // «Subtítulo» del panel Texto, a la escala de la página.
    currentItemFontSize: Math.max(16, Math.round(40 * pageWidth / 1080))
  };
}
function brandDefaults(brand) {
  if (!brand) return {};
  const defaults = {};
  if (brand.mainColor) defaults.currentItemStrokeColor = brand.mainColor;
  const familia = brand.bodyFamily ?? brand.headingFamily;
  const id = familia ? fontFamilyId(familia) : null;
  if (id !== null) defaults.currentItemFontFamily = id;
  return defaults;
}
function useDebouncedCallback(fn, delay, { flushOnUnmount = false } = {}) {
  const fnRef = useRef(fn);
  fnRef.current = fn;
  const timer = useRef(null);
  const pending = useRef(null);
  const flush = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    const args = pending.current;
    pending.current = null;
    if (args) fnRef.current(...args);
  }, []);
  useEffect(
    () => () => {
      if (flushOnUnmount) {
        flush();
        return;
      }
      if (timer.current) clearTimeout(timer.current);
      pending.current = null;
    },
    [flush, flushOnUnmount]
  );
  return useMemo(
    () => Object.assign(
      (...args) => {
        if (timer.current) clearTimeout(timer.current);
        pending.current = args;
        timer.current = setTimeout(flush, delay);
      },
      { flush }
    ),
    [delay, flush]
  );
}
function Canvas2Editor({
  workspace: workspaceProp,
  defaultWorkspace = "excalidraw",
  onWorkspaceChange,
  className,
  initialScene,
  onSceneChange,
  viewMode = false,
  theme: themeProp,
  langCode = "es-ES",
  onReady,
  nativeImageExport = true,
  fontOverrides,
  onLinkOpen,
  embeds = true,
  changeDebounceMs = 400,
  pages = false,
  pageSize,
  initialPageIndex = 0,
  layers = false,
  pageThumbnails = false,
  pageThumbnailFiles,
  brandKit,
  hydrateFiles,
  hydrateThumbnails,
  onExporting,
  onExported,
  onExportError,
  saveFile,
  saveFolder,
  dockedSidebarBreakpoint = 820,
  library,
  componentsPanel,
  agentPanel,
  panels: hostPanels,
  openPanel: openPanelProp,
  onOpenPanelChange,
  slides: slidesHost,
  stageOverlay,
  onSaveComponent,
  themeChoice,
  onActivePageChange,
  onMediaDrop,
  mediaDropType = MEDIA_DROP_TYPE,
  onFilesDrop,
  labels,
  resolveVideoSrc,
  releaseVideoSrc,
  onPickVideoFrame,
  rightEdge,
  modeControl,
  toolbarActions
}) {
  var _a;
  const opensInSlidesRef = useRef(sceneOpensInSlides(initialScene));
  const [localWorkspace, setLocalWorkspace] = useState(
    () => opensInSlidesRef.current ? "slides" : readWorkspace(defaultWorkspace)
  );
  const rootRef = useRef(null);
  const narrow = useIsNarrow(rootRef);
  const [localOpenPanel, setLocalOpenPanel] = useState(void 0);
  const initialPanel = (workspaceProp ?? localWorkspace) === "design" && !narrow && !viewMode ? "elements" : null;
  const openPanel = openPanelProp !== void 0 ? openPanelProp : localOpenPanel === void 0 ? initialPanel : localOpenPanel;
  const openPanelRef = useRef(openPanel);
  openPanelRef.current = openPanel;
  const setOpenPanel = useCallback(
    (next) => {
      const value = typeof next === "function" ? next(openPanelRef.current) : next;
      if (value === openPanelRef.current) return;
      setLocalOpenPanel(value);
      onOpenPanelChange == null ? void 0 : onOpenPanelChange(value);
    },
    [onOpenPanelChange]
  );
  const workspace = workspaceProp ?? localWorkspace;
  const themeUnset = themeChoice ? themeChoice.value === "app" : themeProp === void 0;
  const theme = workspace === "advanced" && themeUnset ? "dark" : themeProp;
  const sceneTheme = pages && theme === "dark" ? "light" : theme;
  const changeWorkspace = (next) => {
    if (next === workspace) return;
    saveWorkspace(next);
    opensInSlidesRef.current = next === "slides";
    if (workspaceProp === void 0) setLocalWorkspace(next);
    onWorkspaceChange == null ? void 0 : onWorkspaceChange(next);
  };
  const brand = useMemo(() => resolveBrandKit(brandKit), [brandKit]);
  const L = useMemo(() => mergeLabels(labels, langCode), [labels, langCode]);
  const pageNames = useRef(L.pages);
  pageNames.current = L.pages;
  const allFontOverrides = useMemo(
    () => [...fontOverrides ?? [], ...brand.fontOverrides ?? []],
    [fontOverrides, brand]
  );
  const fuentes = useMemo(() => registerCustomFonts(dedupeFontFaces(allFontOverrides)), [
    allFontOverrides
  ]);
  const hostFonts = useMemo(() => [...new Map(allFontOverrides.map(({ family }) => [fontFamilyId(family), normalizeFontName(family)]))].flatMap(([value, text]) => value === null ? [] : [{ value, text }]), [allFontOverrides, fuentes]);
  useEffect(() => {
    var _a2;
    if (!fuentes.faces.length) return;
    const id = "canvas2-font-overrides";
    const css = buildFontFaceCss(fuentes.faces, { display: "swap" });
    let tag = document.getElementById(id);
    if (!tag) {
      tag = document.createElement("style");
      tag.id = id;
      document.head.appendChild(tag);
    }
    if (!((_a2 = tag.textContent) == null ? void 0 : _a2.includes(css))) {
      tag.textContent = tag.textContent ? `${tag.textContent}
${css}` : css;
    }
  }, [fuentes]);
  const apiRef = useRef(null);
  const [api, setApi] = useState(null);
  useEffect(() => {
    if (!api || !pages) return;
    const ahora = api.getAppState().viewBackgroundColor;
    const quiere = mesaDelTema(theme);
    if (ahora !== quiere && mesaGuardada(ahora) === mesaDelTema("light")) {
      api.updateScene({ appState: { viewBackgroundColor: quiere } });
    }
  }, [api, pages, theme]);
  const tightForSlides = useIsNarrow(rootRef, lacksRoomForSlides);
  const slidesActive = workspace === "slides" && Boolean(pages) && !tightForSlides;
  const layoutWorkspace = workspace === "slides" && !slidesActive ? "design" : workspace;
  const slidesActiveRef = useRef(slidesActive);
  slidesActiveRef.current = slidesActive;
  const [activePageId, setActivePageId] = useState(null);
  const activePageIdRef = useRef(activePageId);
  activePageIdRef.current = activePageId;
  const hostPagesRef = useRef(/* @__PURE__ */ new Set());
  const compact = useIsNarrow(rootRef, isCompactWidth);
  const wide = useIsNarrow(rootRef, isWideWidth);
  const [rootHeight, setRootHeight] = useState(800);
  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const observer = new ResizeObserver(() => {
      if (el.clientHeight) setRootHeight(el.clientHeight);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  const panelIds = [
    ...viewMode ? [] : [
      componentsPanel ? "components" : "",
      library ? "library" : "",
      agentPanel ? "agent" : "",
      api && brandKit ? "brand" : "",
      api && pages ? "design" : "",
      api && layers && pages ? "layers" : "",
      ...api && (layoutWorkspace === "design" || layoutWorkspace === "advanced") ? ["elements", "text"] : []
    ],
    ...(hostPanels ?? []).map((panel) => panel.id)
  ].filter(Boolean);
  const chrome = workspaceChrome({
    workspace: layoutWorkspace,
    narrow,
    compact,
    wide,
    viewMode,
    height: narrow ? rootHeight : 0,
    hasPanels: panelIds.length > 0 || !viewMode && Boolean(toolbarActions == null ? void 0 : toolbarActions.length),
    panelOpen: Boolean(openPanel && panelIds.includes(openPanel))
  });
  const insets = pages && !slidesActive ? chrome.insets : null;
  const insetsRef = useRef(null);
  const insetsReady = useRef(false);
  useEffect(() => {
    if (!api) return;
    const before = insetsRef.current;
    insetsRef.current = insets;
    const id = activePageIdRef.current;
    const move = insetsReady.current && insets && id && (!before || isPageFitted(api, id) || pageIsClear(api, id, before) && !pageIsClear(api, id, insets));
    setPageInsets(api, insets);
    insetsReady.current = true;
    if (move) goToPage(api, id);
  }, [api, insets == null ? void 0 : insets.top, insets == null ? void 0 : insets.right, insets == null ? void 0 : insets.bottom, insets == null ? void 0 : insets.left]);
  const canvasOffsets = useMemo(() => insets ?? void 0, [insets == null ? void 0 : insets.top, insets == null ? void 0 : insets.right, insets == null ? void 0 : insets.bottom, insets == null ? void 0 : insets.left]);
  const saltosRef = useRef(0);
  const elegirPagina = useCallback((id) => {
    saltosRef.current += 1;
    activePageIdRef.current = id;
    setActivePageId(id);
  }, []);
  useEffect(() => pages && api ? onPageJump(api, elegirPagina) : void 0, [pages, api, elegirPagina]);
  const importSlides = useImportSlides({
    api,
    importer: pages && !viewMode ? slidesHost == null ? void 0 : slidesHost.importSlides : void 0,
    labels: L,
    afterPageId: activePageId,
    onImported: (first) => {
      if (workspace === "slides") opensInSlidesRef.current = true;
      if (!first || !api) return;
      elegirPagina(first);
      if (!slidesActiveRef.current) goToPage(api, first);
    }
  });
  const [swapTarget, setSwapTarget] = useState(null);
  const scenePointOf = useCallback(
    (e) => {
      var _a2;
      const state = (_a2 = apiRef.current) == null ? void 0 : _a2.getAppState();
      if (!state) return null;
      const box = e.currentTarget.getBoundingClientRect();
      return viewportCoordsToSceneCoords(
        { clientX: e.clientX, clientY: e.clientY },
        { ...state, offsetLeft: box.left, offsetTop: box.top }
      );
    },
    []
  );
  const hitAt = useCallback(
    (e) => {
      if (!e.shiftKey || !apiRef.current) return null;
      const at = scenePointOf(e);
      return at ? imageAtScenePoint(apiRef.current, at) : null;
    },
    [scenePointOf]
  );
  useEffect(() => {
    onActivePageChange == null ? void 0 : onActivePageChange(activePageId);
  }, [activePageId]);
  const didInitPages = useRef(false);
  const [openingPageId, setOpeningPageId] = useState(null);
  const lastEmittedRef = useRef(emptySceneGate());
  const lastSelectionRef = useRef(null);
  const [initialData] = useState(() => {
    const base = initialScene ?? (pages ? createBlankScene(pageSize, L.pages) : null);
    return {
      ...base ?? {},
      ...(base == null ? void 0 : base.elements) ? { elements: dropInvalidOrderKeys(base.elements) } : {},
      appState: {
        // Object snapping on by default — the analogue of the Canva clone's
        // alignment guidelines. A stored scene's own appState still wins.
        objectsSnapModeEnabled: true,
        // Excalidraw draws frame outlines with ROUNDED corners (no public
        // radius knob). Pages must read as straight-edged sheets, so the
        // native outline is off and each page's locked "paper" rect (sharp
        // corners, hairline border) is the page's visual instead.
        // Al mirar (`viewMode`) sin el «Página N»: se fija ya aquí porque
        // Excalidraw aplica `initialData` después del primer efecto y lo pisaría.
        // Con páginas el rótulo lo pinta `PageActions` en HTML (número, nombre con
        // la letra del Studio, doble clic para renombrar): el de Excalidraw iba
        // en Helvetica gris y con los botones encima.
        frameRendering: { enabled: true, clip: true, name: !viewMode && !pages, outline: false },
        ...pages ? textDefaults(firstPageWidth(base) ?? (pageSize == null ? void 0 : pageSize.width) ?? 1080) : {},
        ...brandDefaults(brand),
        ...(base == null ? void 0 : base.appState) ?? {},
        // La mesa: papel cálido (el escenario del Studio), no el gris acero de antes.
        ...pages ? { viewBackgroundColor: mesaDelTema(theme) } : {}
      }
    };
  });
  const [sceneAfterMount] = useState(
    () => () => new Promise((resolve) => setTimeout(() => resolve(initialData), 0))
  );
  const pendingHydration = useRef((((_a = initialData == null ? void 0 : initialData.elements) == null ? void 0 : _a.length) ?? 0) > 0);
  const emitScene = useDebouncedCallback(
    (scene) => {
      onSceneChange == null ? void 0 : onSceneChange(scene);
    },
    changeDebounceMs,
    { flushOnUnmount: true }
  );
  useEffect(() => {
    if (!pages || !api || didInitPages.current) return;
    let unsub = null;
    let timer = null;
    const run = () => {
      if (didInitPages.current) return;
      if (pendingHydration.current) {
        if (api.getSceneElements().length === 0) return;
        pendingHydration.current = false;
      }
      didInitPages.current = true;
      unsub == null ? void 0 : unsub();
      if (timer) clearTimeout(timer);
      const existing = listPages(api);
      if (existing.length === 0) {
        const id = addPage(api, pageSize, { capture: "never", names: pageNames.current });
        setActivePageId(id);
        setOpeningPageId(id);
        return;
      }
      ensurePagePapers(api, "never");
      relayoutPages(api, "never", pageNames.current);
      const index = Number.isFinite(initialPageIndex) ? Math.trunc(initialPageIndex) : 0;
      const opening = existing[Math.max(0, Math.min(index, existing.length - 1))];
      setActivePageId((current) => current || opening.id);
      setOpeningPageId(opening.id);
    };
    const RETRY_MS = 250;
    const DEADLINE_MS = 5e3;
    let waited = 0;
    const tick = () => {
      run();
      if (didInitPages.current) return;
      waited += RETRY_MS;
      if (waited < DEADLINE_MS) {
        timer = setTimeout(tick, RETRY_MS);
        return;
      }
      pendingHydration.current = false;
      const rescue = (initialData == null ? void 0 : initialData.elements) ?? [];
      if (rescue.length && api.getSceneElements().length === 0) {
        commitElements(api, rescue, "never");
      }
      run();
    };
    unsub = api.onChange(run);
    timer = setTimeout(tick, RETRY_MS);
    return () => {
      unsub == null ? void 0 : unsub();
      if (timer) clearTimeout(timer);
    };
  }, [pages, api, initialPageIndex, pageSize, initialData]);
  useEffect(() => {
    const live = apiRef.current;
    if (!live || !openingPageId) return;
    if (activePageId !== openingPageId) return;
    if (slidesActiveRef.current) return;
    goToPage(live, openingPageId);
  }, [openingPageId]);
  useEffect(() => {
    if (!api) return;
    let timer;
    const onScroll = (event) => {
      const root = rootRef.current;
      if (!root || event.target === root || !event.target.contains(root)) return;
      clearTimeout(timer);
      timer = setTimeout(() => api.refresh(), 100);
    };
    document.addEventListener("scroll", onScroll, { capture: true, passive: true });
    return () => {
      clearTimeout(timer);
      document.removeEventListener("scroll", onScroll, { capture: true });
    };
  }, [api]);
  useEffect(() => {
    const root = rootRef.current;
    if (!api || !pages || !root || typeof ResizeObserver === "undefined") return;
    let width = 0;
    const isLow = () => root.clientHeight < EXCALIDRAW_MOBILE.landscapeHeight;
    let low = false;
    let fitted = null;
    let timer = null;
    const fits = (viewWidth) => {
      const page = api.getSceneElements().find((e) => e.id === activePageIdRef.current);
      if (!page) return false;
      const { scrollX, zoom } = api.getAppState();
      const left = (page.x + scrollX) * zoom.value;
      const free = insetsRef.current ?? { left: 0, right: 0 };
      return left >= free.left - 1 && left + page.width * zoom.value <= viewWidth - free.right + 1;
    };
    const observer = new ResizeObserver(() => {
      const next = root.clientWidth;
      const delta = next - width;
      if (!delta || !next || !width || slidesActiveRef.current) {
        if (next) width = next;
        if (next && !timer) low = isLow();
        return;
      }
      fitted ?? (fitted = fits(width));
      width = next;
      const { scrollX, zoom } = api.getAppState();
      api.updateScene({
        appState: { scrollX: scrollX + delta / 2 / zoom.value },
        captureUpdate: CaptureUpdateAction.NEVER
      });
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        timer = null;
        const was = fitted;
        fitted = null;
        const turned = low !== isLow();
        low = isLow();
        if (was && (turned || !fits(root.clientWidth)) && activePageIdRef.current) goToPage(api, activePageIdRef.current);
      }, 150);
    });
    observer.observe(root);
    return () => {
      observer.disconnect();
      if (timer) clearTimeout(timer);
    };
  }, [api, pages]);
  useEffect(() => {
    if (api) installCanvaGestures(api);
  }, [api]);
  useEffect(() => {
    const root = rootRef.current;
    if (!api || viewMode || !root) return;
    return installCanvaPick(root, api);
  }, [api, viewMode]);
  useEffect(() => {
    if (!api || viewMode) return;
    return installCanvaDrag(api);
  }, [api, viewMode]);
  useEffect(() => {
    if (!api || viewMode) return;
    const canvas = () => {
      var _a2;
      return ((_a2 = rootRef.current) == null ? void 0 : _a2.querySelector(".excalidraw")) ?? null;
    };
    const offKeys = installKeyRouting(window, canvas, () => {
      var _a2;
      return ((_a2 = rootRef.current) == null ? void 0 : _a2.closest(".canvas2-workspace")) ?? rootRef.current;
    });
    const offPaste = installPasteRouting(window, canvas, () => {
      const { scrollX, scrollY, zoom, width, height, offsetLeft, offsetTop } = api.getAppState();
      const page = api.getSceneElements().find((e) => e.id === activePageIdRef.current);
      const side = (start, size, view) => {
        const from = Math.max(0, start * zoom.value);
        const to = Math.min(view, (start + size) * zoom.value);
        return to > from ? { from, size: to - from } : { from: 0, size: view };
      };
      const x = side(((page == null ? void 0 : page.x) ?? 0) + scrollX, (page == null ? void 0 : page.width) ?? 0, width);
      const y = side(((page == null ? void 0 : page.y) ?? 0) + scrollY, (page == null ? void 0 : page.height) ?? 0, height);
      return { x: offsetLeft + x.from, y: offsetTop + y.from, width: x.size, height: y.size };
    });
    return () => {
      offKeys();
      offPaste();
    };
  }, [api, viewMode]);
  const pressing = useRef(false);
  useEffect(() => {
    const down = (e) => {
      if (e.button === 0 && e.isPrimary !== false) pressing.current = true;
    };
    const up = (e) => {
      if (e.isPrimary !== false) pressing.current = false;
    };
    window.addEventListener("pointerdown", down, true);
    const ends = ["pointerup", "pointercancel", "blur"];
    for (const end of ends) window.addEventListener(end, up, true);
    return () => {
      window.removeEventListener("pointerdown", down, true);
      for (const end of ends) window.removeEventListener(end, up, true);
    };
  }, []);
  useEffect(() => {
    const root = rootRef.current;
    const wheel = (e) => {
      var _a2, _b;
      const row = (_b = (_a2 = e.target).closest) == null ? void 0 : _b.call(_a2, ".selected-shape-actions .Island");
      if (!row || row.scrollWidth <= row.clientWidth || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
      e.preventDefault();
      row.scrollLeft += e.deltaY;
    };
    root == null ? void 0 : root.addEventListener("wheel", wheel, { passive: false });
    return () => root == null ? void 0 : root.removeEventListener("wheel", wheel);
  }, []);
  const normalizePages = useDebouncedCallback(() => {
    const live = apiRef.current;
    if (!live || !didInitPages.current || pressing.current) return;
    ensurePagePapers(live, "never");
    relayoutPages(live, "never", pageNames.current);
  }, 600);
  useEffect(() => {
    if (!pages || !api || viewMode) return;
    return api.onChange(() => {
      if (didInitPages.current && !pressing.current && hasRaisedPaper(api.getSceneElements())) {
        ensurePagePapers(api, "never");
      }
      normalizePages();
    });
  }, [pages, api, viewMode, normalizePages]);
  useEffect(() => {
    var _a2;
    if (!pages || !api) return;
    const current = (_a2 = api.getAppState()) == null ? void 0 : _a2.frameRendering;
    if (!current || current.name === false) return;
    api.updateScene({
      appState: { frameRendering: { ...current, name: false, outline: false } },
      captureUpdate: CaptureUpdateAction.NEVER
    });
  }, [pages, api, viewMode]);
  useEffect(() => {
    if (!pages || !api) return;
    let seen = null;
    let timer;
    const gone = () => {
      const id = activePageIdRef.current;
      return Boolean(id) && didInitPages.current && !slidesActiveRef.current && !api.getSceneElements().some((e) => e.id === id);
    };
    const unsub = api.onChange((elements) => {
      if (elements === seen) return;
      seen = elements;
      if (!gone()) return;
      clearTimeout(timer);
      timer = setTimeout(() => {
        const list = gone() ? listPages(api) : [];
        if (!list.length) return;
        ensurePagePapers(api, "never");
        const next = pageInView(api.getSceneElements(), getVisibleSceneBounds(api.getAppState()), null) ?? list[list.length - 1].id;
        elegirPagina(next);
        goToPage(api, next);
      });
    });
    return () => {
      unsub();
      clearTimeout(timer);
    };
  }, [pages, api, elegirPagina]);
  useEffect(() => {
    if (!pages || !api) return;
    let timer = null;
    const unsub = api.onScrollChange(() => {
      if (slidesActiveRef.current) return;
      if (timer) clearTimeout(timer);
      const salto = saltosRef.current;
      timer = setTimeout(() => {
        if (saltosRef.current !== salto) return;
        const id = pageInView(
          api.getSceneElements(),
          getVisibleSceneBounds(api.getAppState()),
          activePageIdRef.current
        );
        if (id) setActivePageId((current) => current === id ? current : id);
      }, 150);
    });
    return () => {
      unsub();
      if (timer) clearTimeout(timer);
    };
  }, [pages, api]);
  useEffect(() => {
    if (!pages || !api) return;
    const onKey = (ev) => {
      if (ev.key !== "PageUp" && ev.key !== "PageDown") return;
      const target = ev.target;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)) {
        return;
      }
      const appState = api.getAppState();
      if (appState.editingTextElement) return;
      const list = listPages(api);
      if (list.length < 2) return;
      ev.preventDefault();
      const idx = Math.max(0, list.findIndex((p) => p.id === activePageIdRef.current));
      const step = ev.key === "PageDown" ? 1 : -1;
      const next = list[(idx + step + list.length) % list.length];
      elegirPagina(next.id);
      if (!slidesActiveRef.current) goToPage(api, next.id);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [pages, api]);
  const workspacePanels = [];
  if (!viewMode && componentsPanel) workspacePanels.push({ id: "components", title: L.components.title, content: componentsPanel });
  if (!viewMode && api) {
    if (layoutWorkspace !== "excalidraw") {
      workspacePanels.push({
        id: "elements",
        title: L.workspace.elements,
        content: /* @__PURE__ */ jsx(
          InsertPanel,
          {
            api,
            pageId: activePageId,
            labels: L,
            tools: layoutWorkspace === "design",
            onInsertImage: slidesHost == null ? void 0 : slidesHost.onInsertImage
          }
        )
      });
      workspacePanels.push({
        id: "text",
        title: L.workspace.text,
        content: /* @__PURE__ */ jsx(
          InsertPanel,
          {
            api,
            pageId: activePageId,
            text: true,
            labels: L,
            families: { heading: brand.headingFamily, body: brand.bodyFamily }
          }
        )
      });
    }
  }
  if (!viewMode && library) workspacePanels.push({ id: "library", title: L.workspace.files, content: library });
  if (!viewMode && api && brandKit) workspacePanels.push({
    id: "brand",
    title: L.workspace.brand,
    content: /* @__PURE__ */ jsx(BrandGallery, { api, activePageId, brandKit, theme, labels: L, embedded: true })
  });
  if (!viewMode && api && pages) workspacePanels.push({
    id: "design",
    title: L.workspace.page,
    content: /* @__PURE__ */ jsx(
      DesignPanel,
      {
        api,
        activePageId,
        theme,
        brandKit,
        labels: L,
        brand: false,
        compact: layoutWorkspace === "advanced" && !narrow,
        allPages: slidesActive
      }
    )
  });
  if (!viewMode && agentPanel) workspacePanels.push({ id: "agent", title: L.dock.agent, content: agentPanel });
  if (!viewMode && api && layers && pages) workspacePanels.push({
    id: "layers",
    title: L.dock.layers,
    content: /* @__PURE__ */ jsx(LayersPanel, { api, activePageId, theme, labels: L, embedded: true })
  });
  for (const panel of hostPanels ?? []) workspacePanels.push({ ...panel });
  for (const panel of workspacePanels) panel.icon ?? (panel.icon = /* @__PURE__ */ jsx(WorkspaceIcon, { name: panel.id }));
  const slidesPanels = viewMode && api ? [
    ...[
      componentsPanel ? { id: "components", title: L.components.title } : null,
      { id: "elements", title: L.workspace.elements },
      { id: "text", title: L.workspace.text },
      library ? { id: "library", title: L.workspace.files } : null,
      brandKit ? { id: "brand", title: L.workspace.brand } : null,
      pages ? { id: "design", title: L.workspace.page } : null,
      agentPanel ? { id: "agent", title: L.dock.agent } : null,
      layers && pages ? { id: "layers", title: L.dock.layers } : null
    ].filter((p) => Boolean(p)).map((p) => ({ ...p, content: null, locked: true, icon: /* @__PURE__ */ jsx(WorkspaceIcon, { name: p.id }) })),
    ...workspacePanels
  ] : workspacePanels;
  const panelActions = viewMode ? void 0 : (toolbarActions ?? []).map((action) => ({ ...action, icon: action.icon ?? /* @__PURE__ */ jsx(WorkspaceIcon, { name: "library" }) }));
  const modeSwitch = modeControl ? /* @__PURE__ */ jsx(ModeSwitch, { ...modeControl, theme, narrow, labels: L.mode }) : null;
  const floating = api && !viewMode && !narrow;
  return /* @__PURE__ */ jsx(
    WorkspaceLayout,
    {
      className,
      workspace: layoutWorkspace,
      panels: workspacePanels,
      narrow,
      actions: panelActions,
      chrome,
      theme,
      labels: L,
      openPanel,
      onOpenPanelChange: setOpenPanel,
      children: /* @__PURE__ */ jsxs(
        "div",
        {
          ref: rootRef,
          "data-canvas2": "",
          "data-canvas2-theme": theme,
          "data-canvas2-narrow": narrow ? "" : void 0,
          "data-canvas2-readonly": viewMode ? "" : void 0,
          "data-canvas2-no-embeds": embeds ? void 0 : "",
          "data-canvas2-artboards": pages ? "" : void 0,
          style: {
            position: "relative",
            width: "100%",
            height: "100%",
            ["--c2-frame-tool"]: JSON.stringify(L.workspace.frameTool)
          },
          onKeyDownCapture: (e) => {
            placeZoomKey(e.nativeEvent);
            if (!slidesActive && isRetiredShortcut(e.nativeEvent) || pages && isClearCanvas(e.nativeEvent)) e.stopPropagation();
            if (e.key === "Escape" && api && !isTypingTarget(e.target) && !api.getAppState().openPopup && leaveGroup(api)) e.stopPropagation();
          },
          onDragOverCapture: (e) => {
            if (!onFilesDrop || viewMode) return;
            if (!Array.from(e.dataTransfer.types ?? []).includes("Files")) return;
            if (!isOverCanvas(e.target)) return;
            e.preventDefault();
            e.stopPropagation();
            e.dataTransfer.dropEffect = "copy";
          },
          onDropCapture: (e) => {
            if (!onFilesDrop || viewMode || !isOverCanvas(e.target)) return;
            const imagenes = Array.from(e.dataTransfer.files ?? []).filter(
              (f) => f.type.startsWith("image/")
            );
            if (imagenes.length === 0) return;
            e.preventDefault();
            e.stopPropagation();
            const at = scenePointOf(e);
            if (!at) return;
            onFilesDrop(imagenes, at);
          },
          onDragOver: (e) => {
            if (!onMediaDrop || viewMode) return;
            if (!e.dataTransfer.types.includes(mediaDropType)) return;
            if (!isOverCanvas(e.target)) {
              if (swapTarget) setSwapTarget(null);
              return;
            }
            e.preventDefault();
            e.dataTransfer.dropEffect = copyDropEffect(e.dataTransfer.effectAllowed);
            const hit = hitAt(e);
            setSwapTarget((prev) => (prev == null ? void 0 : prev.id) === (hit == null ? void 0 : hit.id) ? prev : hit);
          },
          onDragLeave: (e) => {
            if (swapTarget && !e.currentTarget.contains(e.relatedTarget)) {
              setSwapTarget(null);
            }
          },
          onDrop: (e) => {
            if (!onMediaDrop || viewMode) return;
            setSwapTarget(null);
            if (!isOverCanvas(e.target)) return;
            const payload = e.dataTransfer.getData(mediaDropType);
            if (!payload) return;
            e.preventDefault();
            const at = scenePointOf(e);
            if (!at) return;
            const hit = e.shiftKey ? hitAt(e) : null;
            onMediaDrop(payload, at, hit ? { replaceElementId: hit.id } : void 0);
          },
          children: [
            /* @__PURE__ */ jsxs(
              Excalidraw,
              {
                initialData: sceneAfterMount,
                detectScroll: false,
                viewModeEnabled: viewMode,
                autoFocus: !viewMode,
                gridModeEnabled: layoutWorkspace === "advanced" || slidesActive ? false : void 0,
                langCode,
                aiEnabled: false,
                UIOptions: {
                  canvasActions: { saveAsImage: nativeImageExport },
                  dockedSidebarBreakpoint,
                  canvasOffsets,
                  hostFonts
                },
                ...sceneTheme ? { theme: sceneTheme } : {},
                onDuplicate: (next, prev) => indexDuplicates(next, prev),
                onLinkOpen,
                validateEmbeddable: embeds ? void 0 : false,
                onPaste: (data) => {
                  if (pages && data.text && apiRef.current) keepPastedTextInPage(apiRef.current, activePageIdRef.current);
                  return true;
                },
                excalidrawAPI: (instance) => {
                  apiRef.current = instance;
                  setApi(instance);
                  onReady == null ? void 0 : onReady(instance, {
                    flushSceneChange: emitScene.flush,
                    opensInSlides: () => opensInSlidesRef.current,
                    withWorkspace: (scene) => withSceneWorkspace(scene, opensInSlidesRef.current),
                    changeFromHost: (change) => {
                      const pageIds = () => instance.getSceneElements().filter((e) => e.type === "frame").map((e) => e.id);
                      const before = new Set(pageIds());
                      change();
                      for (const id of pageIds()) if (!before.has(id)) hostPagesRef.current.add(id);
                    }
                  });
                },
                onChange: (elements, appState, files) => {
                  if (pages && appState.selectedElementIds !== lastSelectionRef.current) {
                    lastSelectionRef.current = appState.selectedElementIds;
                    const selected = Object.keys(appState.selectedElementIds).find(
                      (id) => appState.selectedElementIds[id]
                    );
                    if (selected) {
                      const el = elements.find((e) => e.id === selected);
                      const frameId = el ? el.type === "frame" ? el.id : el.frameId : null;
                      if (frameId) {
                        setActivePageId((current) => current === frameId ? current : frameId);
                      }
                    }
                  }
                  if (!onSceneChange) return;
                  const bg = mesaGuardada(appState.viewBackgroundColor);
                  const gate = sceneChange(lastEmittedRef.current, elements, bg);
                  if (!gate) return;
                  lastEmittedRef.current = gate;
                  const live = getNonDeletedElements(elements);
                  const referenced = new Set(
                    live.filter(
                      (e) => e.type === "image" && Boolean(e.fileId)
                    ).map((e) => e.fileId)
                  );
                  const prunedFiles = files ? Object.fromEntries(Object.entries(files).filter(([id]) => referenced.has(id))) : files;
                  emitScene(withSceneWorkspace({
                    elements: live,
                    appState: { viewBackgroundColor: bg },
                    files: prunedFiles
                  }, opensInSlidesRef.current));
                },
                children: [
                  /* @__PURE__ */ jsx(
                    CanvasMenu,
                    {
                      pages,
                      workspace,
                      onWorkspaceChange: changeWorkspace,
                      api,
                      activePageId,
                      viewMode,
                      hydrateFiles,
                      fontFaces: fuentes.faces,
                      onSaveComponent,
                      onImportSlides: importSlides.open,
                      slidesTight: tightForSlides,
                      themeChoice,
                      labels: L,
                      lang: langCode,
                      title: slidesHost == null ? void 0 : slidesHost.title,
                      onExporting,
                      onExported,
                      onExportError,
                      saveFile,
                      saveFolder
                    }
                  ),
                  /* @__PURE__ */ jsx(PageDeleteGuard, { api, enabled: Boolean(pages) && !viewMode })
                ]
              }
            ),
            swapTarget && api ? (() => {
              const s = api.getAppState();
              const z = s.zoom.value;
              const acento = palette[theme ?? "light"].active;
              return /* @__PURE__ */ jsx(
                "div",
                {
                  "data-testid": "canvas2-swap-target",
                  style: {
                    position: "absolute",
                    left: (swapTarget.x + s.scrollX) * z,
                    top: (swapTarget.y + s.scrollY) * z,
                    width: swapTarget.width * z,
                    height: swapTarget.height * z,
                    border: `2px solid ${acento}`,
                    borderRadius: 0,
                    background: `${acento}29`,
                    pointerEvents: "none",
                    zIndex: 90
                  }
                }
              );
            })() : null,
            /* @__PURE__ */ jsx(
              VideoFramePicker,
              {
                api,
                theme,
                viewMode,
                labels: L,
                resolveVideoSrc,
                releaseVideoSrc,
                onPickFrame: onPickVideoFrame
              }
            ),
            pages && api && !slidesActive && (narrow || layoutWorkspace !== "advanced") && /* @__PURE__ */ jsx(
              PageNavigator,
              {
                api,
                theme,
                viewMode,
                activeId: activePageId,
                onActiveChange: elegirPagina,
                pageSize,
                thumbnails: pageThumbnails,
                thumbnailFiles: pageThumbnailFiles,
                hydrateThumbnailFiles: hydrateThumbnails ?? hydrateFiles,
                labels: L
              }
            ),
            api && layoutWorkspace === "advanced" && !narrow ? /* @__PURE__ */ jsx(
              AdvancedChrome,
              {
                api,
                root: rootRef,
                labels: L,
                pages: Boolean(pages),
                pageSize,
                activePageId,
                onActiveChange: elegirPagina,
                viewMode
              }
            ) : null,
            floating && layoutWorkspace !== "advanced" ? /* @__PURE__ */ jsx(ObjectActions, { api, root: rootRef, labels: L }) : null,
            floating && layoutWorkspace === "design" ? /* @__PURE__ */ jsxs(Fragment$1, { children: [
              /* @__PURE__ */ jsx(DrawingDone, { api, labels: L }),
              /* @__PURE__ */ jsx(ToolbarSlot, { root: rootRef, selector: ".layer-ui__wrapper__footer-left section", children: /* @__PURE__ */ jsx(HandButton, { api, labels: L }) })
            ] }) : null,
            narrow && workspacePanels.length > 0 ? /* @__PURE__ */ jsx(ToolbarSlot, { root: rootRef, selector: ".App-bottom-bar .App-toolbar-content", children: /* @__PURE__ */ jsxs(
              "button",
              {
                type: "button",
                className: "canvas2-panels-button",
                title: L.workspace.panelsButton,
                "aria-label": L.workspace.panelsButton,
                "aria-expanded": Boolean(openPanel),
                onClick: () => setOpenPanel((current) => current ? null : (workspacePanels.find((panel) => panel.id === "design") ?? workspacePanels[0]).id),
                children: [
                  /* @__PURE__ */ jsxs("svg", { viewBox: "0 0 24 24", width: "18", height: "18", fill: "none", stroke: "currentColor", strokeWidth: "1.7", strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": "true", children: [
                    /* @__PURE__ */ jsx("rect", { x: "3.5", y: "4", width: "17", height: "16", rx: "2.5" }),
                    /* @__PURE__ */ jsx("path", { d: "M14.5 4v16" })
                  ] }),
                  /* @__PURE__ */ jsx("span", { "aria-hidden": "true", children: L.workspace.panelsButton })
                ]
              }
            ) }) : null,
            rightEdge && !narrow ? /* @__PURE__ */ jsx(
              "div",
              {
                "data-canvas2-right-edge": "",
                style: {
                  position: "absolute",
                  right: slidesActive ? "var(--slides-right, 0px)" : "var(--c2-right, 0px)",
                  top: "50%",
                  transform: "translateY(-50%)",
                  zIndex: 100,
                  display: "flex",
                  alignItems: "center"
                },
                children: rightEdge
              }
            ) : null,
            slidesActive && api ? /* @__PURE__ */ jsx(
              SlidesWorkspace,
              {
                api,
                rootRef,
                activePageId,
                onActiveChange: elegirPagina,
                hostPages: hostPagesRef,
                panels: slidesPanels,
                labels: L,
                pageSize,
                thumbnailFiles: pageThumbnailFiles,
                hydrateFiles,
                fontFaces: fuentes.faces,
                viewMode,
                workspace,
                onWorkspaceChange: changeWorkspace,
                workspaces: CANVAS_WORKSPACES,
                mesa: mesaDelTema(theme),
                onSaveComponent,
                onImportSlides: importSlides.open,
                host: slidesHost,
                onExported,
                onExportError,
                saveFile,
                saveFolder,
                lang: langCode,
                openPanel,
                onOpenPanelChange: setOpenPanel,
                modeSwitch
              }
            ) : null,
            importSlides.node,
            stageOverlay ? /* @__PURE__ */ jsx("div", { className: "canvas2-stage-overlay", children: stageOverlay }) : null,
            slidesActive ? null : modeSwitch,
            pages && api && !viewMode && !slidesActive && /* @__PURE__ */ jsx(
              PageActions,
              {
                api,
                activePageId,
                theme,
                onActiveChange: elegirPagina,
                narrow,
                labels: L
              }
            )
          ]
        }
      )
    }
  );
}
const Canvas2 = Canvas2Editor;
function LibraryPanel({
  children,
  title,
  theme = "light",
  viewMode = false,
  defaultCollapsed = true,
  labels: labelsProp,
  anchorTop = 12,
  icon: icon2,
  testId = "canvas2-library"
}) {
  const L = mergeLabels(labelsProp);
  const c = palette[theme];
  const [abierto, setAbierto] = useState(!defaultCollapsed);
  const rotulo = title ?? L.library.title;
  if (viewMode || !children) return null;
  if (!abierto) {
    return /* @__PURE__ */ jsx(
      "button",
      {
        type: "button",
        "data-testid": `${testId}-trigger`,
        onClick: () => setAbierto(true),
        title: rotulo,
        "aria-label": rotulo,
        style: {
          all: "unset",
          position: "absolute",
          top: anchorTop,
          right: 12,
          zIndex: 95,
          boxSizing: "border-box",
          width: 36,
          height: 36,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          cursor: "pointer",
          borderRadius: 10,
          background: c.bg,
          color: c.fg,
          border: `1px solid ${c.border}`,
          boxShadow: "0 2px 8px rgba(0,0,0,0.14)"
        },
        children: icon2 ?? /* @__PURE__ */ jsx(ImageIcon, {})
      }
    );
  }
  return /* @__PURE__ */ jsxs(
    "div",
    {
      "data-testid": testId,
      "data-canvas2-library": "",
      style: {
        position: "absolute",
        top: anchorTop,
        right: 12,
        zIndex: 95,
        width: 320,
        // Baja hasta justo encima de la tira de páginas: la biblioteca es una
        // rejilla y cuanto más alta, más se ve sin desplazar. Abierta TAPA el
        // dock de Diseño/Capas/Componentes, que queda debajo — es un cajón que
        // se abre sobre el resto, y se cierra con su ✕.
        bottom: 96,
        display: "flex",
        flexDirection: "column",
        borderRadius: 12,
        background: c.bg,
        color: c.fg,
        border: `1px solid ${c.border}`,
        boxShadow: "0 4px 16px rgba(0,0,0,0.18)",
        font: `12px ${PANEL_FONT}`,
        overflow: "hidden"
      },
      children: [
        /* @__PURE__ */ jsxs(
          "div",
          {
            style: {
              display: "flex",
              alignItems: "center",
              gap: 6,
              padding: "6px 10px",
              color: c.sub,
              fontWeight: 600,
              borderBottom: `1px solid ${c.border}`,
              flexShrink: 0
            },
            children: [
              rotulo,
              /* @__PURE__ */ jsx(
                "button",
                {
                  type: "button",
                  onClick: () => setAbierto(false),
                  title: L.library.close,
                  "aria-label": L.library.close,
                  style: {
                    all: "unset",
                    cursor: "pointer",
                    marginLeft: "auto",
                    padding: "0 4px",
                    lineHeight: 1,
                    color: c.sub
                  },
                  children: "✕"
                }
              )
            ]
          }
        ),
        /* @__PURE__ */ jsx("div", { style: { minHeight: 0, flex: 1, overflowY: "auto" }, children })
      ]
    }
  );
}
export {
  exportStoredScenePng as $,
  adoptStrayFramesInArray as A,
  BrandGallery as B,
  Canvas2 as C,
  DEFAULT_LABELS as D,
  EN_LABELS as E,
  alignToPage as F,
  captureThumbnail as G,
  cascadePoints as H,
  ImageLoadError as I,
  clusterLooseElements as J,
  contrastTextColor as K,
  LayersPanel as L,
  ModeSwitch as M,
  convertToPages as N,
  createBlankScene as O,
  PANEL_FONT as P,
  dataUrlToBlob as Q,
  deletePage as R,
  SLIDES_WORKSPACE as S,
  TEXT_PRESETS as T,
  downloadBlob as U,
  VideoFramePicker as V,
  duplicatePage as W,
  ensurePagePapers as X,
  exportScenePdf as Y,
  exportScenePng as Z,
  exportSceneSvg as _,
  Canvas2Editor as a,
  exportStoredSceneSvg as a0,
  extendToPage as a1,
  externalizeInlineImages as a2,
  findInlineImageIds as a3,
  fitAllPages as a4,
  fitPagePapersInArray as a5,
  focusLayer as a6,
  fontFamilyId as a7,
  getPageBackground as a8,
  getPageNotes as a9,
  relayoutPages as aA,
  renamePage as aB,
  reorderPageMembers as aC,
  replaceImageFromUrl as aD,
  resizePage as aE,
  resolveBrandKit as aF,
  resolveInsertPageId as aG,
  restoreScene as aH,
  sceneOpensInSlides as aI,
  sendMemberToBack as aJ,
  serializeScene as aK,
  setAsBackground as aL,
  setPageBackgroundColor as aM,
  setPageLocked as aN,
  setPageNotes as aO,
  setPageSkipped as aP,
  setPageTransition as aQ,
  setVideoPoster as aR,
  storedScenePageCount as aS,
  usePageThumbnails as aT,
  withSceneWorkspace as aU,
  getPageSize as aa,
  getPageTransition as ab,
  getSelectedVideo as ac,
  getVideoMeta as ad,
  hasUploadsInFlight as ae,
  hideNativeDragImage as af,
  imageAtScenePoint as ag,
  insertImageFromBlob as ah,
  insertImageFromUrl as ai,
  insertImageWithPreview as aj,
  insertPagesIntoScene as ak,
  insertTextPreset as al,
  insertVideo as am,
  isInlineDataUrl as an,
  isPageLocked as ao,
  isPageSkipped as ap,
  isVideoElement as aq,
  listPages as ar,
  looseElements as as,
  movePage as at,
  movePageTo as au,
  paginateSceneInArray as av,
  parseScene as aw,
  patchElement as ax,
  registerCustomFont as ay,
  registerCustomFonts as az,
  CanvasMenu as b,
  DesignPanel as c,
  DragPreview as d,
  LibraryPanel as e,
  PageActions as f,
  PageNavigator as g,
  pageElementsInOrder as h,
  buildPersistableFiles as i,
  mesaGuardada as j,
  packPagesInArray as k,
  labelsFor as l,
  mergeLabels as m,
  commitElements as n,
  goToPage as o,
  palette as p,
  DEFAULT_PAGE_SIZE as q,
  renumberPagesInArray as r,
  EMPTY_BRAND as s,
  MEDIA_DROP_TYPE as t,
  MESA as u,
  PAGE_ALIGNMENTS as v,
  PAGE_SIZE_PRESETS as w,
  VIDEO_MARKER as x,
  addPage as y,
  adoptLooseIntoPage as z
};
//# sourceMappingURL=LibraryPanel-Bz8-lb01.js.map
