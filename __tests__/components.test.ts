import { describe, expect, it, vi } from 'vitest';
import { excalMock, fakeApi, frame, member } from './helpers';

vi.mock('../src/core/excal', () => excalMock);

const {
  appendComponentToEditorConfig,
  cloneSceneElements,
  deriveComponentMeta,
  extractComponentFragment,
  fitImageInBox,
  instantiateComponent,
  listSlots,
  measureWrappedText,
  pageTemplateOrigin,
  replacePageWithComponent,
} = await import('../src/core/components.js');
const { insertComponentIntoScene, extractPageForComponent } = await import('../src/core/insertComponent.js');

// ─── Fixtures ────────────────────────────────────────────────────────────────

/** editorConfig de un componente: una página con titular-slot, foto y papel. */
function componentConfig() {
  return {
    elements: [
      frame('pg1', 0, 0, 1080, 1350, { name: 'Story CTA' }),
      member('paper', 'pg1', 0, 0, 1080, 1350, { customData: { c2: 'pageBackground' } }),
      member('tit', 'pg1', 84, 900, 912, 100, {
        type: 'text',
        text: 'Titular de ejemplo',
        originalText: 'Titular de ejemplo',
        fontSize: 64,
        lineHeight: 1.2,
        customData: { c2: 'slot', name: 'titular', maxChars: 60 },
      }),
      member('img', 'pg1', 0, 0, 1080, 800, { type: 'image', fileId: 'file-a' }),
    ],
    files: {
      'file-a': { id: 'file-a', dataURL: 'https://cdn.example/a.webp', mimeType: 'image/webp' },
      'file-huerfano': { id: 'file-huerfano', dataURL: 'https://cdn.example/x.webp', mimeType: 'image/webp' },
    },
    fonts: [{ family: 'Recoleta (marca)', src: 'https://cdn.example/recoleta.woff2' }],
    appState: { viewBackgroundColor: '#ffffff' },
  };
}

// ─── cloneSceneElements ──────────────────────────────────────────────────────

describe('cloneSceneElements', () => {
  it('acuña ids nuevos y remapea las referencias internas', () => {
    const group = [
      frame('f1', 0, 0, 100, 100),
      member('a', 'f1', 10, 10, 20, 20, { boundElements: [{ id: 'b', type: 'arrow' }], groupIds: ['g1'] }),
      member('b', 'f1', 40, 40, 20, 20, { containerId: 'a', groupIds: ['g1'] }),
    ] as any[];

    const { clones, idMap } = cloneSceneElements(group, { dx: 500 });

    expect(clones).toHaveLength(3);
    for (const original of group) {
      expect(idMap.get(original.id)).not.toBe(original.id);
    }
    const [f, a, b] = clones as any[];
    expect(f.x).toBe(500);
    expect(a.frameId).toBe(f.id);
    expect(b.containerId).toBe(a.id);
    expect(a.boundElements[0].id).toBe(b.id);
    // Los groupIds también se reacuñan, pero conservando la agrupación.
    expect(a.groupIds[0]).toBe(b.groupIds[0]);
    expect(a.groupIds[0]).not.toBe('g1');
    // Identidad fresca para el store: sin index heredado, versión subida.
    expect('index' in f).toBe(false);
    expect(a.version).toBe(1);
  });

  it('remapea fileId solo cuando se pide (instanciación)', () => {
    const group = [member('img', null as any, 0, 0, 10, 10, { type: 'image', fileId: 'file-a' })] as any[];

    const sinMapa = cloneSceneElements(group);
    expect((sinMapa.clones[0] as any).fileId).toBe('file-a');

    const fileIdMap = new Map<string, string>();
    const conMapa = cloneSceneElements(group, { fileIdMap });
    expect((conMapa.clones[0] as any).fileId).toBe(fileIdMap.get('file-a'));
    expect(fileIdMap.get('file-a')).not.toBe('file-a');
  });
});

// ─── Medición y encaje ───────────────────────────────────────────────────────

