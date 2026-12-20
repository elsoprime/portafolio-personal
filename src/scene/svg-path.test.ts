import { ShapeGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import { SILHOUETTES } from '@/lib/myth-paths';
import { pathToShapes } from './svg-path';

describe('pathToShapes', () => {
  it('turns M/L/Z into one closed shape per sub-path', () => {
    const shapes = pathToShapes('M0 0 L10 0 L10 10 Z M20 0 L30 0 L30 10 L20 10 Z');
    expect(shapes).toHaveLength(2);
    expect(shapes[0]?.getPoints().length).toBeGreaterThanOrEqual(3);
    expect(shapes[1]?.getPoints()).toHaveLength(5);
  });

  it('flattens cubic curves', () => {
    const [shape] = pathToShapes('M0 0 C0 10 10 10 10 0 Z');
    expect(shape?.getPoints(8).length).toBeGreaterThan(8);
  });

  it('rejects commands it does not implement instead of drawing garbage', () => {
    expect(() => pathToShapes('M0 0 l5 5 z')).toThrow(/Unsupported SVG path command/);
    expect(() => pathToShapes('M0 0 Q5 5 10 0 Z')).toThrow(/Unsupported SVG path command/);
    expect(() => pathToShapes('L0 0')).toThrow(/must start with M/);
    expect(() => pathToShapes('M0 0 L5')).toThrow(/Malformed/);
  });

  it.each(Object.entries(SILHOUETTES))('triangulates the %s silhouette', (_name, d) => {
    const shapes = pathToShapes(d);
    expect(shapes.length).toBeGreaterThan(0);
    const geometry = new ShapeGeometry(shapes, 4);
    const position = geometry.getAttribute('position');
    expect(position.count).toBeGreaterThanOrEqual(9);
    for (let i = 0; i < position.count; i++) expect(Number.isFinite(position.getX(i) + position.getY(i))).toBe(true);
  });

  it('keeps the eight pieces of the Caleuche (hull, three masts, three sails, pennant)', () => {
    expect(pathToShapes(SILHOUETTES.caleuche)).toHaveLength(8);
  });
});
