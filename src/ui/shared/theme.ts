/** La paleta —en estilos en linea— del cromo propio de canvas2: PageNavigator,
 *  AssetSidebar, LayersPanel.
 *
 *  Antes copiaba las superficies de Excalidraw para que los paneles no
 *  desentonaran con su interfaz, y con ellas venia su morado (#6965db). Ahora
 *  son los colores de Polimake: los paneles son nuestros, y lo de Excalidraw
 *  que se queda es el lienzo, que no se toca.
 *
 *  El claro y el oscuro van separados a mano y NO salen de `var()`, porque
 *  quien elige aqui es el tema del lienzo, que puede no ser el de la app.
 *
 *  La excepcion son `danger` y `dangerFg`, que si pasan por token con el hex
 *  de respaldo detras. Es a proposito y tiene un precio: en un host que
 *  defina `--color-destructive` el rojo lo pone el tema de la APP, asi que un
 *  lienzo claro dentro de una app oscura se lleva el rojo oscuro. Se acepta
 *  porque es exactamente lo que el escritorio ya hacia —usaba la variable a
 *  pelo en LayersPanel y PageActions— y asi el paquete tambien pinta en un
 *  host que no declare nada. */

export type Canvas2Theme = 'light' | 'dark';

export interface Palette {
  bg: string;
  fg: string;
  sub: string;
  border: string;
  active: string;
  activeFg: string;
  hover: string;
  /** Acciones destructivas (borrar página, borrar capa) y fallos. `--destructive`
   *  de @polimake/tokens, en hex porque las demás ranuras también lo son. */
  danger: string;
  /** Encima de `danger` cuando es relleno y no texto. En oscuro el rojo es claro,
   *  así que va tinta negra: el blanco de siempre se quedaba en 2,9:1. */
  dangerFg: string;
  /** Aviso no bloqueante (elementos fuera de página). Ámbar en los dos temas:
   *  la paleta base es gris y sin un color propio el aviso no se lee como tal.
   *  Es una de las tres excepciones legítimas al monocromo, con el acierto y
   *  el error. */
  warnBg: string;
  warnBorder: string;
  warnText: string;
}

export const palette: Record<Canvas2Theme, Palette> = {
  // Monocromo cálido, como el resto del Studio desde el rediseño «Cosmos»: lo
  // activo va en TINTA, no en azul (el azul es solo para «Subir», en la app), y
  // los grises tiran a papel en vez de a acero.
  light: {
    bg: '#ffffff',
    fg: '#111111',
    sub: '#6e6962',
    border: '#e7e2d9',
    active: '#111111',
    activeFg: '#ffffff',
    hover: '#f3f0ea',
    danger: 'var(--color-destructive, #e7000b)',
    dangerFg: 'var(--color-state-ink, #ffffff)',
    warnBg: 'rgba(138,90,0,0.10)',
    warnBorder: 'rgba(138,90,0,0.35)',
    warnText: '#8a5a00',
  },
  // En oscuro la tinta se invierte: lo activo es el papel sobre negro.
  dark: {
    bg: '#262420',
    fg: '#f7f4ed',
    sub: '#a39e96',
    border: '#3a3731',
    active: '#f7f4ed',
    activeFg: '#111111',
    hover: '#34312c',
    danger: 'var(--color-destructive, #ff6467)',
    dangerFg: 'var(--color-state-ink, #1a1a1a)',
    warnBg: 'rgba(227,163,58,0.12)',
    warnBorder: 'rgba(227,163,58,0.35)',
    warnText: '#e3a33a',
  },
};

/** La sombra de TODAS las islas del cromo (riel, tira de páginas, píldora de
 *  deshacer y zoom, inspector, propiedades): pequeña y sin filo. Sin borde, una
 *  isla blanca sobre una página blanca desaparecía; con esto se despega sin
 *  ensuciar. canvas2.css repite los mismos valores en `--shadow-island`. */
export const ISLAND_SHADOW: Record<Canvas2Theme, string> = {
  light: '0 1px 2px rgba(17,17,17,0.06), 0 2px 8px rgba(17,17,17,0.06)',
  dark: '0 1px 2px rgba(0,0,0,0.35), 0 2px 8px rgba(0,0,0,0.25)',
};

/** Lo que se abre encima del lienzo (el tamaño de la página): se despega más que una isla. */
export const POPOVER_SHADOW: Record<Canvas2Theme, string> = {
  light: '0 2px 6px rgba(17,17,17,0.08), 0 12px 32px rgba(17,17,17,0.12)',
  dark: '0 2px 6px rgba(0,0,0,0.4), 0 12px 32px rgba(0,0,0,0.45)',
};

/** Fuente fija de los paneles; independiente de las fuentes del documento. */
export const PANEL_FONT =
  '"Polimake Funnel Sans", sans-serif';
