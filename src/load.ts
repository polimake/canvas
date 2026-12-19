const otherTask = () => new Promise((resolve) => setTimeout(resolve, 0));

/**
 * El editor entero, en tres bocados y cada uno en su tarea: el trozo común de
 * Excalidraw, Excalidraw y lo nuestro. Un móvil lento tarda más de un segundo en
 * leerlos seguidos, y mientras la pantalla está congelada (studio#590).
 */
export async function loadCanvas(): Promise<typeof import('./index')> {
  await import('@excalidraw/excalidraw/base');
  await otherTask();
  await import('./core/excal');
  await otherTask();
  return import('./index');
}
