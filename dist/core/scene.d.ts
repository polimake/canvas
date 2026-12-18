import type { ExcalidrawInitialDataState } from './excal';
/**
 * Shared contracts; the core does not depend on the React component.
 *
 * `workspace: 'slides'` marca un diseño que se abre en Presentación
 * (`core/workspace.ts`). Excalidraw no la lee.
 */
export type Canvas2Scene = ExcalidrawInitialDataState & {
    workspace?: string;
};
//# sourceMappingURL=scene.d.ts.map