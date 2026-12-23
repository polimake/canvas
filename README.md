# Polimake Canvas · `@pm/canvas`

Herramientas para **leer documentos, convertirlos, indexarlos y editarlos**.
El editor React utiliza Excalidraw; la lectura de archivos y la búsqueda funcionan
en Node o en un worker sin montar React ni cargar el motor de dibujo.

```text
Archivo → parser → documento → conversor → escena → editor
                       └────→ indexador → texto, páginas, fuentes y referencias
```

## Instalar como dependencia externa

Cada push a `main` genera un paquete `.tgz` en
[GitHub Releases](https://github.com/polimake/canvas/releases). Copia el comando
de instalación de la release elegida en cada consumidor y guarda sus lockfiles.
El paquete incluye `dist/` compilado, tipos y CSS; la aplicación no necesita
Vite ni TypeScript para construir Canvas. Mantiene el nombre `@pm/canvas`.

Para versiones estables, actualiza `version` y envía un tag `vMAJOR.MINOR.PATCH`.
[Distribución, versiones e instalación en los tres consumidores](docs/DISTRIBUTION.md).

## Entradas públicas

| Importación | Para qué sirve | Entorno |
| --- | --- | --- |
| `@pm/canvas/parsers` | Leer PSD/PSB, PPTX y AI compatible con PDF | Node / worker / navegador; AI requiere adaptador PDF |
| `@pm/canvas/converters` | Convertir PSD, legacy o el modelo de documento a escena | Sin DOM ni React en ejecución |
| `@pm/canvas/indexers` | Crear índices y buscar sin abrir el editor | Sin DOM ni React |
| `@pm/canvas/ui` | Editor, paneles y navegación | Navegador, React |
| `@pm/canvas/components` | Instanciar componentes reutilizables | Sin DOM ni React |
| `@pm/canvas/fonts` | Nombres, identificadores y metadatos de fuentes | Sin DOM ni React |
| `@pm/canvas` | API histórica completa del editor | Navegador; se conserva por compatibilidad |

No importes la raíz desde un servidor para leer un archivo: utiliza la entrada
específica. La raíz sigue cargando el editor.

## Leer e indexar un PowerPoint

```ts
import { parsePptx } from '@pm/canvas/parsers';
import { indexDocument, searchDocument } from '@pm/canvas/indexers';
import { documentToScene } from '@pm/canvas/converters';

const document = parsePptx(bytes); // Uint8Array o ArrayBuffer de un .pptx
const index = indexDocument(document);
const matches = searchDocument(index, 'campaña verano');
const scene = documentToScene(document, { idPrefix: 'presentacion-42' });
// scene.pendingAssetIds indica qué imágenes necesitan una URL persistente.
// document.assets conserva sus bytes; scene.warnings explica las aproximaciones.
```

La subida de imágenes es responsabilidad del consumidor. Tras subirlas, pasa su
mapa de URL a `documentToScene(document, { assets, idPrefix })`. Los bytes no se
incrustan en el JSON del lienzo.

## Escribir un PowerPoint

```ts
import { sceneToDocument, documentToPptx } from '@pm/canvas/converters';

// `files` con los bytes de cada imagen (`data:`); sin ellos, la imagen se avisa y se omite.
const document = sceneToDocument(scene.elements, files, { fontName: (id) => familias[id] });
const { bytes, mimeType, extension, warnings } = documentToPptx(document, { title: 'Campaña', template: false });
```

Es el camino inverso de leer, por el mismo modelo de documento: lo escrito se
puede volver a importar. Una presentación tiene un solo tamaño (el de la primera
página); las de otro tamaño se encajan centradas. En el editor, Archivo ›
Exportar y el menú ☰ lo hacen con las imágenes y letras resueltas
(`ui/shared/exportActions.ts`).

## Soporte de formatos

| Formato | Soporte actual |
| --- | --- |
| `.psd`, `.psb` | Lectura binaria de estructura y canales comprimidos; conversión de capas, textos, formas y mesas de trabajo. Rasteres como referencias pendientes de decodificar/subir. |
| `.pptx`, `.potx` | **Leer**: diapositivas con su tema, patrón y diseño: textos, formas, contornos libres, conectores, tablas, imágenes, notas del orador, diapositivas ocultas y transiciones (como fundido). Conversión editable con informe de lo que cambia. **Escribir** (`sceneToDocument` → `documentToPptx`): cada página una diapositiva editable —formas nativas, cuadros de texto, líneas, imágenes con recorte, fondo, notas, ocultas y fundido—, como presentación o como plantilla. |
| `.ppt` | Requiere conversión externa a `.pptx`; no es un ZIP OOXML. |
| `.ai` compatible con PDF | Adaptador PDF: extracción de texto para búsqueda o páginas como imágenes mediante un renderizador del consumidor. |
| `.ai` antiguo/PostScript | Requiere conversión externa; no se interpreta ni ejecuta PostScript. |
| Escena Excalidraw / formato legacy | Persistencia e indexación de escenas; conversor del editor anterior. |

Importar no garantiza conservar toda la edición del programa original. Consulta
la [matriz de fidelidad y ejemplos](docs/IMPORTING.md) antes de integrar un formato.
Este paquete no añade por sí solo un botón de importación a Studio.

## Montar el editor

```tsx
import { Canvas2Editor } from '@pm/canvas/ui';
import '@pm/canvas/styles.css';

export function Editor({ scene, onSave }) {
  return <div style={{ height: 720, position: 'relative' }}>
    <Canvas2Editor initialScene={scene} onSceneChange={onSave} pages layers />
  </div>;
}
```

El componente se monta en el navegador. En Next.js, usa una frontera cliente y
`dynamic(..., { ssr: false })`; [integración completa](docs/INTEGRATION.md).
El CSS de Excalidraw se importa desde el adaptador; `styles.css` añade los estilos
propios de Canvas. Al consumir fuentes directamente, ambos se cargan desde ellas.

El selector superior permite elegir **Diseño** (biblioteca, marca y componentes
en pestañas a la izquierda) o **Avanzado** (capas y ajustes simultáneos a la
derecha). Las páginas y herramientas del lienzo son compartidas. Cambiar de
espacio no recarga la escena ni reinicia selección o historial. En contenedores
estrechos los paneles se superponen al lienzo por debajo de sus herramientas.

El espacio se elige desde el menú y se recuerda en `localStorage`, clave
`pm-canvas-workspace`. Sin una elección válida se usa Diseño. `defaultWorkspace`
permite cambiar ese valor inicial y `workspace` / `onWorkspaceChange` permiten
controlarlo desde el host. [Contrato y extensión](docs/WORKSPACES.md).

## Trabajar en el paquete

```sh
pnpm install
pnpm typecheck
pnpm test
pnpm lint
pnpm build
pnpm verify:build
```

Dentro de Studio, usa `pnpm --filter @pm/canvas <comando>`. La distribución vive
en `dist/`, incluye JavaScript, declaraciones y CSS, y está versionada porque
otros consumidores usan el repositorio como submódulo. En `dev` y `main` no hace
falta regenerarlo a mano: el workflow `dist` (`.github/workflows/dist.yml`) lo
compila y lo sube en cada push que toque fuentes, `vendor/` o la configuración de
la build. En otras ramas, regenera `dist/` tú si la vas a usar como submódulo.

### Comprobaciones en GitHub

Solo corren en `dev` y `main` (el repositorio es público: los minutos son gratis).

| Workflow | Qué comprueba |
| --- | --- |
| `dist` | Lint, tipos, pruebas, build y tamaño de `dist/` frente al anterior; sube `dist/` si cambió |
| `pruebas` | Tipos, pruebas y build con Node 22, 24 y 26 |
| `integracion` | El lienzo instalado como consumidor con React 18 y 19 (`pnpm verify:consumer`) y el ejemplo en Chromium como escritorio y tablet (`pnpm smoke:browser`, con capturas) |
| `auditoria` | Vulnerabilidades en las dependencias que llegan a los consumidores |
| `codeql` | Análisis de seguridad del código propio |

Todos se pueden lanzar a mano desde Actions. En local, la prueba de humo necesita
Playwright: `PLAYWRIGHT_DIR=<carpeta con node_modules/playwright> pnpm smoke:browser`.

El paquete conserva `private: true`; desde el 18-11 se compila y se publica en local
(ver [Distribución](docs/DISTRIBUTION.md)), sin npm.
El parche de esquinas
de Excalidraw sigue siendo una configuración del consumidor Studio, no una
característica portable del paquete. [Fronteras y dependencias](docs/BOUNDARY.md).

## El plugin del escritorio

`plugin/` es el editor para la app de escritorio de Polimake: abre y guarda los
`.excalidraw` por el contrato 1 del núcleo (`docs/decisiones/0022-nucleo-con-plugins.md`
en polimake/desktop). Lleva sus propias dependencias, pero compila el código de
`src/`: en un clon limpio, **instala antes la raíz**.

```bash
pnpm install                      # en la raíz, primero
cd plugin
pnpm install --ignore-workspace
pnpm build                        # deja el plugin en dist-plugin/
```

Hace falta `@polimake/ui` compilado (`packages/ui` de polimake/brand). Se busca en
las carpetas de al lado; si está en otro sitio, dilo con `POLIMAKE_UI`, en el entorno
o en `plugin/.env.local`. El contenido de `dist-plugin/` va en `plugins/canvas/`,
junto al ejecutable de la app.

`pnpm check-types`, `pnpm test` y `pnpm test:navegador` (con Chrome) lo comprueban
contra un núcleo de mentira, y `pnpm ver` lo abre en el navegador.

## Documentación

- [Arquitectura y árbol del repositorio](docs/ARCHITECTURE.md).
- [Importación, formatos y límites](docs/IMPORTING.md).
- [Indexación y búsqueda](docs/INDEXING.md).
- [Editor y contrato de integración](docs/INTEGRATION.md).
- [Referencia de componentes](docs/COMPONENTS.md).
- [Extender un formato y verificar cambios](docs/DEVELOPMENT.md).

Las auditorías históricas están en `docs/archive/`. Las migraciones específicas
de Studio están en `scripts/legacy-migrations/`; no son lectores de archivos ni
comandos generales del paquete.
