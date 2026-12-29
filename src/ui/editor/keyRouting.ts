/**
 * El teclado del lienzo, aunque el foco no esté en el lienzo.
 *
 * Excalidraw solo oye el teclado con el foco DENTRO de su contenedor (el
 * `onKeyDown` de `.excalidraw`; `handleKeyboardGlobally` está apagado). Dos
 * cosas lo dejaban sordo:
 *
 *  - Al abrir un diseño el foco no está en el lienzo: la T (texto), Ctrl+Z o
 *    Supr no hacían nada hasta el primer clic que lo enfocara.
 *  - Tocar la tira de páginas, «+ página» o un botón de un panel deja el foco
 *    en ese botón, y Ctrl+Z ya no deshacía. En Canva sí.
 *
 * Lo que se pulsa fuera del lienzo, dentro del espacio de trabajo (o con el
 * foco en ninguna parte, `body`), se le reenvía al contenedor de Excalidraw:
 * se le da el foco y se le despacha una copia del evento. Nunca se reenvía lo
 * que se escribe en un campo, ni las teclas con las que se maneja el control
 * que tiene el foco (Intro, espacio, flechas, Supr… sobre un botón o una ficha).
 *
 * No se enciende `handleKeyboardGlobally`: con él Excalidraw oiría TODO el
 * documento, también el resto de la app, y el espacio de un botón activaría la
 * mano de mover la vista.
 */

/** Teclas que maneja el control con el foco (un botón, una ficha de la tira). */
const CONTROL_KEYS = new Set([
  'Enter', ' ', 'Spacebar', 'Escape', 'Tab',
  'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown',
  'Delete', 'Backspace', 'Home', 'End', 'PageUp', 'PageDown',
]);

const MODIFIERS = new Set(['Shift', 'Control', 'Alt', 'Meta', 'AltGraph', 'CapsLock']);

/** ¿Se está escribiendo en ese elemento? */
export function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  const tag = target.tagName;
  if (tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (tag === 'INPUT') {
    const type = (target as HTMLInputElement).type;
    return !['button', 'checkbox', 'radio', 'range', 'color', 'submit', 'reset', 'file', 'image'].includes(type);
  }
  return (target as HTMLElement).isContentEditable === true;
}

/**
 * ¿Hay que reenviarle esta tecla al lienzo? `canvas` es el contenedor de
 * Excalidraw y `scope` el espacio de trabajo del editor (la tira, los paneles).
 */
export function shouldForwardKey(
  event: KeyboardEvent,
  canvas: Element | null,
  scope: Element | null,
): boolean {
  if (!canvas || event.defaultPrevented || event.isComposing) return false;
  if (MODIFIERS.has(event.key)) return false;
  // Av Pág / Re Pág cambian de página: es el lienzo quien las oye en `window`.
  if (event.key === 'PageUp' || event.key === 'PageDown') return false;
  const target = event.target;
  const doc = canvas.ownerDocument;
  const nowhere = target === doc.body || target === doc.documentElement || target === doc || target === doc.defaultView;
  if (!nowhere) {
    if (!(target instanceof Node)) return false;
    // Dentro del lienzo ya lo oye Excalidraw (y su editor de texto también).
    if (canvas.contains(target)) return false;
    if (!scope || !scope.contains(target)) return false;
  }
  if (isTypingTarget(target)) return false;
  if (event.key === 'Tab') return false;
  // Sobre un control, las teclas de manejarlo son suyas; con Ctrl/Cmd ya no.
  if (!nowhere && CONTROL_KEYS.has(event.key) && !event.ctrlKey && !event.metaKey) return false;
  return true;
}

/**
 * Atajos de Excalidraw que este editor no ofrece: «Buscar en el lienzo»
 * (Ctrl/Cmd+F) y «Ayuda» (?). Al escribir en un campo son teclas normales.
 */
export function isRetiredShortcut(event: Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'metaKey' | 'altKey' | 'shiftKey' | 'target'>): boolean {
  if (isTypingTarget(event.target)) return false;
  const command = event.ctrlKey || event.metaKey;
  if (command) return !event.altKey && !event.shiftKey && event.key.toLowerCase() === 'f';
  return event.key === '?';
}

/**
 * Ctrl/Cmd con + o −. Excalidraw mira el sitio de la tecla en un teclado inglés,
 * y en el español el + está en el del ], «Traer adelante»: en vez de agrandar la
 * vista cambiaba el orden, o metía un sangrado al escribir. Se le da el que espera.
 */
