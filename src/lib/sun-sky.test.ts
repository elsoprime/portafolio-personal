import { describe, expect, it } from 'vitest';
import { ANCUD } from './ancud-time';
import { sunPosition } from './astro';
import { moonVisibility } from './moon-sky';
import { skyPoint } from './sky-projection';
import { ancudInstant, discBrightness, haloBrightness, haloRamp, sunSky, sunWarmth, type TextBox } from './sun-sky';
import { WEATHER_STATES } from './weather-states';

// G-2 B (odd/tasks/g2-cielo-sol.md, S2-S3, S8, S12, D2, D3, D7): the look of the drawn sun at an instant, with the values the owner approved
// (hero-lab/cielo/valores.json).

const MINUTE = 6e4;
const ASPECT = 1921 / 819;
const NONE: TextBox[] = [];
const JUNE_NOON = new Date('2026-06-21T16:57:00Z');
const DECEMBER_NOON = new Date('2026-12-21T16:53:00Z');
const altitudeAt = (date: Date): number => sunPosition(date, ANCUD.latitude, ANCUD.longitude).altitude;

/** First minute after the December sunset (from 21:00 Ancud) whose altitude is at or below `altitude`. */
function eveningAt(altitude: number): Date {
  for (let date = new Date('2026-12-22T00:00:00Z'); ; date = new Date(date.getTime() + MINUTE)) if (altitudeAt(date) <= altitude) return date;
}

describe('haloRamp: the halo stays until −6°, fading linearly from the horizon', () => {
  it('is full from the horizon up, zero from −6° down, and linear between', () => {
    expect(haloRamp(30)).toBe(1);
    expect(haloRamp(-0.833)).toBe(1);
    expect(haloRamp(-6)).toBe(0);
    expect(haloRamp(-12)).toBe(0);
    expect(haloRamp((-0.833 - 6) / 2)).toBeCloseTo(0.5, 10);
  });
});

describe('sunWarmth: warmer towards the horizon (`warm` 1, from 15° of altitude)', () => {
  it('is 0 from 15° up, 1 at the horizon and below, linear between', () => {
    expect(sunWarmth(40)).toBe(0);
    expect(sunWarmth(15)).toBe(0);
    expect(sunWarmth(7.5)).toBeCloseTo(0.5, 10);
    expect(sunWarmth(0)).toBe(1);
    expect(sunWarmth(-4)).toBe(1);
  });
});

describe('haloBrightness / discBrightness: attenuation near the text (haloMargin 0.12, haloMin 0.12; the disc fades between 0.09 and 0.02)', () => {
  it('dims the halo to 0.12 over the text and releases it from 0.12 away, smoothly', () => {
    expect(haloBrightness(0)).toBeCloseTo(0.12, 10);
    expect(haloBrightness(0.12)).toBeCloseTo(1, 10);
    expect(haloBrightness(0.5)).toBe(1);
    expect(haloBrightness(0.06)).toBeCloseTo(0.12 + 0.88 * 0.5, 10);
  });
  it('hides the disc at 0.02 from the text and shows it whole from 0.09', () => {
    expect(discBrightness(0)).toBe(0);
    expect(discBrightness(0.02)).toBe(0);
    expect(discBrightness(0.09)).toBeCloseTo(1, 10);
    expect(discBrightness(0.055)).toBeCloseTo(0.5, 10);
  });
});

