/**
 * El `index` de un elemento es su sitio en las capas, en un formato propio
 * (`fractional-indexing`). Uno que no lo cumple tumba Excalidraw al colocar
 * cualquier cosa a su lado, y el editor se quedaba en blanco. El orden de
 * verdad es el de la lista: sin `index`, Excalidraw le da uno nuevo al cargar.
 */
export declare function isOrderKey(index: unknown): index is string;
/** Los mismos elementos, sin los `index` que no valen. Si valen todos, la misma lista. */
export declare function dropInvalidOrderKeys<T>(elements: readonly T[]): readonly T[];
//# sourceMappingURL=orderKeys.d.ts.map