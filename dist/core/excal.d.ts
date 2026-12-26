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
import '@excalidraw/excalidraw/index.css';
export { Excalidraw, MainMenu, CaptureUpdateAction, convertToExcalidrawElements, exportToBlob, exportToCanvas, exportToSvg, serializeAsJSON, restore, newElementWith, getNonDeletedElements, getVisibleSceneBounds, viewportCoordsToSceneCoords, FONT_FAMILY, useI18n, } from '@excalidraw/excalidraw';
export type { ExcalidrawImperativeAPI, ExcalidrawInitialDataState, ExcalidrawProps, } from '@excalidraw/excalidraw/types';
import type { ExcalidrawImperativeAPI } from '@excalidraw/excalidraw/types';
/** One element as returned by the live scene. */
export type SceneElement = ReturnType<ExcalidrawImperativeAPI['getSceneElements']>[number];
/** The elements array accepted by `updateScene`. */
export type SceneElements = Parameters<ExcalidrawImperativeAPI['updateScene']>[0]['elements'];
/** El estado de la escena (appState) tal como lo devuelve el API en vivo. */
export type SceneAppState = ReturnType<ExcalidrawImperativeAPI['getAppState']>;
/** A frame element (our "page"). */
export type FrameElement = Extract<SceneElement, {
    type: 'frame';
}>;
//# sourceMappingURL=excal.d.ts.map