describe('sunSky: where and how the sun is drawn at an instant', () => {
  it('sits where skyPoint puts it, with the full disc and halo away from the text', () => {
    const sky = sunSky(JUNE_NOON, { weather: 'despejado', boxes: NONE });
    const point = skyPoint('sun', JUNE_NOON);
    expect(sky).toMatchObject({ x: point.x, y: point.y, disc: 1, halo: 1 });
    expect(sky?.x).toBeCloseTo(0.535, 2);
    expect(sky?.y).toBeCloseTo(0.3, 2);
    expect(sunSky(DECEMBER_NOON, { weather: 'despejado', boxes: NONE })?.y).toBeCloseTo(0.166, 2);
  });

  it('is warm near the horizon and neutral when high', () => {
    expect(sunSky(DECEMBER_NOON, { weather: 'despejado', boxes: NONE })?.warmth).toBe(0);
    expect(sunSky(eveningAt(0), { weather: 'despejado', boxes: NONE })?.warmth).toBeGreaterThan(0.95);
  });

  it('draws nothing from −6° down (night), and still the halo, without the disc, between the horizon and −6°', () => {
    const halo = (altitude: number) => sunSky(eveningAt(altitude), { weather: 'despejado', boxes: NONE });
    expect(sunSky(new Date('2026-12-22T06:00:00Z'), { weather: 'despejado', boxes: NONE })).toBeNull();
    expect(sunSky(new Date('2026-12-22T03:00:00Z'), { weather: 'despejado', boxes: NONE })).toBeNull();
    expect(halo(-6.05)).toBeNull();
    const dusk = halo(-3.5);
    expect(dusk?.disc).toBe(0);
    expect(dusk?.halo).toBeGreaterThan(0.4);
    expect(dusk?.halo).toBeLessThan(0.6);
    const horizon = halo(0);
    expect(horizon?.disc).toBe(1);
    expect(horizon?.halo).toBe(1);
  });

  it('follows the cloud table of the moon (D7): nublado 0.4, llovizna 0.25, and nothing under lluvia and niebla', () => {
    for (const weather of WEATHER_STATES) {
      const sky = sunSky(JUNE_NOON, { weather, boxes: NONE });
      const through = moonVisibility(weather);
      if (through === 0) expect(sky).toBeNull();
      else expect(sky).toMatchObject({ disc: through, halo: through });
    }
    expect(moonVisibility('nublado')).toBe(0.4);
    expect(sunSky(JUNE_NOON, { weather: 'nublado', boxes: NONE })?.halo).toBe(0.4);
  });

  it('dims the halo and fades the disc by their distance to the text box (x by the aspect of the picture)', () => {
    const sun = skyPoint('sun', JUNE_NOON);
    const over: TextBox = { x0: sun.x - 0.01, y0: sun.y - 0.01, x1: sun.x + 0.01, y1: sun.y + 0.01 };
    expect(sunSky(JUNE_NOON, { weather: 'despejado', boxes: [over] })).toMatchObject({ halo: 0.12, disc: 0 });
    // A box 0.055 to the right: the disc is half way (0.055 on its fade 0.02 → 0.09) and the halo at 0.12 + 0.88·s(0.055 / 0.12).
    const right: TextBox = { x0: sun.x + 0.055, y0: sun.y, x1: sun.x + 0.2, y1: sun.y };
    const sky = sunSky(JUNE_NOON, { weather: 'despejado', boxes: [right] });
    expect(sky?.disc).toBeCloseTo(0.5, 6);
    expect(sky?.halo).toBeCloseTo(haloBrightness(0.055), 10);
    // Vertical distance is weighted by 1 / aspect: 0.055 · aspect above is the same distance.
    const above: TextBox = { x0: sun.x, y0: sun.y - 0.055 * ASPECT - 0.01, x1: sun.x, y1: sun.y - 0.055 * ASPECT };
    expect(sunSky(JUNE_NOON, { weather: 'despejado', boxes: [above] })?.disc).toBeCloseTo(0.5, 6);
  });
});

describe('ancudInstant: the minute of the Ancud day on the date of `now`', () => {
  it('maps a wall-clock minute to the instant, across the daylight-saving offset', () => {
    expect(ancudInstant(new Date('2026-12-21T05:00:00Z'), 13 * 60).toISOString()).toBe('2026-12-21T16:00:00.000Z');
    expect(ancudInstant(new Date('2026-06-21T05:00:00Z'), 12 * 60 + 30).toISOString()).toBe('2026-06-21T16:30:00.000Z');
  });
});
