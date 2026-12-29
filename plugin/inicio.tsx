/**
 * El plugin de diseños del escritorio: monta el `Canvas2Editor` de siempre y lo
 * une al núcleo. Aquí solo se pinta; abrir y guardar está en `sesion.ts`.
 */
import "./entorno";
import * as React from "react";
import { createRoot } from "react-dom/client";
import { Button, Toaster, toast } from "@polimake/ui";
import { Canvas2Editor, registerCustomFont, type Canvas2Api, type Canvas2Controls, type Canvas2Scene } from "../src/index";
import { ensurePagePapers } from "../src/core/background";
import { CaptureUpdateAction, restore, viewportCoordsToSceneCoords } from "../src/core/excal";
import { cascadePoints, insertHostImage } from "../src/core/media";
import { dropInvalidOrderKeys } from "../src/core/orderKeys";
import { relayoutPages } from "../src/core/pages";
import "../src/ui/shared/canvas2.css";
import { labelsFor } from "../src/ui/shared/labels";
import type { Abierta, Dibujado } from "./conservar";
import { CONTRATO, ErrorDelNucleo, conectar, type Saludo } from "./nucleo";
import { recibir } from "./pegar";
import { Sesion, type Lienzo as LienzoMontado } from "./sesion";
import { TEXTOS_DEL_PLUGIN, type Idioma } from "./textos";
import "./estilos.css";

const Mensaje = ({ children }: { children: React.ReactNode }) => (
  <p role="status" className="grid h-full place-items-center p-6 text-center text-sm text-muted-foreground">
    {children}
  </p>
);

const Aviso = ({ urgente = false, texto, children }: { urgente?: boolean; texto: string; children?: React.ReactNode }) => (
  <div role={urgente ? "alert" : "status"} className="flex shrink-0 flex-wrap items-center gap-2 bg-muted px-4 py-2 text-sm">
    <span className="grow basis-64">{texto}</span>
    <div className="ml-auto flex flex-wrap justify-end gap-2">{children}</div>
  </div>
);

/** Lleva un rato guardando: el disco o la red no contestan. */
function useTarda(guardando: boolean): boolean {
  const [tarda, setTarda] = React.useState(false);
  React.useEffect(() => {
    if (!guardando) return;
    const reloj = setTimeout(() => setTarda(true), 10_000);
    return () => (clearTimeout(reloj), setTarda(false));
  }, [guardando]);
  return tarda;
}

type Preferencias = Pick<Saludo, "tema" | "idioma">;

/** Español si lo es (también es-ES, es-MX…); para los demás, inglés. */
const idiomaDe = ({ idioma }: Preferencias): Idioma => (idioma?.slice(0, 2) === "es" ? "es" : "en");

function vestir(preferencias: Preferencias) {
  document.documentElement.lang = idiomaDe(preferencias);
  document.documentElement.classList.toggle("dark", preferencias.tema === "oscuro");
}

/**
 * Las letras que aquí no se cargan, dadas de alta por su nombre: el texto sigue
 * siendo de esa letra y, si está instalada en el equipo, sale con ella.
 */
const darDeAlta = (abierta: Abierta) => abierta.letrasQueFaltan.forEach(registerCustomFont);

/** Como la carga Excalidraw. Falla si trae algo que no admite. */
const restaurar = ({ escena }: Abierta) => restore({ ...escena, elements: dropInvalidOrderKeys(escena?.elements ?? []) } as never, null, null, { repairBindings: true });

/** Cambia la escena sin tocar la vista ni dejar pasos que deshacer hacia la de antes. */
function recargarEscena(api: Canvas2Api, abierta: Abierta, langCode: string) {
  darDeAlta(abierta);
  const { elements, files } = restaurar(abierta);
  api.addFiles(Object.values(files));
  api.updateScene({ elements, captureUpdate: CaptureUpdateAction.NEVER });
  // Las páginas que no ha hecho el lienzo se ordenan ya, como al abrir: si lo hace él luego, parece un cambio y se guarda.
  ensurePagePapers(api, "never");
  relayoutPages(api, "never", labelsFor(langCode).pages);
  api.history.clear();
}

