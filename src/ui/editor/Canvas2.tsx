'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import '../shared/canvas2.css';
import {
  Excalidraw,
  viewportCoordsToSceneCoords,
  getNonDeletedElements,
  getVisibleSceneBounds,
  CaptureUpdateAction,
  type ExcalidrawImperativeAPI,
  type ExcalidrawProps,
  type SceneElement,
} from '../../core/excal';
import { PageNavigator } from '../navigation/PageNavigator';
import { VideoFramePicker } from '../overlays/VideoFramePicker';
import { CanvasMenu, type CanvasThemeChoice } from '../navigation/CanvasMenu';
import { PageActions } from '../navigation/PageActions';
import { ObjectActions } from '../navigation/ObjectActions';
import { DrawingDone, HandButton } from '../navigation/DrawingTools';
import { ModeSwitch, type Canvas2ModeControl } from '../navigation/ModeSwitch';
import { DesignPanel } from '../panels/DesignPanel';
import { InsertPanel } from '../panels/InsertPanel';
import { BrandGallery } from '../panels/BrandGallery';
import { WorkspaceIcon } from '../workspaces/WorkspaceIcon';
import { LayersPanel } from '../panels/LayersPanel';
import { WorkspaceLayout } from '../workspaces/WorkspaceLayout';
import { AdvancedChrome } from '../workspaces/advanced/AdvancedChrome';
import { isCompactWidth, isWideWidth, workspaceChrome } from '../workspaces/chrome';
import { CANVAS_WORKSPACES, type CanvasWorkspace, type WorkspacePanel } from '../workspaces/types';
import { SlidesWorkspace, type SlidesHostOptions } from '../workspaces/slides/SlidesWorkspace';
import { readWorkspace, saveWorkspace } from '../workspaces/preference';
import { sceneOpensInSlides, withSceneWorkspace } from '../../core/workspace';
import { useIsNarrow } from '../hooks/narrow';
import { EXCALIDRAW_MOBILE, isLyingPhone, lacksRoomForSlides } from '../../core/mobile';
import { ToolbarSlot } from './ToolbarSlot';
import { useImportSlides } from './useImportSlides';
import type { FilesMap } from '../hooks/pageThumbnails';
import type { SaveFile, SaveFolder } from '../shared/exportActions';
import { addPage, createBlankScene, goToPage, isPageFitted, listPages, onPageJump, pageInView, pageIsClear, relayoutPages, setPageInsets, type PageInsets, type PageSize } from '../../core/pages';
import { commitElements } from '../../core/mutate';
import { dropInvalidOrderKeys } from '../../core/orderKeys';
import { ensurePagePapers, hasRaisedPaper, mesaDelTema, mesaGuardada } from '../../core/background';
import { resolveBrandKit, type BrandKitInput, type Canvas2Brand } from '../../core/brand';
import { buildFontFaceCss, dedupeFontFaces, normalizeFontName, type CustomFontFace } from '../../core/fonts';
import { fontFamilyId, registerCustomFonts } from '../../core/fontRegistry';
import { mergeLabels, type PartialLabels } from '../shared/labels';
import { copyDropEffect } from '../shared/dropEffect';
import { imageAtScenePoint, type ImageHit } from '../../core/media';
import { keepPastedTextInPage } from '../../core/text';
import { palette } from '../shared/theme';
import { PageDeleteGuard } from './pageDeleteGuard';
import { installKeyRouting, installPasteRouting, isClearCanvas, isRetiredShortcut, isTypingTarget, placeZoomKey } from './keyRouting';
import { installCanvaPick, leaveGroup } from './canvaPick';
import { installCanvaDrag } from './canvaDrag';
import { emptySceneGate, sceneChange, type SceneGateState } from './sceneGate';

/**
 * A serializable snapshot of the canvas. Same shape Excalidraw accepts as
 * `initialData`, so a scene emitted by {@link Canvas2EditorProps.onSceneChange}
 * can be fed straight back in as {@link Canvas2EditorProps.initialScene}.
 */
import type { Canvas2Scene } from '../../core/scene';
export type { Canvas2Scene } from '../../core/scene';

/** The Excalidraw imperative API handed to `onReady` (updateScene, export, …). */
export type Canvas2Api = ExcalidrawImperativeAPI;

/** Lo que canvas2 añade al api de Excalidraw en `onReady`. */
export interface Canvas2Controls {
  /** Suelta ya el `onSceneChange` pendiente, si lo hay. */
  flushSceneChange: () => void;
  /**
   * ¿El diseño se abre en Presentación? Lo que traía la escena, cambiado por
   * quien elige o deja Presentación o importa diapositivas (`core/workspace.ts`).
   */
  opensInSlides: () => boolean;
  /** La escena dada con esa marca puesta o quitada: para el host que guarda la suya. */
  withWorkspace: <T extends object>(scene: T) => T;
  /**
   * Un cambio de la escena que no hace la persona (el fichero ha cambiado por
   * fuera). Si trae páginas nuevas, Presentación no salta a ellas.
   */
  changeFromHost: (change: () => void) => void;
}

