'use client';

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import type { ExcalidrawImperativeAPI } from '../../core/excal';
import {
  listPages,
  movePage,
  duplicatePage,
  deletePage,
  setPageLocked,
  goToPage,
  renamePage,
  type PageInfo,
} from '../../core/pages';
import { MOBILE_TOOLBAR_HEIGHT } from '../../core/mobile';
import { displayPageName, isDefaultPageName } from '../../core/pageNames';
import { ISLAND_SHADOW, PANEL_FONT, POPOVER_SHADOW, palette } from '../shared/theme';
import { PageSizePicker } from '../shared/PageSizePicker';
import { mergeLabels, type PartialLabels } from '../shared/labels';
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  DuplicateIcon,
  LockIcon,
  ResizeIcon,
  TrashIcon,
  UnlockIcon,
} from '../shared/icons';

/**
 * El rótulo de cada página y las acciones de la activa, flotando sobre el
 * lienzo encima de su marco.
 *
 * El rótulo lo pintaba Excalidraw dentro del lienzo, en Helvetica gris y con
 * estos botones montados encima. Ahora es nuestro (Canvas2 le apaga el suyo con
 * `frameRendering.name`): el número de la página en una ficha, el nombre con la
 * letra del Studio, y doble clic para renombrar —el mismo gesto que tenía el de
 * Excalidraw—. Un clic la hace activa.
 *
 * Las acciones estaban en la tira de abajo, que es el sitio equivocado por dos
 * motivos: te obliga a mirar al otro extremo de la pantalla para operar sobre
 * lo que tienes delante, y el nombre de la página —lo que identifica sobre qué
 * estás actuando— está aquí arriba, no allí.
 */

/** Alto reservado sobre el marco para que el rótulo no tape su contenido. */
const OFFSET_Y = 30;
/** Lo que ocupan las acciones a la derecha del rótulo de la página activa. */
const ACTIONS_W = 172;
/** En el teléfono: ancho de cada botón con su hueco, y lo que se guarda para el nombre. */
const ACTION_W = 28;
const PHONE_NAME_W = 92;
/** Lo que crece la papelera al pedir confirmación. */
const CONFIRM_W = 52;
/** Lo que añade el botón de tamaño cuando dice las medidas en vez de un icono. */
const SIZE_TEXT_W = 84;
/** Con menos sitio que esto para el nombre, las acciones suben a su propia fila. */
const NAME_W = 64;
/** Con la página más estrecha que esto (px en pantalla), el tamaño va en icono. */
const ROOM_FOR_SIZE_TEXT = 340;
/** Ancho del desplegable de tamaño y aire hasta el borde del lienzo. */
const POPOVER_W = 296;
const POPOVER_GAP = 12;

export interface PageActionsProps {
  api: ExcalidrawImperativeAPI;
  activePageId?: string | null;
  theme?: 'light' | 'dark';
  onActiveChange?: (id: string) => void;
  /**
   * Excalidraw está en su modo móvil (ver `narrow.ts`): su barra va arriba, y lo
   * que quede debajo de ella no se pinta. «Eliminar página» caía sobre «Texto».
   */
  narrow?: boolean;
  /** Con `narrow`, hasta dónde llega lo que flota arriba. Sin decirlo, su barra. */
  coveredTop?: number;
  /** Textos, inyectados por el host (ver labels.ts). */
  labels?: PartialLabels;
}

interface Placed {
  left: number;
  top: number;
  width: number;
  page: PageInfo;
}

/** «1. Portada» → «Portada»: el número ya va en la ficha. */
function withoutNumber(name: string): string {
  return name.replace(/^\s*\d+\s*[.)·:-]\s*/, '').trim() || name;
}

