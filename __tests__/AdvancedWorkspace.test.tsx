// @vitest-environment jsdom
import { afterEach, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { AdvancedWorkspace } from '../src/ui/workspaces/advanced/AdvancedWorkspace';

afterEach(() => { cleanup(); localStorage.clear(); });

it('lo que se pliega sigue plegado al volver a abrir', () => {
  const panels = [{ id: 'layers', title: 'Capas', content: <div>La lista</div> }];
  render(<AdvancedWorkspace panels={panels} />);
  fireEvent.click(screen.getByRole('button', { name: 'Plegar: Capas' }));
  cleanup();
  render(<AdvancedWorkspace panels={panels} />);
  expect(screen.queryByText('La lista')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Desplegar: Capas' }));
  expect(screen.getByText('La lista')).toBeTruthy();
});

it('keeps layers mounted while switching resources and handles removed panels', () => {
  const panels = [
    { id: 'text', title: 'Texto', content: <input aria-label="Texto del panel" /> },
    { id: 'design', title: 'Página', content: <div>Propiedades de página</div> },
    { id: 'layers', title: 'Capas', content: <input aria-label="Nombre de capa" defaultValue="Capa 1" /> },
  ];
  const { rerender } = render(<AdvancedWorkspace panels={panels} />);
  expect(screen.getByText('Propiedades de página')).toBeTruthy();
  const layer = screen.getByRole('textbox', { name: 'Nombre de capa' });
  fireEvent.change(layer, { target: { value: 'Portada' } });
  fireEvent.click(screen.getByRole('button', { name: 'Texto' }));
  expect(screen.getByRole('textbox', { name: 'Texto del panel' })).toBeTruthy();
  expect(screen.getByRole('textbox', { name: 'Nombre de capa' })).toBe(layer);
  expect((layer as HTMLInputElement).value).toBe('Portada');
  rerender(<AdvancedWorkspace panels={panels.filter(panel => panel.id !== 'text')} />);
  expect(screen.getByText('Propiedades de página')).toBeTruthy();
  expect(screen.getByRole('textbox', { name: 'Nombre de capa' })).toBe(layer);
});
