import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';

/**
 * Los logos SVG van a la escena con su URL de Media en `dataURL`, no con el
 * fichero dentro. Excalidraw los leía como base64 y cada alta dejaba un
 * `InvalidCharacterError` (studio#566). Es un parche nuestro, a mano también en
 * el compilado (vendor/EXCALIDRAW.md): aquí se ejecuta el compilado de verdad.
 */
const leer = (ruta: string) => readFileSync(join(__dirname, '../vendor', ruta), 'utf8');

const cuerpo = () => {
  const dist = leer('excalidraw-dist/dist/prod/index.js');
  const m = /"addMissingFiles",(\([\w$]+,[\w$]+=!1\)=>\{.*?addedFiles:[\w$]+\}\})\)/s.exec(dist);
  if (!m) throw new Error('addMissingFiles no está en el compilado');
  return m[1];
};

/** El `addMissingFiles` compilado, con sus ayudas de base64 cambiadas por unas mínimas. */
function addMissingFiles(files: Array<Record<string, unknown>>) {
  const codigo = cuerpo();
  const ayudas = /let [\w$]+=([\w$]+)\(([\w$]+)\(([\w$]+)\([\w$]+\.dataURL\)\),([\w$]+)\.svg\)/.exec(codigo);
  if (!ayudas) throw new Error('el compilado ha cambiado de forma');
  const [, aData, normaliza, aTexto, mimes] = ayudas;
  const yo: { files: Record<string, { dataURL: string }> } = { files: {} };
  new Function(
    'files', aData, normaliza, aTexto, mimes,
    `(${codigo})(files)`,
  ).call(
    yo, files,
    (s: string) => `data:image/svg+xml;base64,${btoa(s)}`,
    (s: string) => s.replace('<svg>', '<svg width="1">'),
    (d: string) => atob(d.slice(d.indexOf(',') + 1)),
    { svg: 'image/svg+xml' },
  );
  return yo.files;
}

afterEach(() => vi.restoreAllMocks());

describe('dar de alta un SVG en el lienzo', () => {
  it.each(['https://light-media.polimake.com/logo.svg', 'blob:https://studio.polimake.com/1', 'data:image/svg+xml;utf8,<svg></svg>'])(
    '%s: entra tal cual y sin error',
    (dataURL) => {
      const error = vi.spyOn(console, 'error').mockImplementation(() => {});
      expect(addMissingFiles([{ id: 'a', mimeType: 'image/svg+xml', dataURL }]).a.dataURL).toBe(dataURL);
      expect(error).not.toHaveBeenCalled();
    },
  );

  it('con el fichero dentro, en base64, se sigue normalizando', () => {
    const dataURL = `data:image/svg+xml;base64,${btoa('<svg></svg>')}`;
    const puesto = addMissingFiles([{ id: 'a', mimeType: 'image/svg+xml', dataURL }]).a.dataURL;
    expect(atob(puesto.split(',')[1])).toBe('<svg width="1"></svg>');
  });

  it('el fuente lleva lo mismo que el compilado', () => {
    expect(leer('excalidraw/packages/excalidraw/components/App.tsx')).toContain('/^data:[^,]*;base64,/.test(fileData.dataURL)');
  });
});