export interface Canvas2EditorProps {
  /** Controlled workspace. Switching changes only the surrounding UI. */
  workspace?: CanvasWorkspace;
  /**
   * Initial workspace when no saved preference exists. Defaults to `excalidraw`.
   * Una escena marcada como presentación (`workspace: 'slides'`) abre en
   * Presentación por encima de los dos.
   */
  defaultWorkspace?: CanvasWorkspace;
  /**
   * Alguien eligió un espacio. Si era Presentación, o la dejó, la marca del
   * diseño ya cambió (`Canvas2Controls.opensInSlides`) y sale en el siguiente
   * `onSceneChange`: el host que guarde aparte puede hacerlo ya.
   */
  onWorkspaceChange?: (workspace: CanvasWorkspace) => void;
  /** Optional className for the wrapper. The wrapper fills its parent (100% ×
   *  100%), so the parent MUST establish a concrete height. */
  className?: string;
  /** Initial scene (elements / appState / files). Read once on mount, like
   *  Excalidraw's `initialData` — later changes do not reset the canvas. */
  initialScene?: Canvas2Scene | null;
  /**
   * Fired (debounced) when scene CONTENT changes, with a persistence-ready
   * snapshot: deleted-element tombstones are filtered out, the files map is
   * pruned to images still referenced, and viewport-only changes (pan/zoom/
   * selection) never fire. The snapshot is immutable-by-convention — persist
   * it as-is (stringify), never mutate it; camera/selection are intentionally
   * not part of it. The host owns persistence.
   */
  onSceneChange?: (scene: Canvas2Scene) => void;
  /** Read-only mode (preview / comment). Maps to `viewModeEnabled` and hides
   *  every mutating control in the canvas2 chrome (page actions, inserts). */
  viewMode?: boolean;
  /**
   * 'light' | 'dark'. Omit to use Excalidraw's default. Con `pages`, el oscuro
   * es solo del cromo: el diseño se pinta con sus colores (ver `sceneTheme`).
   */
  theme?: 'light' | 'dark';
  /**
   * Idioma del editor, como código de Excalidraw (`en`, `es-ES`…). Lo usan
   * Excalidraw para lo suyo (barra, propiedades, menú contextual) y canvas2
   * para elegir sus textos de serie (`labelsFor`). Sin él, español.
   */
  langCode?: string;
  /** Receives the imperative API once mounted (updateScene, exportToBlob, …).
   *  This is canvas2's analogue of `onRegisterEditorApi`.
   *
   *  `flushSceneChange` suelta ya el `onSceneChange` que espera su
   *  `changeDebounceMs`: el host lo llama antes de guardar cuando no puede
   *  esperar (al salir de la app). Al desmontar se suelta solo. */
  onReady?: (api: ExcalidrawImperativeAPI, controls: Canvas2Controls) => void;
  /**
   * Excalidraw's own "save as image" dialog. Defaults to `true`.
   *
   * Set it to `false` when the scene can hold images by REMOTE URL (migrated
   * designs do — the URL lives in `files[id].dataURL`). Excalidraw loads them
   * with `new Image()` and no `crossOrigin`, which taints the canvas: its
   * dialog then dies with `SecurityError: Tainted canvases may not be exported`
   * while it renders the preview, before the user can do anything.
   *
   * The host's own export (see `withHydratedFiles` in exportHydrate.ts) swaps
   * those URLs for dataURLs first, so it is unaffected — but it cannot fix a
   * dialog it doesn't own. Hence the switch: whoever supplies remote images
   * also supplies the export path.
   */
  nativeImageExport?: boolean;
  /**
   * Tipografías propias que la escena necesita, con su fichero.
   *
   * Se REGISTRAN como familias nuevas de Excalidraw (no se secuestra ninguna de
   * las suyas): ver la cabecera de `fonts.ts` para el mecanismo y sus límites.
   * El id numérico que le toca a cada nombre lo da `customFontFamilyId`, y es
   * el mismo que estampa el convertidor `legacy.ts`, así que un diseño migrado
   * se abre con su tipografía sin más trámite.
   *
   * Un diseño guardado trae las suyas en `editorConfig.fonts` y el host las
   * pasa por aquí; las del brand kit del proyecto se añaden aparte.
   */
  fontOverrides?: CustomFontFace[];
  /** Se pulsa el enlace de un elemento. Con `event.preventDefault()` no se abre. */
  onLinkOpen?: ExcalidrawProps['onLinkOpen'];
  /** Webs y vídeos de otro sitio dentro del diseño. `false`, donde no se pueden
   *  cargar: su dirección se pega como texto. Defaults to true. */
  embeds?: boolean;
  /** Debounce window for `onSceneChange`, in ms. Defaults to 400. */
  changeDebounceMs?: number;
  /** Enable the fixed-size multi-page artboard model (frames-as-pages) and show
   *  the bottom page navigator. When off, canvas2 is a plain infinite canvas. */
  pages?: boolean;
  /** Page/artboard size when `pages` is enabled. Defaults to IG 4:5 1080×1350. */
  pageSize?: PageSize;
  /** Zero-based page to show once the initial scene has hydrated. */
  initialPageIndex?: number;
  /** Show the right-side layers panel (the active page's elements). Requires
   *  `pages` (it's scoped to the active artboard). */
  layers?: boolean;
  /**
   * Miniatura por página en la tira inferior (como el editor legacy). Apagado
   * por defecto porque rasterizar cuesta; con imágenes remotas hace falta
   * además `pageThumbnailFiles` o las páginas con foto saldrán sin miniatura.
   */
  pageThumbnails?: boolean;
  /** Mapa de ficheros hidratado, para poder rasterizar imágenes remotas. */
  pageThumbnailFiles?: Parameters<typeof PageNavigator>[0]['thumbnailFiles'];
  /**
   * `projects.brandKit` tal cual sale de la base de datos. Se traduce aquí
   * dentro con `resolveBrandKit()`.
   *
   * La prop es el blob CRUDO y no la marca ya resuelta a propósito: resolverla
   * en el host obligaría a importar un valor de `@pm/canvas`, y ese barrel
   * arrastra Excalidraw al bundle de servidor ("window is not defined"). Con el
   * crudo, el host solo pasa datos.
   *
   * Hace dos cosas: añade sus `@font-face` a los de `fontOverrides` (los de la
   * marca van DESPUÉS, así que un override explícito del host gana), y siembra
   * el `appState` inicial para que toda figura o texto que se cree nazca en
   * color y tipografía de marca en vez de en el negro por defecto.
   *
   * Solo afecta a lo NUEVO: una escena guardada trae su propio `appState` y
   * sigue mandando, o abrir un diseño antiguo le cambiaría los colores.
   */
  brandKit?: BrandKitInput | null;
  /**
   * Trae los bytes de las imágenes remotas justo antes de exportar, para que el
   * grupo Exportar del menú funcione también con escenas que apuntan al CDN.
   * Sin esto el rasterizado muere por canvas contaminado.
   */
  hydrateFiles?: (opts?: { output?: 'blob' | 'dataurl' }) => Promise<FilesMap>;
  /**
   * Lo mismo para las miniaturas de la tira, si el host puede darlas con menos
   * peso que para exportar. Sin ella se usa `hydrateFiles`.
   */
  hydrateThumbnails?: () => Promise<FilesMap>;
  /** Empieza (`true`) o acaba de exportar desde el menú, que ya está cerrado. En Presentación lo dice el lienzo. */
  onExporting?: (busy: boolean) => void;
  /** Lo exportado desde el menú, con sus nombres, para decir que está y dónde. */
  onExported?: (files: string[]) => void;
  /** No se ha podido exportar. El menú ya está cerrado: decirlo es cosa del host. */
  onExportError?: (error: unknown) => void;
  /**
   * Quién guarda lo que exporta el menú. Sin ella, el navegador lo descarga.
   * Si devuelve `false`, la persona lo ha cancelado: no es un fallo.
   * `null`: aquí no se puede guardar, y Exportar no se ofrece.
   */
  saveFile?: SaveFile | null;
  /**
   * Para «PNG · todas las páginas»: pregunta una vez dónde van y devuelve cómo
   * guardar ahí cada una. `null`: cancelado. `undefined`: aquí no se puede, y
   * cada página pasa por `saveFile`.
   */
  saveFolder?: SaveFolder;
  /**
   * Ancho mínimo del editor, en px, a partir del cual la barra lateral se puede
   * anclar (el "pin" de Biblioteca).
   *
   * Excalidraw usa 1229 por defecto, pensando en un editor a pantalla completa.
   * Aquí el lienzo va empotrado en una pestaña del contenido y nunca llega a
   * esa anchura, así que el pin no hacía NADA: no está roto, está desactivado
   * por no caber. Con 820 quedan ~500 px de lienzo tras los 302 px que ocupa la
   * barra anclada, que es lo mínimo para seguir trabajando.
   */
  dockedSidebarBreakpoint?: number;
  /**
   * Contenido del panel de biblioteca (arriba a la derecha). Lo aporta el host
   * porque la mediateca vive en `apps/web`: este paquete no sabe de proyectos,
   * carpetas ni autenticación. Sin contenido, el panel no aparece.
   */
  library?: ReactNode;
  /**
   * Contenido de la pestaña Componentes del dock de la derecha. Mismo seam que
   * `library`: el host aporta la rejilla (los componentes viven en su API);
   * canvas2 solo pone el marco. Sin contenido, no hay pestaña.
   */
  componentsPanel?: ReactNode;
  /**
   * Contenido del panel Agente en ambos espacios de trabajo, como `componentsPanel`:
   * el host trae un asistente que sepa trabajar sobre esta escena; canvas2
   * solo le da el sitio. Sin contenido, no hay pestaña.
   */
  agentPanel?: ReactNode;
  /**
   * Paneles del HOST que van como pestañas del inspector de la derecha, junto a
   * Página · Capas · Marca: Comentarios, IA, Plantilla… El host trae el
   * contenido; canvas2 le da el sitio, la pestaña y la flecha que lo abre. Así
   * el mismo panel sirve en Studio y en el escritorio sin barras propias.
   */
  panels?: Canvas2HostPanel[];
  /**
   * El panel abierto (id), si lo controla el host: p. ej. abrir Comentarios al
   * pinchar en un pin del lienzo. Sin él, lo lleva canvas2.
   */
  openPanel?: string | null;
  /** Avisa cada vez que se abre, se cambia o se cierra un panel. */
  onOpenPanelChange?: (id: string | null) => void;
  /**
   * Lo que el host añade al espacio Presentación: el nombre de la presentación,
   * «Detalles», «Importar tema», comentar. Todo opcional (ver SlidesWorkspace).
   */
  slides?: SlidesHostOptions;
  /**
   * Contenido del host centrado sobre el ESCENARIO (donde está la página), no
   * sobre toda la caja del editor: el lienzo sabe qué ocupan la barra lateral de
   * Diseño o las tiras de Presentación, el host no. Para avisos sobre un diseño
   * vacío («Trae tu material»). No bloquea el lienzo: solo lo que el contenido
   * marque con `pointer-events: auto` recibe clics.
   *
   * En móvil no sale: no sobra sitio. Lo que ofrezca va en la hoja de «Paneles»
   * (`toolbarActions`, con `narrowOnly` si en escritorio ya está aquí).
   */
  stageOverlay?: ReactNode;
  /**
   * "Guardar página como componente" del menú. La subida es cosa del host
   * (POST a su API + miniatura); canvas2 solo ofrece la entrada de menú.
   */
  onSaveComponent?: () => void;
  /** El tema del lienzo elegible en el menú ☰ (ver `CanvasMenu`). Lo guarda el host. */
  themeChoice?: CanvasThemeChoice;
  /**
   * Se suelta algo de la biblioteca sobre el lienzo.
   *
   * Recibe el payload tal cual venía en el `dataTransfer` (tipo
   * {@link MEDIA_DROP_TYPE}) y el punto en coordenadas de ESCENA. canvas2 no
   * interpreta el payload: no sabe de ficheros de media, solo de dónde ha caído.
   *
   * Con `replaceElementId` la intención no es añadir sino SUSTITUIR el archivo
   * de esa imagen conservando su sitio (Mayúsculas + soltar encima de una que ya
   * está). El lienzo detecta el gesto porque es quien sabe qué hay bajo el
   * puntero; qué archivo entra sigue siendo cosa del host.
   */
  onMediaDrop?: (
    payload: string,
    at: { x: number; y: number },
    target?: { replaceElementId: string },
  ) => void;
  /** Tipo de dataTransfer a escuchar. Por defecto {@link MEDIA_DROP_TYPE}. */
  mediaDropType?: string;
  /**
   * Se sueltan ficheros del SISTEMA (escritorio, otra pestaña) sobre el lienzo.
   *
   * Con este manejador puesto, canvas2 intercepta el suelte antes de que lo vea
   * Excalidraw. Lo de serie es meter la imagen como base64 dentro de la escena,
   * que aquí no vale: los bytes viven en MediaMonster y el guardado se aborta si
   * llegan a la fila. El host sube y luego inserta (ver `insertImageWithPreview`,
   * que además pinta al instante con los bytes locales).
   *
   * Solo se le pasan imágenes; lo demás se deja pasar a Excalidraw, para no
   * romper el importar una escena `.excalidraw` arrastrándola.
   */
  onFilesDrop?: (files: File[], at: { x: number; y: number }) => void;
  /**
   * Textos del editor. canvas2 no lleva i18n dentro (no puede depender del
   * `react-i18next` de apps/web), así que el host inyecta lo que tenga
   * traducido; lo que no pase sale en el de serie del idioma (`langCode`).
   * Ver labels.ts.
   */
  labels?: PartialLabels;
  /**
   * Página activa, notificada al host. La necesita para insertar en la página
   * correcta lo que se elija en la biblioteca.
   */
  onActivePageChange?: (pageId: string | null) => void;
  /**
   * Convierte la URL de un vídeo de la mediateca en una que el `<video>` del
   * selector de fotograma pueda usar SIN contaminar el lienzo.
   *
   * Es asíncrona porque el camino real es fetch autenticado → blob del mismo
   * origen: el CDN no manda CORS y el proxy del host exige cabecera
   * `Authorization`, que un `<video src>` no puede mandar. Sin esto el selector
   * sale apagado.
   */
  resolveVideoSrc?: (src: string, signal: AbortSignal) => Promise<string>;
  /** Libera lo que devolviera `resolveVideoSrc` (revoca el object URL). */
  releaseVideoSrc?: (resolved: string) => void;
  /**
   * Captura el fotograma visible y devuelve la URL del póster YA subido a la
   * mediateca. Lo hace el host porque los bytes son cosa suya: este paquete no
   * sabe de MediaMonster, igual que no sabe de la biblioteca ni de los
   * componentes.
   */
  onPickVideoFrame?: (
    video: HTMLVideoElement,
    timeSec: number,
  ) => Promise<{ url: string; mimeType?: string } | null>;
  /**
   * Controles del host pegados al borde derecho, a media altura y sin fondo
   * (p. ej. plegar la columna de al lado). Abajo a la derecha va el modo. No
   * sale en pantalla estrecha.
   */
  rightEdge?: ReactNode;
  /**
   * Selector de modo del host (Ver · Comentar · Editar), en una píldora con solo
   * los modos permitidos: abajo a la derecha, arriba en Experta y Presentación.
   * canvas2 solo lo pinta; el host decide qué significa cada modo (y pasa `viewMode`).
   */
  modeControl?: Canvas2ModeControl;
  /**
   * Botones del host junto a los paneles (p. ej.
   * «Recursos», que abre la mediateca en la columna de al lado). Salen junto a
   * los paneles en Libre, Canva, Experta y en la hoja del móvil (ahí, los primeros).
   */
  toolbarActions?: Canvas2ToolbarAction[];
}

/** Un panel del host en el inspector (ver `panels`). */
export interface Canvas2HostPanel {
  id: string;
  title: string;
  /** Icono para la tira de móvil. Sin él, uno genérico. */
  icon?: ReactNode;
  content: ReactNode;
  /** El contenido trae su propio relleno y su scroll: el panel no le pone el suyo. */
  bleed?: boolean;
}

