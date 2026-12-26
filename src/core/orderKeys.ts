/**
 * El `index` de un elemento es su sitio en las capas, en un formato propio
 * (`fractional-indexing`). Uno que no lo cumple tumba Excalidraw al colocar
 * cualquier cosa a su lado, y el editor se quedaba en blanco. El orden de
 * verdad es el de la lista: sin `index`, Excalidraw le da uno nuevo al cargar.
 */
export function isOrderKey(index: unknown): index is string {
  if (typeof index !== 'string' || !/^[A-Za-z][0-9A-Za-z]+$/.test(index) || /^A0{26}$/.test(index)) return false;
  // La primera letra dice cuánto mide la parte entera; lo demás no acaba en 0.
  const head = index.charCodeAt(0);
  const whole = head >= 97 ? head - 95 : 92 - head;
  return index.length === whole || (index.length > whole && !index.endsWith('0'));
}

/** Los mismos elementos, sin los `index` que no valen. Si valen todos, la misma lista. */
export function dropInvalidOrderKeys<T>(elements: readonly T[]): readonly T[] {
  const bad = (e: T) => {
    const index = (e as { index?: unknown } | null)?.index;
    return index !== undefined && index !== null && !isOrderKey(index);
  };
  return elements.some(bad) ? elements.map((e) => (bad(e) ? { ...e, index: null } : e)) : elements;
}
