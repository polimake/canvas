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
export declare const SLIDES_WORKSPACE: "slides";
/** ¿La escena dice que se abre en Presentación? Cualquier otra cosa, no. */
export declare function sceneOpensInSlides(scene: unknown): boolean;
/**
 * La escena con la marca puesta o quitada. `undefined` deja la que traiga: para
 * quien guarda sin saber qué se eligió.
 */
export declare function withSceneWorkspace<T extends object>(scene: T, opensInSlides: boolean | undefined): T;
//# sourceMappingURL=workspace.d.ts.map