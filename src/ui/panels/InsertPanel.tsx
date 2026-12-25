import { useState } from 'react';
import { convertToExcalidrawElements, type ExcalidrawImperativeAPI } from '../../core/excal';
import { commitElements } from '../../core/mutate';
import { listPages } from '../../core/pages';
import { insertTextPreset, TEXT_PRESETS } from '../../core/text';
import { ArrowIcon, DrawIcon, EraserIcon, FrameIcon, ImageIcon, LineIcon } from '../shared/icons';
import { mergeLabels, textPresetLabel, type PartialLabels } from '../shared/labels';

export function InsertPanel({ api, pageId, text = false, tools = false, onInsertImage, labels, families }: {
  api: ExcalidrawImperativeAPI; pageId: string | null; text?: boolean;
  /** Con todas las herramientas (vista Canva, que no tiene barra). */
  tools?: boolean; labels?: PartialLabels;
  /** El host elige la imagen y la mete en la página. Sin él, la herramienta de Excalidraw. */
  onInsertImage?: () => void;
  families?: { heading: string | null; body: string | null };
}) {
  const [query, setQuery] = useState('');
  const L = mergeLabels(labels);
  const shapes = [
    { type: 'rectangle', label: L.workspace.rectangle },
    { type: 'ellipse', label: L.workspace.ellipse },
    { type: 'diamond', label: L.workspace.diamond },
  ] as const;
  const addShape = (type: (typeof shapes)[number]['type']) => {
    const page = listPages(api).find(p => p.id === pageId);
    const state = api.getAppState();
    const size = page ? Math.min(page.width, page.height) * 0.25 : 160;
    const x = page ? page.x + (page.width - size) / 2 : -state.scrollX + state.width / state.zoom.value / 2 - size / 2;
    const y = page ? page.y + (page.height - size) / 2 : -state.scrollY + state.height / state.zoom.value / 2 - size / 2;
    const created = convertToExcalidrawElements([{ type, x, y, width: size, height: size,
      backgroundColor: '#3a39f5', fillStyle: 'solid', strokeColor: 'transparent', roughness: 0,
      ...(page ? { frameId: page.id } : {}) }]);
    commitElements(api, [...api.getSceneElements(), ...created], 'undoable', {
      selectedElementIds: Object.fromEntries(created.map(el => [el.id, true])),
    });
    api.setActiveTool({ type: 'selection' });
  };
  if (text) return <div className="canvas2-text-presets">
    {TEXT_PRESETS.map(preset => <button key={preset.key} type="button" data-preset={preset.key}
      onClick={() => insertTextPreset(api, preset.key, { pageId: pageId ?? undefined,
        fontFamily: preset.key === 'body' ? families?.body ?? families?.heading : families?.heading ?? families?.body,
        text: L.text[`${preset.key}Text` as const] })}>
      {textPresetLabel(L, preset.key)}
    </button>)}
  </div>;
  // Sin mirar tildes ni mayúsculas: «circ» encuentra Círculo.
  const plain = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase();
  const matches = (label: string) => plain(label).includes(plain(query.trim()));
  const visible = shapes.filter(shape => matches(shape.label));
  const drawing = !tools ? [] : [
    { title: L.workspace.lines, items: [
      { type: 'line', label: L.workspace.line, icon: LineIcon },
      { type: 'arrow', label: L.workspace.arrow, icon: ArrowIcon },
      { type: 'freedraw', label: L.workspace.draw, icon: DrawIcon },
    ] as const },
    { title: L.workspace.more, items: [
      { type: 'image', label: L.workspace.image, icon: ImageIcon },
      { type: 'eraser', label: L.workspace.eraser, icon: EraserIcon },
      { type: 'frame', label: L.workspace.frameTool, icon: FrameIcon },
    ] as const },
  ].map(group => ({ ...group, items: group.items.filter(item => matches(item.label)) }));
  return <>
    <input className="canvas2-resource-search" type="search" aria-label={L.workspace.searchElements}
      placeholder={L.workspace.searchElements} value={query} onChange={event => setQuery(event.target.value)} />
    {tools && visible.length > 0 && <h4 className="canvas2-resource-title">{L.workspace.shapes}</h4>}
    <div className="canvas2-element-grid">
      {visible.map(shape => <button key={shape.type} type="button" onClick={() => addShape(shape.type)}>
        <span className="canvas2-shape-preview" data-shape={shape.type} /><span>{shape.label}</span>
      </button>)}
    </div>
    {!visible.length && !drawing.some(group => group.items.length) && <p className="canvas2-resource-empty">{L.workspace.noResults}</p>}
    {tools ? drawing.filter(group => group.items.length).map(group => <div key={group.title}>
      <h4 className="canvas2-resource-title">{group.title}</h4>
      <div className="canvas2-element-grid">
        {group.items.map(item => <button key={item.type} type="button"
          onClick={() => item.type === 'image' && onInsertImage ? onInsertImage() : api.setActiveTool({ type: item.type })}>
          <item.icon /><span>{item.label}</span>
        </button>)}
      </div>
    </div>) : <div className="canvas2-drawing-tools">
      <button type="button" onClick={() => api.setActiveTool({ type: 'arrow' })}>{L.workspace.arrow}</button>
      <button type="button" onClick={() => api.setActiveTool({ type: 'freedraw' })}>{L.workspace.draw}</button>
    </div>}
  </>;
}