describe('measureWrappedText / fitImageInBox', () => {
  it('parte el texto por ancho medio de glifo y devuelve la altura', () => {
    const wrapped = measureWrappedText('una frase con varias palabras que no cabe en una línea', {
      width: 400,
      fontSize: 40,
      lineHeight: 1.2,
    });
    expect(wrapped.lines.length).toBeGreaterThan(1);
    expect(wrapped.height).toBe(wrapped.lines.length * 40 * 1.2);
    // Nada se pierde al envolver.
    expect(wrapped.text.replace(/\n/g, ' ')).toContain('varias palabras');
  });

  it('contiene la imagen entera, centrada — nunca recorta ni deforma', () => {
    // Panorámica 2:1 en caja cuadrada: ancho manda, sobra alto.
    const wide = fitImageInBox(2, { x: 0, y: 0, width: 100, height: 100 });
    expect(wide).toEqual({ x: 0, y: 25, width: 100, height: 50 });
    // Vertical 1:2 en la misma caja: alto manda, sobra ancho.
    const tall = fitImageInBox(0.5, { x: 0, y: 0, width: 100, height: 100 });
    expect(tall).toEqual({ x: 25, y: 0, width: 50, height: 100 });
    // Ratio inválido no revienta: cae al 1.5 por defecto.
    const bad = fitImageInBox(NaN, { x: 0, y: 0, width: 150, height: 150 });
    expect(bad.width).toBe(150);
  });
});

// ─── Slots ───────────────────────────────────────────────────────────────────

describe('listSlots', () => {
  it('detecta customData, azúcar {{…}} y la imagen implícita', () => {
    const elements = [
      member('t1', 'f', 0, 0, 10, 10, { type: 'text', text: 'fijo', customData: { c2: 'slot', name: 'titular', maxChars: 60 } }),
      member('t2', 'f', 0, 0, 10, 10, { type: 'text', text: '{{cta}}' }),
      member('i1', 'f', 0, 0, 100, 100, { type: 'image', fileId: 'a' }),
      member('i2', 'f', 0, 0, 500, 500, { type: 'image', fileId: 'b' }),
    ] as any[];

    const slots = listSlots(elements);
    expect(slots).toEqual([
      { name: 'titular', type: 'text', elementId: 't1', maxChars: 60 },
      { name: 'cta', type: 'text', elementId: 't2', implicit: true },
      // La imagen MÁS GRANDE es el slot implícito 'foto'.
      { name: 'foto', type: 'image', elementId: 'i2', implicit: true },
    ]);
  });

  it('un slot de imagen declarado desactiva la imagen implícita', () => {
    const elements = [
      member('i1', 'f', 0, 0, 100, 100, { type: 'image', customData: { c2: 'slot', name: 'logo' } }),
      member('i2', 'f', 0, 0, 900, 900, { type: 'image' }),
    ] as any[];
    const slots = listSlots(elements);
    expect(slots).toEqual([{ name: 'logo', type: 'image', elementId: 'i1' }]);
  });

  it('el papel de página (otro customData.c2) no es un slot', () => {
    const elements = [member('p', 'f', 0, 0, 10, 10, { customData: { c2: 'pageBackground' } })] as any[];
    expect(listSlots(elements)).toEqual([]);
  });
});

describe('deriveComponentMeta', () => {
  it('inventaría los slots verificables de la escena', () => {
    const cfg = componentConfig();
    const meta = deriveComponentMeta(cfg.elements as any[], { description: 'Story con CTA', tags: ['story'] });
    expect(meta).toEqual({
      description: 'Story con CTA',
      tags: ['story'],
      slots: {
        titular: { type: 'text', maxChars: 60 },
        foto: { type: 'image' },
      },
    });
  });
});

// ─── Extracción ──────────────────────────────────────────────────────────────

describe('extractComponentFragment', () => {
  it('extrae marco, miembros, solo los ficheros referenciados y las fuentes', () => {
    const fragment = extractComponentFragment(componentConfig());
    expect(fragment).not.toBeNull();
    expect(fragment!.frame.id).toBe('pg1');
    expect(fragment!.members.map((m: any) => m.id)).toEqual(['paper', 'tit', 'img']);
    // El fichero huérfano NO viaja con el fragmento.
    expect(Object.keys(fragment!.files)).toEqual(['file-a']);
    expect(fragment!.fonts).toHaveLength(1);
    expect(fragment!.pageSize).toEqual({ width: 1080, height: 1350 });
  });

  it('rechaza configs legacy (array) y sin marcos', () => {
    expect(extractComponentFragment([{ a: 'legacy' }])).toBeNull();
    expect(extractComponentFragment({ elements: [member('x', null as any, 0, 0, 5, 5)] })).toBeNull();
    expect(extractComponentFragment(null)).toBeNull();
  });
});

// ─── Instanciación ───────────────────────────────────────────────────────────

