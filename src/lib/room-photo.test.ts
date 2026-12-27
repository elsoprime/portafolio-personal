import { describe, expect, it } from 'vitest';
import { quadPlacement } from '@/lib/room-photo';
import { ROOM_ZONES } from '@/lib/room-walls';

/** What the browser draws at (x, y) of the element under `transform` (a `matrix3d`, column by column, origin 0 0). */
function project(transform: string, x: number, y: number): { x: number; y: number } {
  const values = /matrix3d\(([^)]+)\)/.exec(transform)?.[1]?.split(',').map(Number) ?? [];
  expect(values).toHaveLength(16);
  const at = (index: number): number => values[index] ?? Number.NaN;
  const w = at(3) * x + at(7) * y + at(15);
  return { x: (at(0) * x + at(4) * y + at(12)) / w, y: (at(1) * x + at(5) * y + at(13)) / w };
}

const FACE = { width: 1680, height: 945 };
const px = (point: { x: number; y: number }) => ({ x: (point.x / 100) * FACE.width, y: (point.y / 100) * FACE.height });

describe('quadPlacement (the portrait in the frame of the night table)', () => {
  it('lands the picture’s four corners on the corners of the frame’s opening', () => {
    const quad = ROOM_ZONES.photo.quad;
    const placement = quadPlacement(quad, FACE.width, FACE.height);
    const corners = [project(placement.transform, 0, 0), project(placement.transform, placement.width, 0), project(placement.transform, placement.width, placement.height), project(placement.transform, 0, placement.height)];
    corners.forEach((corner, index) => {
      const expected = px(quad[index] ?? { x: Number.NaN, y: Number.NaN });
      expect(corner.x).toBeCloseTo(expected.x, 3);
      expect(corner.y).toBeCloseTo(expected.y, 3);
    });
  });

  it('is sized like the opening (portrait, about 65 x 94 px of the wall), so cover-fit crops for its real proportions', () => {
    const placement = quadPlacement(ROOM_ZONES.photo.quad, FACE.width, FACE.height);
    expect(placement.width).toBeGreaterThan(60);
    expect(placement.width).toBeLessThan(70);
    expect(placement.height).toBeGreaterThan(90);
    expect(placement.height).toBeLessThan(98);
  });

  it('grows about the centre so the edges slip under the painted frame', () => {
    const quad = ROOM_ZONES.photo.quad;
    const placement = quadPlacement(quad, FACE.width, FACE.height, 1.1);
    const centre = { x: quad.reduce((sum, p) => sum + p.x, 0) / 4, y: quad.reduce((sum, p) => sum + p.y, 0) / 4 };
    const topLeft = project(placement.transform, 0, 0);
    const first = quad[0] ?? { x: Number.NaN, y: Number.NaN };
    const expected = px({ x: centre.x + (first.x - centre.x) * 1.1, y: centre.y + (first.y - centre.y) * 1.1 });
    expect(topLeft.x).toBeCloseTo(expected.x, 3);
    expect(topLeft.y).toBeCloseTo(expected.y, 3);
  });

  it('maps a plain rectangle with no perspective (the affine case)', () => {
    const placement = quadPlacement([{ x: 10, y: 10 }, { x: 20, y: 10 }, { x: 20, y: 30 }, { x: 10, y: 30 }], 100, 100);
    expect(placement.width).toBeCloseTo(10);
    expect(placement.height).toBeCloseTo(20);
    expect(project(placement.transform, 10, 20)).toEqual({ x: 20, y: 30 });
  });

  it('rejects a shape that is not a quad', () => {
    expect(() => quadPlacement([{ x: 0, y: 0 }], 100, 100)).toThrow('a quad has four corners');
  });
});
