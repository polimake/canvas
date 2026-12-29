# Excalidraw, desde el fuente

El lienzo no usa el `@excalidraw/excalidraw` de npm: lo compila desde aquí.
Así podemos parchearlo y traer sus cambios cuando queramos, sin esperar a que
publiquen (npm se quedó en la 0.18.1 de abril; su rama principal va cientos de
commits por delante).

| Carpeta | Qué es | En git |
|---|---|---|
| `excalidraw/` | Su monorepo entero, como `git subtree` del repositorio oficial | sí |
| `excalidraw-dist/` | El paquete compilado que consumen desktop y Studio | sí, como nuestro `dist/` |
| `excalidraw/node_modules` | Sus dependencias de compilación (yarn 1) | no |

## De dónde sale

De [excalidraw/excalidraw](https://github.com/excalidraw/excalidraw), MIT, sin fork
de por medio. La base es la etiqueta `v0.18.1` (`a2ec2889`).

Nuestros parches viven solo aquí, en los commits que tocan `vendor/excalidraw`: **uno
por parche**, con su porqué en el mensaje y su línea en la tabla de abajo.

```sh
git log --oneline -- vendor/excalidraw       # los parches, uno a uno
git fetch https://github.com/excalidraw/excalidraw.git v0.18.1
git diff FETCH_HEAD HEAD:vendor/excalidraw   # todo lo que nos separa del original
```

## Compilar

```sh
node scripts/excalidraw.mjs        # compila y deja excalidraw-dist/
pnpm install                        # el lienzo coge la copia nueva
```

La primera vez instala sus dependencias con yarn 1 (tarda: trae también las de
su app web). Después, `pnpm build` del lienzo como siempre, y en desktop o
Studio su install para que se enteren.

Solo va la build de producción y los tipos. La condición `development` apunta
también a producción: la de desarrollo eran 28 MB más, y para depurar está el
fuente.

## Parchear

1. Editar en `excalidraw/packages/…`.
2. Subir `SUFIJO` en `scripts/excalidraw.mjs` (`polimake.0` → `polimake.1`).
3. `node scripts/excalidraw.mjs`, probar y commit, con su línea en la tabla.

Lo que no sea solo nuestro se les manda también como PR al original: cuanto
menos nos separemos, menos cuesta ponerse al día.

## Traer lo suyo

1. Leer sus commits nuevos y decidir hasta dónde se sube.
2. En una rama y sin cambios a medias, con la etiqueta o la rama que toque:
   `git subtree pull --prefix=vendor/excalidraw https://github.com/excalidraw/excalidraw.git <etiqueta> --squash`
3. Resolver los choques con la tabla de parches delante: el que ya esté resuelto en
   el original se quita, de aquí y de la tabla.
4. Compilar, `pnpm typecheck` y pruebas. Lo que rompa su API se arregla en
   `src/core/excal.ts`, que sigue siendo el único fichero que lo importa.

**Ensayado el 23/12/2026** con su `master` (`c2afe49b`, 529 commits por delante de la
0.18.1). El `pull` funciona y chocan 22 ficheros, casi todos los de los parches. Antes
de hacerlo de verdad hay que contar con esto:

- Su código está ahora repartido en paquetes (`common`, `element`, `math`…) y se
  instala con pnpm. `scripts/excalidraw.mjs` espera uno solo y yarn 1.
- **Cambia lo que se guarda.** Las flechas se unen de otra forma (`mode`, sin `focus`
  ni `gap`) y hay notas adhesivas, un tipo que la 0.18.1 descarta al abrir. Studio, la
  app de escritorio y su plugin tienen que subir a la vez.
- `lienzo/unido` ya lo hizo en noviembre (hasta `9fbeaed5`), con el lienzo adaptado a
  su API. No llegó a `dev` y le faltan los parches de después.

## Parches

La base es la 0.18.1 tal cual (`polimake.0`), que sale idéntica byte a byte a
la de npm. Encima:

| Versión | Parche | Dónde |
|---|---|---|
| `polimake.1` | Marco con esquinas rectas (`FRAME_STYLE.radius` 8 → 0): un marco es una página. Studio lo parcheaba sobre el dist de npm. | `packages/excalidraw/constants.ts` |
| `polimake.1` (sin recompilar) | `pagehide` en vez de `unload` para soltar el teclado al salir: Chrome ya no deja registrar `unload` («Permissions policy violation» en la consola de Studio, 21/11) y saca la página del bfcache. Aplicado igual, a mano, en `excalidraw-dist/dist/prod/index.js` y sus tipos (una línea); la próxima compilación lo deja idéntico desde el fuente. | `packages/excalidraw/constants.ts`, `components/App.tsx` |
| `polimake.2` | Aire entre letras: `customData.espaciado`, en em (de −0,12 a 1,5), en el canvas, el SVG, el editor de texto y todas las medidas (va detrás de cada letra, también de la última, como en CSS). Quien mida o parta un texto tiene que pasar `getLetterSpacing(elemento)`. | `element/textMeasurements.ts`, `element/textWrapping.ts` y quienes los llaman; `renderer/`, `element/textWysiwyg.tsx` |
| `polimake.2` | Radio pedido: con `roundness` de tipo 3 y `value`, el radio es `min(value, medio lado menor)` y las esquinas son arcos (uno grande hace una píldora). Sin `value`, igual que siempre. | `shapes.tsx`, `scene/Shape.ts` |
| `polimake.2` | Foto redondeada en el SVG: el redondeo cae sobre el trozo visible si está recortada, y `clip-path` va sin espacio de nombres (al guardar el fichero se perdía y salía con esquinas rectas). | `renderer/staticSvgScene.ts` |
| `polimake.2` (sin recompilar) | Español completo: las 106 claves de `en.json` que `es-ES.json` no tenía o tenía vacías (salían en inglés con el lienzo en español). Rehecho a mano solo `excalidraw-dist/dist/prod/locales/es-ES-U4NZUMDT.js` con el esbuild del repo (`esbuild es-ES.json --format=esm --minify --target=es2020`, delante el mismo `import"../chunk-SRAX5OIU.js";`): con el `es-ES.json` anterior sale idéntico byte a byte al que había. `__tests__/excalidrawEspanol.test.ts` pide todas las claves de `en.json` y que el dist lleve lo del fuente. Al traer lo suyo, su Crowdin cambia este fichero a menudo: el conflicto se resuelve quedándose con lo traducido. | `locales/es-ES.json` |
| `polimake.2` (sin recompilar) | El botón ☰ tiene nombre para el lector de pantalla (`buttons.menu`: «Menú»); solo era un icono. Aplicado igual, a mano, en `excalidraw-dist/dist/prod/index.js`; la próxima compilación lo deja idéntico desde el fuente. | `components/main-menu/MainMenu.tsx` |
| `polimake.2` (sin recompilar) | Un SVG remoto (su `dataURL` es una URL, como ponemos nosotros los logos) ya no se intenta leer como base64: cada alta de ficheros dejaba un `InvalidCharacterError` de `atob` en la consola y en PostHog (studio#566). Se veía y se guardaba igual. Aplicado igual, a mano, en `excalidraw-dist/dist/prod/index.js`. | `components/App.tsx` (`addMissingFiles`) |
| `polimake.2` (sin recompilar) | El lienzo quieto ya no pide 60 fotogramas por segundo (studio#461): el láser de los compañeros se miraba en un bucle sin fin, también sin nadie más. Ahora se mira un fotograma cada vez que cambian (`wake`). Aplicado igual, a mano, en `excalidraw-dist/dist/prod/index.js` y sus tipos. | `laser-trails.ts`, `components/App.tsx` (`componentDidUpdate`) |
| `polimake.2` (sin recompilar) | Abrir un diseño ya no congela tanto un móvil lento (studio#590). Las fuentes se crean al usarse, y las ~200 de chino y japonés, poco a poco dos segundos después si el diseño no las lleva; el color de selección se lee solo si se pinta algo con él (leerlo recalculaba los estilos de todo el editor en cada render). Además, el paquete exporta `./base`, su trozo común: `src/load.ts` lo carga aparte; `scripts/excalidraw.mjs` lo busca solo. Aplicado igual, a mano, en `excalidraw-dist/dist/prod/index.js` y `chunk-NXJHMEBY.js`. | `fonts/ExcalidrawFontFace.ts`, `fonts/Fonts.ts`, `components/canvases/InteractiveCanvas.tsx` |
| `polimake.2` (sin recompilar) | Pasar a codo una flecha unida a dos formas la dejaba recta, en diagonal, hasta mover una: se calculaba sobre una copia que aún no está en la escena, y sin ella no encontraba las formas. Ahora se le pasan las formas (`elementsMap`), y solo ahí: al deshacer también hay copias, y las suyas ya traen los puntos buenos. Aplicado igual, a mano, en `excalidraw-dist/dist/prod/index.js`, `chunk-NXJHMEBY.js` y sus tipos. | `actions/actionProperties.tsx` (`actionChangeArrowType`), `element/mutateElement.ts` |
| `polimake.2` (sin recompilar) | Doble clic en una línea elegida edita sus puntos, como luego hizo el original: abría un texto encima, y editarlos solo iba con Ctrl. Aplicado igual, a mano, en `excalidraw-dist/dist/prod/index.js`. | `components/App.tsx` (`handleCanvasDoubleClick`) |
| `polimake.2` (sin recompilar) | El botón derecho en el hueco de una página abre el menú del lienzo y no el de su papel (se duplicaba o se borraba). «Desbloquear» sale en lo bloqueado de una página que no lo está, y «Desbloquear todo» no toca los papeles. Aplicado igual, a mano, en `excalidraw-dist/dist/prod/index.js`. | `actions/actionElementLock.ts`, `components/App.tsx` (`handleCanvasContextMenu`) |
| `polimake.2` (sin recompilar) | Poner, cambiar o quitar el enlace de un elemento se deshace con Ctrl+Z: no quedaba en el historial, y el siguiente Ctrl+Z se lo llevaba junto con lo dibujado antes. Aplicado igual, a mano, en `excalidraw-dist/dist/prod/index.js` y sus tipos. | `components/hyperlink/Hyperlink.tsx`, `components/App.tsx` |
| `polimake.2` (sin recompilar) | `UIOptions.canvasOffsets`: lo que tapan nuestras barras y paneles. Sin él, ver todo (Mayús+1), ver lo elegido (Mayús+2) y los diagramas con Ctrl+flecha medían su barra de herramientas, que aquí es una columna, como si tapara desde arriba hasta donde acaba: dejaban la página al 10 % en una esquina. Aplicado igual, a mano, en `excalidraw-dist/dist/prod/index.js` y sus tipos. | `types.ts`, `components/App.tsx` (`getEditorUIOffsets`) |
| `polimake.2` (sin recompilar) | Textos: el panel de medidas se titula «Propiedades» y ya no dice «Mixed», «Canvas» ni «Grid step» en inglés; las tres letras rápidas se traducen al pintarse (al cargar el módulo aún no se sabe el idioma); los nombres de las letras van sin comillas y Helvetica, que es la de siempre aquí, no sale como «antigua»; los botones de punta de flecha dicen cuál es cada uno; Ctrl+P no anuncia una paleta de comandos que no hay; y con la paleta de color abierta un número sin color propio no cambia de herramienta. Aplicado igual, a mano, en `excalidraw-dist/dist/prod/index.js`, `chunk-NXJHMEBY.js`, `chunk-6U3AYISY.js` (el inglés) y el `es-ES`. | `locales/`, `components/Stats/`, `components/FontPicker/`, `fonts/FontMetadata.ts`, `components/IconPicker.tsx`, `actions/actionProperties.tsx`, `components/ColorPicker/`, `components/App.tsx` |
| `polimake.2` (sin recompilar) | Solo para ver, el menú del lienzo ya no ofrece «Propiedades del lienzo y de la forma»: se marcaba, pero al mirar ese panel no se enseña. Aplicado igual, a mano, en `excalidraw-dist/dist/prod/index.js`. | `components/App.tsx` (`getContextMenuItems`) |
| `polimake.2` (sin recompilar) | `UIOptions.hostFonts`: las letras del host y de la marca salen en el selector de letra, que solo enseñaba las de serie; se cargaban y no había cómo elegirlas. Aplicado igual, a mano, en `excalidraw-dist/dist/prod/index.js` y sus tipos. | `components/FontPicker/FontPickerList.tsx`, `types.ts` |
| `polimake.2` (sin recompilar) | Ctrl y un recuadro alrededor de parte de un grupo elige solo eso, igual que Ctrl+clic: elegía el grupo entero, y con el grupo ya elegido y empezando dentro no elegía nada. Aplicado igual, a mano, en `excalidraw-dist/dist/prod/index.js`. | `components/App.tsx` (`onPointerMoveFromPointerDownHandler`) |
| `polimake.2` (sin recompilar) | El «(Alt-Click)» del relleno rayado se traduce (`labels.altClick`), y al cambiar de idioma con un texto elegido cambian también los nombres de las letras rápidas, que se quedaban en el de antes. Aplicado igual, a mano, en `excalidraw-dist/dist/prod/index.js`, `chunk-6U3AYISY.js` (el inglés) y el `es-ES`. | `actions/actionProperties.tsx`, `locales/` |
| `polimake.3` | Ctrl+D da índice fraccionario propio a las copias. Con el del original, su build de desarrollo lanza y el duplicado se pierde. Su rama principal ya lo hace igual: al traerla, este parche sobra. | `actions/actionDuplicateSelection.tsx` |
| `polimake.3` | `UIOptions.helpButton`, `.hints` y `.defaultSidebarTrigger`: con `false` no se pintan la Ayuda, las pistas ni el botón de Biblioteca (su barra lateral se queda: el buscador del menú se abre en ella). Con `aiEnabled={false}` se van también la cabecera «Generate» y Mermaid. En español, la herramienta de marcos es «Marco». | `components/LayerUI.tsx`, `MobileMenu.tsx`, `footer/Footer.tsx` y `Actions.tsx`; `locales/es-ES.json` |
| `polimake.3` | Prop `historyIgnoresSelection`: seleccionar no es un paso de deshacer, como en Canva. Además, deshacer un texto nuevo ya no se queda a medias dejando uno vacío. | `components/App.tsx` (donde se graba), `change.ts`, `history.ts` |
| `polimake.3` | Mayúsculas+flecha mueve 10 px (de serie, 5) y cada toque se puede deshacer. La flecha sola sigue como en el original: no se deshace hasta el siguiente cambio. | `constants.ts`, `components/App.tsx` |

Los cuatro de `polimake.3` los comprueba `__tests__/excalidrawComoCanva.test.tsx`, que
monta el lienzo con el paquete compilado.

Candidatos, de más a menos código que nos ahorran:

- Poder borrar entradas del mapa de ficheros (`src/core/media.ts`).
- Medidas reales de nuestras fuentes y nuestras familias en su selector (`src/core/fonts.ts`).
- Vídeo como elemento propio (`src/core/video.ts`).
