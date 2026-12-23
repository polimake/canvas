'use client';

import { useEffect, useRef, useState, type ComponentType, isValidElement, type ReactNode } from 'react';
import {
  CaptureUpdateAction,
  type ExcalidrawImperativeAPI,
  type SceneElement,
} from '../../core/excal';
import { commitElements, patchElement } from '../../core/mutate';
import { PANEL_FONT, palette } from '../shared/theme';
import { mergeLabels, type Canvas2Labels, type PartialLabels } from '../shared/labels';
import { isComposing } from '../shared/composing';
import { reorderPageMembers } from '../../core/zorder';
import { setAsBackground, extendToPage } from '../../core/imageOps';
import { renamePage } from '../../core/pages';
import { displayPageName } from '../../core/pageNames';
import { isPageBackground } from '../../core/background';
import { PAGE_ALIGNMENTS, alignToPage, type PageAlignment } from '../../core/align';
import {
  AlignBottomIcon,
  AlignCenterHIcon,
  AlignCenterVIcon,
  AlignLeftIcon,
  AlignRightIcon,
  AlignTopIcon,
  ArrowIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  CircleIcon,
  CoverIcon,
  DiamondIcon,
  DrawIcon,
  EyeIcon,
  EyeOffIcon,
  FrameIcon,
  GroupIcon,
  ImageIcon,
  LineIcon,
  LockIcon,
  SquareIcon,
  StretchIcon,
  TextIcon,
  TrashIcon,
  UnlockIcon,
} from '../shared/icons';

export interface LayersPanelProps {
  api: ExcalidrawImperativeAPI;
  activePageId: string | null;
  theme?: 'light' | 'dark';
  /** Read-only mode: rows become click-to-select only, no mutations. */
  viewMode?: boolean;
  /** Dentro de una pestaña de la barra lateral: sin flotar, sin marco propio. */
  embedded?: boolean;
  /** Textos, inyectados por el host (ver labels.ts). */
  labels?: PartialLabels;
}

const TYPE_ICON: Record<string, ComponentType> = {
  image: ImageIcon,
  text: TextIcon,
  rectangle: SquareIcon,
  ellipse: CircleIcon,
  diamond: DiamondIcon,
  line: LineIcon,
  arrow: ArrowIcon,
  freedraw: DrawIcon,
  frame: FrameIcon,
};

const ALIGN_ICON: Record<PageAlignment, ComponentType> = {
  left: AlignLeftIcon,
  centerX: AlignCenterHIcon,
  right: AlignRightIcon,
  top: AlignTopIcon,
  centerY: AlignCenterVIcon,
  bottom: AlignBottomIcon,
};

function typeIcon(type: string): ReactNode {
  const Icon = TYPE_ICON[type] ?? SquareIcon;
  return <Icon />;
}

function displayName(el: SceneElement, L: Canvas2Labels['layers']): string {
  if (el.type === 'text') {
    const t = (el.text ?? '').replace(/\s+/g, ' ').trim();
    // Corta la fila con «…» (CSS); aquí solo se acota lo que se pasa.
    return t ? L.textWith(t.slice(0, 60)) : L.text;
  }
  const typeName: Record<string, string> = {
    image: L.image,
    rectangle: L.rectangle,
    ellipse: L.ellipse,
    diamond: L.diamond,
    line: L.line,
    arrow: L.arrow,
    freedraw: L.freedraw,
  };
  return typeName[el.type] ?? el.type;
}

/** Una fila de la lista: una capa suelta (o dentro de un grupo abierto) o un grupo. */
export type LayerItem =
  | { kind: 'element'; el: SceneElement; depth: 0 | 1 }
  | { kind: 'group'; id: string; members: SceneElement[] };

/** El grupo más EXTERIOR de una capa: Excalidraw los guarda de dentro a fuera. */
function outerGroup(el: SceneElement): string | null {
  const ids = (el as { groupIds?: readonly string[] }).groupIds;
  return ids && ids.length ? ids[ids.length - 1] : null;
}

