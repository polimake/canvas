import { type ExcalidrawImperativeAPI } from '../../../core/excal';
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
export declare function useRepaintImagesOnLoad(api: ExcalidrawImperativeAPI): void;
//# sourceMappingURL=useRepaintImagesOnLoad.d.ts.map