export function PageActions({
  api,
  activePageId,
  theme = 'light',
  onActiveChange,
  narrow = false,
  coveredTop = MOBILE_TOOLBAR_HEIGHT,
  labels: labelsProp,
}: PageActionsProps) {
  const L = mergeLabels(labelsProp);
  // El rótulo y las acciones van sobre la mesa, que sigue el tema del editor
  // (`mesaDelTema`) aunque la escena se monte siempre en claro.
  const c = palette[theme];
  const [placed, setPlaced] = useState<Placed[]>([]);
  const [armedDelete, setArmedDelete] = useState(false);
  // El desplegable de tamaño y proporción, junto a duplicar.
  const [sizeOpen, setSizeOpen] = useState(false);
  const sizeRef = useRef<HTMLDivElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const [popoverAt, setPopoverAt] = useState<{ left: number; top: number } | null>(null);
  const [renaming, setRenaming] = useState<{ id: string; value: string; original: string } | null>(null);
  // Esc cancela: al quitar el campo, el navegador manda un blur que, sin esto,
  // guardaba el nombre a medio escribir.
  const renameDone = useRef(false);
  const confirmRef = useRef<HTMLButtonElement>(null);
  // Lo último pintado: si nada cambia (el caso de cada movimiento del ratón al
  // dibujar), no se repintan las etiquetas de todas las páginas.
  const placedKey = useRef('');

  // La posición depende del scroll y del zoom, que cambian en CADA tick de
  // onChange (incluido el simple paneo). Recalcular es aritmética pura sobre
  // cuatro números por página, así que sale más barato que filtrar los ticks.
  useEffect(() => {
    const recompute = () => {
      const pages = listPages(api, L.pages);
      const { scrollX, scrollY, zoom } = api.getAppState();
      const z = zoom?.value ?? 1;
      const next = pages.map((page) => ({
        left: (page.x + scrollX) * z,
        top: (page.y + scrollY) * z - OFFSET_Y,
        width: page.width * z,
        page,
      }));
      const key = next.map((p) => `${p.page.id}:${p.page.name}:${p.page.locked ? 1 : 0}:${Math.round(p.left)}:${Math.round(p.top)}:${Math.round(p.width)}`).join('|');
      if (key === placedKey.current) return;
      placedKey.current = key;
      setPlaced(next);
    };
    recompute();
    return api.onChange(recompute);
    // `L.pages` cambia de identidad en cada render; los nombres de serie no.
  }, [api]);

  useEffect(() => {
    if (!armedDelete) return;
    // Una vez al armar (no en cada render: la barra se repinta con cada paneo).
    confirmRef.current?.focus();
    const t = setTimeout(() => setArmedDelete(false), 2500);
    return () => clearTimeout(t);
  }, [armedDelete]);

  // Cambiar de página desarma el borrado: si no, el "¿Eliminar?" armado en una
  // se dispararía sobre otra. Y cierra el tamaño, que es de la página activa.
  useEffect(() => {
    setArmedDelete(false);
    setSizeOpen(false);
  }, [activePageId]);

  // El tamaño se cierra con Esc o al pulsar fuera (en el lienzo, otro panel…).
  useEffect(() => {
    if (!sizeOpen) return;
    const onDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (!sizeRef.current?.contains(target) && !popoverRef.current?.contains(target)) setSizeOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSizeOpen(false);
    };
    window.addEventListener('pointerdown', onDown, true);
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('keydown', onKey, true);
    };
  }, [sizeOpen]);

  // Un nombre a medio escribir no sobrevive a que su rótulo se esconda: volvería a
  // salir solo, con el teclado abierto.
  const hidden = (p: Placed) => narrow && p.top < coveredTop;
  const renamingHidden = Boolean(renaming && placed.some((p) => p.page.id === renaming.id && hidden(p)));
  useEffect(() => {
    if (!renamingHidden) return;
    renameDone.current = true;
    setRenaming(null);
  }, [renamingHidden]);

  // Debajo de lo que flota arriba en el móvil no se pinta nada (ver `narrow`).
  const visible = placed.filter((p) => !hidden(p));
  const active = visible.find((p) => p.page.id === activePageId) ?? null;

  // El desplegable cuelga del borde derecho de la página, sin salirse nunca del
  // lienzo: con la página abajo o a un lado se quedaba cortado.
  const right = active ? active.left + active.width : 0;
  const under = active ? active.top + OFFSET_Y + 4 : 0;
  useLayoutEffect(() => {
    const box = popoverRef.current;
    const area = box?.offsetParent;
    if (!sizeOpen || narrow || !box) return;
    const maxLeft = area ? area.clientWidth - POPOVER_W - POPOVER_GAP : Infinity;
    const maxTop = area ? area.clientHeight - box.offsetHeight - POPOVER_GAP : Infinity;
    const next = {
      left: Math.max(POPOVER_GAP, Math.min(right - POPOVER_W, maxLeft)),
      top: Math.max(POPOVER_GAP, Math.min(under, maxTop)),
    };
    setPopoverAt((prev) => (prev && prev.left === next.left && prev.top === next.top ? prev : next));
  }, [sizeOpen, narrow, right, under]);

  if (placed.length === 0) return null;
  const pageCount = placed.length;
  const sizeText = Boolean(active && active.width >= ROOM_FOR_SIZE_TEXT);
  // En una página estrecha (Ver todas) pisaban su nombre, y hasta el de la de al lado.
  // En el teléfono no hay alto para otra fila: ahí cede el nombre (`nameEnd`).
  const raised = Boolean(active && !narrow && active.width < ACTIONS_W + NAME_W);

  // En el teléfono la hoja puede ser más estrecha que sus botones, y del nombre
  // quedaba «Pá…» o iba por debajo de ellos. Si no caben los dos, el nombre se pega
  // a la izquierda de los botones, asomando de la hoja: aquí, dónde acaba.
  let nameEnd: number | null = null;
  if (narrow && active) {
    const { index, locked } = active.page;
    const buttons = (index > 0 ? 1 : 0) + (index < pageCount - 1 ? 1 : 0) + (locked ? 3 : 4);
    const actions = buttons * ACTION_W + (armedDelete ? CONFIRM_W : 0);
    if (active.width < actions + PHONE_NAME_W) nameEnd = active.left + active.width - actions - 4;
  }

  const select = (id: string) => {
    onActiveChange?.(id);
    goToPage(api, id);
  };

  const commitRename = () => {
    if (!renaming || renameDone.current) return;
    renameDone.current = true;
    const name = renaming.value.trim();
    // Sin cambios no hay nada que deshacer ni que guardar.
    if (name && name !== renaming.original) renamePage(api, renaming.id, name);
    setRenaming(null);
  };
  const cancelRename = () => {
    renameDone.current = true;
    setRenaming(null);
  };

  const iconButton = (label: string, onClick: (() => void) | null, icon: ReactNode, danger = false) => (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={!onClick}
      onClick={onClick ?? undefined}
      className="canvas2-page-action"
      style={{
        all: 'unset',
        cursor: onClick ? 'pointer' : 'not-allowed',
        display: 'inline-grid',
        placeItems: 'center',
        width: 26,
        height: 26,
        borderRadius: 7,
        color: danger ? c.danger : c.sub,
        opacity: onClick ? 1 : 0.35,
      }}
    >
      {icon}
    </button>
  );

  return (
    <>
      {/* `zIndex` 3: encima del lienzo y debajo de las barras y menús de Excalidraw (4). */}
      <div data-testid="canvas2-page-labels" style={{ position: 'absolute', inset: 0, pointerEvents: 'none', zIndex: 3 }}>
        {visible.map(({ left, top, width, page }) => {
          const isActive = page.id === activePageId;
          const custom = !isDefaultPageName(page.name);
          const editing = renaming?.id === page.id;
          // Con poco zoom la hoja es estrecha: el rótulo no pasa de su ancho
          // (menos lo de las acciones, en la activa) y se corta con «…».
          let maxWidth = Math.max(28, width - (isActive && !raised ? ACTIONS_W + (sizeText ? SIZE_TEXT_W : 0) : 0));
          const beside = isActive && nameEnd !== null;
          if (beside) maxWidth = PHONE_NAME_W;
          else if (nameEnd !== null && left < nameEnd) {
            // La hoja de antes cede el sitio; si no le queda, su número está en la tira.
            maxWidth = Math.min(maxWidth, nameEnd - PHONE_NAME_W - 8 - left);
            if (maxWidth < 48) return null;
          }
          return (
            <div
              key={page.id}
              data-testid="canvas2-page-label"
              data-active={isActive ? '' : undefined}
              title={editing || page.locked ? undefined : L.layers.renameHint}
              onClick={() => { if (!isActive) onActiveChange?.(page.id); }}
              onDoubleClick={() => { if (!page.locked) { renameDone.current = false; setRenaming({ id: page.id, value: page.name, original: page.name }); } }}
              style={{
                position: 'absolute',
                ...(beside ? { right: `calc(100% - ${nameEnd}px)` } : { left }),
                top,
                maxWidth,
                height: 24,
                display: 'flex',
                alignItems: 'center',
                gap: 7,
                pointerEvents: 'auto',
                cursor: 'default',
                fontFamily: PANEL_FONT,
                color: isActive ? c.fg : c.sub,
                userSelect: 'none',
              }}
            >
              {/* «Página 3» ya dice su número: la ficha va solo con un nombre propio. */}
              {custom && <span
                style={{
                  flexShrink: 0,
                  minWidth: 18,
                  height: 18,
                  padding: '0 5px',
                  boxSizing: 'border-box',
                  display: 'inline-grid',
                  placeItems: 'center',
                  borderRadius: 5,
                  fontSize: 11,
                  fontWeight: 600,
                  fontVariantNumeric: 'tabular-nums',
                  // Sin ficha negra en la activa (pesaba demasiado sobre la
                  // mesa): la misma ficha clara, y el número en tinta.
                  background: c.border,
                  color: isActive ? c.fg : c.sub,
                }}
              >
                {page.index + 1}
              </span>}
              {editing ? (
                <input
                  autoFocus
                  aria-label={L.pages.rename}
                  value={renaming.value}
                  onChange={(e) => setRenaming({ id: page.id, value: e.target.value, original: renaming?.original ?? page.name })}
                  onKeyDown={(e) => {
                    e.stopPropagation();
                    if (e.key === 'Enter') commitRename();
                    if (e.key === 'Escape') cancelRename();
                  }}
                  onBlur={commitRename}
                  onFocus={(e) => e.currentTarget.select()}
                  style={{
                    font: 'inherit',
                    fontSize: 12.5,
                    color: c.fg,
                    height: 22,
                    width: Math.max(120, maxWidth - 30),
                    padding: '0 6px',
                    border: 0,
                    borderRadius: 6,
                    outline: `1.5px solid ${c.active}`,
                    background: c.bg,
                  }}
                />
              ) : (
                <span
                  style={{
                    minWidth: 0,
                    fontSize: 12.5,
                    fontWeight: isActive ? 500 : 400,
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                  }}
                >
                  {/* Un nombre de serie se lee en el idioma de ahora («Page 2»)
                      sin cambiar el guardado («Página 2»). */}
                  {custom ? withoutNumber(page.name) : displayPageName(page.name, L.pages)}
                </span>
              )}
              {page.locked && (
                // Adorno: en la activa lo dice el botón de desbloquear.
                <span aria-hidden="true" style={{ display: 'inline-flex', color: c.sub, flexShrink: 0 }}>
                  <LockIcon />
                </span>
              )}
            </div>
          );
        })}
      </div>

      {active && (
        <div
          ref={sizeRef}
          data-testid="canvas2-page-actions"
          style={{
            position: 'absolute',
            left: active.left + active.width,
            top: active.top - (raised ? 28 : 1),
            // Anclada por su borde derecho al del marco, para que crecer o
            // encoger no la despegue de la esquina.
            transform: 'translateX(-100%)',
            zIndex: 3,
            display: 'flex',
            alignItems: 'center',
            gap: 2,
            color: c.sub,
            fontFamily: PANEL_FONT,
          }}
        >
          {active.page.index > 0 &&
            iconButton(L.pages.moveLeft, () => movePage(api, active.page.id, -1), <ChevronLeftIcon />)}
          {active.page.index < pageCount - 1 &&
            iconButton(L.pages.moveRight, () => movePage(api, active.page.id, 1), <ChevronRightIcon />)}
          {/* Bloqueada no se redimensiona: el candado ya dice por qué. */}
          {sizeText ? (
            <button type="button" className="canvas2-page-size-button" aria-label={L.menu.size} title={L.menu.size}
              aria-expanded={sizeOpen} disabled={active.page.locked} onClick={() => setSizeOpen((open) => !open)}
              style={{ background: c.bg, color: c.fg, boxShadow: ISLAND_SHADOW[theme] }}>
              {Math.round(active.page.width)} × {Math.round(active.page.height)}
              <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2.2"
                strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>
            </button>
          ) : iconButton(L.menu.size, active.page.locked ? null : () => setSizeOpen((open) => !open), <ResizeIcon />)}
          {iconButton(L.pages.duplicate, () => {
            const id = duplicatePage(api, active.page.id, L.pages);
            if (id) select(id);
          }, <DuplicateIcon />)}
          {iconButton(
            active.page.locked ? L.pages.unlock : L.pages.lock,
            () => setPageLocked(api, active.page.id, !active.page.locked),
            active.page.locked ? <LockIcon /> : <UnlockIcon />,
          )}
          {/* Con una sola página el botón se queda a la vista, apagado y
              diciendo por qué: desaparecer sin explicación confunde tanto como
              un botón que no hace nada. Bloqueada sí se oculta: ahí el candado
              ya explica el estado. */}
          {pageCount <= 1 && !active.page.locked &&
            iconButton(L.pages.lastPage, null, <TrashIcon />)}
          {pageCount > 1 && !active.page.locked && (
            armedDelete ? (
              // La papelera desaparece al armar: sin llevar el foco a la
              // confirmación, un lector de pantalla se quedaba sin nada
              // enfocado y no anunciaba «¿Eliminar?» ni que era un botón.
              <button
                type="button"
                aria-label={L.pages.confirmDelete}
                title={L.pages.delete}
                ref={confirmRef}
                onClick={() => {
                  setArmedDelete(false);
                  deletePage(api, active.page.id);
                  const fallback = listPages(api).find((p) => p.id !== active.page.id);
                  if (fallback) select(fallback.id);
                }}
                style={{
                  all: 'unset',
                  cursor: 'pointer',
                  padding: '3px 8px',
                  borderRadius: 7,
                  fontSize: 11,
                  fontWeight: 700,
                  color: c.dangerFg,
                  background: c.danger,
                }}
              >
                {L.pages.confirmDelete}
              </button>
            ) : (
              iconButton(L.pages.delete, () => setArmedDelete(true), <TrashIcon />, true)
            )
          )}
        </div>
      )}

      {/* Fuera de la barra: su `transform` impediría colocarlo respecto al lienzo. */}
      {active && sizeOpen && !active.page.locked && (
        <div
          ref={popoverRef}
          role="dialog"
          aria-label={L.menu.size}
          data-testid="canvas2-page-size-popover"
          className="canvas2-size-popover"
          data-sheet={narrow ? '' : undefined}
          style={{
            // En móvil, una hoja abajo a todo el ancho: colgada de la página se
            // salía por la izquierda. La coloca canvas2.css.
            ...(narrow ? null : { width: POPOVER_W, left: popoverAt?.left ?? right - POPOVER_W, top: popoverAt?.top ?? under }),
            background: c.bg,
            boxShadow: POPOVER_SHADOW[theme],
            color: c.fg,
            fontFamily: PANEL_FONT,
          }}
        >
          <div className="canvas2-size-popover-title">{L.menu.size}</div>
          <PageSizePicker
            api={api}
            page={active.page}
            theme={theme}
            labels={L}
            onResized={() => goToPage(api, active.page.id)}
          />
        </div>
      )}
    </>
  );
}
