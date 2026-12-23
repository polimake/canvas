import { describe, expect, it } from 'vitest';
import { dropInvalidOrderKeys, isOrderKey } from '../src/core/orderKeys';

describe('el índice de capa', () => {
  it.each(['a0', 'a1', 'Zz', 'a0V', 'a00001', 'b00', 'b01V', 'zzzzzzzzzzzzzzzzzzzzzzzzzzz'])('%s vale', (k) => expect(isOrderKey(k)).toBe(true));
  it.each(['zz', 'hola', '', 'a', '5', 'a0!', 'a00', 'b0', 'A00000000000000000000000000', 5, null, {}])('%s no vale', (k) => expect(isOrderKey(k)).toBe(false));

  it('quita solo los que no valen, sin tocar el orden ni lo demás', () => {
    const elements = [{ id: 'a', index: 'a0' }, { id: 'b', index: 'zz', x: 1 }, { id: 'c', index: null }, { id: 'd' }];
    const salida = dropInvalidOrderKeys(elements);
    expect(salida).toEqual([{ id: 'a', index: 'a0' }, { id: 'b', index: null, x: 1 }, { id: 'c', index: null }, { id: 'd' }]);
    expect(salida[0]).toBe(elements[0]);
  });

  it('si valen todos, devuelve la misma lista', () => {
    const elements = [{ id: 'a', index: 'a0' }, { id: 'b' }];
    expect(dropInvalidOrderKeys(elements)).toBe(elements);
  });
});