describe('instantiateComponent', () => {
  it('clona con ficheros reacuñados y rellena slots de texto e imagen', () => {
    const fragment = extractComponentFragment(componentConfig())!;
    const instance = instantiateComponent(fragment, {
      dx: 2000,
      slots: {
        titular: 'Nuevo titular de la pieza',
        foto: { url: 'https://cdn.example/nueva.jpg', w: 1000, h: 2000 },
      },
    });

    expect(instance.elements).toHaveLength(4);
    expect(instance.unknownSlots).toEqual([]);

    const text = instance.elements.find((e: any) => e.type === 'text') as any;
    expect(text.originalText).toBe('Nuevo titular de la pieza');
    expect(text.autoResize).toBe(false);
    expect(text.id).not.toBe('tit');

    const image = instance.elements.find((e: any) => e.type === 'image') as any;
    // El slot de foto acuña un fichero NUEVO apuntando a la URL dada…
    expect(instance.files[image.fileId]).toMatchObject({
      dataURL: 'https://cdn.example/nueva.jpg',
      mimeType: 'image/jpeg',
    });
    // …y con medidas reales (1:2) la imagen se CONTIENE en su caja 1080x800.
    expect(image.height).toBe(800);
    expect(image.width).toBe(400);
    // La caja original arranca en x=0 y el marco se movió 2000.
    expect(image.x).toBe(2000 + (1080 - 400) / 2);
  });

  it('un slot con aire entre letras parte antes (customData.espaciado)', () => {
    const lineas = (espaciado?: number) => {
      const cfg = componentConfig();
      const titular = cfg.elements[2] as any;
      titular.customData = { ...titular.customData, ...(espaciado !== undefined ? { espaciado } : {}) };
      const instance = instantiateComponent(extractComponentFragment(cfg)!, { slots: { titular: 'Nuevo titular de la pieza' } });
      const el = (instance.elements as any[]).find((e) => e.type === 'text');
      expect(el.customData.espaciado).toBe(espaciado);
      return el.text.split('\n').length;
    };
    expect(lineas()).toBe(1);
    expect(lineas(0.4)).toBe(2);
  });

  // studio#500: un título en relieve son copias apiladas; solo una es el hueco.
  it('las copias de un título en relieve cambian con su hueco y su solape no cuenta como fallo', () => {
    const cfg = {
      elements: [
        frame('pg', 0, 0, 1080, 1080),
        member('sombra', 'pg', 196, 80, 600, 120, { type: 'text', text: 'Bubble', fontSize: 90, groupIds: ['g'] }),
        member('tit', 'pg', 188, 77, 600, 120, { type: 'text', text: 'Bubble', fontSize: 90, groupIds: ['g'], customData: { c2: 'slot', name: 'titular' } }),
        member('otro', 'pg', 188, 600, 600, 60, { type: 'text', text: 'Bubble', fontSize: 40 }),
      ],
      files: {},
      appState: {},
    };
    const instance = instantiateComponent(extractComponentFragment(cfg)!, { slots: { titular: 'Comer' } });
    const [, sombra, tit, otro] = instance.elements as any[];
    expect(tit.originalText).toBe('Comer');
    expect(sombra.originalText).toBe('Comer');
    expect(sombra.x - tit.x).toBe(196 - 188);
    // Fuera del grupo, el mismo texto no es una copia.
    expect(otro.text).toBe('Bubble');
    expect(tit.customData.pisaAdrede).toEqual([sombra.id]);
    expect(sombra.customData.pisaAdrede).toEqual([tit.id]);
    expect(otro.customData?.pisaAdrede).toBeUndefined();
  });

  // studio#500: el número de una agenda va en su cuadrado, dentro de una loseta del mismo grupo.
  it('un texto en una caja dentro de otra usa la más pequeña', () => {
    const g = { groupIds: ['g'] };
    const cfg = {
      elements: [
        frame('pg', 0, 0, 1080, 1920),
        member('loseta', 'pg', 0, 420, 540, 500, { type: 'rectangle', ...g }),
        member('cuadro', 'pg', 60, 480, 190, 190, { type: 'rectangle', ...g }),
        member('dia', 'pg', 93.5, 512, 123, 104, { type: 'text', text: '12', fontSize: 104, textAlign: 'center', autoResize: false, ...g, customData: { c2: 'slot', name: 'dia' } }),
      ],
      files: {},
      appState: {},
    };
    const instance = instantiateComponent(extractComponentFragment(cfg)!, { slots: { dia: '10' } });
    const dia = (instance.elements as any[]).find((e) => e.originalText === '10');
    expect(dia.x).toBe(93.5);
    expect(dia.width).toBe(123);
  });

  it('un texto girado no ensancha la caja que lo envuelve', () => {
    const g = { groupIds: ['g'] };
    const cfg = {
      elements: [
        frame('pg', 0, 0, 1080, 1920),
        member('loseta', 'pg', 0, 420, 540, 500, { type: 'rectangle', ...g }),
        member('dia', 'pg', 257, 499, 67, 29, { type: 'text', text: 'lunes', fontSize: 24, angle: Math.PI / 2, autoResize: false, ...g, customData: { c2: 'slot', name: 'dia' } }),
      ],
      files: {},
      appState: {},
    };
    const instance = instantiateComponent(extractComponentFragment(cfg)!, { slots: { dia: 'Artículo 1 de la Declaración' } });
    const loseta = (instance.elements as any[]).find((e) => e.type === 'rectangle');
    expect(loseta.width).toBe(540);
  });

  // studio#500: una historia rellenada con textos reales no puede quedar pisada.
  describe('un hueco que crece', () => {
    /** Una story con huecos escritos a mano (`{{…}}`): cajas ajustadas a su marcador. */
    const historia = (extra: Record<string, Record<string, unknown>> = {}) => ({
      elements: [
        frame('pg', 0, 0, 1080, 1920),
        member('tit', 'pg', 90, 520, 400, 125, { type: 'text', text: '{{titular}}', fontSize: 104, lineHeight: 1.2, ...extra.tit }),
        member('dato', 'pg', 90, 820, 300, 60, { type: 'text', text: '{{dato}}', fontSize: 46, lineHeight: 1.3, ...extra.dato }),
        member('boton', 'pg', 90, 1480, 300, 90, { ...extra.boton }),
        member('lado', 'pg', 900, 900, 100, 100, { ...extra.lado }),
        member('arriba', 'pg', 90, 300, 900, 48, { type: 'text', text: 'POLIMAKE · HOY', fontSize: 40 }),
      ],
      files: {},
      appState: {},
    });
    const rellenar = (cfg: ReturnType<typeof historia>, slots: Record<string, string>) => {
      const instance = instantiateComponent(extractComponentFragment(cfg)!, { slots });
      const por = (id: string) => instance.elements[cfg.elements.findIndex((e: any) => e.id === id)] as any;
      return { por };
    };

    it('una caja ajustada a su marcador se ensancha hasta la página con el mismo margen', () => {
      const { por } = rellenar(historia(), { titular: 'Hoy se celebra' });
      expect(por('tit').x).toBe(90);
      expect(por('tit').width).toBe(1080 - 2 * 90);
      expect(por('tit').text).toBe('Hoy se celebra');
    });

    it('un ancho fijado por el autor se respeta', () => {
      const { por } = rellenar(historia({ tit: { autoResize: false } }), { titular: 'Hoy se celebra' });
      expect(por('tit').width).toBe(400);
      expect(por('tit').text.split('\n').length).toBe(2);
    });

    it('centrado crece por los dos lados; a la derecha conserva su borde', () => {
      // Centro en 400: 200 a la izquierda y 480 a la derecha; manda el menor.
      const centrado = rellenar(historia({ tit: { textAlign: 'center', x: 200 } }), { titular: 'Hoy' }).por('tit');
      expect(centrado.x + centrado.width / 2).toBe(400);
      expect(centrado.width).toBe(1080 - 2 * 200);
      const derecha = rellenar(historia({ tit: { textAlign: 'right', x: 590 } }), { titular: 'Hoy' }).por('tit');
      expect(derecha.x + derecha.width).toBe(990);
      expect(derecha.x).toBe(90);
    });

    it('dos pegados bajan juntos: la segunda línea baja lo que creció la primera', () => {
      const cfg = historia({ dato: { y: 645 } }); // pegado bajo el titular (520 + 125)
      const { por } = rellenar(cfg, { titular: 'el Día de los Derechos Humanos' });
      const crecio = por('tit').height - 125;
      expect(crecio).toBeGreaterThan(0);
      expect(por('dato').y).toBe(645 + crecio);
    });

    it('lo que crece usa antes el aire de debajo: con aire de sobra no se mueve nada', () => {
      // Titular 520..645, dato en 820: 175 de aire. Crece 109 (una línea): quedan 66, menos de la mitad (87,5).
      const { por } = rellenar(historia(), { titular: 'el Día de los Derechos Humanos' });
      const crecio = por('tit').height - 125;
      expect(por('dato').y).toBe(520 + 125 + crecio + 175 / 2);
      // El dato no creció: el botón, con 600 de aire, no se mueve.
      expect(por('boton').y).toBe(1480);
      // Un crecimiento que cabe en la mitad del aire no mueve nada.
      const poco = rellenar(historia({ tit: { height: 109 } }), { titular: 'Hoy se celebra' }).por;
      expect(poco('dato').y).toBe(820);
    });

    it('en cascada: lo que bajó empuja a lo suyo; lo de al lado y lo de encima no se mueve', () => {
      const largo = 'La Declaración Universal cumple 78 años y está traducida a más de 500 idiomas distintos en todo el mundo, y es el documento más traducido.';
      const cfg = historia({ dato: { y: 645 }, boton: { y: 705 } }); // tres pegados
      const { por } = rellenar(cfg, { titular: 'el Día de los Derechos Humanos', dato: largo });
      expect(por('boton').y).toBe(por('dato').y + por('dato').height);
      expect(por('arriba').y).toBe(300);
      const lejos = rellenar(historia({ lado: { x: 1000, width: 60 } }), { titular: 'el Día de los Derechos Humanos', dato: largo }).por;
      expect(lejos('lado').y).toBe(900);
    });

    // Batería del 10/12: con las dos líneas del titular agrupadas, si la primera crecía,
    // la regla del grupo bajaba también la primera y se volvían a pisar.
    // Batería del 10/12: el motor guarda las líneas de una frase con textAlign left aunque vaya
    // centrada o a la derecha; se ve en dónde pone cada línea.
    it('una frase centrada (líneas con el mismo centro) crece hasta el margen de la página', () => {
      const cfg = historia({
        tit: { x: 326, width: 428, groupIds: ['f'], customData: { c2: 'frase' }, textAlign: 'left' },
        dato: { x: 132.5, width: 815, y: 645, text: '{{dato}}', groupIds: ['f'], customData: { c2: 'frase' }, textAlign: 'left' },
      });
      const { por } = rellenar(cfg, { titular: 'Hoy se celebra', dato: 'el Día de los Derechos' });
      expect(por('tit').width).toBe(900);
      expect(por('tit').x).toBe(90);
      expect(por('tit').text).toBe('Hoy se celebra');
      // Con todo el ancho, se alinea como se veía: centrada.
      expect(por('tit').textAlign).toBe('center');
    });

    it('una frase a la derecha (mismo borde derecho) crece hacia la izquierda', () => {
      const cfg = historia({
        tit: { x: 562, width: 428, groupIds: ['f'], customData: { c2: 'frase' }, textAlign: 'left' },
        dato: { x: 175, width: 815, y: 645, text: '{{dato}}', groupIds: ['f'], customData: { c2: 'frase' }, textAlign: 'left' },
      });
      const { por } = rellenar(cfg, { titular: 'Hoy se celebra' });
      expect(por('tit').x + por('tit').width).toBe(990);
      expect(por('tit').width).toBe(900);
    });

    it('dos líneas agrupadas: la primera crece y empuja a la segunda, sin bajar ella', () => {
      const cfg = historia({ tit: { groupIds: ['frase'] }, dato: { y: 645, groupIds: ['frase'] } });
      const { por } = rellenar(cfg, { titular: 'Lo que pasó esta semana en el diseño', dato: 'en el mundo del diseño gráfico y las redes' });
      expect(por('tit').y).toBe(520);
      expect(por('dato').y).toBe(520 + por('tit').height);
    });

    it('un grupo empujado desde fuera baja entero, aunque alguno no esté en la columna', () => {
      const cfg = historia({ dato: { groupIds: ['g'], y: 700 }, lado: { groupIds: ['g'], x: 1000, width: 60, y: 700 } });
      const { por } = rellenar(cfg, { titular: 'el Día de los Derechos Humanos' });
      expect(por('dato').y).toBeGreaterThan(700);
      expect(por('lado').y).toBe(por('dato').y);
    });

    it('el texto de un botón usa el ancho de su caja y, si crece, la caja crece con él', () => {
      const cfg = historia({ boton: { id: 'boton', width: 310, height: 94 } });
      cfg.elements.push(member('boton-texto', 'pg', 130, 1502, 230, 50, { type: 'text', text: '{{ver_mas}}', fontSize: 42, lineHeight: 1.2, containerId: 'boton' }) as any);
      const corto = rellenar(cfg, { ver_mas: 'Ver' }).por;
      expect(corto('boton-texto').width).toBe(310 - 2 * 40);
      expect(corto('boton').width).toBe(310);
      const largo = rellenar(historia({ boton: { id: 'boton', width: 310, height: 94 } }), {}).por;
      expect(largo('boton').height).toBe(94);
      const cfg2 = historia({ boton: { id: 'boton', width: 310, height: 94 } });
      cfg2.elements.push(member('boton-texto', 'pg', 130, 1502, 230, 50, { type: 'text', text: '{{ver_mas}}', fontSize: 42, lineHeight: 1.2, containerId: 'boton' }) as any);
      const r = rellenar(cfg2, { ver_mas: 'Leer el resumen completo de la semana entera en el blog de Polimake' }).por;
      expect(r('boton').width).toBe(1080 - 90 - 90);
      const crecio = r('boton-texto').height - 50;
      expect(crecio).toBeGreaterThan(0);
      expect(r('boton').height).toBe(94 + crecio);
    });

    it('un botón del motor (rectángulo y texto en el mismo grupo, sin containerId) se trata igual', () => {
      const cfg = historia({ boton: { width: 310, height: 94, groupIds: ['b'] } });
      cfg.elements.push(member('boton-texto', 'pg', 130, 1502, 230, 50, { type: 'text', text: '{{ver_mas}}', fontSize: 42, lineHeight: 1.2, autoResize: false, groupIds: ['b'] }) as any);
      const { por } = rellenar(cfg, { ver_mas: 'Leer el resumen' });
      // La caja se ensancha para que quepa en una línea; el texto, dentro con su margen.
      expect(por('boton-texto').text).toBe('Leer el resumen');
      expect(por('boton').width).toBeGreaterThan(310);
      expect(por('boton-texto').x).toBe(por('boton').x + 40);
      expect(por('boton-texto').width).toBe(por('boton').width - 80);
    });

    // Plantillas de producción (10/12): una caja fijada a mano, con su texto de ejemplo, donde la
    // medida aproximada da más líneas de las que caben de verdad. Con el mismo texto, nada se mueve.
    it('con el mismo texto que la plantilla no crece nada, aunque la medida aproximada no cuadre', () => {
      const ejemplo = 'Elegimos la flor de temporada que está en su mejor momento';
      const cfg = historia({ tit: { text: ejemplo, originalText: ejemplo, autoResize: false, width: 300, height: 125, customData: { c2: 'slot', name: 'titular' } } });
      const { por } = rellenar(cfg, { titular: ejemplo });
      expect(por('tit').height).toBe(125);
      expect(por('dato').y).toBe(820);
      // Más largo sí crece, lo que crece de más respecto al ejemplo medido igual.
      const largo = rellenar(cfg, { titular: `${ejemplo} y la atamos con cinta de seda para la boda` }).por;
      expect(largo('tit').height).toBeGreaterThan(125);
    });

    it('un texto dentro de su caja baja con ella; lo que encoge no sube nada', () => {
      const cfg = historia({ dato: { y: 645 }, boton: { y: 720, id: 'boton' } });
      cfg.elements.push(member('boton-texto', 'pg', 130, 742, 220, 46, { type: 'text', text: 'Ver más', containerId: 'boton' }) as any);
      const { por } = rellenar(cfg, { titular: 'el Día de los Derechos Humanos' });
      expect(por('boton-texto').y - por('boton').y).toBe(742 - 720);
      expect(por('boton').y).toBeGreaterThan(720);
      const corto = rellenar(historia({ tit: { autoResize: false, width: 900, height: 300 } }), { titular: 'Hoy' }).por;
      expect(corto('dato').y).toBe(820);
    });
  });

  it('reporta los slots desconocidos en vez de inventarlos', () => {
    const fragment = extractComponentFragment(componentConfig())!;
    const instance = instantiateComponent(fragment, { slots: { inexistente: 'x' } });
    expect(instance.unknownSlots).toEqual(['inexistente']);
  });

  it('sin slots, la instancia es una copia fiel con identidad fresca', () => {
    const fragment = extractComponentFragment(componentConfig())!;
    const instance = instantiateComponent(fragment);
    const text = instance.elements.find((e: any) => e.type === 'text') as any;
    expect(text.text).toBe('Titular de ejemplo');
    // El fileId del clon existe en los ficheros de la instancia, no en los viejos.
    const image = instance.elements.find((e: any) => e.type === 'image') as any;
    expect(image.fileId).not.toBe('file-a');
    expect(instance.files[image.fileId].dataURL).toBe('https://cdn.example/a.webp');
  });
});

