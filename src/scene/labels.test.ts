import { describe, expect, it } from 'vitest';
import { BASE_Y, HOUSES, houseHeight, roofHeight } from './constants';
import { labelAnchor, placeLabel } from './labels';

const SIZE = { width: 1000, height: 600 };

describe('labelAnchor', () => {
  it('sits just above the roof ridge, at the front face of each house', () => {
    for (const house of HOUSES) {
      const [x, y, z] = labelAnchor(house.section);
      expect(x).toBe(house.x);
      expect(y).toBeCloseTo(BASE_Y + houseHeight(house) + roofHeight(house) + 0.15, 10);
      expect(z).toBeCloseTo(house.z + house.d / 2, 10);
    }
  });
});

describe('placeLabel', () => {
  it('shows a label over its house and lifts every other label higher so neighbours do not touch', () => {
    const even = placeLabel({ x: 300, y: 300 }, SIZE, 0);
    const odd = placeLabel({ x: 400, y: 300 }, SIZE, 1);
    expect(even).toEqual({ visible: true, x: 300, y: 300, stem: 12 });
    expect(odd).toEqual({ visible: true, x: 400, y: 300, stem: 44 });
  });

  it('hides a label whose house is behind the camera', () => {
    expect(placeLabel(null, SIZE, 2).visible).toBe(false);
  });

  it('keeps labels up to 60 px outside the sides and hides them beyond', () => {
    expect(placeLabel({ x: -60, y: 300 }, SIZE, 0).visible).toBe(true);
    expect(placeLabel({ x: -61, y: 300 }, SIZE, 0).visible).toBe(false);
    expect(placeLabel({ x: 1060, y: 300 }, SIZE, 0).visible).toBe(true);
    expect(placeLabel({ x: 1061, y: 300 }, SIZE, 0).visible).toBe(false);
  });

  it('hides a label above the 40 px top margin (under the navbar) or below the scene', () => {
    expect(placeLabel({ x: 300, y: 40 }, SIZE, 0).visible).toBe(true);
    expect(placeLabel({ x: 300, y: 39 }, SIZE, 0).visible).toBe(false);
    expect(placeLabel({ x: 300, y: 600 }, SIZE, 0).visible).toBe(true);
    expect(placeLabel({ x: 300, y: 601 }, SIZE, 0).visible).toBe(false);
  });
});
