import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Canvas2Editor, type Canvas2Mode } from '../../src/ui';
import type { CanvasThemeChoiceValue } from '../../src/index';
import './demo.css';

/** Standalone browser fixture: no Studio services or private documents. */
function Demo() {
  const [choice, setChoice] = useState<CanvasThemeChoiceValue>('light');
  const theme = choice === 'dark' ? 'dark' : 'light';
  const [resources, setResources] = useState(false);
  // `?view` abre el lienzo en solo lectura, como la pestaña Lienzo en modo Ver.
  const [mode, setMode] = useState<Canvas2Mode>(() => (new URLSearchParams(location.search).has('view') ? 'view' : 'edit'));
  return <main style={{ height: '100dvh', display: 'flex', flexDirection: 'column', fontFamily: '"Polimake Funnel Sans", sans-serif' }}>
    <div style={{ padding: '8px 12px', display: 'flex', justifyContent: 'space-between', background: '#18181b', color: 'white' }}>
      <span>Polimake Canvas · Espacios de trabajo</span>
      <button onClick={() => setChoice(theme === 'light' ? 'dark' : 'light')}>Claro / oscuro</button>
    </div>
    <div style={{ flex: 1, minHeight: 0 }}>
      <Canvas2Editor pages layers pageThumbnails theme={theme} themeChoice={{ value: choice, onChange: setChoice }} viewMode={mode !== 'edit'}
        modeControl={{ mode, onChange: setMode, modes: ['view', 'comment', 'edit'] }}
        pageSize={{ width: 1080, height: 1080 }}
        brandKit={{ mainColor: '#3a39f5', secondaryColor: '#e0533d' }}
        componentsPanel={<p>Componentes del proyecto</p>}
        // Paneles del host como pestañas del inspector (Comentarios, IA…).
        panels={[
          { id: 'comments', title: 'Comentarios', content: <p>Los comentarios del diseño</p> },
          { id: 'assist', title: 'IA', content: <p>El chat de IA</p> },
        ]}
        toolbarActions={[{ id: 'resources', label: 'Recursos', pressed: resources, onSelect: () => setResources(v => !v) }]}
        // Presentación: título e «Importar diapositivas» con el lector del propio
        // paquete (las imágenes quedan como marcadores: aquí no hay almacén).
        slides={{
          title: 'Presentación de prueba',
          importSlides: {
            accept: '.pptx,.potx',
            load: async (file) => {
              const [{ parsePptx }, { documentToScene }] = await Promise.all([import('../../src/parsers'), import('../../src/converters')]);
              const scene = documentToScene(parsePptx(new Uint8Array(await file.arrayBuffer())), { idPrefix: `demo${Date.now().toString(36)}` });
              return { elements: scene.elements, files: scene.files };
            },
          },
        }} />
    </div>
  </main>;
}

createRoot(document.getElementById('root')!).render(<Demo />);
