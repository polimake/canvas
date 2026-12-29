# Espacios de trabajo

Canvas ofrece cuatro distribuciones sobre una misma sesión de Excalidraw:

| Espacio | Organización | Uso |
| --- | --- | --- |
| `excalidraw` (Libre, predeterminado) | Herramientas a la izquierda y, arriba a la derecha, una píldora de palabras (Insertar, Diseño y lo del host) que abre una tarjeta | Dibujo libre, con el lienzo despejado |
| `design` (Canva) | Barra lateral con iconos y nombres, y un panel ancho al lado; sin barra de herramientas | Composición guiada, una tarea a la vez |
| `advanced` (Experta) | Todo acoplado, como Photoshop: herramientas, barra de opciones, páginas en pestañas, dock de tres grupos y barra de estado | Editar con todo a la vista |
| `slides` (Presentación) | Menús y barra arriba, tira de diapositivas a la izquierda, notas del orador debajo y paneles a la derecha | Hacer y presentar una presentación con la distribución de Slides |

En Canva se dibuja desde Elementos (sale abierto) y «Listo» devuelve a seleccionar;
la mano va junto al zoom. Elementos inserta formas centradas en la página, y Texto
ofrece títulos, subtítulos y cuerpo con las fuentes de la marca. Cada inserción
conserva selección, pertenencia a la página e historial de deshacer.

Las opciones de lo seleccionado son las nativas de Excalidraw, en una fila arriba.
Orden, duplicar, agrupar y borrar flotan junto al objeto (`navigation/ObjectActions.tsx`),
salvo en Experta, que las lleva en su barra. En móvil (contenedor de menos de 730 px)
las vistas comparten distribución: la de Excalidraw, con el botón «Paneles», que abre
una hoja desde abajo.

Solo aparecen paneles cuyas capacidades o ranuras estén habilitadas. `layers`
requiere `pages`; biblioteca y componentes reciben contenido React del host.
En lectura se ocultan las herramientas y los paneles de edición; quedan los del host
(Comentarios) y el menú ☰ con los espacios, exportar y el tema.

## Cuánto ocupa el cromo

Los paneles van ENCIMA del lienzo: si le quitaran ancho, Excalidraw saltaría a su
distribución de móvil en ventanas justas. `workspaces/chrome.ts` calcula lo que tapan y
el hueco que queda para la página. Eso llega a los estilos (`--c2-left`, `--c2-right`,
`--c2-panel`, `--c2-pill`) y al encuadre (`setPageInsets`, en `core/pages.ts`). Al abrir
o cerrar un panel, la página se recoloca si estaba encajada o si el panel la taparía.
Quien cambie una medida en `chrome.ts` tiene que cambiarla también en los estilos.

En un teléfono de pie hay dos filas arriba: las herramientas, y debajo el modo a la
izquierda y el candado y la mano a la derecha. La página empieza siempre por debajo de
las dos, con sitio para su rótulo, y se ajusta de 1 en 1 % (Excalidraw va de 10 en 10).
Si entera se vería diminuta, su pie puede pasar bajo la tira de páginas, como mucho un
cuarto. Dentro de una app el lienzo de un teléfono de pie baja de 500 px, así que el alto
solo no dice que esté tumbado: lo dice `isLyingPhone` (`core/mobile.ts`).

## Elegir y recordar

El menú principal permite elegir el espacio y guarda la preferencia en
`localStorage`, clave `pm-canvas-workspace-v2`, con valores `excalidraw`, `design`, `advanced` o `slides`.
Sin un valor válido, el editor comienza en `excalidraw`. `defaultWorkspace` permite
cambiar ese valor inicial:

```tsx
<Canvas2Editor initialScene={scene} pages layers defaultWorkspace="advanced" />
```

Un host puede controlar la elección:

```tsx
import { useState } from 'react';
import { Canvas2Editor, type CanvasWorkspace } from '@pm/canvas/ui';

function Editor({ scene }) {
  const [workspace, setWorkspace] = useState<CanvasWorkspace>('design');
  return <Canvas2Editor initialScene={scene} pages layers
    workspace={workspace} onWorkspaceChange={setWorkspace} />;
}
```

La preferencia guardada tiene prioridad sobre `defaultWorkspace`, que se lee al
montar. En modo controlado, el callback solicita un cambio y el host debe actualizar
`workspace`; solo se guarda el valor aceptado. Si el almacenamiento está bloqueado,
la elección funciona durante la sesión. Nunca uses `key={workspace}`: desmontaría el motor y perdería
su sesión. Para abrir otro documento sí se puede usar `key={documentId}`.

