'use client';

import { useEffect, useRef, useState } from 'react';
import { MainMenu, type ExcalidrawImperativeAPI } from '../../core/excal';
import { listPages, goToPage, type PageInfo } from '../../core/pages';
import { convertToPages, looseElements } from '../../core/paginate';
import { runCanvasExport, type ExportKind, type SaveFile, type SaveFolder } from '../shared/exportActions';
import type { FilesMap } from '../hooks/pageThumbnails';
import type { SvgFontFace } from '../../core/svgFonts';
import { mergeLabels, type Canvas2Labels, type PartialLabels } from '../shared/labels';
import { CANVAS_WORKSPACES, type CanvasWorkspace } from '../workspaces/types';
import { WorkspaceThumb } from '../workspaces/WorkspaceThumb';

/**
 * Menú principal del editor: acciones de DOCUMENTO —convertir en páginas,
 * insertar texto, guardar como componente y exportar.
 *
 * Fondo y tamaño de la página estuvieron aquí y se han ido a la pestaña Diseño
 * del dock: son ajustes de UNA página y se buscan mirándola, no dentro de un
 * icono sin rótulo en la esquina opuesta.
 *
 * Ojo al montarlo: pasar un <MainMenu> como hijo de <Excalidraw> SUSTITUYE el
 * menú de fábrica entero, no le añade cosas. Por eso abajo se reponen a mano los
 * items de serie que merece la pena conservar.
 */

export interface CanvasMenuProps {
  /** Use the page actions, or retain the standard scene menu for a free canvas. */
  pages?: boolean;
  workspace?: CanvasWorkspace;
  onWorkspaceChange?: (workspace: CanvasWorkspace) => void;
  /** Puede llegar null en el primer render: ver el comentario del montaje en Canvas2. */
  api: ExcalidrawImperativeAPI | null;
  /** Página activa, gobernada por Canvas2Editor. */
  activePageId?: string | null;
  /** En modo lectura solo queda exportar: nada que mute el documento. */
  viewMode?: boolean;
  /** En móvil lleva también la mano y el candado, que no caben a la vista. */
  narrow?: boolean;
  /**
   * Trae el mapa de ficheros hidratado justo antes de exportar.
   *
   * Con imágenes remotas el canvas queda contaminado y `toBlob` muere con
   * SecurityError. Antes eso se resolvía ESCONDIENDO el grupo Exportar y
   * dejando el botón bueno en una barra aparte del host — o sea que exportar
   * estaba en el menú salvo justo cuando hacía falta.
   *
   * Se pide en el momento, y no se recibe un mapa ya hecho, porque uno
   * publicado hace diez segundos no incluiría una imagen añadida después: el
   * export saldría incompleto sin avisar.
   */
  hydrateFiles?: (opts?: { output?: 'blob' | 'dataurl' }) => Promise<FilesMap>;
  /**
   * Tipografías de la marca, para embeberlas en el SVG. Excalidraw mete las que
   * tiene REGISTRADAS, no las que sustituimos por `@font-face`, así que sin esto
   * un SVG abierto en otro equipo sale con la fuente de serie (ver svgFonts.ts).
   */
  fontFaces?: readonly SvgFontFace[];
  /** "Guardar página como componente" — la subida la hace el host. */
  onSaveComponent?: () => void;
  /** «Importar diapositivas…»: solo si el host sabe hacerlo. */
  onImportSlides?: () => void;
  /** Presentación no cabe: su entrada lo dice en vez de no hacer nada. */
  slidesTight?: boolean;
  /**
   * El tema del lienzo, elegido aquí y guardado por el host. Sin él, no hay
   * grupo: el tema lo manda el host por `theme` y Excalidraw no lo cambia.
   */
  themeChoice?: CanvasThemeChoice;
  /** Nombre del diseño: el de los ficheros que se exportan. */
  title?: string;
  /** Empieza o acaba de exportar: el menú ya está cerrado, y con muchas páginas tarda. */
  onExporting?: (busy: boolean) => void;
  /** Lo exportado, con sus nombres, para que el host diga que está y dónde. */
  onExported?: (files: string[]) => void;
  onExportError?: (error: unknown) => void;
  /** Quién guarda lo exportado; `null` esconde Exportar. Ver `Canvas2EditorProps`. */
  saveFile?: SaveFile | null;
  /** Ver `Canvas2EditorProps.saveFolder`. */
  saveFolder?: SaveFolder;
  /** Textos, inyectados por el host (ver labels.ts). */
  labels?: PartialLabels;
  /** Idioma de los textos al exportar a PowerPoint (`es-ES`). */
  lang?: string;
}

