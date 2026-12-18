import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';

/**
 * El ☰ del lienzo es solo un icono: sin nombre, un lector de pantalla dice
 * «botón» y ya. Es un parche nuestro sobre Excalidraw, puesto a mano en el
 * compilado (vendor/EXCALIDRAW.md): al traer lo suyo o recompilar no se puede
 * perder en ninguno de los dos.
 */
const leer = (ruta: string) => readFileSync(join(__dirname, '../vendor', ruta), 'utf8');

it('el botón del menú tiene nombre, en el fuente y en el compilado', () => {
  expect(leer('excalidraw/packages/excalidraw/components/main-menu/MainMenu.tsx')).toContain('aria-label={t("buttons.menu")}');
  expect(leer('excalidraw-dist/dist/prod/index.js')).toMatch(/"aria-label":[\w$]+\("buttons\.menu"\),"data-testid":"main-menu-trigger"/);
});