export interface Canvas2ToolbarAction {
  id: string;
  label: string;
  pressed?: boolean;
  onSelect: () => void;
  /** Icono en la barra lateral de Canva. Sin él, una carpeta. */
  icon?: ReactNode;
  /** Solo en la hoja del móvil: en escritorio el host ya lo ofrece por su cuenta. */
  narrowOnly?: boolean;
}

/**
 * Valores por defecto del `appState` derivados de la marca: lo que se aplica a
 * cada figura o texto NUEVO.
 *
 * No se toca el color de relleno. Rellenar por defecto toda figura nueva es un
 * cambio de comportamiento que sorprende, y el relleno está a un clic en el
 * selector; el trazo, en cambio, es también el color del texto, así que es el
 * que de verdad ahorra trabajo.
 */
/**
 * Tipo de `dataTransfer` con el que la biblioteca del host marca lo que se
 * arrastra. Se exporta para que host y editor no puedan escribir cadenas
 * distintas y tener que descubrirlo probando.
 */
export const MEDIA_DROP_TYPE = 'application/x-canvas2-media';

/**
 * ¿El puntero está sobre el lienzo de verdad, o sobre uno de nuestros paneles?
 *
 * Todo el cromo de canvas2 (tira de páginas, dock, biblioteca, acciones de
 * página) es hermano de `<Excalidraw>` dentro del mismo envoltorio, y el
 * envoltorio es quien escucha el soltar. `.excalidraw` es la raíz que monta
 * Excalidraw: lo que no cuelgue de ella es cromo nuestro y no es zona de suelte.
 */
function isOverCanvas(target: EventTarget | null): boolean {
  return target instanceof Element && Boolean(target.closest('.excalidraw'));
}

/** El ancho de la primera página de una escena guardada. */
function firstPageWidth(scene: Canvas2Scene | null): number | null {
  const page = (scene?.elements as readonly { type?: string; width?: number; isDeleted?: boolean }[] | undefined)
    ?.find((e) => e.type === 'frame' && !e.isDeleted);
  return page?.width ?? null;
}

/** La letra y el cuerpo con los que nace un texto escrito con la T. */
function textDefaults(pageWidth: number) {
  return {
    // 2 = la recta de Excalidraw, la misma que pone el panel Texto: la de serie
    // es la dibujada a mano. La de la marca, si hay, va después y gana.
    currentItemFontFamily: 2,
    // Los 20 px de serie no se leen en una página de 1080. El cuerpo del
    // «Subtítulo» del panel Texto, a la escala de la página.
    currentItemFontSize: Math.max(16, Math.round((40 * pageWidth) / 1080)),
  };
}

function brandDefaults(brand?: Canvas2Brand) {
  if (!brand) return {};
  const defaults: Record<string, unknown> = {};
  if (brand.mainColor) defaults.currentItemStrokeColor = brand.mainColor;
  // La familia ya está registrada (el efecto de registro corre antes de montar
  // Excalidraw), así que aquí solo hay que preguntar por su id.
  const familia = brand.bodyFamily ?? brand.headingFamily;
  const id = familia ? fontFamilyId(familia) : null;
  if (id !== null) defaults.currentItemFontFamily = id;
  return defaults;
}

/**
 * Debounce a callback; always invokes the latest closure, clears on unmount.
 *
 * Con `flushOnUnmount`, lo pendiente se SUELTA al desmontar en vez de
 * cancelarse: si lo que espera es el último cambio de la escena, cancelarlo
 * era perderlo al salir del lienzo antes de que venciera. `.flush()` lo suelta
 * ya, para quien no puede esperar (guardar al salir de la app).
 */
function useDebouncedCallback<A extends unknown[]>(
  fn: (...args: A) => void,
  delay: number,
  { flushOnUnmount = false }: { flushOnUnmount?: boolean } = {},
) {
  const fnRef = useRef(fn);
  fnRef.current = fn;
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pending = useRef<A | null>(null);
  const flush = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    const args = pending.current;
    pending.current = null;
    if (args) fnRef.current(...args);
  }, []);
  useEffect(
    () => () => {
      if (flushOnUnmount) {
        flush();
        return;
      }
      if (timer.current) clearTimeout(timer.current);
      pending.current = null;
    },
    [flush, flushOnUnmount],
  );
  return useMemo(
    () =>
      Object.assign(
        (...args: A) => {
          if (timer.current) clearTimeout(timer.current);
          pending.current = args;
          timer.current = setTimeout(flush, delay);
        },
        { flush },
      ),
    [delay, flush],
  );
}

/**
 * Controlled wrapper around the Excalidraw infinite-canvas editor.
 *
 * Excalidraw touches `window` on import and must run client-side only — keep
 * this behind a `next/dynamic(..., { ssr: false })` boundary in the host app
 * (see apps/web/src/app/canvas/page.tsx).
 */
