import type { ExcalidrawImperativeAPI } from '../../../core/excal';
/**
 * Vuelve a pintar las fotos de la escena cuando terminan de cargar
 * (polimake/desktop#710).
 *
 * Al abrir un diseño directamente en Presentación, una foto grande se quedaba
 * como hueco gris (el «falta la imagen» de Excalidraw) hasta recargar la
 * ventana, aunque la foto llegaba bien (200) y en la tira sí se veía.
 * Excalidraw guarda lo ya pintado de cada elemento, y el de la foto se quedaba
 * con el hueco que pintó antes de tenerla. Moverse por la escena o recargar lo
 * arreglaba porque cambia el zoom; en Presentación la vista se queda quieta.
 *
 * Lo pintado se guarda por objeto (es un `WeakMap`), así que, cuando una foto de
 * la escena termina de cargar, sus imágenes se cambian por una copia igual y se
 * pintan otra vez. Se hace dos veces, al cargar y un poco después, porque
 * Excalidraw carga la suya por su lado y no se sabe cuál acaba antes.
 *
 * La copia lleva la misma versión, y no entra en el deshacer (`never`): ver una
 * foto no es cambiar el diseño. Subiéndola, quien guarda por versiones reescribía
 * el fichero cada vez que se abría (polimake/desktop#819).
 */
export declare function useRepaintImagesOnLoad(api: ExcalidrawImperativeAPI): void;
//# sourceMappingURL=useRepaintImagesOnLoad.d.ts.map