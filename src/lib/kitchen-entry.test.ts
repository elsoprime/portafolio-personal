import { describe, expect, it } from 'vitest';
import { houseZoom } from '@/lib/house-zoom';
import { HERO_ASSETS } from '@/lib/hero-assets';
import { hotspotRect } from '@/lib/hero-layout';
import { KITCHEN_HOUSE, KITCHEN_PATH, ROOM_HOUSE, ROOM_PATH, houseEntry, markHouseReturn, takeHouseReturn, zoomedPoint } from '@/lib/kitchen-entry';

describe('houseEntry', () => {
  it('the red house goes to the kitchen and the yellow one to the room, entered without a specific project; the others keep their panel', () => {
    expect(KITCHEN_PATH).toBe('/cocina');
    expect(ROOM_PATH).toBe('/habitacion');
    // The red house is the first house of the pier (Mitos de Chiloé), the yellow one the second (Sobre mí).
    expect(KITCHEN_HOUSE).toBe(0);
    expect(ROOM_HOUSE).toBe(1);
    expect(houseEntry(KITCHEN_HOUSE, null)?.path).toBe('/cocina');
    expect(houseEntry(ROOM_HOUSE, null)?.path).toBe('/habitacion');
    expect(houseEntry(KITCHEN_HOUSE, 'prototipo-saas-multi-tenant')).toBeNull();
    for (const index of [2, 3, 4, -1]) expect(houseEntry(index, null)).toBeNull();
  });

  it('the kitchen keeps its dark curtain; the room has its own warm veil, opened from the lit window of the yellow house (D-a)', () => {
    expect(houseEntry(KITCHEN_HOUSE, null)).toEqual({ path: '/cocina', curtain: '', lead: 300 });
    const room = houseEntry(ROOM_HOUSE, null);
    expect(room?.curtain).toBe('habitacion');
    expect(room?.lead).toBeGreaterThan(0);
    expect(room?.lead).toBeLessThanOrEqual(400);
    // The lit ground-floor window of the render: right of the middle of the house, a little below its middle.
    expect(room?.light?.x).toBeGreaterThan(0.5);
    expect(room?.light?.x).toBeLessThan(0.65);
    expect(room?.light?.y).toBeGreaterThan(0.45);
    expect(room?.light?.y).toBeLessThan(0.65);
  });
});

describe('zoomedPoint', () => {
  it('follows a point of the house box through the zoom of the picture (translate after scale about the origin)', () => {
    const rect = { x: 100, y: 200, width: 50, height: 80 };
    const zoom = { originX: 125, originY: 240, scale: 2, translateX: 30, translateY: -10 };
    // The middle of the box is the origin: it only moves by the translation.
    expect(zoomedPoint(zoom, rect, { x: 0.5, y: 0.5 })).toEqual({ x: 155, y: 230 });
    // A corner moves away from the origin by the scale.
    expect(zoomedPoint(zoom, rect, { x: 1, y: 1 })).toEqual({ x: 125 + 25 * 2 + 30, y: 240 + 40 * 2 - 10 });
  });

  it('puts the light of the yellow house inside the screen once zoomed, on a desktop and on a phone', () => {
    const light = houseEntry(ROOM_HOUSE, null)?.light;
    if (!light) throw new Error('the room has no light');
    for (const hero of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
      const point = zoomedPoint(houseZoom(hero, HERO_ASSETS, ROOM_HOUSE), hotspotRect(hero, HERO_ASSETS, ROOM_HOUSE), light);
      expect(point.x).toBeGreaterThan(0);
      expect(point.x).toBeLessThan(hero.width);
      expect(point.y).toBeGreaterThan(0);
      expect(point.y).toBeLessThan(hero.height);
    }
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

describe('house return mark', () => {
  it('is taken exactly once after being set, and says which house the visitor came back from', () => {
    const storage = fakeStorage();
    expect(takeHouseReturn(storage)).toBeNull();
    markHouseReturn(storage, KITCHEN_HOUSE);
    expect(takeHouseReturn(storage)).toBe(0);
    expect(takeHouseReturn(storage)).toBeNull();
    markHouseReturn(storage, ROOM_HOUSE);
    expect(takeHouseReturn(storage)).toBe(1);
    expect(takeHouseReturn(storage)).toBeNull();
  });

  it('ignores a mark that is not a house', () => {
    const storage = fakeStorage();
    for (const value of ['7', 'cocina', '', '1.5']) {
      storage.setItem('marea:casa-return', value);
      expect(takeHouseReturn(storage)).toBeNull();
    }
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
    expect(() => markHouseReturn(broken, ROOM_HOUSE)).not.toThrow();
    expect(takeHouseReturn(broken)).toBeNull();
  });
});
