/**
 * Borrar páginas desde la selección, ANTES de que lo haga Excalidraw.
 *
 * El borrado de Excalidraw (`deleteSelectedElements`) quita el marco y deja lo
 * que lleva dentro: con páginas en la selección dejaba papeles sueltos que no se
 * pueden coger, formas huérfanas y la tira vacía (ver
 * `deleteSelectionWithPagesInArray`). Arreglarlo DESPUÉS no vale: Excalidraw
 * graba su paso en el historial antes de avisar del cambio, y Ctrl+Z devolvería
 * las páginas sin lo que tenían encima.
 *
 * Así que se le gana por la mano: en la fase de captura de `window`, antes de
 * que Excalidraw oiga nada, se cogen los tres caminos que llevan a su borrado
 * —Supr/Retroceso, la papelera del panel «Acciones» y «Borrar» del menú
 * contextual— y, SOLO si la selección incluye alguna página, se borra con
 * `deleteSelectedPages` en un paso de deshacer. Sin páginas en la selección no
 * se toca nada: borra Excalidraw, como siempre.
 *
 * Va como hijo de `<Excalidraw>` para leer sus textos (`useI18n`): la papelera
 * se reconoce por su etiqueta, que cambia con el idioma.
 */
import { useEffect, useRef } from 'react';
import { useI18n, type ExcalidrawImperativeAPI } from '../../core/excal';
import { deleteSelectedPages } from '../../core/pages';
import { isTypingTarget } from './keyRouting';

const isMac = typeof navigator !== 'undefined' && /Mac|iPod|iPhone|iPad/.test(navigator.platform);

/** La tecla de borrar de Excalidraw: Supr o Retroceso, sin Ctrl/Cmd. */
export function isDeleteKey(event: KeyboardEvent): boolean {
  return (event.key === 'Delete' || event.key === 'Backspace') && !(isMac ? event.metaKey : event.ctrlKey);
}

/** ¿Es un clic en «Borrar» de Excalidraw (la papelera o el menú contextual)? */
export function isDeleteControl(target: EventTarget | null, deleteLabel: string): boolean {
  if (!(target instanceof Element)) return false;
  if (target.closest('li[data-testid="deleteSelectedElements"]')) return true;
  const button = target.closest('button');
  return Boolean(
    button && deleteLabel && button.getAttribute('aria-label') === deleteLabel && button.closest('.selected-shape-actions'),
  );
}

/** Excalidraw borraría puntos de una línea o letras de un texto, no la selección. */
function editingSomething(api: ExcalidrawImperativeAPI): boolean {
  const state = api.getAppState() as { editingTextElement?: unknown; editingLinearElement?: unknown };
  return Boolean(state.editingTextElement || state.editingLinearElement);
}

export function PageDeleteGuard({ api, enabled }: { api: ExcalidrawImperativeAPI | null; enabled: boolean }) {
  const { t } = useI18n();
  const deleteLabel = t('labels.delete');
  const anchor = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!api || !enabled) return;
    // El contenedor de ESTE lienzo: con dos editores montados, cada uno lo suyo.
    const container = anchor.current?.closest('.excalidraw') ?? null;
    if (!container) return;
    const inside = (target: EventTarget | null) => target instanceof Node && container.contains(target);
    const take = (event: Event) => {
      event.preventDefault();
      event.stopImmediatePropagation();
    };

    const onKey = (event: KeyboardEvent) => {
      if (!isDeleteKey(event) || event.defaultPrevented || event.isComposing) return;
      // Solo lo que iba a oír Excalidraw: con el foco en el lienzo. Lo pulsado con
      // el foco fuera le llega reenviado (keyRouting) y pasa otra vez por aquí.
      if (!inside(event.target) || isTypingTarget(event.target) || editingSomething(api)) return;
      if (deleteSelectedPages(api)) take(event);
    };
    const onClick = (event: MouseEvent) => {
      if (!inside(event.target) || !isDeleteControl(event.target, deleteLabel)) return;
      if (deleteSelectedPages(api)) take(event);
    };

    window.addEventListener('keydown', onKey, true);
    window.addEventListener('click', onClick, true);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('click', onClick, true);
    };
  }, [api, enabled, deleteLabel]);

  return <span ref={anchor} hidden />;
}