// ─── Composición server-side ─────────────────────────────────────────────────

describe('appendComponentToEditorConfig', () => {
  it('añade la página tras la última, fusiona ficheros y deduplica fuentes', () => {
    const target = {
      elements: [frame('dest1', 0, 0, 1080, 1350, { name: 'Página 1' })],
      files: { existente: { id: 'existente', dataURL: 'https://cdn.example/e.webp', mimeType: 'image/webp' } },
      fonts: [{ family: 'Recoleta (marca)', src: 'https://cdn.example/recoleta.woff2' }],
      appState: { viewBackgroundColor: '#fafafa' },
    };
    const fragment = extractComponentFragment(componentConfig())!;

    const result = appendComponentToEditorConfig(target, fragment, { slots: { titular: 'Hola' } })!;

    expect(result.pages).toBe(2);
    const framesOut = (result.editorConfig.elements as any[]).filter((e) => e.type === 'frame');
    expect(framesOut).toHaveLength(2);
    // Colocada tras la última página con el PAGE_GAP de siempre (48).
    expect(framesOut[1].x).toBe(0 + 1080 + 48);
    expect(framesOut[1].id).toBe(result.pageId);
    // Ficheros fusionados sin pisar los existentes.
    expect(Object.keys(result.editorConfig.files)).toContain('existente');
    expect(Object.keys(result.editorConfig.files).length).toBe(2);
    // La fuente repetida NO se duplica.
    expect(result.editorConfig.fonts).toHaveLength(1);
    // El appState del destino sobrevive.
    expect((result.editorConfig as any).appState.viewBackgroundColor).toBe('#fafafa');
  });

  it('rechaza un destino legacy (array) — el endpoint lo convierte en 400', () => {
    const fragment = extractComponentFragment(componentConfig())!;
    expect(appendComponentToEditorConfig([{ a: 1 }], fragment)).toBeNull();
  });
});

