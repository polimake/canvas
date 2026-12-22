import type { ReactNode } from 'react';
import type { CanvasWorkspace } from './types';

/** Dónde quedan las herramientas y los paneles en cada espacio, en miniatura (menú ☰). */
const DRAWINGS: Record<CanvasWorkspace, ReactNode> = {
  excalidraw: <>
    <rect x="4.5" y="5" width="3.6" height="18" rx="1.8" />
    <rect x="32" y="5" width="3.6" height="9" rx="1.8" opacity=".45" />
    <rect x="15.5" y="7.5" width="10" height="13" rx="1" data-page="" />
  </>,
  design: <>
    <rect x="4.5" y="5" width="10" height="18" rx="2" />
    <rect x="20" y="4.6" width="13" height="2.6" rx="1.3" opacity=".45" />
    <rect x="21.5" y="10" width="10" height="13" rx="1" data-page="" />
  </>,
  advanced: <>
    <rect x="25.5" y="5" width="10" height="8.4" rx="2" />
    <rect x="25.5" y="14.6" width="10" height="8.4" rx="2" />
    <rect x="4.5" y="5" width="3" height="12" rx="1.2" opacity=".45" />
    <rect x="11.5" y="7.5" width="10" height="13" rx="1" data-page="" />
  </>,
  slides: <>
    <rect x="4.5" y="4.6" width="31" height="2.8" rx="1.4" opacity=".45" />
    <rect x="4.5" y="10" width="7" height="5.4" rx="1.2" />
    <rect x="4.5" y="17" width="7" height="5.4" rx="1.2" opacity=".45" />
    <rect x="16" y="10" width="17" height="12.4" rx="1" data-page="" />
  </>,
};

export function WorkspaceThumb({ workspace }: { workspace: CanvasWorkspace }) {
  return (
    <svg className="canvas2-menu-thumb" viewBox="0 0 40 28" width="40" height="28" fill="currentColor" aria-hidden="true">
      <rect x="1" y="1" width="38" height="26" rx="5" data-page="" />
      {DRAWINGS[workspace]}
    </svg>
  );
}