/**
 * La lista tal y como se pinta, de arriba abajo. Cada grupo de dos o más capas
 * sale UNA vez, en el sitio de su capa más alta, y sus capas solo debajo de él
 * y si está desplegado. Antes salía cada línea y cada elipse por separado, y
 * una pieza de la IA eran treinta filas de «Línea» y «Elipse» sin forma de
 * saber cuál era cuál.
 */
export function layerItems(rows: readonly SceneElement[], open: ReadonlySet<string>): LayerItem[] {
  const items: LayerItem[] = [];
  const seen = new Set<string>();
  for (const el of rows) {
    const group = outerGroup(el);
    if (!group) {
      items.push({ kind: 'element', el, depth: 0 });
      continue;
    }
    if (seen.has(group)) continue;
    seen.add(group);
    const members = rows.filter((r) => outerGroup(r) === group);
    if (members.length < 2) {
      items.push({ kind: 'element', el, depth: 0 });
      continue;
    }
    items.push({ kind: 'group', id: group, members });
    if (open.has(group)) for (const m of members) items.push({ kind: 'element', el: m, depth: 1 });
  }
  return items;
}

/** Un grupo se llama como su primer texto («Bordado»); sin texto, «Grupo». */
export function groupName(members: readonly SceneElement[], L: Canvas2Labels['layers']): string {
  for (const el of members) {
    if (el.type !== 'text') continue;
    const t = (el.text ?? '').replace(/\s+/g, ' ').trim();
    if (t) return t.slice(0, 60);
  }
  return L.group;
}

/** Stable string of everything the panel renders from, to gate re-renders. */
function sceneSignature(api: ExcalidrawImperativeAPI, pageId: string | null): string {
  if (!pageId) return '';
  const els = api.getSceneElements();
  const members = els.filter((e) => e.frameId === pageId && !isPageBackground(e));
  const sel = api.getAppState().selectedElementIds;
  const selKeys = Object.keys(sel)
    .filter((k) => sel[k])
    .join(',');
  const frame = els.find((e) => e.id === pageId);
  const frameName = frame && frame.type === 'frame' ? frame.name ?? '' : '';
  // `version` bumps on every real element change (mutate.ts discipline), so
  // text edits / renames / restyles refresh the row labels too.
  return (
    members.map((e) => `${e.id}:${e.version}:${e.locked ? 1 : 0}:${e.opacity}`).join('|') +
    '#' +
    selKeys +
    '#' +
    frameName
  );
}

/** El ojo y el candado, para que el dock de Experta los coloque a los lados del nombre. */
const kindOf = (node: ReactNode): string | undefined => {
  const type = isValidElement(node) ? node.type : null;
  if (type === EyeIcon || type === EyeOffIcon) return 'eye';
  return type === LockIcon || type === UnlockIcon ? 'lock' : undefined;
};

/**
 * Right-docked layers panel. Lists the active page's elements (top of stack
 * first) with reorder / visibility / lock / delete, plus image
 * "Fondo"/"Extender" actions. Excalidraw
 * has no per-element hidden flag, so visibility is emulated with `opacity: 0`.
 */
