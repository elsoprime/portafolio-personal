import { describe, expect, it } from 'vitest';
import { ANCUD } from './ancud-time';
import { sunPosition } from './astro';
import { moonVisibility } from './moon-sky';
import { skyPoint } from './sky-projection';
import { CONSERVATIVE_TEXT, ancudInstant, discBrightness, haloBrightness, haloRamp, sunSky, sunWarmth, type TextBox } from './sun-sky';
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

describe('haloBrightness / discBrightness: attenuation near the text (the halo is out once its edge, 0.0546 from the centre, touches the text, and whole from 0.12; the disc fades between 0.09 and 0.02)', () => {
  it('puts the halo out when its edge touches the text and releases it from 0.12 away, smoothly', () => {
    expect(haloBrightness(0)).toBe(0);
    expect(haloBrightness(0.0546)).toBe(0);
    expect(haloBrightness(0.12)).toBeCloseTo(1, 10);
    expect(haloBrightness(0.5)).toBe(1);
    expect(haloBrightness((0.0546 + 0.12) / 2)).toBeCloseTo(0.5, 10);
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
    expect(sunSky(JUNE_NOON, { weather: 'despejado', boxes: [over] })).toMatchObject({ halo: 0, disc: 0 });
    // A box 0.055 to the right: the disc is half way (0.055 on its fade 0.02 → 0.09) and the halo is out (0.055 is inside the halo's radius).
    const right: TextBox = { x0: sun.x + 0.055, y0: sun.y, x1: sun.x + 0.2, y1: sun.y };
    const sky = sunSky(JUNE_NOON, { weather: 'despejado', boxes: [right] });
    expect(sky?.disc).toBeCloseTo(0.5, 6);
    expect(sky?.halo).toBeCloseTo(haloBrightness(0.055), 10);
    expect(sky?.halo).toBeLessThan(0.001);
    const apart: TextBox = { x0: sun.x + 0.09, y0: sun.y, x1: sun.x + 0.2, y1: sun.y };
    expect(sunSky(JUNE_NOON, { weather: 'despejado', boxes: [apart] })?.halo).toBeCloseTo(haloBrightness(0.09), 10);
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

describe('the text boxes the sun is dimmed by (the layout moves the copy across the picture)', () => {
  // The copy's text extents measured on the production build (fractions of the picture): kicker, title, headline, description, hint.
  const MEASURED: Record<string, TextBox[]> = {
    '1280x800': [[0.2145, 0.1256, 0.2902, 0.1478], [0.2145, 0.1515, 0.4884, 0.2525], [0.2145, 0.2522, 0.3924, 0.3002], [0.2145, 0.3212, 0.4909, 0.3825], [0.2145, 0.5017, 0.3365, 0.5214]].map(([x0, y0, x1, y1]) => ({ x0: x0 ?? 0, y0: y0 ?? 0, x1: x1 ?? 0, y1: y1 ?? 0 })),
    '1440x900': [[0.212, 0.1118, 0.2793, 0.1316], [0.212, 0.1338, 0.4861, 0.2346], [0.212, 0.2329, 0.387, 0.28], [0.212, 0.2987, 0.4578, 0.3533], [0.212, 0.4594, 0.3205, 0.477]].map(([x0, y0, x1, y1]) => ({ x0: x0 ?? 0, y0: y0 ?? 0, x1: x1 ?? 0, y1: y1 ?? 0 })),
    '1920x1080': [[0.1625, 0.0934, 0.2187, 0.1099], [0.1625, 0.1108, 0.4039, 0.1996], [0.1625, 0.198, 0.3086, 0.2374], [0.1625, 0.2529, 0.3676, 0.2985], [0.1625, 0.3872, 0.2531, 0.4018]].map(([x0, y0, x1, y1]) => ({ x0: x0 ?? 0, y0: y0 ?? 0, x1: x1 ?? 0, y1: y1 ?? 0 })),
    '2560x1440': [[0.1582, 0.0702, 0.2003, 0.0826], [0.1582, 0.0833, 0.3394, 0.1501], [0.1582, 0.1489, 0.2679, 0.1785], [0.1582, 0.1902, 0.3122, 0.2245], [0.1582, 0.2912, 0.2262, 0.3022]].map(([x0, y0, x1, y1]) => ({ x0: x0 ?? 0, y0: y0 ?? 0, x1: x1 ?? 0, y1: y1 ?? 0 })),
  };

  it('the server and no-JS boxes (CONSERVATIVE_TEXT) cover every box measured from 1280 to 2560 px wide, element by element', () => {
    for (const [size, boxes] of Object.entries(MEASURED)) {
      boxes.forEach((box, i) => {
        const cover = CONSERVATIVE_TEXT[i];
        expect(cover, `${size} #${i}`).toBeDefined();
        expect(cover?.x0 ?? 1, `${size} #${i} x0`).toBeLessThanOrEqual(box.x0);
        expect(cover?.y0 ?? 1, `${size} #${i} y0`).toBeLessThanOrEqual(box.y0);
        expect(cover?.x1 ?? 0, `${size} #${i} x1`).toBeGreaterThanOrEqual(box.x1);
        expect(cover?.y1 ?? 0, `${size} #${i} y1`).toBeGreaterThanOrEqual(box.y1);
      });
    }
  });

  it('on a phone the arc is compressed to 55 %: the distance uses the displayed height', () => {
    const sun = skyPoint('sun', JUNE_NOON);
    const shown = 0.42 - (0.42 - sun.y) * 0.55;
    const box: TextBox = { x0: sun.x - 0.01, y0: shown - 0.01, x1: sun.x + 0.01, y1: shown + 0.01 };
    expect(sunSky(JUNE_NOON, { weather: 'despejado', boxes: [box], arc: 0.55 })).toMatchObject({ halo: 0, disc: 0 });
    // The same text off to the side: the displayed distance (arc) and the uncompressed one give different halos.
    const aside: TextBox = { x0: sun.x + 0.07, y0: shown - 0.01, x1: sun.x + 0.2, y1: shown + 0.01 };
    expect(sunSky(JUNE_NOON, { weather: 'despejado', boxes: [aside], arc: 0.55 })?.halo).not.toBe(sunSky(JUNE_NOON, { weather: 'despejado', boxes: [aside] })?.halo);
  });
});
