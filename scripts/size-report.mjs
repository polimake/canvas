// Tamaño de `dist/`: compara lo recién compilado con lo que hay en git (HEAD), fichero a
// fichero (los trozos se agrupan por su nombre sin el hash) y en total, medido en gzip.
// Escribe una tabla en el resumen del job y avisa (no falla) si algo crece de golpe:
// más de un 10 % y más de 2 kB en un fichero, o más de un 5 % en total.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const git = (args) => execFileSync('git', args, { cwd: root, maxBuffer: 256 * 1024 * 1024 });
const tracked = (file) => /\.(js|css)$/.test(file) && !file.endsWith('.map');
// `chunks/legacy-BS2a1q37.js` → `chunks/legacy.js`.
const key = (file) => file.replace(/-[\w-]{8}(\.(js|css))$/, '$1');
const gz = (buffer) => gzipSync(buffer).length;

function sizes(read, files) {
  const out = new Map();
  for (const file of files.filter(tracked)) out.set(key(file), (out.get(key(file)) ?? 0) + gz(read(file)));
  return out;
}

const before = sizes(
  (file) => git(['show', `HEAD:dist/${file}`]),
  git(['ls-tree', '-r', '--name-only', 'HEAD', 'dist/']).toString().split('\n').filter(Boolean).map((f) => f.slice(5))
);
const distDir = path.join(root, 'dist');
const after = sizes(
  (file) => fs.readFileSync(path.join(distDir, file)),
  fs.readdirSync(distDir, { recursive: true }).map((f) => String(f).replaceAll('\\', '/'))
);

const kb = (n) => `${(n / 1024).toFixed(1)} kB`;
const pct = (a, b) => (a ? ((b - a) / a) * 100 : 100);
const rows = [];
const warnings = [];
for (const name of [...new Set([...before.keys(), ...after.keys()])].sort()) {
  const a = before.get(name) ?? 0;
  const b = after.get(name) ?? 0;
  if (a === b) continue;
  const change = pct(a, b);
  rows.push(`| \`${name}\` | ${kb(a)} | ${kb(b)} | ${change >= 0 ? '+' : ''}${change.toFixed(1)} % |`);
  if (change > 10 && b - a > 2048) warnings.push(`${name}: ${kb(a)} → ${kb(b)} (+${change.toFixed(1)} %)`);
}
const total = (map) => [...map.values()].reduce((s, n) => s + n, 0);
const totalChange = pct(total(before), total(after));
if (totalChange > 5) warnings.push(`total: ${kb(total(before))} → ${kb(total(after))} (+${totalChange.toFixed(1)} %)`);

const summary = [
  `### Tamaño de dist/ (gzip)`,
  ``,
  `Total: ${kb(total(before))} → ${kb(total(after))} (${totalChange >= 0 ? '+' : ''}${totalChange.toFixed(1)} %)`,
  ``,
  rows.length ? ['| Fichero | Antes | Ahora | Cambio |', '| --- | ---: | ---: | ---: |', ...rows].join('\n') : 'Ningún fichero cambia de tamaño.',
].join('\n');
console.log(summary);
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${summary}\n`);
for (const warning of warnings) console.log(`::warning title=dist crece::${warning}`);
