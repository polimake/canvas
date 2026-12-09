import { useEffect } from 'react';
import { newElementWith, type ExcalidrawImperativeAPI, type SceneElement } from '../../../core/excal';
import { commitElements } from '../../../core/mutate';

/** Lo que se espera tras cargar una foto antes de volver a pintarla otra vez. */
const SECOND_PASS_MS = 400;

type ImageLike = SceneElement & { fileId?: string | null };

/**
 * Vuelve a pintar las fotos de la escena cuando terminan de cargar
 * (polimake/desktop#710).
 *
 * Al abrir un diseño directamente en Presentación, una foto grande se quedaba
 * como hueco gris (el «falta la imagen» de Excalidraw) hasta recargar la
 * ventana, aunque la foto llegaba bien (200) y en la tira sí se veía.
 * Excalidraw guarda cada elemento ya pintado por zoom y por versión, y el de la
 * foto se quedaba con el hueco que pintó antes de tenerla. Moverse por la
 * escena o recargar lo arreglaba porque cambia el zoom; en Presentación la
 * vista se queda quieta.
 *
 * Aquí, cuando una foto de la escena termina de cargar, sus imágenes suben de
 * versión, y con eso se pintan otra vez. Se hace dos veces, al cargar y un
 * poco después, porque Excalidraw carga la suya por su lado y no se sabe cuál
 * acaba antes. No entra en el deshacer (`never`) y no cambia nada que se
 * guarde: solo la versión.
 */
export function useRepaintImagesOnLoad(api: ExcalidrawImperativeAPI): void {
  useEffect(() => {
    const seen = new Set<string>();
    const timers = new Set<ReturnType<typeof setTimeout>>();
    let alive = true;

    const repaint = (fileId: string) => {
      if (!alive) return;
      const elements = api.getSceneElements() as readonly ImageLike[];
      if (!elements.some((el) => el.type === 'image' && el.fileId === fileId && !el.isDeleted)) return;
      commitElements(
        api,
        // `force`: sin cambios, `newElementWith` devuelve el mismo elemento y no sube la versión.
        elements.map((el) => (el.type === 'image' && el.fileId === fileId ? (newElementWith(el, {}, true) as ImageLike) : el)),
        'never',
      );
    };

    const check = () => {
      const files = api.getFiles() as Record<string, { dataURL?: string } | undefined>;
      for (const [fileId, file] of Object.entries(files)) {
        if (seen.has(fileId) || !file?.dataURL) continue;
        seen.add(fileId);
        const image = new Image();
        image.src = file.dataURL;
        image
          .decode()
          .then(() => {
            repaint(fileId);
            const later = setTimeout(() => {
              timers.delete(later);
              repaint(fileId);
            }, SECOND_PASS_MS);
            timers.add(later);
          })
          .catch(() => {
            /* Si no carga, Excalidraw ya enseña que falta. */
          });
      }
    };

    check();
    const off = api.onChange(check);
    return () => {
      alive = false;
      off();
      for (const timer of timers) clearTimeout(timer);
    };
  }, [api]);
}