/** «Como la app», claro u oscuro: lo que elige la persona, no el tema pintado. */
export type CanvasThemeChoiceValue = 'app' | 'light' | 'dark';
export interface CanvasThemeChoice {
  value: CanvasThemeChoiceValue;
  onChange: (value: CanvasThemeChoiceValue) => void;
}

export function CanvasMenu({
  pages: pageMode = true,
  workspace = 'excalidraw',
  onWorkspaceChange,
  api,
  activePageId,
  viewMode = false,
  narrow = false,
  hydrateFiles,
  fontFaces,
  onSaveComponent,
  onImportSlides,
  slidesTight = false,
  themeChoice,
  title,
  onExporting,
  onExported,
  onExportError,
  saveFile,
  saveFolder,
  labels: labelsProp,
  lang,
}: CanvasMenuProps) {
  const L = mergeLabels(labelsProp);
  // El tema del lienzo (Olis, 06/11: sale del engranaje de la barra del host).
  // Un desplegable: se toca una vez y no merece tres líneas (Oliver, 22/12).
  const themeItems = themeChoice ? (
    <MainMenu.ItemCustom className="canvas2-menu-theme">
      <label>
        <span>{L.workspace.theme}</span>
        <select value={themeChoice.value} onChange={(e) => themeChoice.onChange(e.target.value as CanvasThemeChoiceValue)}>
          <option value="app">{L.workspace.themeApp}</option>
          <option value="light">{L.workspace.themeLight}</option>
          <option value="dark">{L.workspace.themeDark}</option>
        </select>
      </label>
    </MainMenu.ItemCustom>
  ) : null;
  // También al mirar: cambiar de espacio no toca el diseño. Cada uno, con su
  // dibujo y lo que cambia: el nombre solo no lo decía.
  const hints: Record<CanvasWorkspace, string> = {
    excalidraw: L.workspace.excalidrawHint,
    design: L.workspace.designHint,
    advanced: L.workspace.advancedHint,
    slides: slidesTight ? L.workspace.slidesTight : L.workspace.slidesHint,
  };
  const workspaceItems = onWorkspaceChange ? (
    <MainMenu.Group title={L.workspace.label} className="canvas2-menu-group">
      {CANVAS_WORKSPACES.map((value) => (
        <MainMenu.Item key={value} className="canvas2-menu-workspace" role="menuitemradio" aria-checked={workspace === value}
          aria-label={L.workspace[value]} aria-description={hints[value]}
          selected={workspace === value} onSelect={() => onWorkspaceChange(value)}>
          <WorkspaceThumb workspace={value} />
          <span className="canvas2-menu-workspace-text">
            <b>{L.workspace[value]}</b>
            <small>{hints[value]}</small>
          </span>
          <i className="canvas2-menu-dot" aria-hidden="true" />
        </MainMenu.Item>
      ))}
    </MainMenu.Group>
  ) : null;
  // El nombre de la página acaba en el del fichero exportado: el de una página
  // sin nombre sale del host. Por referencia, para que la suscripción de abajo
  // no dependa de las etiquetas.
  const pageNames = useRef(L.pages);
  pageNames.current = L.pages;
  const [pages, setPages] = useState<PageInfo[]>(() => (api ? listPages(api, L.pages) : []));
  const [loose, setLoose] = useState(0);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState(false);

  const activePage = pages.find((p) => p.id === activePageId) ?? null;

  // El menú se abre y se cierra, pero mientras está abierto la escena puede
  // cambiar (deshacer, otra pestaña). Suscribirse es más barato que recalcular
  // la lista en cada render del editor.
  useEffect(() => {
    if (!api) return;
    const refresh = () => {
      setPages(listPages(api, pageNames.current));
      setLoose(looseElements(api.getSceneElements()).length);
    };
    refresh();
    return api.onChange(refresh);
  }, [api]);

  const runExport = async (kind: ExportKind) => {
    if (!api || exporting) return;
    setExporting(true);
    setExportError(false);
    onExporting?.(true);
    try {
      // El mismo camino que Archivo › Descargar del espacio Presentación
      // (exportActions.ts): hidratación de imágenes, recortes y fuentes.
      const files = await runCanvasExport(api, kind, {
        activePageId,
        hydrateFiles,
        fontFaces,
        fallbackName: L.menu.exportName,
        pageNames: pageNames.current,
        title,
        lang,
        saveFile: saveFile ?? undefined,
        saveFolder,
      });
      if (files.length) onExported?.(files);
    } catch (err) {
      console.error('[canvas2] export failed', err);
      onExportError?.(err);
      setExportError(true);
      setTimeout(() => setExportError(false), 4000);
    } finally {
      onExporting?.(false);
      setExporting(false);
    }
  };

  // Antes de que llegue la API imperativa no hay escena que gobernar, pero el
  // menú TIENE que renderizarse igual: si no hay hijo, Excalidraw dibuja su
  // propio menú de respaldo y luego aparecen los dos. Va después de todos los
  // hooks, así que no altera su orden.
  if (!api || !pageMode) {
    return (
      <MainMenu>
        {workspaceItems}
        {!pageMode && <>
          {!viewMode && <MainMenu.DefaultItems.LoadScene />}
          {saveFile !== null && <>
            <MainMenu.DefaultItems.SaveToActiveFile />
            <MainMenu.DefaultItems.Export />
            <MainMenu.DefaultItems.SaveAsImage />
          </>}
          {!viewMode && <MainMenu.DefaultItems.ClearCanvas />}
        </>}
        {themeItems}
        <MainMenu.DefaultItems.ToggleTheme />
      </MainMenu>
    );
  }

  // Todo junto y arriba, que es a lo que se viene: seis botones en vez de seis líneas.
  const exports: [ExportKind, string][] = [
    ['png', L.menu.exportPngPage],
    ['png-all', L.menu.exportPngAll],
    ['svg', L.menu.exportSvg],
    ['pdf', L.menu.exportPdf],
    ['pptx', L.menu.exportPptx],
    ['potx', L.menu.exportPotx],
  ];

  return (
    <MainMenu>
      {saveFile !== null && (
        <MainMenu.Group className="canvas2-menu-group"
          title={exporting ? L.menu.exporting : exportError ? L.menu.exportFailed : L.menu.export}>
          <div className="canvas2-menu-exports">
            {exports.map(([kind, name]) => (
              <MainMenu.Item key={kind} className="canvas2-menu-export" aria-label={name}
                onSelect={() => void runExport(kind)}>
                {L.menu.exportShort[kind]}
              </MainMenu.Item>
            ))}
          </div>
        </MainMenu.Group>
      )}

      {/* Fondo y tamaño de la página VIVÍAN aquí. Se han mudado a la pestaña
          Diseño del dock (ver DesignPanel): son ajustes de la página que estás
          mirando, y detrás de un icono sin rótulo no los encontraba nadie. */}

      {/* Paginar lo que está suelto en el plano infinito. Solo aparece cuando
          hay algo que paginar: en un documento ya paginado sería una entrada
          permanente que no hace nada, y que por estar ahí invita a pulsarla.
          Tras convertir, `loose` baja a 0 y la entrada desaparece sola — ése es
          el acuse de recibo, junto a las páginas que aparecen en la tira. */}
      {!viewMode && loose > 0 && (
        <MainMenu.Item
          shortcut={L.menu.toPagesHint(loose)}
          onSelect={() => {
            const { first } = convertToPages(api, {
              // Hereda el tamaño de la página activa cuando el documento ya
              // tiene alguna; si no, lo decide el grupo más grande.
              pageSize: activePage
                ? { width: activePage.width, height: activePage.height }
                : undefined,
              // Con un tamaño heredado la intención es llenar ESE lienzo, así
              // que el contenido se escala en los dos sentidos. Un guion de
              // carrusel dibujado en miniatura sale a tamaño real, no como
              // sellos centrados en una página gigante.
              scaleUp: Boolean(activePage),
              names: L.pages,
            });
            // Salta a la primera de esas páginas: si no, la conversión ocurre
            // fuera de la pantalla y parece que no ha pasado nada.
            if (first) goToPage(api, first);
          }}
        >
          {L.menu.toPages}
        </MainMenu.Item>
      )}

      {/* «Insertar texto» (título, subtítulo, cuerpo) vivía también aquí, repetido
          con la pestaña Texto del panel de la derecha. Se queda solo allí. */}

      {/* La página activa pasa a la biblioteca de componentes del proyecto.
          Solo si el host lo cablea: sin API donde guardar, sin entrada. */}
      {!viewMode && onSaveComponent && (
        <MainMenu.Item onSelect={onSaveComponent}>{L.components.save}</MainMenu.Item>
      )}
      {!viewMode && onImportSlides && (
        <MainMenu.Item onSelect={onImportSlides}>{L.slides.importSlides}</MainMenu.Item>
      )}

      {/* Items de fábrica que se reponen: sustituir el menú los tira todos.
          Quedan fuera a propósito `LoadScene`, `SaveToActiveFile` y `ClearCanvas`
          (abren o borran documentos ajenos al contenido que se está editando) y
          `SaveAsImage`, que es el diálogo nativo que revienta con imágenes
          remotas — su sitio lo ocupa el grupo Exportar de arriba. `SearchMenu` y `Help`
          salieron el 22/12 (Oliver): el editor se tiene que entender sin ellos;
          sus atajos también se apagan (`isRetiredShortcut`). */}
      {narrow && !viewMode && <ToolItems api={api} labels={L} />}
      {workspaceItems}
      {themeItems}
      <MainMenu.DefaultItems.ToggleTheme />
    </MainMenu>
  );
}

/** La mano y el candado de Excalidraw, en el menú del móvil: a la vista estorbaban. */
function ToolItems({ api, labels }: { api: ExcalidrawImperativeAPI; labels: Canvas2Labels }) {
  const read = () => api.getAppState().activeTool;
  const [tool, setTool] = useState(read);
  useEffect(() => api.onChange(() => setTool(api.getAppState().activeTool)), [api]);
  const hand = tool?.type === 'hand';
  const locked = Boolean(tool?.locked);
  return <div className="canvas2-menu-tools">
    <MainMenu.Item className="canvas2-menu-tool" role="menuitemcheckbox" aria-checked={hand} selected={hand}
      onSelect={() => api.setActiveTool({ type: hand ? 'selection' : 'hand' })}>{labels.workspace.hand}</MainMenu.Item>
    <MainMenu.Item className="canvas2-menu-tool" role="menuitemcheckbox" aria-checked={locked} selected={locked}
      onSelect={() => {
        const { type } = read();
        // Volver a poner «imagen» abriría otra vez el selector de ficheros.
        api.setActiveTool({ type: type === 'image' || type === 'custom' ? 'selection' : type, locked: !locked });
      }}>{labels.workspace.keepTool}</MainMenu.Item>
  </div>;
}
