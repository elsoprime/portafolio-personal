import { describe, expect, it } from 'vitest';
import { HERO_V2_SCENES } from './hero-v2-assets';
import { NIGHT_GALAXY, NIGHT_STARS } from './hero-v2-night-data';
import { NIGHT_MAX, TWINKLE_HZ, lunarContribution, nightEligible, nightLevels, solarDarkness, starCycle, starGlow, starLight, twinkleStep } from './hero-v2-night';
import { WEATHER_STATES } from './weather-states';

// Cielo Vivo V2, PR 05 (odd/tasks/cielo-vivo-v2-pr05-noche.md, S3 and C2, C5, C7): the Milky Way's opacity and the twinkle's amplitude from the sun's and the moon's raw altitude and the moon's lit fraction
// of the same instant (RELEVO-B.md, «Noches de escritorio»). The controls are the lab's four.
const percent = (sky: { sunAltitude?: number; moonFraction: number; moonAltitude: number }): number => nightLevels({ sunAltitude: -30, ...sky }).opacity * 100;

describe('the four lunar controls (C2)', () => {
  it('no moon: 4.1 %', () => {
    expect(percent({ moonFraction: 0, moonAltitude: 60 })).toBeCloseTo(4.1, 9);
  });

  it('a full moon below the horizon: 4.1 % (artistic orientation, not an ephemeris)', () => {
    expect(percent({ moonFraction: 1, moonAltitude: -12 })).toBeCloseTo(4.1, 9);
  });

  it('a crescent, 28 % lit at 32 degrees: 3.146 %', () => {
    expect(percent({ moonFraction: 0.28, moonAltitude: 32 })).toBeCloseTo(3.146, 2);
  });

  it('a full moon high, 100 % at 68 degrees: 0.054 %', () => {
    expect(percent({ moonFraction: 1, moonAltitude: 68 })).toBeCloseTo(0.054, 2);
  });
});

describe('the lunar contribution A = lit fraction x max(0, sin altitude)', () => {
  it('is 0 without a moon and with the moon at or under the horizon, even full', () => {
    expect(lunarContribution(0, 60)).toBe(0);
    expect(lunarContribution(1, 0)).toBe(0);
    expect(lunarContribution(1, -12)).toBe(0);
    expect(lunarContribution(1, -90)).toBe(0);
  });

  it('is the fraction times the sine of the altitude of the same instant', () => {
    expect(lunarContribution(0.28, 32)).toBeCloseTo(0.28 * Math.sin((32 * Math.PI) / 180), 12);
    expect(lunarContribution(1, 90)).toBe(1);
    expect(lunarContribution(0.5, 30)).toBeCloseTo(0.25, 12);
  });
});

describe('the twilight: the solar darkness is smooth between -6 and -18 degrees (D2, C5)', () => {
  it('0 from -6 up, 1 from -18 down, 0.5 half way, and it never decreases with depth', () => {
    expect(solarDarkness(20)).toBe(0);
    expect(solarDarkness(-6)).toBe(0);
    expect(solarDarkness(-12)).toBeCloseTo(0.5, 12);
    expect(solarDarkness(-18)).toBe(1);
    expect(solarDarkness(-40)).toBe(1);
    let previous = -1;
    for (let altitude = 0; altitude >= -24; altitude -= 0.5) {
      const now = solarDarkness(altitude);
      expect(now).toBeGreaterThanOrEqual(previous);
      previous = now;
    }
  });

  it('scales the opacity and the twinkle together, continuously, with no step', () => {
    const moon = { moonFraction: 0, moonAltitude: 60 };
    expect(nightLevels({ sunAltitude: -6, ...moon })).toMatchObject({ opacity: 0, twinkle: 0 });
    const half = nightLevels({ sunAltitude: -12, ...moon });
    expect(half.opacity).toBeCloseTo(NIGHT_MAX / 2, 12);
    expect(half.twinkle).toBeCloseTo(0.5, 12);
    expect(nightLevels({ sunAltitude: -18, ...moon })).toMatchObject({ opacity: NIGHT_MAX, twinkle: 1 });
    let previous = 0;
    for (let altitude = -6; altitude >= -18; altitude -= 0.25) {
      const { opacity } = nightLevels({ sunAltitude: altitude, ...moon });
      expect(opacity).toBeGreaterThanOrEqual(previous);
      expect(opacity - previous).toBeLessThan(0.004);
      previous = opacity;
    }
  });

  it('the twinkle amplitude is the base x darkness x (1 - 0.72 A)', () => {
    expect(nightLevels({ sunAltitude: -30, moonFraction: 1, moonAltitude: 68 }).twinkle).toBeCloseTo(1 - 0.72 * Math.sin((68 * Math.PI) / 180), 12);
    expect(nightLevels({ sunAltitude: -30, moonFraction: 1, moonAltitude: -12 }).twinkle).toBe(1);
    expect(nightLevels({ sunAltitude: -12, moonFraction: 0.28, moonAltitude: 32 }).twinkle).toBeCloseTo(0.5 * (1 - 0.72 * 0.28 * Math.sin((32 * Math.PI) / 180)), 12);
  });
});