/** A donde lleva «Copiar el enlace al objeto». Con uno que no es de un objeto no hace nada. */
function irAlObjeto(api: Canvas2Api, enlace: string) {
  const id = /[?&]element=([^&#]+)/.exec(enlace)?.[1] ?? "";
  const suyos = api.getSceneElements().filter((e) => e.id === id || e.groupIds.includes(id));
  // Señalado, su página pasa a ser la que se ve: en Presentación, las demás están tapadas.
  if (suyos.length) api.updateScene({ appState: { selectedElementIds: Object.fromEntries(suyos.map((e) => [e.id, true as const])) }, captureUpdate: CaptureUpdateAction.NEVER });
  api.scrollToContent(enlace);
}

/** Lo de las fotos que necesita la sesión. `pagina`: la que se está viendo. */
const lasFotosDe = (api: Canvas2Api, pagina: () => string | null): Pick<LienzoMontado, "pintar" | "insertar" | "ensenar"> => ({
  pintar: (fotos) => api.addFiles(fotos as never),
  insertar: async (fotos, en) => {
    const puntos = en && cascadePoints(api, viewportCoordsToSceneCoords({ clientX: en.x, clientY: en.y }, api.getAppState()), fotos.length);
    for (const [i, foto] of fotos.entries()) {
      // `guardada` va con el fichero: así, lo que se copia dice qué foto es.
      api.addFiles([foto] as never);
      await insertHostImage(api, foto, { pageId: pagina() ?? undefined, at: puntos?.[i] });
    }
  },
  ensenar: (faltan) => {
    const huecos = api.getSceneElements().filter((e) => e.type === "image" && faltan.includes(e.fileId as string));
    const { selectedElementIds } = api.getAppState();
    const hueco = huecos.find((e) => selectedElementIds[e.id]) ?? huecos[0];
    if (!hueco) return faltan[0];
    api.updateScene({ appState: { selectedElementIds: { [hueco.id]: true } }, captureUpdate: CaptureUpdateAction.NEVER });
    api.scrollToContent(hueco, { animate: false });
    return (hueco as { fileId?: string }).fileId ?? faltan[0];
  },
});

function porQueNoSeExporto(e: unknown, t: (typeof TEXTOS_DEL_PLUGIN)[Idioma]): string {
  if (!(e instanceof ErrorDelNucleo)) return t.sinExportar;
  const motivo = t.porqueNoSeExporta[e.codigo as keyof typeof t.porqueNoSeExporta];
  if (motivo) return `${t.exportarFallido} ${motivo}`;
  // Ese nombre ya está o se está usando: el núcleo dice cuál es, y viene como un fallo más.
  return e.message.endsWith("elige otro nombre") ? `${t.exportarFallido} ${e.message}.` : t.sinExportar;
}

type AbrirEnlace = (url: string) => Promise<unknown>;

function Lienzo({ sesion, abrirEnlace, clave, nombre, abierta, tema, idioma, viendo, quieto }: { sesion: Sesion; abrirEnlace: AbrirEnlace; clave: number; nombre: string; abierta: Abierta; tema: "light" | "dark"; idioma: Idioma; viendo: boolean; quieto: boolean }) {
  const [inicial] = React.useState(() => {
    darDeAlta(abierta);
    // Excalidraw la carga más tarde, y si entonces falla se queda en «Abriendo…» para siempre: que falle aquí.
    restaurar(abierta);
    return abierta.escena as Canvas2Scene | null;
  });
  const mandos = React.useRef<Canvas2Controls | null>(null);
  const lienzo = React.useRef<Canvas2Api | null>(null);
  const pagina = React.useRef<string | null>(null);
  const langCode = idioma === "es" ? "es-ES" : "en";
  const t = TEXTOS_DEL_PLUGIN[idioma];
  // Sin vista del orador: abre otra ventana, y el marco no deja.
  const slides = React.useMemo(() => ({ presenterView: false, title: nombre, onInsertImage: () => void sesion.elegirFoto() }), [nombre, sesion]);
  const caja = React.useRef<HTMLDivElement>(null);
  /** La carpeta a la que se están exportando todas las páginas. */
  const carpeta = React.useRef<string | null>(null);
  const avisarDeLoExportado = (nombre: string) => {
    const faltan = sesion.vista.fotosQueFaltan.length;
    if (faltan) toast.warning(t.exportado(nombre), { description: t.exportadoSinFotos(faltan) });
    else toast.success(t.exportado(nombre));
  };
  React.useEffect(() => () => ((sesion.exportando = false), sesion.ponerLienzo(clave, null)), [sesion, clave]);
  // Mientras la escena entra no se puede tocar: lo dibujado entonces se tomaría por
  // parte del fichero. Al acabar, el teclado vuelve al lienzo, si nadie más lo tiene.
  React.useEffect(() => {
    if (!quieto && document.activeElement === document.body) caja.current?.querySelector<HTMLElement>(".excalidraw")?.focus({ preventScroll: true });
  }, [quieto]);
  return (
    <div ref={caja} className="absolute inset-0" inert={quieto}>
      <Canvas2Editor
        initialScene={inicial}
        onReady={(api, controles) => {
          mandos.current = controles;
          lienzo.current = api;
          sesion.ponerLienzo(clave, { soltar: controles.flushSceneChange, recargar: (otra) => controles.changeFromHost(() => recargarEscena(api, otra, langCode)), ...lasFotosDe(api, () => pagina.current) });
        }}
        onSceneChange={(escena) => sesion.llegaEscena(clave, escena as unknown as Dibujado)}
        // Elegir o dejar Presentación cambia el diseño, y el lienzo no lo da hasta el siguiente cambio.
        onWorkspaceChange={() => mandos.current && sesion.cambiaLaMarca(clave, mandos.current.withWorkspace)}
        changeDebounceMs={150}
        // El marco no puede abrir ventanas: los de fuera los abre Polimake. Los que Excalidraw abriría en esta misma página (`isLocalLink`) se llevarían el editor.
        onLinkOpen={({ link }, evento) => {
          evento.preventDefault();
          if (!link) return;
          if (!link.startsWith("/") && !link.includes(location.origin)) abrirEnlace(link).catch(() => toast.error(t.enlaceSinAbrir));
          else if (lienzo.current) irAlObjeto(lienzo.current, link);
        }}
        fontOverrides={abierta.letras}
        theme={tema}
        langCode={langCode}
        viewMode={viendo}
        nativeImageExport={false}
        embeds={false}
        onActivePageChange={(id) => (pagina.current = id)}
        hydrateFiles={(opciones) => sesion.paraExportar(lienzo.current?.getFiles() ?? {}, opciones?.output === "dataurl")}
        saveFile={async (fichero, propuesto) => {
          carpeta.current = null;
          const nombre = await sesion.guardarExportado(fichero, propuesto);
          if (nombre) avisarDeLoExportado(nombre);
          return nombre !== null;
        }}
        saveFolder={async (propuesto) => {
          const elegida = await sesion.elegirCarpeta(propuesto);
          if (!elegida) return elegida;
          carpeta.current = elegida.nombre;
          return async (fichero, nombre) => (await elegida.guardar(fichero, nombre)) !== null;
        }}
        // Lo que va a una carpeta se dice una vez, al acabar.
        onExported={() => carpeta.current && avisarDeLoExportado(carpeta.current)}
        onExporting={(empieza) => {
          sesion.exportando = empieza;
          void (empieza ? toast.loading(t.exportando, { id: "exportar" }) : toast.dismiss("exportar"));
        }}
        onExportError={(e) => toast.error(porQueNoSeExporto(e, t), { duration: 10000 })}
        slides={slides}
        pageThumbnails
        pages
        layers
      />
    </div>
  );
}

/** Si el lienzo se cae, lo dice en vez de dejar la ventana en blanco. */
class SiSeCae extends React.Component<{ mensaje: string; alCaer: () => void; children: React.ReactNode }> {
  state = { caido: false };
  static getDerivedStateFromError = () => ({ caido: true });
  componentDidCatch() {
    this.props.alCaer();
  }
  render = () => (this.state.caido ? <Mensaje>{this.props.mensaje}</Mensaje> : this.props.children);
}

function Diseno({ sesion, abrirEnlace, preferencias }: { sesion: Sesion; abrirEnlace: AbrirEnlace; preferencias: Preferencias }) {
  const vista = React.useSyncExternalStore(sesion.suscribir, () => sesion.vista);
  const idioma = idiomaDe(preferencias);
  const t = TEXTOS_DEL_PLUGIN[idioma];
  const { clave, abierta, asentada, soloLectura, guardado, borrador, otraRota, sinCopias, copiaFallida, fotosQueFaltan, fotoFallida } = vista;
  const tarda = useTarda(guardado === "guardando");
  /** Lo que faltaba al pulsar «Entendido»: si falta algo más, se vuelve a decir. */
  const [visto, setVisto] = React.useState("");
  React.useEffect(
    () =>
      recibir(window, {
        conoce: sesion.tieneFoto,
        elegir: () => void sesion.elegirFoto(),
        fotos: (fotos, en) => void sesion.anadirFotos(fotos, en),
        elementos: (elementos, files) => void sesion.pegarFotosDe(elementos, files),
        noSePuede: sesion.avisarDeLaFoto,
      }),
    [sesion]
  );

  if (!abierta) return <Mensaje>{vista.errorAlAbrir ? t[vista.errorAlAbrir] : t.abriendo}</Mensaje>;
  const faltan = [
    fotosQueFaltan.length ? t.faltanFotos(fotosQueFaltan.length) : "",
    abierta.letrasQueFaltan.length ? t.faltanLetras(abierta.letrasQueFaltan) : "",
  ].filter(Boolean);
  const loQueFalta = [clave, ...fotosQueFaltan].join();
  const copia = sinCopias ? null : (
    <Button size="sm" variant="outline" onClick={() => void sesion.guardarComo()}>
      {t.copia}
    </Button>
  );
  return (
    <div className="flex h-full flex-col">
      <header className="flex shrink-0 items-center justify-end gap-4 px-4 py-2 text-xs text-muted-foreground">
        {vista.cargandoFotos ? <span role="status">{t.cargandoFotos}</span> : null}
        <span role="status" className={guardado === "error" ? "shrink-0 text-destructive" : "shrink-0"}>
          {!asentada ? (vista.errorAlAbrir ? "" : t.abriendo) : soloLectura ? t.soloLectura : t[guardado]}
        </span>
      </header>
      {soloLectura ? <Aviso texto={t[soloLectura]}>{soloLectura === "tamano" ? null : copia}</Aviso> : null}
      {borrador ? (
        <Aviso urgente texto={borrador === "igual" ? t.borradorIgual : t.borradorOtro}>
          <Button size="sm" variant="outline" onClick={() => sesion.descartarBorrador()}>
            {t.descartar}
          </Button>
          <Button size="sm" onClick={() => sesion.recuperarBorrador()}>
            {t.recuperar}
          </Button>
        </Aviso>
      ) : null}
      {guardado === "conflicto" ? (
        <Aviso urgente texto={otraRota ? t.otraRota : t.avisoDeConflicto}>
          {copia}
          {otraRota ? null : (
            <Button size="sm" variant="outline" title={t.recargarDetalle} onClick={() => void sesion.recargar()}>
              {t.recargar}
            </Button>
          )}
          {soloLectura ? null : (
            <Button size="sm" title={t.quedarseDetalle} onClick={() => void sesion.quedarseConLoSuyo()}>
              {t.quedarse}
            </Button>
          )}
        </Aviso>
      ) : null}
      {guardado === "error" ? (
        <Aviso urgente texto={`${t.porque[vista.motivo as keyof typeof t.porque] ?? t.error}. ${t.siguenAqui}`}>
          {copia}
          <Button size="sm" onClick={() => void sesion.guardarYa()}>
            {t.reintentar}
          </Button>
        </Aviso>
      ) : null}
      {tarda ? <Aviso texto={t.tarda} /> : null}
      {sinCopias ? <Aviso texto={t.sinCopias} /> : null}
      {copiaFallida ? <Aviso urgente texto={copiaFallida === true ? t.copiaFallida : copiaFallida} /> : null}
      {faltan.length && visto !== loQueFalta && !vista.errorAlAbrir ? (
        <Aviso texto={[...faltan, t.siguenEnElFichero(fotosQueFaltan.length + abierta.letrasQueFaltan.length)].join(" ")}>
          <Button size="sm" variant="outline" onClick={() => setVisto(loQueFalta)}>
            {t.entendido}
          </Button>
          {fotosQueFaltan.length && !soloLectura && !borrador ? (
            <Button size="sm" onClick={() => void sesion.buscarFoto()}>
              {t.buscarFoto}
            </Button>
          ) : null}
        </Aviso>
      ) : null}
      {fotoFallida ? (
        <Aviso urgente texto={t.porqueLaFoto[fotoFallida as keyof typeof t.porqueLaFoto] ?? t.fotoFallida}>
          <Button size="sm" variant="outline" onClick={() => sesion.avisarDeLaFoto(null)}>
            {t.entendido}
          </Button>
        </Aviso>
      ) : null}
      <div className="relative min-h-0 flex-1">
        <SiSeCae key={clave} mensaje={t.pintar} alCaer={() => sesion.noSePinta(clave)}>
          <Lienzo
            sesion={sesion}
            abrirEnlace={abrirEnlace}
            clave={clave}
            nombre={vista.nombre}
            abierta={abierta}
            tema={preferencias.tema === "oscuro" ? "dark" : "light"}
            idioma={idioma}
            viendo={soloLectura !== null}
            quieto={!asentada || borrador !== null}
          />
        </SiSeCae>
      </div>
      <Toaster theme={preferencias.tema === "oscuro" ? "dark" : "light"} />
    </div>
  );
}

async function arrancar() {
  const raiz = createRoot(document.getElementById("raiz")!);
  const nucleo = await conectar();
  const sesion = new Sesion(nucleo);
  const abrirEnlace: AbrirEnlace = (url) => nucleo.pedir("enlaces.abrir", { url });

  // Todo puesto antes de saludar: con la primera petición empieza a llegar lo del núcleo.
  let saludado = () => {};
  const trasElSaludo = new Promise<void>((cumplir) => (saludado = cumplir));
  nucleo.atender("alAbrir", async (datos: { ref: unknown; nombre: string }) => {
    await trasElSaludo;
    await sesion.abrir(datos);
  });
  nucleo.atender("alCerrar", () => {
    // Lo que se está escribiendo en una caja pasa al diseño al salir de ella.
    (document.activeElement as HTMLElement | null)?.blur();
    return sesion.cerrar();
  });
  nucleo.atender("herramienta", ({ nombre }: { nombre: string }) => {
    throw new ErrorDelNucleo("no_existe", `Diseños no tiene la herramienta «${nombre}»`);
  });
  nucleo.escuchar("alCambiarFuera", (datos: { ref: unknown; revision: unknown }) => void sesion.cambioFuera(datos));

  let ahora: Preferencias = { tema: "claro", idioma: "es" };
  let cambiadas: Partial<Preferencias> = {};
  let alCambiarlas = (nuevas: Partial<Preferencias>): void => void (cambiadas = { ...cambiadas, ...nuevas });
  nucleo.escuchar("alCambiarPreferencias", (nuevas: Partial<Preferencias>) => alCambiarlas(nuevas));

  let saludo: Saludo;
  try {
    saludo = await nucleo.pedir<Saludo>("nucleo.saludar", { contrato: CONTRATO });
  } catch {
    // Sin saludo no se sabe el idioma: el de Polimake.
    raiz.render(<Mensaje>{TEXTOS_DEL_PLUGIN.es.sinSaludo}</Mensaje>);
    return;
  }
  if (!saludo.capacidades?.includes("documento")) {
    vestir(saludo);
    raiz.render(<Mensaje>{TEXTOS_DEL_PLUGIN[idiomaDe(saludo)].sinDocumento}</Mensaje>);
    return;
  }

  // Antes que el lienzo, que con Ctrl+S y Ctrl+O guarda o abre ficheros por su cuenta.
  window.addEventListener(
    "keydown",
    (e) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
      const tecla = e.key.toLowerCase();
      if (tecla !== "s" && tecla !== "o") return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (tecla === "s") void (e.shiftKey ? sesion.guardarComo() : sesion.guardarYa());
    },
    { capture: true }
  );
  alCambiarlas = (nuevas) => {
    ahora = { ...ahora, ...nuevas };
    vestir(ahora);
    raiz.render(<Diseno sesion={sesion} abrirEnlace={abrirEnlace} preferencias={ahora} />);
  };
  alCambiarlas({ tema: saludo.tema, idioma: saludo.idioma, ...cambiadas });
  saludado();
}

void arrancar();
