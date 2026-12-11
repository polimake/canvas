// El lienzo como lo usan Studio y el escritorio: desde la carpeta del repositorio (submódulo),
// instalado en un proyecto limpio fuera de cualquier workspace, con React 18 y con React 19.
// Pilla lo que dentro de Studio no se ve porque el workspace comparte dependencias: una
// dependencia que falta, una entrada pública que no existe, un import de navegador en las
// entradas sin interfaz o un CSS que no llega.
//
// Hace lo mismo que `verify-package.mjs`, pero sin el .tgz de Releases (desde el 18-11 el
// lienzo se compila en local y se consume como submódulo; Excalidraw va en `vendor/`).
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'vite';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
assert.ok(process.env.npm_execpath, 'Lánzalo con pnpm verify:consumer');
assert.ok(fs.existsSync(path.join(root, 'dist/index.js')), 'Falta dist/: compila antes con pnpm build');

const pnpm = (args, cwd) =>
  execFileSync(process.execPath, [process.env.npm_execpath, ...args], { cwd, stdio: 'inherit' });

for (const react of ['18', '19']) {
  const consumer = fs.mkdtempSync(path.join(os.tmpdir(), `canvas-consumidor-react-${react}-`));
  try {
    fs.writeFileSync(path.join(consumer, 'package.json'), JSON.stringify({ private: true, type: 'module' }));
    // `file:` copia el paquete con sus dependencias (no las de desarrollo): lo que no esté
    // declarado en `dependencies` no aparece, como en un consumidor de verdad.
    pnpm(['add', '--ignore-workspace', '--ignore-scripts', `${manifest.name}@${pathToFileURL(root).href.replace(/^file:\/\//, 'file:')}`,
      `react@${react}`, `react-dom@${react}`], consumer);

    const installed = path.join(consumer, 'node_modules', ...manifest.name.split('/'));
    for (const entry of Object.values(manifest.exports)) {
      for (const file of typeof entry === 'string' ? [entry] : Object.values(entry)) {
        if (file.startsWith('./src/')) continue; // `./vite`: solo para quien compila el lienzo.
        assert.ok(fs.existsSync(path.join(installed, file)), `Falta la entrada pública ${file}`);
      }
    }

    // Las entradas sin interfaz cargan en Node, sin `window` (servidor, workers, escritorio).
    const headless = path.join(consumer, 'headless.mjs');
    fs.writeFileSync(headless, `import assert from 'node:assert/strict';
      import { parsePsd, parsePptx } from '@pm/canvas/parsers';
      import { documentToScene } from '@pm/canvas/converters';
      import { indexDocument } from '@pm/canvas/indexers';
      import * as fonts from '@pm/canvas/fonts';
      import * as components from '@pm/canvas/components';
      assert.equal(typeof window, 'undefined');
      for (const fn of [parsePsd, parsePptx, documentToScene, indexDocument]) assert.equal(typeof fn, 'function');
      assert.ok(Object.keys(fonts).length && Object.keys(components).length);
    `);
    execFileSync(process.execPath, [headless], { cwd: consumer, stdio: 'inherit' });

    // El editor y su CSS se empaquetan en una app de navegador.
    fs.writeFileSync(path.join(consumer, 'index.js'), `export { Canvas2Editor } from '@pm/canvas/ui';
      import '@pm/canvas/styles.css';`);
    await build({ root: consumer, configFile: false, logLevel: 'error',
      build: { minify: false, lib: { entry: path.join(consumer, 'index.js'), formats: ['es'], fileName: 'consumidor' } } });
    assert.ok(fs.readdirSync(path.join(consumer, 'dist')).some(file => file.endsWith('.css')), 'El CSS del editor no llega');

    console.log(`Lienzo verificado como consumidor: React ${react}, entradas públicas, carga sin interfaz y app de navegador.`);
  } finally {
    fs.rmSync(consumer, { recursive: true, force: true });
  }
}
