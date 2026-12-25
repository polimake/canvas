'use client';

import { useEffect, useState, type CSSProperties } from 'react';
import type { ExcalidrawImperativeAPI } from '../../core/excal';
import { listPages, PAGE_SIZE_PRESETS, resizePages, type PageInfo, type PageSize } from '../../core/pages';
import { PANEL_FONT, palette } from './theme';
import type { Canvas2Labels } from './labels';

/** Ancho y alto de página admitidos, en píxeles. */
export const PAGE_SIZE_MIN = 100;
export const PAGE_SIZE_MAX = 8000;

/** Lado mayor (px) del dibujo que enseña la forma de cada formato. */
const GLYPH = 18;

/**
 * Tamaño y proporción de UNA página: los formatos de serie (4:5, 1:1, 9:16…),
 * las medidas a mano y si el contenido se escala con ella.
 *
 * En lista, uno por línea, con su forma dibujada y sus medidas (Oliver, 22/12):
 * en píldoras de anchos distintos había que leerlas todas para encontrar una.
 *
 * Lo usan el panel «Diseño» y el botón de tamaño de la cabecera de la página
 * (PageActions), para que los dos ofrezcan exactamente lo mismo.
 */
export function PageSizePicker({
  api,
  page,
  theme = 'light',
  labels: L,
  compact = false,
  allPages = false,
  onResized,
}: {
  api: ExcalidrawImperativeAPI;
  page: PageInfo;
  theme?: 'light' | 'dark';
  labels: Canvas2Labels;
  /** En el dock de Experta: los formatos en un desplegable, sin explicación. */
  compact?: boolean;
  /** Una presentación tiene un solo tamaño: el cambio es de todas. */
  allPages?: boolean;
  /** Tras cambiar el tamaño (para llevar la vista a la página, cerrar…). */
  onResized?: (size: PageSize) => void;
}) {
  const c = palette[theme];
  const [scaleContent, setScaleContent] = useState(true);
  const [customW, setCustomW] = useState('');
  const [customH, setCustomH] = useState('');

  // Los campos arrancan con las medidas de la página, para que ajustar 20px no
  // obligue a teclear las dos cifras.
  useEffect(() => {
    setCustomW(String(page.width));
    setCustomH(String(page.height));
  }, [page.id, page.width, page.height]);

  const apply = (size: PageSize) => {
    resizePages(api, allPages ? listPages(api).map((p) => p.id) : [page.id], size, { scaleContent });
    onResized?.(size);
  };

  const customSize = (() => {
    const w = Number.parseInt(customW, 10);
    const h = Number.parseInt(customH, 10);
    const ok =
      Number.isInteger(w) && Number.isInteger(h) &&
      w >= PAGE_SIZE_MIN && w <= PAGE_SIZE_MAX && h >= PAGE_SIZE_MIN && h <= PAGE_SIZE_MAX;
    // Las que ya tiene no son un cambio: «Aplicar» se enciende al tocarlas.
    return ok && (w !== page.width || h !== page.height) ? { width: w, height: h } : null;
  })();

  const onFieldKey = (e: { key: string }) => {
    if (e.key === 'Enter' && customSize) apply(customSize);
  };
  const field = (label: string, value: string, onChange: (value: string) => void) => (
    <label className="canvas2-size-field">
      <span aria-hidden="true">{label}</span>
      <input value={value} onChange={(e) => onChange(e.target.value)} onKeyDown={onFieldKey}
        inputMode="numeric" aria-label={label} />
    </label>
  );

  return (
    <div data-testid="canvas2-page-size" className="canvas2-size" data-compact={compact ? '' : undefined}
      style={{ '--size-fg': c.fg, '--size-sub': c.sub, '--size-hover': c.hover, '--size-ink': c.active,
        '--size-ink-fg': c.activeFg, '--size-bg': c.bg, fontFamily: PANEL_FONT } as CSSProperties}>
      {compact ? (
        <select className="canvas2-size-select" aria-label={L.menu.size}
          value={PAGE_SIZE_PRESETS.find((p) => p.width === page.width && p.height === page.height)?.key ?? ''}
          onChange={(e) => {
            const preset = PAGE_SIZE_PRESETS.find((p) => p.key === e.target.value);
            if (preset) apply(preset);
          }}>
          <option value="" disabled>{L.menu.customSize}</option>
          {PAGE_SIZE_PRESETS.map((preset) => <option key={preset.key} value={preset.key}>{L.sizes[preset.key] ?? preset.label}</option>)}
        </select>
      ) : <><div className="canvas2-size-list">
        {PAGE_SIZE_PRESETS.map((preset) => {
          const scale = GLYPH / Math.max(preset.width, preset.height);
          return (
            <button key={preset.key} type="button" className="canvas2-size-row" onClick={() => apply(preset)}
              aria-pressed={page.width === preset.width && page.height === preset.height}>
              <span className="canvas2-size-glyph" aria-hidden="true">
                <i style={{ width: Math.round(preset.width * scale), height: Math.round(preset.height * scale) }} />
              </span>
              <span className="canvas2-size-name">{L.sizes[preset.key] ?? preset.label}</span>
              <span className="canvas2-size-dims">{preset.width} × {preset.height}</span>
            </button>
          );
        })}
      </div>

      <div className="canvas2-size-heading">{L.menu.customSize}</div></>}
      <div className="canvas2-size-custom">
        {field(L.menu.width, customW, setCustomW)}
        <span aria-hidden="true">×</span>
        {field(L.menu.height, customH, setCustomH)}
        <button type="button" className="canvas2-size-apply" disabled={!customSize}
          onClick={() => customSize && apply(customSize)}>
          {L.menu.apply}
        </button>
      </div>

      <label className="canvas2-size-switch">
        <span>
          <b>{L.menu.scaleContent}</b>
          {!compact && <small>{L.menu.scaleContentHint}</small>}
        </span>
        <input type="checkbox" checked={scaleContent} onChange={(e) => setScaleContent(e.target.checked)} />
        <i aria-hidden="true" />
      </label>
    </div>
  );
}
