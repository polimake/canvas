import { type CanvasWorkspace } from './types';
export declare const WORKSPACE_STORAGE_KEY = "pm-canvas-workspace-v2";
export declare function readWorkspace(fallback?: CanvasWorkspace): CanvasWorkspace;
/** Los grupos plegados del dock de la vista Experta, por su orden. */
export declare function readFolded(): Record<number, boolean>;
export declare function saveFolded(folded: Record<number, boolean>): void;
export declare function saveWorkspace(workspace: CanvasWorkspace): void;
//# sourceMappingURL=preference.d.ts.map