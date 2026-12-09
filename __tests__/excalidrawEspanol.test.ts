import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Los textos de Excalidraw en español.
 *
 * El lienzo monta Excalidraw entero (barra de herramientas, panel de
 * propiedades, menú contextual, buscar, paleta de comandos, estadísticas,
 * recorte, ayuda…), así que casi cualquier clave de su `en.json` se ve. Una que
 * falte en `es-ES.json`, o que esté vacía, Excalidraw la saca en inglés con el
 * lienzo en español. Por eso aquí se piden todas: al traer una versión nueva
 * suya (vendor/EXCALIDRAW.md, «Traer lo suyo»), lo que añada en inglés sale aquí
 * en rojo hasta que se traduzca.
 */
const raiz = join(__dirname, '..');
const locales = join(raiz, 'vendor/excalidraw/packages/excalidraw/locales');
const leer = (fichero: string) => JSON.parse(readFileSync(join(locales, fichero), 'utf8'));

type Arbol = { [clave: string]: string | Arbol };
const hojas = (arbol: Arbol, prefijo = ''): [string, string][] =>
  Object.entries(arbol).flatMap(([clave, valor]) =>
    typeof valor === 'string' ? [[prefijo + clave, valor] as [string, string]] : hojas(valor, `${prefijo}${clave}.`));

/** Las `{{variables}}` de un texto: si la traducción pierde una, el dato no sale. */
const variables = (texto: string) => [...texto.matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1]).sort();

describe('Excalidraw en español', () => {
  const en = new Map(hojas(leer('en.json')));
  const es = new Map(hojas(leer('es-ES.json')));

  it('es-ES.json tiene, y con texto, todas las claves de en.json', () => {
    const faltan = [...en.keys()].filter((clave) => !es.get(clave)?.trim());
    expect(faltan).toEqual([]);
  });

  it('las traducciones conservan las variables del inglés', () => {
    const distintas = [...en].filter(([clave, texto]) =>
      es.has(clave) && variables(texto).join() !== variables(es.get(clave)!).join());
    expect(distintas.map(([clave]) => clave)).toEqual([]);
  });

  it('el paquete compilado lleva las mismas traducciones que el fuente', () => {
    // `excalidraw-dist` es lo que usan desktop y Studio: si el fuente cambia y
    // no se recompila, en la app sigue saliendo el inglés.
    const prod = join(raiz, 'vendor/excalidraw-dist/dist/prod/locales');
    const chunk = readdirSync(prod).find((f) => /^es-ES-[\w]+\.js$/.test(f));
    expect(chunk).toBeDefined();
    const js = readFileSync(join(prod, chunk!), 'utf8');
    // esbuild escapa lo que no es ASCII (`\xE1`, `…`): se compara así.
    const comoEnElJs = (texto: string) =>
      JSON.stringify(texto).slice(1, -1).replace(/\\"/g, '"')
        .replace(/[\u0080-￿]/g, (c) => {
          const code = c.charCodeAt(0);
          return code < 0x100 ? `\\x${code.toString(16).toUpperCase().padStart(2, '0')}` : `\\u${code.toString(16).toUpperCase().padStart(4, '0')}`;
        });
    const ausentes = [...es].filter(([, texto]) => texto.trim() && !texto.includes('\n') && !js.includes(comoEnElJs(texto)));
    expect(ausentes.map(([clave]) => clave)).toEqual([]);
  });
});
