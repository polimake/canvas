import { useEffect, useRef, useState } from 'react';
import type { ExcalidrawImperativeAPI } from '../../core/excal';
import { insertPagesIntoScene } from '../../core/insertPages';
import type { Canvas2Labels } from '../shared/labels';
import type { SlidesImport } from '../workspaces/slides/SlidesWorkspace';

/**
 * Importar diapositivas, desde cualquier espacio. Vive en el editor y no en los
 * menús que lo ofrecen: el selector de ficheros y el aviso tienen que seguir
 * ahí cuando el menú se cierra. `node` es los dos; `open` abre el selector, y
 * falta si el host no importa o si solo se mira.
 */
export function useImportSlides({ api, importer, labels, afterPageId, onImported }: {
  api: ExcalidrawImperativeAPI | null;
  importer: SlidesImport | undefined;
  labels: Canvas2Labels;
  afterPageId: string | null;
  onImported: (firstPageId: string | undefined) => void;
}) {
  const L = labels.slides;
  const input = useRef<HTMLInputElement | null>(null);
  const busy = useRef(false);
  const [notice, setNotice] = useState<{ text: string; error?: boolean } | null>(null);
  useEffect(() => {
    if (!notice || busy.current) return;
    const timer = setTimeout(() => setNotice(null), notice.error ? 10000 : 4000);
    return () => clearTimeout(timer);
  }, [notice]);
  if (!api || !importer) return { open: undefined, node: null };

  const run = async (file: File) => {
    if (busy.current) return;
    busy.current = true;
    setNotice({ text: L.importing });
    let result: typeof notice = null;
    try {
      const pages = await importer.load(file);
      if (pages) {
        const ids = insertPagesIntoScene(api, pages, { afterPageId });
        onImported(ids[0]);
        result = { text: L.imported(ids.length) };
      }
    } catch (err) {
      console.error('[canvas2] import failed', err);
      const reason = L.importReasons[(err as { code?: string } | null)?.code ?? ''];
      result = { text: reason ? `${L.importFailed}: ${reason}` : L.importFailed, error: true };
    }
    busy.current = false;
    setNotice(result);
  };
  return {
    open: () => input.current?.click(),
    node: <>
      <input ref={input} type="file" hidden accept={importer.accept}
        onChange={(e) => {
          const file = e.currentTarget.files?.[0];
          e.currentTarget.value = '';
          if (file) void run(file);
        }} />
      {notice && <p className="canvas2-import-notice" role={notice.error ? 'alert' : 'status'}>{notice.text}</p>}
    </>,
  };
}
