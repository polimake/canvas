'use client';

import { useEffect, useState, type CSSProperties } from 'react';
import type { ExcalidrawImperativeAPI } from '../../core/excal';
import { PAGE_SIZE_PRESETS, resizePage, type PageInfo, type PageSize } from '../../core/pages';
import { PANEL_FONT, palette } from './theme';
import type { Canvas2Labels } from './labels';

/** Ancho y alto de página admitidos, en píxeles. */
export const PAGE_SIZE_MIN = 100;
export const PAGE_SIZE_MAX = 8000;

/**
 * Tamaño y proporción de UNA página: los formatos de serie (4:5, 1:1, 9:16…),
 * las medidas a mano y si el contenido se escala con ella.
 *
 * Lo usan el panel «Diseño» y el botón de tamaño de la cabecera de la página
 * (PageActions), para que los dos ofrezcan exactamente lo mismo.
 */
export function PageSizePicker({
  api,
  page,
  theme = 'light',
  labels: L,
  onResized,
}: {
  api: ExcalidrawImperativeAPI;
  page: PageInfo;
  theme?: 'light' | 'dark';
  labels: Canvas2Labels;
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
    resizePage(api, page.id, size, { scaleContent });
    onResized?.(size);
  };

  const customSize = (() => {
    const w = Number.parseInt(customW, 10);
    const h = Number.parseInt(customH, 10);
    const ok =
      Number.isInteger(w) && Number.isInteger(h) &&
      w >= PAGE_SIZE_MIN && w <= PAGE_SIZE_MAX && h >= PAGE_SIZE_MIN && h <= PAGE_SIZE_MAX;
    return ok ? { width: w, height: h } : null;
  })();

  const inputStyle: CSSProperties = {
    width: '100%',
    minWidth: 0,
    padding: '6px 10px',
    borderRadius: 999,
    border: 'none',
    background: c.hover,
    color: c.fg,
    fontSize: 12,
    fontFamily: PANEL_FONT,
  };
  const onFieldKey = (e: { key: string }) => {
    if (e.key === 'Enter' && customSize) apply(customSize);
  };

  return (
    <div data-testid="canvas2-page-size" style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
        {PAGE_SIZE_PRESETS.map((preset) => {
          const puesto = page.width === preset.width && page.height === preset.height;
          return (
            <button
              key={preset.key}
              type="button"
              onClick={() => apply(preset)}
              title={`${preset.width}×${preset.height}`}
              aria-pressed={puesto}
              style={{
                all: 'unset',
                cursor: 'pointer',
                // Píldoras rellenas, sin borde; la puesta, en tinta.
                padding: '5px 10px',
                borderRadius: 999,
                fontSize: 11,
                fontWeight: 600,
                color: puesto ? c.activeFg : c.sub,
                background: puesto ? c.active : c.hover,
              }}
            >
              {L.sizes[preset.key] ?? preset.label}
            </button>
          );
        })}
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
        <input
          value={customW}
          onChange={(e) => setCustomW(e.target.value)}
          onKeyDown={onFieldKey}
          inputMode="numeric"
          aria-label={L.menu.width}
          placeholder={L.menu.width}
          style={inputStyle}
        />
        <span style={{ color: c.sub, fontSize: 12 }}>×</span>
        <input
          value={customH}
          onChange={(e) => setCustomH(e.target.value)}
          onKeyDown={onFieldKey}
          inputMode="numeric"
          aria-label={L.menu.height}
          placeholder={L.menu.height}
          style={inputStyle}
        />
        <button
          type="button"
          onClick={() => customSize && apply(customSize)}
          disabled={!customSize}
          style={{
            all: 'unset',
            flexShrink: 0,
            cursor: customSize ? 'pointer' : 'default',
            padding: '6px 12px',
            borderRadius: 999,
            fontSize: 11,
            fontWeight: 600,
            color: customSize ? c.activeFg : c.sub,
            background: customSize ? c.active : c.hover,
            opacity: customSize ? 1 : 0.6,
          }}
        >
          {L.menu.apply}
        </button>
      </div>

      <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, color: c.sub, cursor: 'pointer' }}>
        <input
          type="checkbox"
          checked={scaleContent}
          onChange={(e) => setScaleContent(e.target.checked)}
          style={{ accentColor: c.fg }}
        />
        {L.menu.scaleContent}
      </label>
    </div>
  );
}
