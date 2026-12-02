// Prueba de humo en un navegador de verdad: compila el ejemplo (`examples/workspaces`), lo
// sirve y lo abre en Chromium como escritorio y como tablet táctil. Comprueba que el editor
// monta sin errores de página, que hay lienzo y tira de páginas, que el modo solo lectura
// abre, que el tema oscuro no rompe nada y que, con el dedo, los botones de página se tocan
// en 44 px. Deja capturas en `artifacts/humo/` para mirarlas.
//
// Playwright no es dependencia del lienzo: se instala aparte (en CI, en una carpeta temporal)
// y se indica con PLAYWRIGHT_DIR, la carpeta que contiene `node_modules/playwright`.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build, preview } from 'vite';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pwDir = process.env.PLAYWRIGHT_DIR;
assert.ok(pwDir, 'Indica PLAYWRIGHT_DIR: la carpeta con node_modules/playwright');
const { chromium } = createRequire(path.join(pwDir, 'package.json'))('playwright');

const example = path.join(root, 'examples/workspaces');
const outDir = fs.mkdtempSync(path.join(os.tmpdir(), 'canvas-humo-'));
const shots = path.join(root, 'artifacts/humo');
fs.mkdirSync(shots, { recursive: true });

await build({ root: example, configFile: path.join(example, 'vite.config.ts'), logLevel: 'error', build: { outDir, emptyOutDir: true } });
const server = await preview({ root: example, configFile: path.join(example, 'vite.config.ts'), logLevel: 'error',
  build: { outDir }, preview: { port: 4719, strictPort: true, host: '127.0.0.1' } });
const base = 'http://127.0.0.1:4719/';

const browser = await chromium.launch();
const failures = [];
try {
  const formats = [
    { name: 'escritorio', options: { viewport: { width: 1280, height: 800 } } },
    { name: 'tablet', options: { viewport: { width: 834, height: 1194 }, hasTouch: true, isMobile: true } },
  ];
  for (const { name, options } of formats) {
    for (const [label, url] of [['edicion', base], ['lectura', `${base}?view`]]) {
      const context = await browser.newContext(options);
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', (error) => errors.push(String(error.message || error)));
      page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
      await page.goto(url, { waitUntil: 'networkidle' });

      const editor = page.locator('[data-canvas2]').first();
      await editor.waitFor({ state: 'visible', timeout: 30_000 });
      const box = await editor.boundingBox();
      assert.ok(box && box.width > 200 && box.height > 200, `${name}/${label}: el editor no ocupa sitio`);
      assert.ok(await page.locator('canvas').count() > 0, `${name}/${label}: no hay lienzo`);
      if (label === 'edicion') {
        assert.ok(await page.locator('[data-canvas2-pages]').count() > 0, `${name}: no hay tira de páginas`);
      }

      if (name === 'tablet') {
        assert.ok(await page.evaluate(() => matchMedia('(pointer: coarse)').matches), 'tablet: no se emula el dedo');
      }
      if (name === 'tablet' && label === 'edicion') {
        // canvas#34: con el dedo, cada botón de página se toca en 44 px (zona invisible ::after).
        const sizes = await page.$$eval('.canvas2-page-action', (buttons) =>
          buttons.map((button) => {
            const after = getComputedStyle(button, '::after');
            return [parseFloat(after.width), parseFloat(after.height)];
          }));
        assert.ok(sizes.length > 0, 'tablet: no hay botones de página');
        for (const [w, h] of sizes) assert.ok(w >= 44 && h >= 44, `tablet: botón de página tocable en ${w}×${h}, no 44`);
      }

      await page.screenshot({ path: path.join(shots, `${name}-${label}.png`) });
      if (label === 'edicion') {
        await page.getByRole('button', { name: 'Claro / oscuro' }).click();
        await page.waitForTimeout(400);
        await page.screenshot({ path: path.join(shots, `${name}-${label}-oscuro.png`) });
      }
      if (errors.length) failures.push(`${name}/${label}: ${errors.slice(0, 3).join(' | ')}`);
      await context.close();
      console.log(`${name}/${label}: el editor monta${errors.length ? ` con ${errors.length} errores` : ' sin errores'}`);
    }
  }
} finally {
  await browser.close();
  await new Promise((resolve) => server.httpServer.close(resolve));
  fs.rmSync(outDir, { recursive: true, force: true });
}
assert.deepEqual(failures, [], `Errores en la página:\n${failures.join('\n')}`);
console.log('Humo: el editor monta en escritorio y en tablet, en edición y en solo lectura.');