// ─── Integración con la escena viva (navegador) ──────────────────────────────

// studio#500: la historia del día se rehace desde su plantilla, sin deslizarse con los días.
describe('replacePageWithComponent', () => {
  /** Un diseño con dos páginas: la primera, de la plantilla; la segunda, suya. */
  const disenoConPlantilla = (slots: Record<string, string>) => {
    const fragment = extractComponentFragment(componentConfig())!;
    const vacio = { elements: [frame('otra', 3000, 0, 1080, 1350), member('suyo', 'otra', 3100, 100, 200, 200, { type: 'image', fileId: 'file-suyo' })], files: { 'file-suyo': { id: 'file-suyo', dataURL: 'https://cdn.example/suyo.jpg' } }, appState: {} };
    const hecho = appendComponentToEditorConfig(vacio, fragment, { slots, origen: 'plantilla-1' })!;
    return { fragment, cfg: hecho.editorConfig, pageId: hecho.pageId };
  };
  const posiciones = (cfg: any, pageId: string) => {
    const page = cfg.elements.find((e: any) => e.id === pageId);
    return cfg.elements.filter((e: any) => e.frameId === pageId).map((e: any) => [e.type, Math.round(e.x - page.x), Math.round(e.y - page.y), Math.round(e.width), Math.round(e.height)]);
  };

  it('la página guarda de qué plantilla viene y con qué huecos', () => {
    const { cfg, pageId } = disenoConPlantilla({ titular: 'Lunes' });
    expect(pageTemplateOrigin(cfg, pageId)).toEqual({ id: 'plantilla-1', huecos: { titular: 'Lunes' } });
    expect(pageTemplateOrigin(cfg, 'otra')).toBeNull();
  });

  it('rehace la página en su sitio y en su orden, sin tocar las demás', () => {
    const { fragment, cfg, pageId } = disenoConPlantilla({ titular: 'Lunes' });
    const viejo = cfg.elements.find((e: any) => e.id === pageId) as any;
    const r = replacePageWithComponent(cfg, pageId, fragment, { slots: { titular: 'Martes' }, origen: 'plantilla-1' })!;
    const nuevo = r.editorConfig.elements.find((e: any) => e.id === r.pageId) as any;
    expect([nuevo.x, nuevo.y]).toEqual([viejo.x, viejo.y]);
    expect(r.editorConfig.elements.some((e: any) => e.id === pageId || e.frameId === pageId)).toBe(false);
    expect(r.editorConfig.elements.filter((e: any) => e.frameId === r.pageId).some((e: any) => e.originalText === 'Martes')).toBe(true);
    expect(r.editorConfig.elements.find((e: any) => e.id === 'suyo')).toBeTruthy();
    expect(r.pages).toBe(2);
    expect(pageTemplateOrigin(r.editorConfig, r.pageId)?.huecos).toEqual({ titular: 'Martes' });
  });

  it('los ficheros que solo usaba la página vieja se van; los de las demás se quedan', () => {
    const { fragment, cfg, pageId } = disenoConPlantilla({ titular: 'Lunes' });
    const viejos = cfg.elements.filter((e: any) => e.frameId === pageId && e.fileId).map((e: any) => e.fileId);
    const r = replacePageWithComponent(cfg, pageId, fragment, { slots: { titular: 'Martes' } })!;
    for (const id of viejos) expect(r.editorConfig.files[id]).toBeUndefined();
    expect(r.editorConfig.files['file-suyo']).toBeTruthy();
  });

  it('rehecha tres días seguidos sale igual que rellenada desde cero: no se desliza', () => {
    const dias = ['Un titular muy largo que ocupa varias líneas en la story de hoy', 'Corto', 'Otro titular de largo medio para hoy'];
    const inicio = disenoConPlantilla({ titular: dias[0] });
    const { fragment } = inicio;
    let { cfg, pageId } = inicio;
    for (const titular of dias.slice(1)) {
      const r = replacePageWithComponent(cfg, pageId, fragment, { slots: { titular }, origen: 'plantilla-1' })!;
      cfg = r.editorConfig;
      pageId = r.pageId;
    }
    const desdeCero = disenoConPlantilla({ titular: dias[2] });
    expect(posiciones(cfg, pageId)).toEqual(posiciones(desdeCero.cfg, desdeCero.pageId));
  });

  it('una página que no existe o un config legacy: null', () => {
    const { fragment, cfg } = disenoConPlantilla({ titular: 'x' });
    expect(replacePageWithComponent(cfg, 'no-esta', fragment)).toBeNull();
    expect(replacePageWithComponent([], 'x', fragment)).toBeNull();
  });
});

