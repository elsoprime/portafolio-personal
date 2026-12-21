import { describe, expect, it } from 'vitest';
import { KITCHEN_HOUSE, KITCHEN_PATH, markKitchenReturn, opensKitchen, takeKitchenReturn } from '@/lib/kitchen-entry';

describe('opensKitchen', () => {
  it('only the red house, entered without a specific project, goes to the kitchen route', () => {
    expect(KITCHEN_PATH).toBe('/cocina');
    // The red house is the first house of the pier (Proyectos).
    expect(KITCHEN_HOUSE).toBe(0);
    expect(opensKitchen(KITCHEN_HOUSE, null)).toBe(true);
    expect(opensKitchen(KITCHEN_HOUSE, 'prototipo-saas-multi-tenant')).toBe(false);
    for (const index of [1, 2, 3]) expect(opensKitchen(index, null)).toBe(false);
  });
});

function fakeStorage(): Storage {
  const data = new Map<string, string>();
  return {
    get length() {
      return data.size;
    },
    clear: () => data.clear(),
    getItem: (key) => data.get(key) ?? null,
    key: (index) => [...data.keys()][index] ?? null,
    removeItem: (key) => void data.delete(key),
    setItem: (key, value) => void data.set(key, value),
  };
}

describe('kitchen return mark', () => {
  it('is taken exactly once after being set', () => {
    const storage = fakeStorage();
    expect(takeKitchenReturn(storage)).toBe(false);
    markKitchenReturn(storage);
    expect(takeKitchenReturn(storage)).toBe(true);
    expect(takeKitchenReturn(storage)).toBe(false);
  });

  it('never throws when storage is unavailable', () => {
    const broken = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
      removeItem: () => {
        throw new Error('blocked');
      },
    };
    expect(() => markKitchenReturn(broken)).not.toThrow();
    expect(takeKitchenReturn(broken)).toBe(false);
  });
});
