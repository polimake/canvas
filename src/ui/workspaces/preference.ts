import { CANVAS_WORKSPACES, type CanvasWorkspace } from './types';

// A new default must not inherit the old automatically persisted "design".
export const WORKSPACE_STORAGE_KEY = 'pm-canvas-workspace-v2';

export function readWorkspace(fallback: CanvasWorkspace = 'excalidraw'): CanvasWorkspace {
  try {
    const saved = localStorage.getItem(WORKSPACE_STORAGE_KEY);
    if ((CANVAS_WORKSPACES as readonly string[]).includes(saved ?? '')) return saved as CanvasWorkspace;
  } catch { /* Storage can be unavailable in an embedded editor. */ }
  return fallback;
}

const FOLDED_STORAGE_KEY = 'pm-canvas-dock-plegado';

/** Los grupos plegados del dock de la vista Experta, por su orden. */
export function readFolded(): Record<number, boolean> {
  try { return JSON.parse(localStorage.getItem(FOLDED_STORAGE_KEY) ?? '') || {}; }
  catch { return {}; }
}

export function saveFolded(folded: Record<number, boolean>): void {
  try { localStorage.setItem(FOLDED_STORAGE_KEY, JSON.stringify(folded)); }
  catch { /* Como la vista: vale para esta sesión. */ }
}

export function saveWorkspace(workspace: CanvasWorkspace): void {
  try { localStorage.setItem(WORKSPACE_STORAGE_KEY, workspace); }
  catch { /* The choice still works for the current session. */ }
}