describe('insertComponentIntoScene', () => {
  it('un solo commit, ficheros por addFiles y navegación a la página nueva', () => {
    const { api, commits, get } = fakeApi(
      [frame('p1', 0, 0, 1080, 1350, { name: 'Página 1' })],
      {},
    );
    const fragment = extractComponentFragment(componentConfig())!;

    const result = insertComponentIntoScene(api, fragment, { slots: { titular: 'Insertado' } });

    // Un único updateScene con elementos (regla de una entrada de deshacer)…
    const withElements = commits.filter((c) => c.elements);
    expect(withElements).toHaveLength(1);
    // …más el scroll de goToPage (que no toca elementos).
    expect(get()).toHaveLength(5);
    const newFrame = get().find((e: any) => e.id === result.pageId) as any;
    expect(newFrame.type).toBe('frame');
    // Empaquetada tras la página 1 con el gap estándar.
    expect(newFrame.x).toBe(1080 + 48);
    // Los ficheros de la instancia entraron en el store de Excalidraw.
    const image = get().find((e: any) => e.type === 'image') as any;
    expect(api.getFiles()[image.fileId]).toBeTruthy();
    // Las fuentes del componente se devuelven para que el host las persista.
    expect(result.fonts).toHaveLength(1);
  });
});

describe('extractPageForComponent', () => {
  it('extrae la página con la forma de editorConfig que guarda useCanvas2Save', () => {
    const { api } = fakeApi(
      [
        frame('p1', 0, 0, 1080, 1350),
        member('m1', 'p1', 0, 0, 100, 100, { type: 'image', fileId: 'f-remoto' }),
        frame('p2', 2000, 0, 1080, 1350),
        member('otro', 'p2', 2000, 0, 50, 50),
      ],
      { 'f-remoto': { id: 'f-remoto', dataURL: 'https://cdn.example/r.webp', mimeType: 'image/webp' } },
    );

    const out = extractPageForComponent(api, 'p1', { fonts: [{ family: 'X', src: 'https://x/f.woff2' }] })!;

    // Solo la página pedida, no la vecina — y con la forma de una página viva:
    // miembros primero, marco al final (`pageElementsInOrder`, issue #103). Un
    // componente guardado al revés reinsertaba su contenido bajo el papel.
    expect(out.editorConfig.elements.map((e: any) => e.id)).toEqual(['m1', 'p1']);
    expect(Object.keys(out.editorConfig.files)).toEqual(['f-remoto']);
    expect(out.editorConfig.fonts).toHaveLength(1);
    expect(out.inline).toEqual([]);
    expect(extractPageForComponent(api, 'no-existe')).toBeNull();
  });
});
