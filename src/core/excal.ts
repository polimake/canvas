/**
 * THE ONLY module allowed to import from `@excalidraw/excalidraw`.
 *
 * Everything else in this package imports Excalidraw values/types from here,
 * so an Excalidraw upgrade (breaking or not) is absorbed in exactly one file:
 * bump the dependency, fix this adapter until `pnpm typecheck` is green, done.
 * A unit test (`__tests__/decoupling.test.ts`) fails the build if any other
 * source file imports `@excalidraw/*` directly.
 *
 * It also gives the rest of the package canonical scene-element type aliases
 * (derived from the imperative API, not from deep type paths) and lets node
 * tests mock the entire Excalidraw surface by mocking this one module.
 */

// Editor stylesheet (side effect) — lives here so the import rule stays "only
// this file mentions @excalidraw/*".
import '@excalidraw/excalidraw/index.css';

// Pinta una vez por fotograma, no en cada cambio de estado; es lo que hace
// excalidraw.com. Al abrir un diseño eran varios dibujos seguidos (studio#590).
// El turno es uno para toda la página: quien monte DOS editores a la vez tiene
// que poner la marca a `false` antes, o uno se queda sin pintar.
if (typeof window !== 'undefined') {
  (window as { EXCALIDRAW_THROTTLE_RENDER?: boolean }).EXCALIDRAW_THROTTLE_RENDER ??= true;
}

// ─── Values ───────────────────────────────────────────────────────────────────
export {
  Excalidraw,
  // Menú principal (la hamburguesa). Pasarlo como hijo de <Excalidraw> SUSTITUYE
  // al de serie, así que quien lo componga debe reponer los items de fábrica que
  // quiera conservar (MainMenu.DefaultItems).
  MainMenu,
  CaptureUpdateAction,
  convertToExcalidrawElements,
  exportToBlob,
  exportToCanvas,
  exportToSvg,
  serializeAsJSON,
  // Escena GUARDADA → escena válida: rellena lo que un fichero puede no traer
  // (índices fraccionarios, alturas de línea, defaults de appState). El editor
  // lo hace solo con `initialData`; quien renderiza una escena sin montar el
  // editor —las miniaturas de la galería— tiene que llamarlo a mano.
  restore,
  // Excalidraw's own immutable element patch — bumps version/versionNonce so
  // the history store actually records the change (see src/mutate.ts).
  newElementWith,
  // Live-scene helpers used by emission hygiene and viewport-following.
  getNonDeletedElements,
  getVisibleSceneBounds,
  // Pantalla → escena. Lo necesita el soltar desde la biblioteca para insertar
  // donde ha caído el puntero y no en el centro de la página.
  viewportCoordsToSceneCoords,
  // Nombre de familia → id numérico. `src/brand.ts` decide qué familia se
  // secuestra para la marca pero no puede resolver su id sin importar
  // Excalidraw, así que la traducción ocurre aquí y en un solo sitio.
  FONT_FAMILY,
  // Textos de Excalidraw en su idioma: los botones de deshacer que el lienzo
  // repone (ui/editor/canvaGestures.tsx) usan sus mismas etiquetas.
  useI18n,
} from '@excalidraw/excalidraw';

// ─── Types (public entry) ─────────────────────────────────────────────────────
export type {
  ExcalidrawImperativeAPI,
  ExcalidrawInitialDataState,
  ExcalidrawProps,
} from '@excalidraw/excalidraw/types';

import type { ExcalidrawImperativeAPI } from '@excalidraw/excalidraw/types';

// ─── Canonical derived aliases (single source for the whole package) ──────────
/** One element as returned by the live scene. */
export type SceneElement = ReturnType<ExcalidrawImperativeAPI['getSceneElements']>[number];
/** The elements array accepted by `updateScene`. */
export type SceneElements = Parameters<ExcalidrawImperativeAPI['updateScene']>[0]['elements'];
/** El estado de la escena (appState) tal como lo devuelve el API en vivo. */
export type SceneAppState = ReturnType<ExcalidrawImperativeAPI['getAppState']>;
/** A frame element (our "page"). */
export type FrameElement = Extract<SceneElement, { type: 'frame' }>;