export function placeZoomKey(event: KeyboardEvent): void {
  if (!(event.ctrlKey || event.metaKey) || event.altKey || event.code.startsWith('Numpad')) return;
  const code = event.key === '+' ? 'Equal' : event.key === '-' ? 'Minus' : null;
  if (code) Object.defineProperty(event, 'code', { value: code });
}

/** Ctrl/Cmd+Supr (o Retroceso): «Vaciar el lienzo», que con páginas se las lleva todas. */
export function isClearCanvas(event: Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'metaKey' | 'target'>): boolean {
  return (event.ctrlKey || event.metaKey) && (event.key === 'Delete' || event.key === 'Backspace') && !isTypingTarget(event.target);
}

/** Le da el foco al lienzo y le despacha una copia de `event`. */
export function forwardKey(event: KeyboardEvent, canvas: HTMLElement): void {
  const doc = canvas.ownerDocument;
  const View = doc.defaultView?.KeyboardEvent ?? KeyboardEvent;
  const copy = new View('keydown', {
    key: event.key,
    code: event.code,
    location: event.location,
    repeat: event.repeat,
    ctrlKey: event.ctrlKey,
    shiftKey: event.shiftKey,
    altKey: event.altKey,
    metaKey: event.metaKey,
    bubbles: true,
    cancelable: true,
  });
  canvas.focus({ preventScroll: true });
  // La copia tiene que subir hasta la raíz de React (que es quien reparte el
  // `onKeyDown` de Excalidraw) pero no llegar a los atajos de la app que
  // escuchan en `document` o `window`: esos ya han recibido el original.
  const body = doc.body;
  const stop = (e: Event) => {
    if (e === copy) e.stopImmediatePropagation();
  };
  body?.addEventListener('keydown', stop);
  try {
    canvas.dispatchEvent(copy);
  } finally {
    body?.removeEventListener('keydown', stop);
  }
  if (copy.defaultPrevented) event.preventDefault();
}

/**
 * Pegar con el ratón fuera del lienzo (la tira, una barra, un panel).
 *
 * Excalidraw pega donde está el ratón, y si ahí no hay lienzo no pega nada ni lo
 * dice. Se le dice entonces que está en la página activa: `getBox` es su caja en
 * la ventana, o la del lienzo si no hay página a la vista.
 */
export function installPasteRouting(
  win: Window,
  getCanvas: () => HTMLElement | null,
  getBox: () => { x: number; y: number; width: number; height: number },
): () => void {
  let last = { x: 0, y: 0 };
  const onMove = (event: PointerEvent) => {
    last = { x: event.clientX, y: event.clientY };
  };
  const onPaste = (event: Event) => {
    const canvas = getCanvas();
    if (!canvas?.contains(event.target as Node) || isTypingTarget(event.target)) return;
    const doc = canvas.ownerDocument;
    const onCanvas = (x: number, y: number) => doc.elementFromPoint(x, y)?.tagName === 'CANVAS';
    if (onCanvas(last.x, last.y)) return;
    const box = getBox();
    const x = box.x + box.width / 2;
    // El centro, o lo primero que no tape un panel o una barra.
    const y = [0.5, 0.35, 0.65, 0.2, 0.8].map((f) => box.y + box.height * f).find((y) => onCanvas(x, y));
    if (y !== undefined) doc.dispatchEvent(new PointerEvent('pointermove', { clientX: x, clientY: y }));
  };
  win.addEventListener('pointermove', onMove, { capture: true, passive: true });
  win.addEventListener('paste', onPaste, true);
  return () => {
    win.removeEventListener('pointermove', onMove, true);
    win.removeEventListener('paste', onPaste, true);
  };
}

/**
 * Instala el reenvío en `win`. `getCanvas` y `getScope` se leen en cada tecla:
 * el contenedor de Excalidraw aparece después de montar.
 */
export function installKeyRouting(
  win: Window,
  getCanvas: () => HTMLElement | null,
  getScope: () => Element | null,
): () => void {
  const onKey = (event: KeyboardEvent) => {
    const canvas = getCanvas();
    if (!canvas || !shouldForwardKey(event, canvas, getScope())) return;
    forwardKey(event, canvas);
  };
  win.addEventListener('keydown', onKey);
  return () => win.removeEventListener('keydown', onKey);
}
