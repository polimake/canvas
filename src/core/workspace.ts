/**
 * Si el diseño se abre en Presentación, para todos: clave `workspace` de la
 * escena guardada. Es lo único del espacio que va con el documento, porque dice
 * qué ES (una presentación). Diseño, Experta o Excalidraw son gusto de quien
 * edita y se quedan en su navegador (`ui/workspaces/preference.ts`).
 *
 * El editor la lee al abrir, la cambia cuando alguien elige o deja
 * Presentación, la pone al importar diapositivas y la entrega en cada
 * `onSceneChange`. El host solo la guarda.
 */
export const SLIDES_WORKSPACE = 'slides' as const;

/** ¿La escena dice que se abre en Presentación? Cualquier otra cosa, no. */
export function sceneOpensInSlides(scene: unknown): boolean {
  if (!scene || typeof scene !== 'object') return false;
  return (scene as { workspace?: unknown }).workspace === SLIDES_WORKSPACE;
}

/**
 * La escena con la marca puesta o quitada. `undefined` deja la que traiga: para
 * quien guarda sin saber qué se eligió.
 */
export function withSceneWorkspace<T extends object>(scene: T, opensInSlides: boolean | undefined): T {
  if (opensInSlides === undefined) return scene;
  const rest: Record<string, unknown> = { ...(scene as Record<string, unknown>) };
  delete rest.workspace;
  return (opensInSlides ? { ...rest, workspace: SLIDES_WORKSPACE } : rest) as T;
}
