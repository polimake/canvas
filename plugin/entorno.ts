/** Lo que Excalidraw lee al cargarse: va antes que él. */
const ventana = window as unknown as { EXCALIDRAW_ASSET_PATH?: string; EXCALIDRAW_EXPORT_SOURCE?: string };
// Sus letras, en la carpeta del plugin.
ventana.EXCALIDRAW_ASSET_PATH = new URL("./", location.href).href;
// Sin origen propio pondría «null».
ventana.EXCALIDRAW_EXPORT_SOURCE = "polimake";
