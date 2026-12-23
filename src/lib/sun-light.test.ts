import { describe, expect, it } from 'vitest';
import { SUN_DIM_MAX, sunDim, sunDimVar } from './sun-light';

// Stage C (odd/tasks/c-brillo-sol.md): the picture and the water a little darker while the sun is low, by the real height of the sun in Ancud.

const altitudes = Array.from({ length: 221 }, (_, i) => -20 + i * 0.5);

describe('sunDim', () => {
  it('never grows with the altitude, is 0 from 35° up and never passes 15 %', () => {
    expect(SUN_DIM_MAX).toBe(0.15);
    for (let i = 1; i < altitudes.length; i++) {
      const [lower = 0, higher = 0] = [altitudes[i - 1], altitudes[i]];
      expect(sunDim(higher, 0), `${higher}°`).toBeLessThanOrEqual(sunDim(lower, 0));
    }
    for (const altitude of altitudes) {
      expect(sunDim(altitude, 0)).toBeGreaterThanOrEqual(0);
      expect(sunDim(altitude, 0)).toBeLessThanOrEqual(SUN_DIM_MAX);
      if (altitude >= 35) expect(sunDim(altitude, 0), `${altitude}°`).toBe(0);
    }
    expect(sunDim(0, 0)).toBe(SUN_DIM_MAX);
    expect(sunDim(34, 0)).toBeGreaterThan(0);
  });

  it('is 0 where the day picture weighs nothing: full tarde and night', () => {
    for (const altitude of altitudes) {
      expect(sunDim(altitude, 0.5)).toBe(0);
      expect(sunDim(altitude, 1)).toBe(0);
    }
    // In the middle of the crossfade the day picture weighs half, and so does the veil.
    expect(sunDim(10, 0.25)).toBeCloseTo(sunDim(10, 0) / 2, 10);
  });

  it('gives a number in 0..0.15 for inputs out of range, never NaN', () => {
    for (const altitude of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, -90, 90, 1e9]) {
      for (const t of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, -1, 0, 2]) {
        const value = sunDim(altitude, t);
        expect(Number.isFinite(value), `${altitude}, ${t}`).toBe(true);
        expect(value).toBeGreaterThanOrEqual(0);
        expect(value).toBeLessThanOrEqual(SUN_DIM_MAX);
      }
    }
    expect(sunDim(Number.NaN, 0)).toBe(0);
  });
});

describe('sunDimVar on the USNO days of stage A (astro.test.ts, times in UTC)', () => {
  const dim = (iso: string): number => Number(sunDimVar(new Date(iso), 0));

  it('an hour after sunrise dims more than noon; the June noon dims a little and the December noon not at all', () => {
    // 2026-12-21: rise 09:17, transit 16:53. 2026-06-21: rise 12:23, transit 16:57.
    const decemberMorning = dim('2026-12-21T10:17:00Z');
    const decemberNoon = dim('2026-12-21T16:53:00Z');
    const juneMorning = dim('2026-06-21T13:23:00Z');
    const juneNoon = dim('2026-06-21T16:57:00Z');
    expect(decemberMorning).toBeGreaterThan(decemberNoon);
    expect(juneMorning).toBeGreaterThan(juneNoon);
    expect(decemberNoon).toBe(0);
    expect(juneNoon).toBeGreaterThan(0);
    expect(juneNoon).toBeLessThan(decemberMorning);
    console.info(`sun dim: December +1 h ${decemberMorning}, noon ${decemberNoon}; June +1 h ${juneMorning}, noon ${juneNoon}`);
  });

  it('writes the CSS value with three decimals at most, the same for the same instant and t', () => {
    expect(sunDimVar(new Date('2026-12-21T16:53:00Z'), 0)).toBe('0');
    expect(sunDimVar(new Date('2026-12-21T10:17:00Z'), 0)).toMatch(/^0\.\d{1,3}$/);
    expect(sunDimVar(new Date('2026-12-21T10:17:00Z'), 1)).toBe('0');
  });
});