La elección no invoca operaciones de escena: conserva elementos, archivos,
selección y deshacer. Al cambiar el espacio disponible, el motor vuelve a medir
su superficie. La biblioteca del host puede remontarse al cambiar la
distribución; su estado duradero debe vivir en el host.

## Carpetas y extensión

`ui/workspaces/WorkspaceLayout.tsx` mantiene la capa de paneles y una superficie
estable. `ExcalidrawWorkspace.tsx`, `design/DesignWorkspace.tsx` y
`advanced/AdvancedWorkspace.tsx` colocan la misma lista de paneles (`types.ts`);
`MobilePanels.tsx`, la hoja del móvil. `advanced/AdvancedChrome.tsx` pinta la barra,
las pestañas y el estado de Experta. La composición de capacidades pertenece a
`ui/editor/Canvas2.tsx`; cada panel reutilizable vive en `ui/panels/`.

Para añadir otra distribución, amplía `CanvasWorkspace`, implementa su marco
en una carpeta propia y añade su opción y etiquetas al menú. Conserva la
superficie y la sesión en el mismo lugar del árbol React. Las operaciones de
edición se implementan en `core`, y se reutilizan desde cada UI.

Los textos `labels.workspace` admiten traducción. El tema lo elige quien monta el editor.
Si nadie lo elige (sin `theme`, o con `themeChoice` en `app`), Experta abre en oscuro; los
colores del documento no se invierten. La cuadrícula queda desactivada en Experta.

Estos espacios organizan las capacidades actuales. No añaden retoque raster,
máscaras, filtros de Photoshop ni fidelidad adicional al importar PSD/AI/PPTX.

## Comprobar

`pnpm test` incluye cambios de espacio con una sesión montada, modo controlado,
persistencia, traducciones y vista de lectura. El test de sesión verifica
la misma instancia, elementos y selección, sin nuevas escrituras al historial;
usa un doble del motor. Para probar el motor real ejecuta `pnpm dev:workspaces`
y abre la URL indicada por Vite. Comprueba dibujo, selección, alternancia,
deshacer, arrastre y ancho reducido.



El cambio de clave deja de heredar el antiguo valor `design`, que se guardaba automáticamente. No modifica documentos ni historiales.


## Presentación (`slides`)

`ui/workspaces/slides/`. Cada diapositiva es una página (frame): no hay formato
nuevo. Lo único que se guarda de más va en el `customData` del marco
(`core/slideMeta.ts`): notas del orador (`c2notes`), saltar al presentar
(`c2skip`) y transición (`c2transition`).

El cromo va ENCIMA de Excalidraw, en capas (z 3, entre el lienzo y su interfaz),
porque su caja recorta lo que sale de ella y las opciones de formato de la
selección —nativas— tienen que caer dentro de la barra. Por eso:

- la diapositiva activa se encaja en el hueco que dejan las capas
  (`core/slideView.ts`, sin animación ni historial) y las vecinas se tapan con
  el color de la mesa;
- la barra de Excalidraw, su menú ☰ y su pie se ocultan; los menús de la fila
  superior y la barra hacen lo mismo con las órdenes de `core` o con sus
  atajos (`slideCommands.ts`, por el mismo reenvío de `keyRouting.ts`);
- exportar usa `ui/shared/exportActions.ts`, el mismo camino que el menú ☰.

Presentar pinta cada diapositiva con `exportSceneSvg` en línea (usa las fuentes
ya cargadas) en un portal a `<body>`, a pantalla completa; la vista del orador
es otro portal del mismo árbol a una ventana aparte. Sin páginas o en móvil el
espacio se pinta como Diseño, sin cambiar la preferencia guardada. El host
puede añadir título, «Detalles», «Importar tema» y comentar con la prop
`slides` de `Canvas2Editor`.

Importar y exportar en Presentación:

- **Archivo › Exportar › PowerPoint (.pptx) / Plantilla (.potx)**: toda la
  presentación, editable en PowerPoint, Keynote o Google Slides, con notas,
  ocultas y fundido. Mismo camino que el menú ☰ (`exportActions.ts`).
- **Archivo › Importar diapositivas…** (y en el menú ☰ de los otros espacios,
  también cuando Presentación no cabe), solo si el host pasa
  `slides.importSlides`: el host lee el fichero, sube sus imágenes y lo
  convierte (`documentToScene`); el espacio añade las diapositivas detrás de la
  activa en una entrada de deshacer (`core/insertPages.ts`). Si `load` falla con
  un `code` conocido (`slides.importReasons`), el aviso dice el motivo. Studio usa el
  mismo lector que Carpetas (`importSlidesIntoDesign`).
- Una diapositiva que aparece (importar, insertar un componente, rehacer) pasa a
  ser la activa y se encaja en el hueco.