export function LayersPanel({
  api,
  activePageId,
  theme = 'light',
  viewMode = false,
  embedded = false,
  labels: labelsProp,
}: LayersPanelProps) {
  const L = mergeLabels(labelsProp);
  const c = palette[theme];
  const [, setTick] = useState(0);
  const sigRef = useRef('');
  const dragId = useRef<string | null>(null);
  const priorOpacity = useRef(new Map<string, number>());
  const lastSceneRef = useRef<{ elements: unknown; selection: unknown }>({
    elements: null,
    selection: null,
  });
  // Inline rename for the page footer (replaces window.prompt).
  const [renamingPage, setRenamingPage] = useState<string | null>(null);
  // Grupos desplegados (por id de grupo). Plegados de serie: una pieza hecha
  // con la IA trae decenas de líneas y elipses sueltas dentro de cada grupo.
  const [openGroups, setOpenGroups] = useState<ReadonlySet<string>>(() => new Set());

  useEffect(() => {
    const refresh = () => {
      // Cheap reference gate first: the elements array is stable across
      // viewport-only ticks, so most onChange calls bail before the O(n)
      // signature walk.
      const elements = api.getSceneElements();
      const selection = api.getAppState().selectedElementIds;
      if (
        elements === lastSceneRef.current.elements &&
        selection === lastSceneRef.current.selection
      ) {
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
  // The page's paper sheet is chrome (managed by the Fondo menu), not a layer.
  const members = els.filter((e) => e.frameId === activePageId && !isPageBackground(e));
  // Array order is ascending z (bottom→top); reverse for top-first display.
  const rows = [...members].reverse();
  const selected = api.getAppState().selectedElementIds;
  const items = layerItems(rows, openGroups);

  // Ficheros de la escena, para pintar la miniatura de las capas de imagen.
  // `getFiles()` devuelve el mapa vivo; la url puede ser de MediaMonster o un
  // data URI heredado, y en los dos casos vale como `src`.
  const files = api.getFiles() as Record<string, { dataURL?: string } | undefined>;
  const thumb = (el: SceneElement): string | undefined => {
    if (el.type !== 'image') return undefined;
    const fileId = (el as { fileId?: string }).fileId;
    return fileId ? files[fileId]?.dataURL : undefined;
  };

  const patch = (id: string, changes: Partial<SceneElement>) => {
    const next = api
      .getSceneElements()
      .map((e) => (e.id === id ? patchElement(e, changes) : e));
    commitElements(api, next);
  };

  const remove = (id: string) => {
    const next = api
      .getSceneElements()
      .filter((e) => e.id !== id && (e as { containerId?: string }).containerId !== id);
    commitElements(api, next);
  };

  const selectOnCanvas = (id: string) => {
    api.updateScene({
      appState: { selectedElementIds: { [id]: true } },
      captureUpdate: CaptureUpdateAction.NEVER,
    });
  };

  const toggleVisibility = (el: SceneElement) => {
    if (el.opacity === 0) {
      patch(el.id, { opacity: priorOpacity.current.get(el.id) ?? 100 });
    } else {
      priorOpacity.current.set(el.id, el.opacity);
      patch(el.id, { opacity: 0 });
    }
  };

  // ── Grupos: lo mismo que una capa, sobre todas las suyas de una vez ──
  const patchMany = (ids: ReadonlySet<string>, changes: (e: SceneElement) => Partial<SceneElement>) => {
    const next = api.getSceneElements().map((e) => (ids.has(e.id) ? patchElement(e, changes(e)) : e));
    commitElements(api, next);
  };
  const selectGroup = (id: string, members: readonly SceneElement[]) => {
    api.updateScene({
      appState: {
        selectedElementIds: Object.fromEntries(members.map((m) => [m.id, true])),
        selectedGroupIds: { [id]: true },
      },
      captureUpdate: CaptureUpdateAction.NEVER,
    });
  };
  const toggleGroupVisibility = (members: readonly SceneElement[]) => {
    const ids = new Set(members.map((m) => m.id));
    const allHidden = members.every((m) => m.opacity === 0);
    if (!allHidden) for (const m of members) if (m.opacity !== 0) priorOpacity.current.set(m.id, m.opacity);
    patchMany(ids, (e) => ({ opacity: allHidden ? priorOpacity.current.get(e.id) ?? 100 : 0 }));
  };
  const toggleGroupLock = (members: readonly SceneElement[]) => {
    const lock = !members.every((m) => m.locked);
    patchMany(new Set(members.map((m) => m.id)), () => ({ locked: lock }) as Partial<SceneElement>);
  };
  const removeGroup = (members: readonly SceneElement[]) => {
    const ids = new Set(members.map((m) => m.id));
    const next = api
      .getSceneElements()
      .filter((e) => !ids.has(e.id) && !ids.has((e as { containerId?: string }).containerId ?? ''));
    commitElements(api, next);
  };
  const toggleOpen = (id: string) =>
    setOpenGroups((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const handleDrop = (targetId: string) => {
    const fromId = dragId.current;
    dragId.current = null;
    if (!fromId || fromId === targetId) return;
    const topFirst = rows.map((r) => r.id);
    const from = topFirst.indexOf(fromId);
    const to = topFirst.indexOf(targetId);
    if (from < 0 || to < 0) return;
    topFirst.splice(to, 0, topFirst.splice(from, 1)[0]);
    // El papel de la página TAMBIÉN es miembro del marco, aunque la lista no lo
    // enseñe. No hace falta nombrarlo: `reorderPageMembers` lo hunde de oficio
    // (ver `floorFirst` en zorder.ts). Antes se colaba aquí a mano, y ese
    // recordatorio era justo lo que se le olvidaba a los demás llamantes.
    commitElements(api, reorderPageMembers(api, activePageId, [...topFirst].reverse()));
  };

  const iconBtn = (label: string, onClick: () => void, node: ReactNode, danger = false) => (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      style={{
        all: 'unset',
        cursor: 'pointer',
        display: 'inline-grid',
        placeItems: 'center',
        lineHeight: 1,
        width: 26,
        height: 26,
        borderRadius: 999,
        // Gris como las demás; el rojo solo al apuntar (ver workspaces.css).
        color: c.sub,
        ['--layer-danger' as string]: c.danger,
      }}
      data-danger={danger ? '' : undefined}
      data-kind={kindOf(node)}
      className="canvas2-layer-btn"
    >
      {node}
    </button>
  );

  return (
    <div
      className="canvas2-layers"
      style={{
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
        ...(embedded
          ? { position: 'relative', width: '100%', flex: 1, minHeight: 0, maxHeight: '100%' }
          : {
              position: 'absolute' as const,
              top: 56,
              right: 12,
              bottom: 76,
              zIndex: 4,
              width: 240,
              borderRadius: 12,
              border: `1px solid ${c.border}`,
              boxShadow: '0 4px 16px rgba(0,0,0,0.18)',
            }),
        display: 'flex',
        flexDirection: 'column',
        background: embedded ? 'transparent' : c.bg,
        color: c.fg,
        fontFamily: PANEL_FONT,
        overflow: 'hidden',
      }}
    >
      {/* Empotrado y en solo lectura esta fila se queda sin rótulo (lo pone la
          pestaña) y sin botones de alinear: sería un filo con nada dentro. */}
      {(!embedded || !viewMode) && (
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          padding: embedded ? '0 0 12px' : '8px 12px',
          fontSize: 11,
          fontWeight: 600,
          color: c.sub,
        }}
      >
        {/* Empotrado, el rótulo lo pone la pestaña del dock: repetirlo dejaba
            "Capas" dos veces, una encima de la otra. La fila se queda por los
            botones de alinear, que sí son de aquí. */}
        <span style={{ flex: 1 }}>{embedded ? L.layers.alignHeading : L.dock.layers}</span>
        {/* Align the current selection to the PAGE (Excalidraw's native align
            needs 2+ elements; to-artboard alignment is our overlay). */}
        {!viewMode && (
        // Una píldora de seis botones, como un control segmentado.
        <span style={{ display: 'inline-flex', gap: 0, padding: 2, borderRadius: 999, background: c.hover }}>
          {PAGE_ALIGNMENTS.map((a) => {
            const Icon = ALIGN_ICON[a.key];
            return (
              <button
                key={a.key}
                type="button"
                title={L.align[a.key]}
                onClick={() => alignToPage(api, activePageId, a.key)}
                style={{
                  all: 'unset',
                  cursor: 'pointer',
                  display: 'inline-grid',
                  placeItems: 'center',
                  lineHeight: 1,
                  width: 28,
                  height: 26,
                  borderRadius: 999,
                  color: c.fg,
                }}
                className="canvas2-layer-btn"
              >
                <Icon />
              </button>
            );
          })}
        </span>
        )}
      </div>
      )}

      <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: embedded ? 0 : 4, display: 'flex', flexDirection: 'column', gap: 2 }}>
        {rows.length === 0 && (
          <div style={{ padding: '28px 12px', fontSize: 12, color: c.sub, textAlign: 'center', borderRadius: 14, background: c.hover }}>
            {L.layers.empty}
          </div>
        )}

        {items.map((item) => {
          if (item.kind === 'group') {
            const { id, members } = item;
            const open = openGroups.has(id);
            const isSel = members.every((m) => selected[m.id]);
            const hidden = members.every((m) => m.opacity === 0);
            const locked = members.every((m) => m.locked);
            return (
              <div
                key={`group:${id}`}
                onClick={() => selectGroup(id, members)}
                className="canvas2-layer-row"
                data-selected={isSel ? '' : undefined}
                data-group=""
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '5px 6px 5px 2px',
                  borderRadius: 12,
                  cursor: 'pointer',
                  background: isSel ? c.hover : 'transparent',
                  color: c.fg,
                  opacity: hidden ? 0.45 : 1,
                }}
              >
                <button
                  type="button"
                  aria-label={open ? L.layers.collapseGroup : L.layers.expandGroup}
                  title={open ? L.layers.collapseGroup : L.layers.expandGroup}
                  aria-expanded={open}
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleOpen(id);
                  }}
                  className="canvas2-layer-btn"
                  style={{ all: 'unset', cursor: 'pointer', display: 'inline-grid', placeItems: 'center', width: 18, height: 26, borderRadius: 6, color: c.sub }}
                >
                  {open ? <ChevronDownIcon /> : <ChevronRightIcon />}
                </button>
                <span className="canvas2-layer-thumb" style={{ width: 32, height: 32, flexShrink: 0, display: 'inline-grid', placeItems: 'center', borderRadius: 6, background: c.hover, color: c.sub }}>
                  <GroupIcon />
                </span>
                <span
                  style={{
                    flex: 1,
                    minWidth: 0,
                    fontSize: 13,
                    fontWeight: isSel ? 600 : 500,
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                  }}
                >
                  {groupName(members, L.layers)}
                </span>
                <span className="canvas2-layer-count" style={{ flexShrink: 0, fontSize: 12, color: c.sub, paddingRight: 4 }}>
                  {L.layers.groupCount(members.length)}
                </span>
                {!viewMode && (
                  <span className="canvas2-layer-actions" style={{ display: 'inline-flex', flexShrink: 0 }}>
                    {iconBtn(hidden ? L.layers.show : L.layers.hide, () => toggleGroupVisibility(members), hidden ? <EyeOffIcon /> : <EyeIcon />)}
                    {iconBtn(locked ? L.layers.unlock : L.layers.lock, () => toggleGroupLock(members), locked ? <LockIcon /> : <UnlockIcon />)}
                    {iconBtn(L.layers.delete, () => removeGroup(members), <TrashIcon />, true)}
                  </span>
                )}
              </div>
            );
          }
          const { el, depth } = item;
          const isSel = !!selected[el.id];
          const hidden = el.opacity === 0;
          return (
            <div
              key={el.id}
              draggable={!viewMode}
              onDragStart={() => {
                if (!viewMode) dragId.current = el.id;
              }}
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => {
                if (!viewMode) handleDrop(el.id);
              }}
              onClick={() => selectOnCanvas(el.id)}
              className="canvas2-layer-row"
              data-selected={isSel ? '' : undefined}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                // Dentro de un grupo desplegado, sangrada bajo él.
                padding: depth ? '5px 6px 5px 30px' : '5px 6px',
                borderRadius: 12,
                cursor: 'pointer',
                // Seleccionada = relleno cálido y peso, no una losa de tinta:
                // la lista se lee de un vistazo sin que una fila grite.
                background: isSel ? c.hover : 'transparent',
                color: c.fg,
                opacity: hidden ? 0.45 : 1,
              }}
            >
              <span className="canvas2-layer-thumb" style={{ width: 32, height: 32, flexShrink: 0, display: 'inline-grid', placeItems: 'center', borderRadius: 0, overflow: 'hidden', background: c.hover, color: c.sub }}>
                {/* La miniatura de la propia imagen en vez del icono genérico:
                    en una escena con decenas de capas es lo único que permite
                    saber CUÁL es cuál sin ir pinchando una por una. */}
                {thumb(el) ? (
                  <img
                    src={thumb(el)}
                    alt=""
                    draggable={false}
                    style={{ width: 32, height: 32, objectFit: 'cover', display: 'block' }}
                  />
                ) : (
                  typeIcon(el.type)
                )}
              </span>
              <span
                style={{
                  flex: 1,
                  minWidth: 0,
                  fontSize: 13,
                  fontWeight: isSel ? 600 : 400,
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
              >
                {displayName(el, L.layers)}
              </span>

              {!viewMode && (
                // Las acciones salen al pasar por la fila (o si está elegida):
                // cinco iconos en cada fila, siempre, eran el ruido del panel.
                <span className="canvas2-layer-actions" style={{ display: 'inline-flex', flexShrink: 0 }}>
                  {el.type === 'image' &&
                    iconBtn(L.layers.useAsBackground, () => setAsBackground(api, el.id, activePageId), <CoverIcon />)}
                  {el.type === 'image' &&
                    iconBtn(L.layers.extendToPage, () => extendToPage(api, el.id, activePageId), <StretchIcon />)}

                  {iconBtn(
                    hidden ? L.layers.show : L.layers.hide,
                    () => toggleVisibility(el),
                    hidden ? <EyeOffIcon /> : <EyeIcon />,
                  )}
                  {iconBtn(
                    el.locked ? L.layers.unlock : L.layers.lock,
                    () => patch(el.id, { locked: !el.locked } as Partial<SceneElement>),
                    el.locked ? <LockIcon /> : <UnlockIcon />,
                  )}
                  {iconBtn(L.layers.delete, () => remove(el.id), <TrashIcon />, true)}
                </span>
              )}
            </div>
          );
        })}
      </div>

      {/* Root / page row — double-click to rename inline */}
      <div
        onDoubleClick={() => {
          if (viewMode || !frame || frame.type !== 'frame') return;
          setRenamingPage(frame.name ?? '');
        }}
        title={viewMode ? undefined : L.layers.renameHint}
        className="canvas2-layer-page"
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 10,
          marginTop: 10,
          padding: '8px 12px',
          borderRadius: 999,
          background: c.hover,
          fontSize: 12,
          color: c.sub,
          cursor: 'default',
        }}
      >
        <span style={{ width: 16, display: 'inline-flex', justifyContent: 'center' }}>
          <FrameIcon />
        </span>
        {renamingPage !== null ? (
          <input
            autoFocus
            value={renamingPage}
            onChange={(e) => setRenamingPage(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !isComposing(e)) {
                if (renamingPage.trim()) renamePage(api, activePageId, renamingPage.trim());
                setRenamingPage(null);
              }
              if (e.key === 'Escape') setRenamingPage(null);
            }}
            onBlur={() => {
              if (renamingPage.trim()) renamePage(api, activePageId, renamingPage.trim());
              setRenamingPage(null);
            }}
            style={{
              flex: 1,
              minWidth: 0,
              padding: '2px 8px',
              borderRadius: 999,
              border: 'none',
              background: c.bg,
              color: c.fg,
              fontSize: 12,
              fontFamily: PANEL_FONT,
            }}
          />
        ) : (
          <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {frame && frame.type === 'frame' ? displayPageName(frame.name, L.pages) : L.pages.untitled}
          </span>
        )}
      </div>
    </div>
  );
}
