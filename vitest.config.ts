import { defineConfig } from 'vitest/config';

/**
 * El entorno por defecto es `node` a propósito: casi todos los tests son de
 * módulos puros (conversión legacy, páginas, marca, fuentes del SVG) y montar un
 * DOM para todos los haría lentos sin ganar nada.
 *
 * Los que necesitan DOM lo piden por fichero con el pragma
 * `// @vitest-environment jsdom`, así el coste lo paga solo quien lo usa.
 */
/**
 * Desde Node 25 hay un `localStorage` global de Node que, sin `--localstorage-file`, no
 * funciona y tapa el de jsdom: los tests que lo usan fallaban con Node 26 («reading
 * 'clear'»). Se apaga en los workers, solo donde existe.
 */
const nodeMajor = Number(process.versions.node.split('.')[0]);

export default defineConfig({
  test: {
    execArgv: nodeMajor >= 25 ? ['--no-experimental-webstorage'] : [],
    environment: 'node',
    // Casi todos simulan Excalidraw; el que lo carga de verdad (espaciadoYRadio) necesita
    // que pase por Vite: importa JSON y ficheros sin extensión, y Node solo no puede.
    server: { deps: { inline: [/@excalidraw[\\/+]/] } },
    // `.tsx` además de `.ts`: los tests de hooks y componentes son JSX.
    include: ['__tests__/**/*.test.ts', '__tests__/**/*.test.tsx'],
  },
});