export function Canvas2Editor({
  workspace: workspaceProp,
  defaultWorkspace = 'excalidraw',
  onWorkspaceChange,
  className,
  initialScene,
  onSceneChange,
  viewMode = false,
  theme: themeProp,
  langCode = 'es-ES',
  onReady,
  nativeImageExport = true,
  fontOverrides,
  onLinkOpen,
  embeds = true,
  changeDebounceMs = 400,
  pages = false,
  pageSize,
  initialPageIndex = 0,
  layers = false,
  pageThumbnails = false,
  pageThumbnailFiles,
  brandKit,
  hydrateFiles,
  hydrateThumbnails,
  onExporting,
  onExported,
  onExportError,
  saveFile,
  saveFolder,
  dockedSidebarBreakpoint = 820,
  library,
  componentsPanel,
  agentPanel,
  panels: hostPanels,
  openPanel: openPanelProp,
  onOpenPanelChange,
  slides: slidesHost,
  stageOverlay,
  onSaveComponent,
  themeChoice,
  onActivePageChange,
  onMediaDrop,
  mediaDropType = MEDIA_DROP_TYPE,
  onFilesDrop,
  labels,
  resolveVideoSrc,
  releaseVideoSrc,
  onPickVideoFrame,
  rightEdge,
  modeControl,
  toolbarActions,
}: Canvas2EditorProps) {
  /**
   * La marca del documento (`core/workspace.ts`): la de la escena al abrir, y
   * luego lo que elija quien edita. Ref: no repinta nada, va con lo que se guarda.
   */
  const opensInSlidesRef = useRef(sceneOpensInSlides(initialScene));
  // Un diseño que es una presentación abre en Presentación aunque este navegador
  // recuerde otro espacio; ese gusto no se toca (ver `changeWorkspace`).
  const [localWorkspace, setLocalWorkspace] = useState(() =>
    opensInSlidesRef.current ? 'slides' : readWorkspace(defaultWorkspace),
  );
  // Nuestro cromo se coloca por píxeles sobre el lienzo, así que tiene que saber
  // cuándo Excalidraw ha cambiado a su distribución de móvil y ha puesto sus
  // propias islas justo ahí. Ver narrow.ts.
  const rootRef = useRef<HTMLDivElement | null>(null);
  const narrow = useIsNarrow(rootRef);
  const hostActions = (toolbarActions ?? []).filter((action) => narrow || !action.narrowOnly);
  /** Panel abierto, el mismo en todas las vistas; el host puede llevarlo.
   *  `undefined`: nadie ha abierto ni cerrado ninguno todavía. */
  const [localOpenPanel, setLocalOpenPanel] = useState<string | null | undefined>(undefined);
  // Canva no tiene barra de herramientas: se dibuja desde Elementos, así que
  // sale abierto hasta que alguien elija otro o lo cierre.
  const initialPanel = (workspaceProp ?? localWorkspace) === 'design' && !narrow && !viewMode ? 'elements' : null;
  const openPanel = openPanelProp !== undefined ? openPanelProp : localOpenPanel === undefined ? initialPanel : localOpenPanel;
  const openPanelRef = useRef(openPanel);
  openPanelRef.current = openPanel;
  const setOpenPanel = useCallback(
    (next: string | null | ((current: string | null) => string | null)) => {
      const value = typeof next === 'function' ? next(openPanelRef.current) : next;
      if (value === openPanelRef.current) return;
      setLocalOpenPanel(value);
      onOpenPanelChange?.(value);
    },
    [onOpenPanelChange],
  );
  const workspace = workspaceProp ?? localWorkspace;
  // El tema lo elige quien monta el editor o quien edita en el menú ☰. Si nadie ha
  // elegido, la vista Experta abre en oscuro (Oliver, 22/12): el diseño conserva
  // sus colores, solo cambia lo de alrededor.
  const themeUnset = themeChoice ? themeChoice.value === 'app' : themeProp === undefined;
  const theme = workspace === 'advanced' && themeUnset ? 'dark' : themeProp;
  /**
   * El tema con el que Excalidraw PINTA la escena. Su oscuro invierte el lienzo
   * entero con un filtro CSS (`invert(93%) hue-rotate(180deg)`) y contrainvierte
   * las imágenes al dibujarlas: en una pizarra es su modo noche, pero en un
   * diseño de páginas falsea los colores (un rojo y crema salía rosa y negro).
   * Con páginas la escena va siempre en claro y el cromo oscuro lo pone
   * canvas2.css desde `data-canvas2-theme`: islas, menús y paneles siguen el
   * tema y el diseño se ve como se exporta. Quitar solo el filtro no vale: las
   * fotos se quedarían con la contrainversión y saldrían en negativo.
   */
  const sceneTheme = pages && theme === 'dark' ? 'light' : theme;
  // Solo lo que elige quien edita: si el diseño se abre en Presentación porque
  // lo dice él (o el host), eso no pasa a ser el gusto de este navegador. Lo
  // elegido sí cambia la marca del diseño: elegir Presentación lo hace una
  // presentación, y elegir otro espacio deja de serlo.
  const changeWorkspace = (next: CanvasWorkspace) => {
    if (next === workspace) return;
    saveWorkspace(next);
    opensInSlidesRef.current = next === 'slides';
    if (workspaceProp === undefined) setLocalWorkspace(next);
    onWorkspaceChange?.(next);
  };
  const brand = useMemo(() => resolveBrandKit(brandKit), [brandKit]);
  // Los textos propios, en el idioma de Excalidraw: los de serie de `langCode`
  // con los del host encima. A los paneles va ESTE juego completo y no el
  // parcial del host, o lo que el host no traduzca les caería al español.
  const L = useMemo(() => mergeLabels(labels, langCode), [labels, langCode]);
  // Los nombres que se ponen a las páginas (y que se guardan con el diseño) van
  // por referencia: los efectos que crean o adoptan páginas se montan una vez y
  // tienen que leer los de ahora sin volver a suscribirse en cada render.
  const pageNames = useRef(L.pages);
  pageNames.current = L.pages;

  // Las fuentes de la marca se añaden DETRÁS de las del host: si ambos declaran
  // la misma familia, gana la última regla @font-face, y el host es quien sabe
  // de casos particulares.
  const allFontOverrides = useMemo(
    () => [...(fontOverrides ?? []), ...(brand.fontOverrides ?? [])],
    [fontOverrides, brand],
  );

  /**
   * Da de alta las familias en Excalidraw y declara sus `@font-face`.
   *
   * El registro va en `useMemo` y no en un efecto porque tiene que haber
   * ocurrido ANTES del primer render de `<Excalidraw>`: `brandDefaults` consulta
   * los ids para sembrar el `appState`, y la escena inicial ya trae textos con
   * esos ids. Es idempotente (`fontRegistry` lleva la cuenta), así que
   * ejecutarlo durante el render no tiene efectos observables repetidos.
   */
  const fuentes = useMemo(() => registerCustomFonts(dedupeFontFaces(allFontOverrides)), [
    allFontOverrides,
  ]);
  // Las del host y la marca, también en el selector de letra: Excalidraw solo
  // enseña las suyas. Con el nombre de verdad, no con el alias.
  const hostFonts = useMemo(() => [...new Map(allFontOverrides.map(({ family }) =>
    [fontFamilyId(family), normalizeFontName(family)] as const))]
    .flatMap(([value, text]) => (value === null ? [] : [{ value, text }])), [allFontOverrides, fuentes]);

  // El <style> va aparte y NO se limpia entre renders: el navegador cachea la
  // fuente por familia, y quitarla y reponerla provocaría un parpadeo de texto.
  useEffect(() => {
    if (!fuentes.faces.length) return;
    const id = 'canvas2-font-overrides';
    const css = buildFontFaceCss(fuentes.faces, { display: 'swap' });
    let tag = document.getElementById(id) as HTMLStyleElement | null;
    if (!tag) {
      tag = document.createElement('style');
      tag.id = id;
      document.head.appendChild(tag);
    }
    // Acumula en vez de sustituir: dos editores montados con marcas distintas
    // (p. ej. una previsualización al lado) comparten el <style>, y machacarlo
    // dejaría al primero sin su tipografía.
    if (!tag.textContent?.includes(css)) {
      tag.textContent = tag.textContent ? `${tag.textContent}\n${css}` : css;
    }
  }, [fuentes]);

  const apiRef = useRef<ExcalidrawImperativeAPI | null>(null);
  const [api, setApi] = useState<ExcalidrawImperativeAPI | null>(null);
  // La mesa sigue al tema también con el diseño abierto (Ajustes o el menú ☰).
  // Solo si hay mesa nuestra: un fondo que no es una de las dos no se toca.
  useEffect(() => {
    if (!api || !pages) return;
    const ahora = api.getAppState().viewBackgroundColor;
    const quiere = mesaDelTema(theme);
    if (ahora !== quiere && mesaGuardada(ahora) === mesaDelTema('light')) {
      api.updateScene({ appState: { viewBackgroundColor: quiere } });
    }
  }, [api, pages, theme]);
  const tightForSlides = useIsNarrow(rootRef, lacksRoomForSlides);
  /**
   * Presentación necesita páginas y sitio: sin páginas (pizarra libre) o en
   * móvil se pinta como Diseño, sin tocar la preferencia guardada, y vuelve
   * sola al haber sitio otra vez.
   */
  const slidesActive = workspace === 'slides' && Boolean(pages) && !tightForSlides;
  const layoutWorkspace: CanvasWorkspace = workspace === 'slides' && !slidesActive ? 'design' : workspace;
  const slidesActiveRef = useRef(slidesActive);
  slidesActiveRef.current = slidesActive;
  // Active page, lifted here so PageNavigator, inserts and LayersPanel all
  // agree on which artboard actions target. It FOLLOWS the user: chip clicks,
  // viewport panning, and selection all update it.
  const [activePageId, setActivePageId] = useState<string | null>(null);
  // La misma, a mano para los manejadores de teclado, que la leen fuera del render.
  const activePageIdRef = useRef(activePageId);
  activePageIdRef.current = activePageId;
  /** Las páginas que ha traído el host y no la persona (`changeFromHost`). */
  const hostPagesRef = useRef(new Set<string>());

  // ── Lo que tapan los paneles y dónde cabe la página (workspaces/chrome.ts) ──
  const compact = useIsNarrow(rootRef, isCompactWidth);
  const wide = useIsNarrow(rootRef, isWideWidth);
  const lying = useIsNarrow(rootRef, isLyingPhone);
  const [rootHeight, setRootHeight] = useState(800);
  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const observer = new ResizeObserver(() => { if (el.clientHeight) setRootHeight(el.clientHeight); });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  const panelIds = [
    ...(viewMode ? [] : [
      componentsPanel ? 'components' : '', library ? 'library' : '', agentPanel ? 'agent' : '',
      api && brandKit ? 'brand' : '', api && pages ? 'design' : '', api && layers && pages ? 'layers' : '',
      ...(api && (layoutWorkspace === 'design' || layoutWorkspace === 'advanced') ? ['elements', 'text'] : []),
    ]),
    ...(hostPanels ?? []).map((panel) => panel.id),
  ].filter(Boolean);
  const chrome = workspaceChrome({
    workspace: layoutWorkspace, narrow, lying, compact, wide, viewMode, height: narrow ? rootHeight : 0,
    hasPanels: panelIds.length > 0 || (!viewMode && Boolean(hostActions.length)),
    panelOpen: Boolean(openPanel && panelIds.includes(openPanel)),
  });
  const insets = pages && !slidesActive ? chrome.insets : null;
  const insetsRef = useRef<PageInsets | null>(null);
  const insetsReady = useRef(false);
  // Al abrir o cerrar un panel, la página se recoloca en el hueco que queda: si
  // estaba encajada, o si el panel la iba a tapar. A quien se ha acercado a un
  // detalle no se le mueve la vista.
  useEffect(() => {
    if (!api) return;
    const before = insetsRef.current;
    insetsRef.current = insets;
    const id = activePageIdRef.current;
    const move = insetsReady.current && insets && id
      && (!before || isPageFitted(api, id) || (pageIsClear(api, id, before) && !pageIsClear(api, id, insets)));
    setPageInsets(api, insets);
    insetsReady.current = true;
    if (move) goToPage(api, id);
  }, [api, insets?.top, insets?.right, insets?.bottom, insets?.left]);
  // Lo mismo para los encuadres propios de Excalidraw (ver todo, ver lo elegido). El
  // mismo objeto mientras no cambie: uno nuevo en cada render lo repintaría entero.
  const canvasOffsets = useMemo(() => insets ?? undefined, [insets?.top, insets?.right, insets?.bottom, insets?.left]);
  /**
   * Cuántos saltos a una página se han pedido (tira, acciones del rótulo,
   * RePág/AvPág). El seguimiento del encuadre decide la activa 150 ms después
   * de que pare la vista; un plazo armado ANTES de un salto no puede decidir
   * nada: se disparaba a mitad del salto nuevo y devolvía la activa a la
   * página por la que pasaba el encuadre. Duplicar la 3 y, enseguida, pulsar
   * la 2 en la tira dejaba activa la 3, y su papelera borraba la 3 (nightly
   * del 10/12, `azar.mjs` semilla 1217).
   */
  const saltosRef = useRef(0);
  const elegirPagina = useCallback((id: string) => {
    saltosRef.current += 1;
    activePageIdRef.current = id;
    setActivePageId(id);
  }, []);
  // Un salto que pide quien monta el lienzo (un enlace, un comentario) también elige.
  useEffect(() => (pages && api ? onPageJump(api, elegirPagina) : undefined), [pages, api, elegirPagina]);

  const importSlides = useImportSlides({
    api, importer: pages && !viewMode ? slidesHost?.importSlides : undefined, labels: L, afterPageId: activePageId,
    onImported: (first) => {
      // En Presentación, importar hace del diseño una presentación, aunque se
      // estuviera en ella solo por gusto.
      if (workspace === 'slides') opensInSlidesRef.current = true;
      if (!first || !api) return;
      elegirPagina(first);
      if (!slidesActiveRef.current) goToPage(api, first);
    },
  });

  /**
   * Imagen que un soltar con Mayúsculas SUSTITUIRÍA, mientras arrastras.
   *
   * Guarda el rectángulo en coordenadas de escena; el marco se dibuja
   * convirtiéndolo a pantalla en el render, para que siga pegado a la imagen si
   * el lienzo se mueve debajo.
   */
  const [swapTarget, setSwapTarget] = useState<ImageHit | null>(null);

  /**
   * Punto de la escena bajo el puntero de un evento de arrastre.
   *
   * `viewportCoordsToSceneCoords` YA resta el origen del contenedor (usa
   * `offsetLeft`/`offsetTop` del appState), así que restarlo también aquí
   * desplazaba lo insertado tanto como el editor distara del borde de la ventana
   * — en esta pantalla, la columna entera de la izquierda.
   *
   * Lo que sí se hace es MEDIR el origen ahora en vez de fiarse del que
   * Excalidraw tenga cacheado: solo lo recalcula cuando su contenedor cambia de
   * TAMAÑO, así que un panel que se abre al lado y lo desplaza sin encogerlo
   * deja ese valor viejo y el punto de suelte se va.
   */
  const scenePointOf = useCallback(
    (e: { clientX: number; clientY: number; currentTarget: Element }) => {
      const state = apiRef.current?.getAppState();
      if (!state) return null;
      const box = e.currentTarget.getBoundingClientRect();
      return viewportCoordsToSceneCoords(
        { clientX: e.clientX, clientY: e.clientY },
        { ...state, offsetLeft: box.left, offsetTop: box.top },
      );
    },
    [],
  );

  /** La imagen bajo el puntero, solo si se está pidiendo sustituir (Mayúsculas). */
  const hitAt = useCallback(
    (e: { clientX: number; clientY: number; currentTarget: Element; shiftKey: boolean }) => {
      if (!e.shiftKey || !apiRef.current) return null;
      const at = scenePointOf(e);
      return at ? imageAtScenePoint(apiRef.current, at) : null;
    },
    [scenePointOf],
  );

  // La página activa se decide dentro (clic en la tira, paneo, selección), así
  // que el host solo puede enterarse si se le avisa.
  useEffect(() => {
    onActivePageChange?.(activePageId);
    // Depende SOLO de la página activa: `onActivePageChange` queda fuera porque
    // un host que pase una función en línea la recrearía en cada render y esto
    // se dispararía sin parar.
  }, [activePageId]);
  const didInitPages = useRef(false);
  /**
   * Página a la que hay que llevar la vista al abrir.
   *
   * La inicialización de páginas la DECIDE; el salto lo da un efecto, más abajo.
   * Antes el `goToPage` iba dentro del actualizador de `setActivePageId`, y un
   * actualizador no es sitio para un efecto: React lo ejecuta mientras
   * renderiza y, en desarrollo con `StrictMode`, dos veces. El segundo salto
   * cancelaba la animación del primero, y Excalidraw responde a esa cancelación
   * con un `setState` suyo —a mitad de un render ajeno—: «Cannot update during
   * an existing state transition».
   */
  const [openingPageId, setOpeningPageId] = useState<string | null>(null);

  // Emission hygiene state: skip viewport-only onChange ticks (the elements
  // array reference is stable across them) and remember the last selection to
  // drive selection-following without extra scans.
  const lastEmittedRef = useRef<SceneGateState>(emptySceneGate());
  const lastSelectionRef = useRef<unknown>(null);

  // In pages mode with NO host scene, the first artboard ships INSIDE
  // initialData — creating it post-mount raced Excalidraw's own hydration,
  // which replaced the scene and wiped the injected page.
  const [initialData] = useState<Canvas2Scene | null>(() => {
    const base: Canvas2Scene | null =
      initialScene ?? (pages ? (createBlankScene(pageSize, L.pages) as Canvas2Scene) : null);
    return {
      ...(base ?? {}),
      ...(base?.elements ? { elements: dropInvalidOrderKeys(base.elements) } : {}),
      appState: {
        // Object snapping on by default — the analogue of the Canva clone's
        // alignment guidelines. A stored scene's own appState still wins.
        objectsSnapModeEnabled: true,
        // Excalidraw draws frame outlines with ROUNDED corners (no public
        // radius knob). Pages must read as straight-edged sheets, so the
        // native outline is off and each page's locked "paper" rect (sharp
        // corners, hairline border) is the page's visual instead.
        // Al mirar (`viewMode`) sin el «Página N»: se fija ya aquí porque
        // Excalidraw aplica `initialData` después del primer efecto y lo pisaría.
        // Con páginas el rótulo lo pinta `PageActions` en HTML (número, nombre con
        // la letra del Studio, doble clic para renombrar): el de Excalidraw iba
        // en Helvetica gris y con los botones encima.
        frameRendering: { enabled: true, clip: true, name: !viewMode && !pages, outline: false },
        ...(pages ? textDefaults(firstPageWidth(base) ?? pageSize?.width ?? 1080) : {}),
        ...brandDefaults(brand),
        ...(base?.appState ?? {}),
        // La mesa: papel cálido (el escenario del Studio), no el gris acero de antes.
        ...(pages ? { viewBackgroundColor: mesaDelTema(theme) } : {}),
      },
    } as Canvas2Scene;
  });

  // Excalidraw monta y mete la escena del tirón, en la misma tarea: en un móvil
  // lento la pantalla se congelaba 1,5 s al abrir un diseño (studio#590). Con una
  // tarea en medio, el editor se ve primero y las páginas después.
  const [sceneAfterMount] = useState(
    () => () => new Promise<Canvas2Scene | null>((resolve) => setTimeout(() => resolve(initialData), 0)),
  );

  /**
   * ¿Queda por entrar la escena del host?
   *
   * Excalidraw aplica `initialData` de forma ASÍNCRONA (el prop admite incluso
   * una promesa), así que hay una ventana en la que el api ya existe, `onChange`
   * ya dispara y la escena TODAVÍA está vacía. Todo lo que mire la escena en esa
   * ventana llega a la conclusión contraria a la verdad.
   */
  const pendingHydration = useRef(((initialData?.elements as unknown[] | undefined)?.length ?? 0) > 0);

  // Al desmontar se suelta lo pendiente: es el último cambio, y el host lo
  // guarda al salir.
  const emitScene = useDebouncedCallback(
    (scene: Canvas2Scene) => {
      onSceneChange?.(scene);
    },
    changeDebounceMs,
    { flushOnUnmount: true },
  );

  // Pages init — driven by Excalidraw's FIRST onChange (which only fires once
  // hydration has committed; the old 100ms settle-poll guessed at timing), with
  // a bounded retry for scenes that never produce a change tick. Legacy
  // scenes get their paper sheets and flush packing in history-invisible
  // commits so the first Ctrl+Z can't undo the migration.
  useEffect(() => {
    if (!pages || !api || didInitPages.current) return;
    let unsub: (() => void) | null = null;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const run = () => {
      if (didInitPages.current) return;
      // DESTRUCTIVO si se salta: con la escena a medio hidratar `listPages` da
      // cero, se crea una página en blanco y ese commit —`updateScene` sustituye
      // la escena ENTERA— se lleva por delante el diseño que estaba entrando. El
      // autoguardado del host lo persistía acto seguido: así se vaciaron cuatro
      // componentes de la biblioteca (quedaron en marco + papel de 1080×1350).
      // Se espera al siguiente `onChange`, que ya trae la escena puesta.
      if (pendingHydration.current) {
        if (api.getSceneElements().length === 0) return;
        pendingHydration.current = false;
      }
      didInitPages.current = true;
      unsub?.();
      if (timer) clearTimeout(timer);
      const existing = listPages(api);
      if (existing.length === 0) {
        const id = addPage(api, pageSize, { capture: 'never', names: pageNames.current });
        setActivePageId(id);
        setOpeningPageId(id);
        return;
      }
      ensurePagePapers(api, 'never');
      relayoutPages(api, 'never', pageNames.current);
      // La página de apertura la pide el host (`initialPageIndex`, acotado a las
      // que hay). El actualizador solo decide la página activa —si algo eligió
      // una antes de llegar aquí, manda esa—; llevar la vista es cosa del efecto
      // de `openingPageId` (ver su comentario).
      const index = Number.isFinite(initialPageIndex) ? Math.trunc(initialPageIndex) : 0;
      const opening = existing[Math.max(0, Math.min(index, existing.length - 1))];
      setActivePageId((current) => current || opening.id);
      setOpeningPageId(opening.id);
    };
    /**
     * Reintento acotado en vez de un único plazo.
     *
     * El respaldo anterior disparaba una sola vez a los 1500 ms y, si la escena
     * seguía vacía, `run` volvía a salirse por la guarda de hidratación y ahí se
     * acababa todo: sin más `onChange` el editor se quedaba SIN NINGUNA página
     * —ni tira, ni acciones, ni forma de crear una— hasta recargar. Pasa cuando
     * el `editorConfig` guardado trae elementos que Excalidraw acaba
     * descartando al hidratar.
     *
     * Al vencer el plazo no se elige entre las dos malas salidas (crear encima,
     * que borraría el diseño si la hidratación llega tarde, o quedarse sin
     * páginas): se REPONEN los elementos que el host entregó y se inicializa
     * sobre ellos.
     */
    const RETRY_MS = 250;
    const DEADLINE_MS = 5000;
    let waited = 0;
    const tick = () => {
      run();
      if (didInitPages.current) return;
      waited += RETRY_MS;
      if (waited < DEADLINE_MS) {
        timer = setTimeout(tick, RETRY_MS);
        return;
      }
      pendingHydration.current = false;
      const rescue = (initialData?.elements ?? []) as readonly SceneElement[];
      if (rescue.length && api.getSceneElements().length === 0) {
        commitElements(api, rescue, 'never');
      }
      run();
    };
    unsub = api.onChange(run);
    timer = setTimeout(tick, RETRY_MS);
    return () => {
      unsub?.();
      if (timer) clearTimeout(timer);
    };
  }, [pages, api, initialPageIndex, pageSize, initialData]);

  /**
   * El salto de apertura: la vista va a la página que decidió la inicialización.
   *
   * Corre cuando React ya ha asentado el estado, fuera de todo render y fuera
   * del ciclo de Excalidraw. Para entonces la página existe aunque se haya
   * creado en esa misma inicialización (`addPage` escribe la escena en el
   * acto), y si el editor se desmonta entre medias el efecto no llega a correr:
   * no queda nada aplazado que cancelar a mano.
   */
  useEffect(() => {
    const live = apiRef.current;
    if (!live || !openingPageId) return;
    // Solo si la que se abre es la activa: cuando algo eligió otra página antes
    // de que la inicialización terminara, la vista se queda donde está.
    if (activePageId !== openingPageId) return;
    // En Presentación encuadra el propio espacio (para el hueco entre sus barras).
    if (slidesActiveRef.current) return;
    goToPage(live, openingPageId);
    // Depende SOLO de la página de apertura, que se fija una vez: con
    // `activePageId` entre las dependencias, cada vuelta a esa página repetiría
    // el salto.
  }, [openingPageId]);

  // Si se desplaza algo que contiene el lienzo, el puntero ya no cae donde parece.
  // Lo hace Excalidraw con `detectScroll`, pero busca al montar qué panel se
  // desplaza y para eso recoloca la página entera; escuchar a todos no cuesta nada.
  useEffect(() => {
    if (!api) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const onScroll = (event: Event) => {
      const root = rootRef.current;
      if (!root || event.target === root || !(event.target as Node).contains(root)) return;
      clearTimeout(timer);
      timer = setTimeout(() => api.refresh(), 100);
    };
    document.addEventListener('scroll', onScroll, { capture: true, passive: true });
    return () => {
      clearTimeout(timer);
      document.removeEventListener('scroll', onScroll, { capture: true });
    };
  }, [api]);

  // Al abrirse o cerrarse un panel del host al lado, el lienzo cambia de ancho y
  // Excalidraw deja la escena donde estaba: el panel tapaba media página. Se
  // mantiene el centro y, si la página activa cabía entera y ya no, se encuadra.
  // También al girar el teléfono: a lo ancho sigue cabiendo, pero a lo alto no.
  useEffect(() => {
    const root = rootRef.current;
    if (!api || !pages || !root || typeof ResizeObserver === 'undefined') return;
    // Las medidas de salida llegan con el primer aviso del observador: pedirlas aquí
    // obligaba a recolocar la página entera al montar.
    let width = 0;
    const isLow = () => root.clientHeight < EXCALIDRAW_MOBILE.landscapeHeight;
    let low = false;
    let fitted: boolean | null = null;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const fits = (viewWidth: number) => {
      const page = api.getSceneElements().find((e) => e.id === activePageIdRef.current);
      if (!page) return false;
      const { scrollX, zoom } = api.getAppState();
      const left = (page.x + scrollX) * zoom.value;
      const free = insetsRef.current ?? { left: 0, right: 0 };
      return left >= free.left - 1 && left + page.width * zoom.value <= viewWidth - free.right + 1;
    };
    const observer = new ResizeObserver(() => {
      const next = root.clientWidth;
      const delta = next - width;
      // A cero es que se ha escondido, no que se haya estrechado.
      if (!delta || !next || !width || slidesActiveRef.current) {
        if (next) width = next;
        // Al girar llegan varios avisos, y alguno solo de alto: con uno en espera, no se toca.
        if (next && !timer) low = isLow();
        return;
      }
      fitted ??= fits(width);
      width = next;
      const { scrollX, zoom } = api.getAppState();
      api.updateScene({
        appState: { scrollX: scrollX + delta / 2 / zoom.value },
        captureUpdate: CaptureUpdateAction.NEVER,
      });
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        timer = null;
        const was = fitted;
        fitted = null;
        const turned = low !== isLow();
        low = isLow();
        if (was && (turned || !fits(root.clientWidth)) && activePageIdRef.current) goToPage(api, activePageIdRef.current);
      }, 150);
    });
    observer.observe(root);
    return () => {
      observer.disconnect();
      if (timer) clearTimeout(timer);
    };
  }, [api, pages]);

  // Pulsar coge lo que se ve bajo el puntero, como en Canva: lo de encima
  // aunque haya otra cosa seleccionada debajo, lo de debajo si lo de encima
  // solo lo roza, lo pegado al borde de una página y no la página (ver
  // canvaPick.ts y core/pick.ts).
  useEffect(() => {
    const root = rootRef.current;
    if (!api || viewMode || !root) return;
    return installCanvaPick(root, api);
  }, [api, viewMode]);

  // Arrastrar como en Canva (ver canvaDrag.ts): Escape a mitad lo cancela sin
  // dejar paso de deshacer, y llevar algo al borde de la vista la desplaza.
  useEffect(() => {
    if (!api || viewMode) return;
    return installCanvaDrag(api);
  }, [api, viewMode]);

  // El teclado del lienzo también con el foco en la tira o en un panel (ver
  // keyRouting.ts): Ctrl+Z tras tocar una página, la T tras «+ página». Y pegar,
  // con el ratón en ellos.
  useEffect(() => {
    if (!api || viewMode) return;
    const canvas = () => rootRef.current?.querySelector<HTMLElement>('.excalidraw') ?? null;
    const offKeys = installKeyRouting(window, canvas, () => rootRef.current?.closest('.canvas2-workspace') ?? rootRef.current);
    const offPaste = installPasteRouting(window, canvas, () => {
      const { scrollX, scrollY, zoom, width, height, offsetLeft, offsetTop } = api.getAppState();
      const page = api.getSceneElements().find((e) => e.id === activePageIdRef.current);
      /** Lo que se ve de la página en ese sentido o, si no se ve nada, todo el lienzo. */
      const side = (start: number, size: number, view: number) => {
        const from = Math.max(0, start * zoom.value);
        const to = Math.min(view, (start + size) * zoom.value);
        return to > from ? { from, size: to - from } : { from: 0, size: view };
      };
      const x = side((page?.x ?? 0) + scrollX, page?.width ?? 0, width);
      const y = side((page?.y ?? 0) + scrollY, page?.height ?? 0, height);
      return { x: offsetLeft + x.from, y: offsetTop + y.from, width: x.size, height: y.size };
    });
    return () => {
      offKeys();
      offPaste();
    };
  }, [api, viewMode]);

  /**
   * Normalización continua de la fila de páginas.
   *
   * `relayoutPages` solo corría al abrir, así que todo lo que pasara después se
   * quedaba: un marco dibujado con la herramienta de Excalidraw (la tecla `F`
   * sigue viva) entraba como página fantasma —sin papel, sin nombre de página y
   * sin renumerar— y una página arrastrada fuera de la fila no volvía nunca.
   *
   * Va con retardo y por el flanco de salida: mientras se arrastra, `onChange`
   * no para de disparar y el temporizador se reinicia, así que la página no se
   * recoloca bajo el cursor sino al soltar. Los commits son invisibles al
   * historial: es la forma canónica de la escena, no una edición del usuario.
   */
  /**
   * ¿Está pulsado el botón principal, o el dedo? `cursorButton` no lo dice: con el
   * botón derecho o con dos dedos, Excalidraw lo deja en `down` después de soltar.
   */
  const pressing = useRef(false);
  useEffect(() => {
    const down = (e: PointerEvent) => { if (e.button === 0 && e.isPrimary !== false) pressing.current = true; };
    const up = (e: Event) => { if ((e as PointerEvent).isPrimary !== false) pressing.current = false; };
    window.addEventListener('pointerdown', down, true);
    const ends = ['pointerup', 'pointercancel', 'blur'];
    for (const end of ends) window.addEventListener(end, up, true);
    return () => {
      window.removeEventListener('pointerdown', down, true);
      for (const end of ends) window.removeEventListener(end, up, true);
    };
  }, []);
  // Las opciones de lo elegido que no caben en su fila: con la rueda de siempre
  // también, que un ratón no tiene la de lado. (`onWheel` de React es pasivo.)
  useEffect(() => {
    const root = rootRef.current;
    const wheel = (e: WheelEvent) => {
      const row = (e.target as Element).closest?.('.selected-shape-actions .Island');
      if (!row || row.scrollWidth <= row.clientWidth || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
      e.preventDefault();
      row.scrollLeft += e.deltaY;
    };
    root?.addEventListener('wheel', wheel, { passive: false });
    return () => root?.removeEventListener('wheel', wheel);
  }, []);
  const normalizePages = useDebouncedCallback(() => {
    const live = apiRef.current;
    // A medio gesto no: al soltar vuelve a llamarse. Un marco dibujado despacio
    // se cambiaba por otro bajo el ratón y se quedaba de página de 0×0.
    if (!live || !didInitPages.current || pressing.current) return;
    ensurePagePapers(live, 'never');
    relayoutPages(live, 'never', pageNames.current);
  }, 600);

  useEffect(() => {
    // En solo lectura no hay nada que se pueda salir de la fila, y la migración
    // de una escena antigua ya la hace la inicialización de arriba: normalizar
    // aquí solo emitiría cambios de escena en una sesión que no edita.
    if (!pages || !api || viewMode) return;
    return api.onChange(() => {
      // El papel no espera al normalizador: lo que se suelta en otra página
      // queda debajo del papel nuevo y desaparecía 600 ms (o más, si el ratón
      // seguía moviéndose). Se hunde en cuanto se suelta; mientras se arrastra
      // no, que un commit a medio gesto le cambia la escena a Excalidraw.
      if (didInitPages.current && !pressing.current && hasRaisedPaper(api.getSceneElements())) {
        ensurePagePapers(api, 'never');
      }
      normalizePages();
    });
  }, [pages, api, viewMode, normalizePages]);

  // Con páginas, Excalidraw no pinta el «Página N» de cada hoja: al editar lo
  // pone `PageActions` en HTML y al mirar no va ninguno (la pieza se lee como
  // pieza). Es estado de vista (no se guarda: `onSceneChange` solo lleva el
  // fondo) y no entra en el historial. Se reafirma porque un `initialData` que
  // traiga su propio `frameRendering` lo pisaría. El contorno va escrito, no
  // copiado: si la escena aún está entrando, lo leído es el de fábrica.
  useEffect(() => {
    if (!pages || !api) return;
    const current = api.getAppState()?.frameRendering;
    if (!current || current.name === false) return;
    api.updateScene({
      appState: { frameRendering: { ...current, name: false, outline: false } },
      captureUpdate: CaptureUpdateAction.NEVER,
    });
  }, [pages, api, viewMode]);

  // Si la página activa deja de existir (deshacer la que se acaba de añadir), se
  // elige la que se ve y se lleva la vista a ella: se quedaba sin ninguna, en un
  // hueco vacío. Presentación lo hace por su cuenta (`useDeck`).
  useEffect(() => {
    if (!pages || !api) return;
    let seen: unknown = null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const gone = () => {
      const id = activePageIdRef.current;
      return Boolean(id) && didInitPages.current && !slidesActiveRef.current && !api.getSceneElements().some((e) => e.id === id);
    };
    const unsub = api.onChange((elements) => {
      if (elements === seen) return;
      seen = elements;
      if (!gone()) return;
      // En la siguiente vuelta: quien borra una página ya elige la que sigue.
      clearTimeout(timer);
      timer = setTimeout(() => {
        const list = gone() ? listPages(api) : [];
        if (!list.length) return;
        // El papel de la que se ha ido, ya: llevar la vista retrasa el normalizador.
        ensurePagePapers(api, 'never');
        const next = pageInView(api.getSceneElements(), getVisibleSceneBounds(api.getAppState()), null) ?? list[list.length - 1].id;
        elegirPagina(next);
        goToPage(api, next);
      });
    });
    return () => { unsub(); clearTimeout(timer); };
  }, [pages, api, elegirPagina]);

  // Viewport-following: after a pan/zoom settles, the page occupying the most
  // visible area becomes the active page — so Exportar/Texto/Fondo/Tamaño act
  // on what the user is LOOKING at, not on the last-clicked chip.
  useEffect(() => {
    if (!pages || !api) return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const unsub = api.onScrollChange(() => {
      // En Presentación la activa la elige la tira, no lo que se ve: acercarse
      // a un borde no puede cambiar de diapositiva.
      if (slidesActiveRef.current) return;
      if (timer) clearTimeout(timer);
      const salto = saltosRef.current;
      timer = setTimeout(() => {
        // Armado antes de un salto pedido: lo decide el salto (ver `saltosRef`).
        if (saltosRef.current !== salto) return;
        // La activa se queda si se ve entera o tanto como la que más
        // (`pageInView`): saltar a una página con la tira no puede devolver la
        // activa a la vecina 150 ms después.
        const id = pageInView(
          api.getSceneElements(),
          getVisibleSceneBounds(api.getAppState()),
          activePageIdRef.current,
        );
        if (id) setActivePageId((current) => (current === id ? current : id));
      }, 150);
    });
    return () => {
      unsub();
      if (timer) clearTimeout(timer);
    };
  }, [pages, api]);

  // Keyboard page navigation: PageUp/PageDown cycle pages (skipped while a
  // text element is being edited or focus sits in a form field).
  useEffect(() => {
    if (!pages || !api) return;
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key !== 'PageUp' && ev.key !== 'PageDown') return;
      const target = ev.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
      ) {
        return;
      }
      const appState = api.getAppState() as { editingTextElement?: unknown };
      if (appState.editingTextElement) return;
      const list = listPages(api);
      if (list.length < 2) return;
      ev.preventDefault();
      // La página siguiente se calcula AQUÍ, en el manejador, y no dentro del
      // actualizador de `setActivePageId`: llevar la vista es un efecto, y un
      // actualizador se ejecuta mientras React renderiza (dos veces en
      // desarrollo). Es el mismo aviso que daba abrir un diseño (ver
      // `openingPageId`). La referencia se adelanta para que dos pulsaciones
      // seguidas, antes de que React repinte, avancen dos páginas.
      const idx = Math.max(0, list.findIndex((p) => p.id === activePageIdRef.current));
      const step = ev.key === 'PageDown' ? 1 : -1;
      const next = list[(idx + step + list.length) % list.length];
      elegirPagina(next.id);
      if (!slidesActiveRef.current) goToPage(api, next.id);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [pages, api]);

  const workspacePanels: WorkspacePanel[] = [];
  if (!viewMode && componentsPanel) workspacePanels.push({ id: 'components', title: L.components.title, content: componentsPanel });
  if (!viewMode && api) {
    // «Elementos» y «Texto» repetían la barra de herramientas de arriba: en la
    // vista Excalidraw sobran. Las otras vistas los conservan porque su barra
    // se esconde o cambia de sitio.
    if (layoutWorkspace !== 'excalidraw') {
      workspacePanels.push({ id: 'elements', title: L.workspace.elements,
        content: <InsertPanel api={api} pageId={activePageId} labels={L} tools={layoutWorkspace === 'design'}
          onInsertImage={slidesHost?.onInsertImage} /> });
      workspacePanels.push({ id: 'text', title: L.workspace.text,
        content: <InsertPanel api={api} pageId={activePageId} text labels={L}
          families={{ heading: brand.headingFamily, body: brand.bodyFamily }} /> });
    }
  }
  if (!viewMode && library) workspacePanels.push({ id: 'library', title: L.workspace.files, content: library });
  if (!viewMode && api && brandKit) workspacePanels.push({ id: 'brand', title: L.workspace.brand,
    content: <BrandGallery api={api} activePageId={activePageId} brandKit={brandKit} theme={theme} labels={L} embedded /> });
  if (!viewMode && api && pages) workspacePanels.push({ id: 'design', title: L.workspace.page,
    content: <DesignPanel api={api} activePageId={activePageId} theme={theme} brandKit={brandKit} labels={L}
      brand={false} compact={layoutWorkspace === 'advanced' && !narrow} allPages={slidesActive} /> });
  if (!viewMode && agentPanel) workspacePanels.push({ id: 'agent', title: L.dock.agent, content: agentPanel });
  if (!viewMode && api && layers && pages) workspacePanels.push({ id: 'layers', title: L.dock.layers,
    content: <LayersPanel api={api} activePageId={activePageId} theme={theme} labels={L} embedded /> });
  // Los del host (Comentarios, IA…), tras los nuestros: copia, que el array
  // del host no se toca. Van también al mirar o comentar.
  for (const panel of hostPanels ?? []) workspacePanels.push({ ...panel });
  for (const panel of workspacePanels) panel.icon ??= <WorkspaceIcon name={panel.id} />;
  // Presentación, al mirar: la tira enseña los mismos paneles que al editar,
  // apagados (sin contenido). Solo allí: los otros espacios los pintarían.
  const slidesPanels: WorkspacePanel[] = viewMode && api
    ? [
      ...([
        componentsPanel ? { id: 'components', title: L.components.title } : null,
        { id: 'elements', title: L.workspace.elements },
        { id: 'text', title: L.workspace.text },
        library ? { id: 'library', title: L.workspace.files } : null,
        brandKit ? { id: 'brand', title: L.workspace.brand } : null,
        pages ? { id: 'design', title: L.workspace.page } : null,
        agentPanel ? { id: 'agent', title: L.dock.agent } : null,
        layers && pages ? { id: 'layers', title: L.dock.layers } : null,
      ].filter((p): p is { id: string; title: string } => Boolean(p))
        .map((p) => ({ ...p, content: null, locked: true, icon: <WorkspaceIcon name={p.id} /> }))),
      ...workspacePanels,
    ]
    : workspacePanels;

  const panelActions = viewMode ? undefined
    : hostActions.map(action => ({ ...action, icon: action.icon ?? <WorkspaceIcon name="library" /> }));
  const modeSwitch = modeControl ? <ModeSwitch {...modeControl} theme={theme} narrow={narrow} labels={L.mode} /> : null;
  // Presentación tiene su barra; en móvil, Excalidraw pinta duplicar y borrar abajo.
  const floating = api && !viewMode && !narrow;

  return (
    <WorkspaceLayout className={className} workspace={layoutWorkspace}
      panels={workspacePanels} narrow={narrow} actions={panelActions} chrome={chrome}
      theme={theme} labels={L} openPanel={openPanel} onOpenPanelChange={setOpenPanel}>
    <div
      ref={rootRef}
      data-canvas2=""
      data-canvas2-theme={theme}
      data-canvas2-narrow={narrow ? '' : undefined}
      // Al mirar o comentar el menú de arriba a la izquierda lleva solo lo que no edita.
      data-canvas2-readonly={viewMode ? '' : undefined}
      data-canvas2-no-embeds={embeds ? undefined : ''}
      data-canvas2-artboards={pages ? '' : undefined}
      style={{ position: 'relative', width: '100%', height: '100%' }}
      // Buscar y Ayuda no se ofrecen: su atajo no puede abrirlos por detrás. En
      // captura, antes que Excalidraw. Presentación sí tiene su buscador.
      onKeyDownCapture={(e) => {
        placeZoomKey(e.nativeEvent);
        if ((!slidesActive && isRetiredShortcut(e.nativeEvent)) || (pages && isClearCanvas(e.nativeEvent))) e.stopPropagation();
        if (e.key === 'Escape' && api && !isTypingTarget(e.target) && !api.getAppState().openPopup && leaveGroup(api)) e.stopPropagation();
      }}
      // Soltar desde la biblioteca. Se escucha en el envoltorio y no dentro de
      // Excalidraw porque su lienzo ya tiene su propio manejador de drop (para
      // ficheros del sistema) y no admite tipos ajenos.
      // FASE DE CAPTURA, a propósito: el manejador de suelte de Excalidraw está
      // en un div HIJO, así que en la fase de burbuja va PRIMERO y ya habría
      // metido la imagen como base64 dentro de la escena. Capturando arriba y
      // cortando la propagación, Excalidraw ni se entera.
      onDragOverCapture={(e) => {
        if (!onFilesDrop || viewMode) return;
        if (!Array.from(e.dataTransfer.types ?? []).includes('Files')) return;
        if (!isOverCanvas(e.target)) return;
        e.preventDefault();
        e.stopPropagation();
        e.dataTransfer.dropEffect = 'copy';
      }}
      onDropCapture={(e) => {
        if (!onFilesDrop || viewMode || !isOverCanvas(e.target)) return;
        // Solo imágenes. Un `.excalidraw` o un PDF sigue su camino hasta
        // Excalidraw, que sabe qué hacer con ellos y nosotros no.
        const imagenes = Array.from(e.dataTransfer.files ?? []).filter((f) =>
          f.type.startsWith('image/'),
        );
        if (imagenes.length === 0) return;
        e.preventDefault();
        e.stopPropagation();
        const at = scenePointOf(e);
        if (!at) return;
        onFilesDrop(imagenes, at);
      }}
      onDragOver={(e) => {
        if (!onMediaDrop || viewMode) return;
        if (!e.dataTransfer.types.includes(mediaDropType)) return;
        if (!isOverCanvas(e.target)) {
          if (swapTarget) setSwapTarget(null);
          return;
        }
        e.preventDefault();
        // NO se fija 'copy' a secas: si el origen marcó el arrastre solo como
        // 'move', pedir 'copy' lo anula y el navegador ya no emite `drop` —
        // sueltas y no pasa nada, sin error y sin pista. Ver `copyDropEffect`.
        e.dataTransfer.dropEffect = copyDropEffect(e.dataTransfer.effectAllowed);
        // Mayúsculas sostenido = sustituir la imagen de debajo en vez de añadir
        // otra encima. Se calcula en CADA `dragover` (y no solo al soltar)
        // porque un modificador que no se ve no lo descubre nadie: el marco que
        // se dibuja sobre la imagen candidata ES la forma de enterarse de que
        // existe el gesto.
        //
        // Solo se avisa a React cuando cambia la imagen apuntada: `dragover` se
        // dispara con cada temblor del ratón y `hitAt` devuelve un objeto nuevo
        // cada vez, así que sin la comparación por id esto repintaba el editor
        // entero durante todo el arrastre.
        const hit = hitAt(e);
        setSwapTarget((prev) => (prev?.id === hit?.id ? prev : hit));
      }}
      // Salir del envoltorio con el arrastre puesto tiene que apagar el marco;
      // si no, se queda encendido sobre una imagen que ya no es el destino.
      onDragLeave={(e) => {
        if (swapTarget && !e.currentTarget.contains(e.relatedTarget as Node | null)) {
          setSwapTarget(null);
        }
      }}
      onDrop={(e) => {
        if (!onMediaDrop || viewMode) return;
        setSwapTarget(null);
        // Los paneles (tira de páginas, dock, biblioteca) viven DENTRO de este
        // mismo envoltorio, así que sin este filtro soltar sobre uno de ellos
        // contaba como soltar en el lienzo y la imagen aparecía en el punto de
        // la escena que hubiera detrás del panel — casi siempre fuera de toda
        // página. Al no marcar el `dragover`, además, el cursor ya avisa de que
        // ahí no se puede soltar.
        if (!isOverCanvas(e.target)) return;
        const payload = e.dataTransfer.getData(mediaDropType);
        if (!payload) return;
        e.preventDefault();
        const at = scenePointOf(e);
        if (!at) return;
        const hit = e.shiftKey ? hitAt(e) : null;
        onMediaDrop(payload, at, hit ? { replaceElementId: hit.id } : undefined);
      }}
    >
      <Excalidraw
        initialData={sceneAfterMount}
        detectScroll={false}
        viewModeEnabled={viewMode}
        // Al abrir para editar, el teclado ya es del lienzo: la T, Ctrl+Z o Supr
        // sin un clic antes en él, como en Canva.
        autoFocus={!viewMode}
        gridModeEnabled={layoutWorkspace === 'advanced' || slidesActive ? false : undefined}
        langCode={langCode}
        aiEnabled={false}
        UIOptions={{
          canvasActions: { saveAsImage: nativeImageExport },
          dockedSidebarBreakpoint,
          canvasOffsets,
          hostFonts,
          // Opciones nuestras (vendor/EXCALIDRAW.md): fuera la Ayuda de abajo a la
          // derecha, las pistas de lienzo infinito y el botón de su Biblioteca. Su
          // barra lateral se queda: el buscador del menú se abre en ella.
          helpButton: false,
          hints: false,
          defaultSidebarTrigger: false,
        }}
        // También nuestra: seleccionar no es un paso de deshacer, como en Canva.
        historyIgnoresSelection
        {...(sceneTheme ? { theme: sceneTheme } : {})}
        onLinkOpen={onLinkOpen}
        validateEmbeddable={embeds ? undefined : false}
        onPaste={(data) => {
          if (pages && data.text && apiRef.current) keepPastedTextInPage(apiRef.current, activePageIdRef.current);
          return true;
        }}
        excalidrawAPI={(instance) => {
          apiRef.current = instance;
          setApi(instance);
          onReady?.(instance, {
            flushSceneChange: emitScene.flush,
            opensInSlides: () => opensInSlidesRef.current,
            withWorkspace: (scene) => withSceneWorkspace(scene, opensInSlidesRef.current),
            changeFromHost: (change) => {
              const pageIds = () => instance.getSceneElements().filter((e) => e.type === 'frame').map((e) => e.id);
              const before = new Set(pageIds());
              change();
              for (const id of pageIds()) if (!before.has(id)) hostPagesRef.current.add(id);
            },
          });
        }}
        onChange={(elements, appState, files) => {
          // Selection-following (pages mode): selecting an element activates
          // its page. Guarded by reference identity — cheap on every tick.
          if (pages && appState.selectedElementIds !== lastSelectionRef.current) {
            lastSelectionRef.current = appState.selectedElementIds;
            const selected = Object.keys(appState.selectedElementIds).find(
              (id) => appState.selectedElementIds[id],
            );
            if (selected) {
              const el = elements.find((e) => e.id === selected);
              const frameId = el ? (el.type === 'frame' ? el.id : el.frameId) : null;
              if (frameId) {
                setActivePageId((current) => (current === frameId ? current : frameId));
              }
            }
          }

          if (!onSceneChange) return;
          // Content gate: viewport-only ticks (pan/zoom/selection) keep the
          // elements array AND every version, so nothing to persist. The array
          // alone is not enough: an arrow-key nudge mutates in place—same
          // array, new versions—and was never emitted (`sceneGate.ts`).
          // La mesa oscura es solo de la vista: se guarda la clara, y cambiar de
          // tema no cuenta como cambio del diseño.
          const bg = mesaGuardada(appState.viewBackgroundColor);
          const gate = sceneChange(lastEmittedRef.current, elements, bg);
          if (!gate) return;
          lastEmittedRef.current = gate;

          // Persistence-ready snapshot: no deleted-element tombstones, and the
          // files map pruned to images that still exist (dead dataURLs
          // otherwise accumulate forever and bloat every save).
          const live = getNonDeletedElements(elements as readonly SceneElement[]);
          const referenced = new Set(
            live
              .filter(
                (e): e is SceneElement & { fileId: string } =>
                  e.type === 'image' && Boolean((e as { fileId?: unknown }).fileId),
              )
              .map((e) => e.fileId),
          );
          const prunedFiles = files
            ? Object.fromEntries(Object.entries(files).filter(([id]) => referenced.has(id)))
            : files;
          emitScene(withSceneWorkspace({
            elements: live,
            appState: { viewBackgroundColor: bg },
            files: prunedFiles,
          } as Canvas2Scene, opensInSlidesRef.current));
        }}
      >
        {/* Fondo de página, tamaño, insertar texto y exportación.
            Como hijo de <Excalidraw> SUSTITUYE el menú de fábrica, así que
            CanvasMenu repone los items de serie que se conservan.

            Se monta SIN esperar a `api`: Excalidraw dibuja su propio menú de
            respaldo mientras no hay un hijo que lo sustituya, y como `api` solo
            llega en un render posterior se acababan viendo DOS hamburguesas. */}
          <CanvasMenu
            pages={pages}
            workspace={workspace}
            onWorkspaceChange={changeWorkspace}
            api={api}
            activePageId={activePageId}
            viewMode={viewMode}
            narrow={narrow}
            hydrateFiles={hydrateFiles}
            // Las mismas familias (ya con su alias) que se declaran en
            // pantalla, embebidas también en el SVG exportado.
            fontFaces={fuentes.faces}
            onSaveComponent={onSaveComponent}
            onImportSlides={importSlides.open}
            slidesTight={tightForSlides}
            themeChoice={themeChoice}
            labels={L}
            lang={langCode}
            title={slidesHost?.title}
            onExporting={onExporting}
            onExported={onExported}
            onExportError={onExportError}
            saveFile={saveFile}
            saveFolder={saveFolder}
          />
          {/* Supr con páginas en la selección: las borra enteras (ver pageDeleteGuard). */}
          <PageDeleteGuard api={api} enabled={Boolean(pages) && !viewMode} />
      </Excalidraw>
      {/* Marco de «suelta aquí y sustituyo esta». Es lo ÚNICO que anuncia que
          Mayúsculas + soltar hace algo distinto: un modificador sin señal en
          pantalla no lo encuentra nadie. Se dibuja sobre la imagen candidata,
          convirtiendo su rectángulo de escena a pantalla en cada render
          (`(escena + scroll) × zoom`, ya relativo a este envoltorio porque el
          contenedor de Excalidraw lo llena por completo). */}
      {swapTarget && api ? (
        (() => {
          const s = api.getAppState();
          const z = s.zoom.value;
          const acento = palette[theme ?? 'light'].active;
          return (
            <div
              data-testid="canvas2-swap-target"
              style={{
                position: 'absolute',
                left: (swapTarget.x + s.scrollX) * z,
                top: (swapTarget.y + s.scrollY) * z,
                width: swapTarget.width * z,
                height: swapTarget.height * z,
                border: `2px solid ${acento}`,
                borderRadius: 0,
                background: `${acento}29`,
                pointerEvents: 'none',
                zIndex: 90,
              }}
            />
          );
        })()
      ) : null}
      {/* Selector del fotograma de portada: aparece al seleccionar un vídeo. */}
      <VideoFramePicker
        api={api}
        theme={theme}
        viewMode={viewMode}
        labels={L}
        resolveVideoSrc={resolveVideoSrc}
        releaseVideoSrc={releaseVideoSrc}
        onPickFrame={onPickVideoFrame}
      />
      {/* En Presentación la tira de páginas es la de diapositivas (SlidesWorkspace). */}
      {pages && api && !slidesActive && (narrow || layoutWorkspace !== 'advanced') && (
        <PageNavigator
          api={api}
          theme={theme}
          viewMode={viewMode}
          activeId={activePageId}
          onActiveChange={elegirPagina}
          pageSize={pageSize}
          thumbnails={pageThumbnails}
          thumbnailFiles={pageThumbnailFiles}
          hydrateThumbnailFiles={hydrateThumbnails ?? hydrateFiles}
          labels={L}
        />
      )}
      {api && layoutWorkspace === 'advanced' && !narrow ? (
        <AdvancedChrome api={api} root={rootRef} labels={L} pages={Boolean(pages)} pageSize={pageSize}
          activePageId={activePageId} onActiveChange={elegirPagina} viewMode={viewMode} />
      ) : null}
      {floating && layoutWorkspace !== 'advanced' ? <ObjectActions api={api} root={rootRef} labels={L} /> : null}
      {floating && layoutWorkspace === 'design' ? <>
        <DrawingDone api={api} labels={L} />
        <ToolbarSlot root={rootRef} selector=".layer-ui__wrapper__footer-left section"><HandButton api={api} labels={L} /></ToolbarSlot>
      </> : null}
      {/* Móvil: los paneles se abren desde la barra de abajo de Excalidraw. */}
      {narrow && workspacePanels.length > 0 ? (
        <ToolbarSlot root={rootRef} selector=".App-bottom-bar .App-toolbar-content">
          <button type="button" className="canvas2-panels-button" title={L.workspace.panelsButton}
            aria-label={L.workspace.panelsButton} aria-expanded={Boolean(openPanel)}
            onClick={() => {
              // Con el menú ☰ abierto la hoja no se ve (workspaces.css): se cierra él y sale ella.
              const menuOpen = Boolean(api?.getAppState().openMenu);
              if (menuOpen) api?.updateScene({ appState: { openMenu: null } });
              setOpenPanel((current) => (current && !menuOpen ? null
                : (workspacePanels.find((panel) => panel.id === 'design') ?? workspacePanels[0]).id));
            }}>
            {L.workspace.panelsButton}
          </button>
        </ToolbarSlot>
      ) : null}
      {/* En Presentación, a la izquierda de la tira de paneles (y del panel
          abierto): `--slides-right` lo fija el espacio. */}
      {rightEdge && !narrow ? (
        <div
          data-canvas2-right-edge=""
          style={{
            position: 'absolute',
            right: slidesActive ? 'var(--slides-right, 0px)' : 'var(--c2-right, 0px)',
            top: '50%',
            transform: 'translateY(-50%)',
            zIndex: 100,
            display: 'flex',
            alignItems: 'center',
          }}
        >
          {rightEdge}
        </div>
      ) : null}
      {slidesActive && api ? (
        <SlidesWorkspace
          api={api}
          rootRef={rootRef}
          activePageId={activePageId}
          onActiveChange={elegirPagina}
          hostPages={hostPagesRef}
          panels={slidesPanels}
          labels={L}
          pageSize={pageSize}
          thumbnailFiles={pageThumbnailFiles}
          hydrateFiles={hydrateFiles}
          fontFaces={fuentes.faces}
          viewMode={viewMode}
          workspace={workspace}
          onWorkspaceChange={changeWorkspace}
          workspaces={CANVAS_WORKSPACES}
          mesa={mesaDelTema(theme)}
          onSaveComponent={onSaveComponent}
          onImportSlides={importSlides.open}
          host={slidesHost}
          onExported={onExported}
          onExportError={onExportError}
          saveFile={saveFile}
          saveFolder={saveFolder}
          lang={langCode}
          openPanel={openPanel}
          onOpenPanelChange={setOpenPanel}
          modeSwitch={modeSwitch}
        />
      ) : null}
      {importSlides.node}
      {stageOverlay && !narrow ? <div className="canvas2-stage-overlay">{stageOverlay}</div> : null}
      {slidesActive ? null : modeSwitch}
      {pages && api && !viewMode && !slidesActive && (
        <PageActions
          api={api}
          activePageId={activePageId}
          theme={theme}
          onActiveChange={elegirPagina}
          narrow={narrow}
          coveredTop={chrome.coveredTop}
          labels={L}
        />
      )}
    </div>
    </WorkspaceLayout>
  );
}

/** Backwards-compatible alias — the bare wrapper is now a controlled editor. */
export const Canvas2 = Canvas2Editor;

export default Canvas2Editor;
