// @vitest-environment jsdom
import { describe, it, expect, afterEach, vi } from 'vitest';
import { useState } from 'react';
import { render, screen, cleanup, fireEvent, within } from '@testing-library/react';
import { WorkspaceLayout } from '../src/ui/workspaces/WorkspaceLayout';
import type { CanvasWorkspace, WorkspacePanel } from '../src/ui/workspaces/types';

afterEach(cleanup);

const panels: WorkspacePanel[] = [
  { id: 'components', title: 'Componentes', content: <p>componentes</p> },
  { id: 'design', title: 'Página', content: <p>página</p> },
  { id: 'layers', title: 'Capas', content: <p>capas</p> },
  // Del host, como Comentarios en Studio.
  { id: 'comments', title: 'Comentarios', content: <p>comentarios</p>, bleed: true },
];
const resources = vi.fn();

function Editor({ narrow = false, start = null, workspace = 'excalidraw' }: { narrow?: boolean; start?: string | null; workspace?: CanvasWorkspace }) {
  const [open, setOpen] = useState<string | null>(start);
  return (
    <WorkspaceLayout workspace={workspace} panels={panels} narrow={narrow} openPanel={open} onOpenPanelChange={setOpen}
      actions={[{ id: 'resources', label: 'Recursos', onSelect: resources }]}>
      <div />
    </WorkspaceLayout>
  );
}

describe('los paneles de la vista Libre (escritorio)', () => {
  it('una palabra por grupo abre UNA tarjeta, y al volver enseña lo último que se miró', () => {
    render(<Editor />);
    const pill = screen.getByRole('toolbar');
    expect(within(pill).getAllByRole('button').map((b) => b.textContent)).toEqual(['Insertar', 'Diseño', 'Comentarios']);
    expect(screen.queryByRole('region')).toBeNull();

    fireEvent.click(within(pill).getByRole('button', { name: 'Diseño' }));
    fireEvent.click(screen.getByRole('button', { name: 'Capas' }));
    expect(screen.getByText('capas')).toBeTruthy();

    fireEvent.click(within(pill).getByRole('button', { name: 'Comentarios' }));
    expect(screen.queryByText('capas')).toBeNull();
    expect(screen.getByText('comentarios').parentElement?.hasAttribute('data-bleed')).toBe(true);

    fireEvent.click(within(pill).getByRole('button', { name: 'Diseño' }));
    expect(screen.getByText('capas')).toBeTruthy();
    // La misma palabra, o la ✕, la cierran.
    fireEvent.click(within(pill).getByRole('button', { name: 'Diseño' }));
    expect(screen.queryByRole('region')).toBeNull();
    fireEvent.click(within(pill).getByRole('button', { name: 'Comentarios' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar' }));
    expect(screen.queryByRole('region')).toBeNull();
  });

  it('Recursos va junto a Componentes, en Insertar', () => {
    render(<Editor />);
    fireEvent.click(screen.getByRole('button', { name: 'Insertar' }));
    fireEvent.click(screen.getByRole('button', { name: 'Recursos' }));
    expect(resources).toHaveBeenCalledTimes(1);
  });
});

describe('los paneles en móvil', () => {
  it.each(['excalidraw', 'design', 'advanced'] as const)('van en una hoja con pestañas (%s); cerrada no ocupa nada', (workspace) => {
    const { container } = render(<Editor narrow workspace={workspace} start="design" />);
    expect(container.querySelector('[data-panel-sheet]')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Capas' }));
    expect(screen.getByRole('region', { name: 'Capas' }).textContent).toContain('capas');
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar' }));
    expect(container.querySelector('[data-panel-sheet]')).toBeNull();
    expect(screen.queryByRole('complementary')).toBeNull();
  });
});