describe('when the effect is for the scene (S1, C3)', () => {
  it('only the partial night, with a clear, windy or cloudy (partial) sky and no electricity', () => {
    for (const scene of HERO_V2_SCENES) {
      for (const weather of WEATHER_STATES) {
        const expected = scene === 'noche-parcial' && (weather === 'despejado' || weather === 'viento' || weather === 'nublado');
        expect(nightEligible({ scene, weather, electrical: false }), `${scene} ${weather}`).toBe(expected);
      }
    }
  });

  it('never with electricity', () => {
    expect(nightEligible({ scene: 'noche-parcial', weather: 'despejado', electrical: true })).toBe(false);
  });
});

describe('the 22 painted stars (seed 74109) and their twinkle (C7)', () => {
  it('are 22, inside the master sky, with a brightness above their surroundings', () => {
    expect(NIGHT_STARS).toHaveLength(22);
    for (const [x, y, v, bg, open] of NIGHT_STARS) {
      expect(x).toBeGreaterThanOrEqual(7);
      expect(x).toBeLessThan(4637 - 7);
      expect(y).toBeGreaterThanOrEqual(7);
      expect(y).toBeLessThan(920);
      expect(v - bg).toBeGreaterThan(0);
      expect(v).toBeLessThanOrEqual(255);
      expect(open).toBeGreaterThanOrEqual(0);
      expect(open).toBeLessThanOrEqual(1);
    }
    expect(new Set(NIGHT_STARS.map(([x, y]) => `${x},${y}`)).size).toBe(22);
  });

  it('cycle 3 to 9 seconds, out of phase, with a swing of 5 % to 15 % of the star contrast', () => {
    const cycles = NIGHT_STARS.map(([x, y]) => starCycle(x, y));
    for (const { period, amplitude } of cycles) {
      expect(period).toBeGreaterThanOrEqual(3);
      expect(period).toBeLessThanOrEqual(9);
      expect(amplitude).toBeGreaterThanOrEqual(0.05);
      expect(amplitude).toBeLessThanOrEqual(0.15);
    }
    expect(new Set(cycles.map(({ phase }) => phase.toFixed(3))).size).toBeGreaterThan(18);
    expect(new Set(cycles.map(({ period }) => period.toFixed(2))).size).toBeGreaterThan(12);
  });

  it('only adds light: never below 0, never above the star amplitude times the level, and nothing at level 0', () => {
    for (const [x, y] of NIGHT_STARS) {
      const { amplitude } = starCycle(x, y);
      let top = 0;
      for (let s = 0; s < 40; s += 1 / TWINKLE_HZ) {
        const light = starLight(x, y, s, 1);
        expect(light).toBeGreaterThanOrEqual(0);
        expect(light).toBeLessThanOrEqual(amplitude + 1e-12);
        expect(starLight(x, y, s, 0)).toBe(0);
        expect(starLight(x, y, s, 0.5)).toBeCloseTo(light / 2, 12);
        top = Math.max(top, light);
      }
      expect(top).toBeGreaterThan(amplitude * 0.8);
    }
  });

  it('there is no general pulse: at one instant the stars are not all at the same share of their swing', () => {
    const shares = NIGHT_STARS.map(([x, y]) => starLight(x, y, 7.3, 1) / starCycle(x, y).amplitude);
    expect(Math.max(...shares) - Math.min(...shares)).toBeGreaterThan(0.4);
  });

  it('is evaluated at 15 Hz: the frame changes every 1/15 s', () => {
    expect(TWINKLE_HZ).toBe(15);
    expect(twinkleStep(0)).toBe(0);
    expect(twinkleStep(1 / 15 - 1e-6)).toBe(0);
    expect(twinkleStep(1 / 15 + 1e-6)).toBe(1);
    expect(twinkleStep(2)).toBe(30);
  });
});

describe('the light drawn on a star', () => {
  it('is the gain in levels over the room left to white, capped, and nothing without light', () => {
    expect(starGlow(0, 200, 20)).toBe(0);
    expect(starGlow(0.1, 100, 20)).toBeCloseTo((0.1 * 80) / 155, 12);
    expect(starGlow(0.15, 230, 20)).toBe(0.68);
    expect(starGlow(0.15, 255, 20)).toBeLessThanOrEqual(0.68);
    expect(starGlow(0.15, 255, 20)).toBeGreaterThan(0);
    expect(starGlow(1, 230, 10)).toBe(0.68);
  });
});

describe('the Milky Way texture (C9)', () => {
  it('is the lab texture cropped to its useful rectangle, at the lab position', () => {
    expect(NIGHT_GALAXY).toMatchObject({ width: 3100, height: 990, x: 0, y: 0 });
    expect(NIGHT_GALAXY.file).toMatch(/^noche\/via-lactea\.[0-9a-f]{8}\.webp$/);
    expect(NIGHT_GALAXY.mask).toMatch(/^noche\/nubes-mascara\.[0-9a-f]{8}\.webp$/);
    expect(NIGHT_GALAXY.bytes).toBeLessThanOrEqual(150 * 1024);
    expect(NIGHT_GALAXY.maskBytes).toBeLessThanOrEqual(10 * 1024);
  });
});
