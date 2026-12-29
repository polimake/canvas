'use client';

import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import type { ExcalidrawImperativeAPI } from '../../core/excal';
import { BrandGallery } from './BrandGallery';
import { listPages, goToPage, type PageInfo } from '../../core/pages';
import { getPageBackground, setPageBackgroundColor } from '../../core/background';
import { resolveBrandKit, type BrandKitInput } from '../../core/brand';
import { PANEL_FONT, palette } from '../shared/theme';
import { mergeLabels, type PartialLabels } from '../shared/labels';
import { PageSizePicker } from '../shared/PageSizePicker';

/**
 * Pestaña «Diseño» del dock: la marca del cliente y los ajustes de la PÁGINA
 * activa (tamaño y fondo).
 *
 * Tamaño y fondo vivían en el menú hamburguesa, junto a exportar y a los ajustes
 * de Excalidraw. Ahí eran ajustes de documento escondidos detrás de un icono sin
 * nombre: para cambiar de 4:5 a story había que acordarse de que estaban dentro.
 * Aquí están donde ya se mira para tocar la marca, y con el mismo alcance que el
 * resto del dock — la página activa.
 */

/** Cierran la fila de fondos a un clic, detrás de los colores del cliente: son
 *  los dos que valen para cualquier marca. El selector cubre el resto. */
const BG_NEUTROS = ['#ffffff', '#1e1e1e'];

export interface DesignPanelProps {
  api: ExcalidrawImperativeAPI;
  activePageId: string | null;
  theme?: 'light' | 'dark';
  viewMode?: boolean;
  /** Con la galería de marca encima. `false` donde la marca ya tiene su panel. */
  brand?: boolean;
  /** Tamaño en desplegable y medidas en una fila, para el dock de Experta. */
  compact?: boolean;
  /** El tamaño es de todas las páginas (Presentación). */
  allPages?: boolean;
  /** `projects.brandKit` crudo; lo traduce `BrandGallery`. */
  brandKit?: BrandKitInput | null;
  /** Textos, inyectados por el host (ver labels.ts). */
  labels?: PartialLabels;
}

export function DesignPanel({
  api,
  activePageId,
  theme = 'light',
  viewMode = false,
  brandKit,
  brand = true,
  compact = false,
  allPages = false,
  labels: labelsProp,
}: DesignPanelProps) {
  const L = mergeLabels(labelsProp);
  const c = palette[theme];
  const [pages, setPages] = useState<PageInfo[]>(() => listPages(api));

  const activePage = pages.find((p) => p.id === activePageId) ?? null;

  // «Otro color…» se ve mientras se elige, sin apuntarlo; al cerrarse el selector
  // se vuelve al de antes y se pone el elegido, en un solo paso de deshacer. Lo
  // avisa con `change`, que React se calla porque el valor ya es ese.
  const colorInput = useRef<HTMLInputElement>(null);
  const colorBefore = useRef<string | null>(null);
  useEffect(() => {
    const input = colorInput.current;
    if (!input || !activePageId) return;
    const commit = () => {
      if (!colorBefore.current) return;
      setPageBackgroundColor(api, activePageId, colorBefore.current, { capture: 'never' });
      colorBefore.current = null;
      setPageBackgroundColor(api, activePageId, input.value);
    };
    input.addEventListener('change', commit);
    return () => input.removeEventListener('change', commit);
  });

  // Los fondos del cliente delante: la paleta de la marca es la que se acaba
  // usando, no una tira de pasteles genéricos. `resolveBrandKit` ya devuelve hex
  // en minúsculas y sin repetir, así que el `includes` basta para que un kit que
  // traiga el blanco no lo pinte dos veces.
  const bgSwatches = useMemo(() => {
    const out: string[] = [];
    for (const color of [...resolveBrandKit(brandKit).palette, ...BG_NEUTROS]) {
      if (!out.includes(color)) out.push(color);
    }
    return out;
  }, [brandKit]);

  // La escena cambia por debajo (deshacer, otra pestaña, redimensionar desde el
  // lienzo), así que suscribirse sale más barato que recalcular en cada render.
  useEffect(() => {
    const refresh = () => setPages(listPages(api));
    refresh();
    return api.onChange(refresh);
  }, [api]);

  const rotulo: CSSProperties = {
    fontSize: 10,
    fontWeight: 700,
    letterSpacing: '0.06em',
    textTransform: 'uppercase',
    color: c.sub,
  };

  return (
    <div
      data-testid="canvas2-design-panel"
      style={{
        width: '100%',
        overflowY: 'auto',
        padding: brand ? '8px 10px 12px' : 0,
        display: 'flex',
        flexDirection: 'column',
        gap: 12,
        font: `12px ${PANEL_FONT}`,
        color: c.fg,
      }}
    >
      {/* Marca. Se dibuja sola si el proyecto no trae ni colores ni logos. */}
      {brand && <BrandGallery
        api={api}
        brandKit={brandKit}
        theme={theme}
        activePageId={activePageId}
        viewMode={viewMode}
        embedded
        labels={labelsProp}
      />}

      {!viewMode && activePage && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
          {!compact && <div style={rotulo}>{brand ? L.dock.page : L.menu.size}</div>}

          <PageSizePicker
            api={api}
            page={activePage}
            theme={theme}
            labels={L}
            compact={compact}
            allPages={allPages}
            onResized={() => goToPage(api, activePage.id)}
          />

          <div style={{ ...rotulo, marginTop: 3 }}>{L.menu.background}</div>
          <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 5 }}>
            {bgSwatches.map((color) => (
              <button
                key={color}
                type="button"
                title={color}
                aria-label={`${L.menu.background} ${color}`}
                onClick={() => setPageBackgroundColor(api, activePage.id, color)}
                style={{
                  all: 'unset',
                  cursor: 'pointer',
                  width: 20,
                  height: 20,
                  borderRadius: 999,
                  background: color,
                  // Con el contraste alto de Windows, el color sigue siendo el que es.
                  forcedColorAdjust: 'none',
                  // Filo interior en vez de borde: el blanco sigue viéndose.
                  boxShadow: 'inset 0 0 0 1px rgba(0,0,0,0.1)',
                }}
              />
            ))}
            <input
              ref={colorInput}
              type="color"
              aria-label={L.menu.backgroundOther}
              title={L.menu.backgroundOther}
              value={getPageBackground(api, activePage.id) || '#ffffff'}
              onChange={(e) => {
                colorBefore.current ??= getPageBackground(api, activePage.id) || '#ffffff';
                setPageBackgroundColor(api, activePage.id, e.target.value, { capture: 'never' });
              }}
              style={{
                width: 24,
                height: 20,
                border: 'none',
                background: 'none',
                cursor: 'pointer',
                padding: 0,
              }}
            />
            <button
              type="button"
              onClick={() => setPageBackgroundColor(api, activePage.id, null)}
              style={{
                all: 'unset',
                cursor: 'pointer',
                marginLeft: 'auto',
                padding: '5px 10px',
                borderRadius: 999,
                fontSize: 11,
                fontWeight: 600,
                color: c.sub,
                background: c.hover,
              }}
            >
              {L.menu.backgroundRemove}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
