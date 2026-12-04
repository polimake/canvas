import { describe, expect, it, vi } from 'vitest';
import { excalMock } from './helpers';

vi.mock('../src/core/excal', () => excalMock);
vi.mock('../src/core/export', () => ({}));
const { exportBaseName } = await import('../src/ui/shared/exportActions');

const ctx = { title: 'Post de la Suite', fallbackName: 'diseño' };

describe('el nombre de lo exportado', () => {
  it('lleva el del diseño, y el de la página solo si hace falta', () => {
    expect(exportBaseName({ name: 'Página 1' }, 1, ctx)).toBe('Post de la Suite');
    expect(exportBaseName({ name: 'Página 2' }, 3, ctx)).toBe('Post de la Suite - Página 2');
    expect(exportBaseName({ name: 'Portada' }, 1, ctx)).toBe('Post de la Suite - Portada');
  });
  it('sin nombre de diseño, como siempre', () => {
    expect(exportBaseName({ name: 'Página 1' }, 1, { fallbackName: 'diseño' })).toBe('Página 1');
    expect(exportBaseName(null, 0, { fallbackName: 'diseño' })).toBe('diseño');
  });
  it('sin lo que Windows no admite en un nombre', () => {
    expect(exportBaseName({ name: 'Página 1' }, 1, { ...ctx, title: 'Antes/Después: ¿sí?' })).toBe('Antes-Después- ¿sí-');
  });
});
