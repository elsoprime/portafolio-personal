import { describe, expect, it } from 'vitest';
import { lerp, lerpRgb, smoothstep, tri, triRgb } from './math';
import { seededRandom, valueNoise } from './noise';

describe('valueNoise', () => {
  it('is deterministic per seed and stays inside 0..1', () => {
    const a = valueNoise(3);
    const b = valueNoise(3);
    for (let i = 0; i < 200; i++) {
      const x = i * 0.37 - 20;
      const y = i * 0.91 + 5;
      const v = a(x, y, 4);
      expect(v).toBe(b(x, y, 4));
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1);
    }
    expect(valueNoise(3)(1.5, 2.5)).not.toBe(valueNoise(4)(1.5, 2.5));
  });
});

describe('seededRandom', () => {
  it('repeats the same sequence for the same seed, in (0, 1)', () => {
    const a = seededRandom(21);
    const b = seededRandom(21);
    const first = Array.from({ length: 50 }, () => a());
    expect(first).toEqual(Array.from({ length: 50 }, () => b()));
    for (const v of first) {
      expect(v).toBeGreaterThan(0);
      expect(v).toBeLessThan(1);
    }
  });
});

describe('math helpers', () => {
  it('smoothstep clamps and eases', () => {
    expect(smoothstep(0.55, 0.95, 0.2)).toBe(0);
    expect(smoothstep(0.55, 0.95, 1.4)).toBe(1);
    expect(smoothstep(0, 1, 0.5)).toBe(0.5);
  });

  it('lerp, lerpRgb and the three-point ramps hit their ends and middle', () => {
    expect(lerp(2, 4, 0.5)).toBe(3);
    expect(lerpRgb([0, 0, 0], [1, 0.5, 0.25], 0.5)).toEqual([0.5, 0.25, 0.125]);
    expect(tri(0, 1, 2, 3)).toBe(1);
    expect(tri(0.5, 1, 2, 3)).toBe(2);
    expect(tri(1, 1, 2, 3)).toBe(3);
    expect(triRgb(0.25, [0, 0, 0], [2, 2, 2], [4, 4, 4])).toEqual([1, 1, 1]);
  });
});
