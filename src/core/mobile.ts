/**
 * Cuándo pasa EXCALIDRAW a su distribución de móvil: barra de herramientas
 * arriba y una isla de botones pegada abajo (`.App-bottom-bar`), más la columna
 * de utilidades en el borde derecho (`mobile-misc-tools-container`).
 *
 * Es su `isMobileBreakpoint` (`MQ_MAX_*` de su `constants.ts`): un lienzo
 * estrecho, o uno apaisado y bajo (un teléfono tumbado). Nuestro cromo tiene que
 * cambiar a la vez que él: si uno va en móvil y el otro no, se pisan.
 * `__tests__/narrow.test.ts` comprueba que los números siguen siendo los suyos.
 */
export const EXCALIDRAW_MOBILE = { width: 730, landscapeWidth: 1000, landscapeHeight: 500 } as const;

export const isExcalidrawMobile = (width: number, height: number): boolean =>
  width < EXCALIDRAW_MOBILE.width ||
  (height < EXCALIDRAW_MOBILE.landscapeHeight && width < EXCALIDRAW_MOBILE.landscapeWidth);

/**
 * Alto de su barra de herramientas en ese modo: va arriba, encima del lienzo. Lo
 * que pintemos por debajo de esa línea no se pisa con ella.
 */
export const MOBILE_TOOLBAR_HEIGHT = 62;

/**
 * De pie hay una segunda fila bajo esa barra: el modo (Ver · Comentar · Editar) a la
 * izquierda, y el candado y la mano de Excalidraw a la derecha. Llega hasta aquí.
 */
export const MOBILE_CHROME_HEIGHT = 114;

/**
 * ¿Es un teléfono tumbado? Ahí esas dos piezas quedan en las esquinas, a los lados de
 * la página, y no hay alto para reservarles una fila. No basta con que sea bajo:
 * dentro de una app, un teléfono DE PIE deja menos de 500 px (un iPhone en Studio, 478).
 */
export const isLyingPhone = (width: number, height: number): boolean =>
  height < EXCALIDRAW_MOBILE.landscapeHeight && width >= 560;

/**
 * Presentación pone su tira, su barra y su panel alrededor de la diapositiva:
 * por debajo de este ancho no le queda sitio, aunque Excalidraw no esté en móvil.
 */
export const SLIDES_MIN_WIDTH = 861;
export const lacksRoomForSlides = (width: number, height: number): boolean =>
  width < SLIDES_MIN_WIDTH || isExcalidrawMobile(width, height);
