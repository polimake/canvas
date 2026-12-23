'use client';

import { useState, type CSSProperties, type ReactNode } from 'react';
import { ISLAND_SHADOW, palette, PANEL_FONT, POPOVER_SHADOW } from '../shared/theme';
import { mergeLabels, type PartialLabels } from '../shared/labels';
import { DesignWorkspace } from './design/DesignWorkspace';
import { AdvancedWorkspace } from './advanced/AdvancedWorkspace';
import { ExcalidrawWorkspace } from './ExcalidrawWorkspace';
import { MobilePanels } from './MobilePanels';
import type { Chrome } from './chrome';
import type { CanvasWorkspace, OpenPanelProps, WorkspaceAction, WorkspacePanel } from './types';
import './workspaces.css';

export interface WorkspaceLayoutProps extends OpenPanelProps {
  children: ReactNode;
  className?: string;
  workspace: CanvasWorkspace;
  panels: WorkspacePanel[];
  theme?: 'light' | 'dark';
  labels?: PartialLabels;
  /** Excalidraw está en su distribución de móvil (ver `narrow.ts`): en las
   *  cuatro vistas los paneles van en una hoja desde abajo. */
  narrow?: boolean;
  /** Botones del host que abren algo suyo (Recursos), junto a los paneles. */
  actions?: WorkspaceAction[];
  /** Lo que ocupan los paneles (`chrome.ts`), para que lo flotante los esquive. */
  chrome?: Pick<Chrome, 'panel' | 'left' | 'right'>;
}

/** The surface stays in the same React slot across every layout change. */
export function WorkspaceLayout({ children, className, workspace, panels, theme = 'light', labels,
  narrow = false, actions = [], chrome, openPanel, onOpenPanelChange }: WorkspaceLayoutProps) {
  const all = mergeLabels(labels);
  const L = all.workspace;
  const c = palette[theme];
  const [pill, setPill] = useState(0);
  const open = { openPanel, onOpenPanelChange };
  const sheet = narrow && panels.some(panel => panel.id === openPanel);
  return <div className={`canvas2-workspace ${className ?? ''}`} data-workspace={workspace}
    data-theme={theme}
    data-panel-collapsed={!panels.length ? '' : undefined}
    data-narrow={narrow ? '' : undefined}
    data-panel-sheet={sheet ? '' : undefined}
    style={{ '--workspace-bg': c.bg, '--workspace-fg': c.fg, '--workspace-border': c.border,
      '--workspace-hover': c.hover, '--workspace-accent': c.active,
      '--workspace-accent-fg': c.activeFg, '--workspace-sub': c.sub,
      '--workspace-shadow': ISLAND_SHADOW[theme], '--workspace-pop-shadow': POPOVER_SHADOW[theme],
      '--c2-panel': `${chrome?.panel ?? 320}px`, '--c2-left': `${chrome?.left ?? 0}px`, '--c2-right': `${chrome?.right ?? 0}px`,
      '--c2-pill': `${workspace === 'excalidraw' && !narrow && panels.length ? pill : 0}px`,
      colorScheme: theme, fontFamily: PANEL_FONT } as CSSProperties}>
    <div className="canvas2-workspace-body">
      <aside className="canvas2-workspace-sidebar" aria-label={L.panels}
        // En Presentación los paneles los abre su propia tira (slides/SlidesPanels):
        // aquí no se montan, que montarlos dos veces duplicaría sus efectos.
        hidden={workspace === 'slides' || (narrow ? !sheet : !actions.length && !panels.length)}>
        {workspace === 'slides' ? null
          : narrow ? <MobilePanels panels={panels} actions={actions} {...open} closeLabel={all.library.close} />
          : workspace === 'excalidraw' ? <ExcalidrawWorkspace panels={panels} actions={actions} {...open} onWidth={setPill}
              label={L.panels} insertLabel={L.insertGroup} designLabel={L.designGroup} closeLabel={all.library.close} />
          : workspace === 'design' ? <DesignWorkspace panels={panels} actions={actions} {...open} label={L.panels} closeLabel={all.library.close} />
          : <AdvancedWorkspace panels={panels} actions={actions} {...open} collapseLabel={L.collapsePanel} expandLabel={L.expandPanel} />}
      </aside>
      <div className="canvas2-workspace-surface">{children}</div>
    </div>
  </div>;
}
