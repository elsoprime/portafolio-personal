import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import usnoFixture from './__fixtures__/usno-ancud.json';
import { moonPosition, sunPosition } from './astro';
import { moonSky, phaseFraction } from './moon-sky';
import { ANCUD } from './ancud-time';
import { ancudInstant } from './sun-sky';
import { HERO_V2_ASSETS, HERO_V2_SCENES } from './hero-v2-assets';
import { HERO_V2_RELIEF, reliefAt } from './hero-v2-relief';
import {
  METEOR_LANES,
  PAINTED_LIGHT,
  V2_SKY,
  discFree,
  meteorExtent,
  moonLight,
  paintedRho,
  v2Moon,
  v2ProjectSky,
  v2ReliefClip,
  skyReliefAt,
  setSkyShift,
  v2SkyClip,
  v2SkyPoint,
  v2SkyState,
  v2Sun,
  v2WaterLight,
} from './hero-v2-sky';
import { coastVars } from './hero-fx';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

// Reference: the USNO fixture of the G-1 tests (provenance in its `source`). All times UTC.
const Hhmm = z.string().regex(/^\d{2}:\d{2}$/).nullable();
const Usno = z.object({
  phases: z.array(z.object({ utc: z.string(), phase: z.string() })),
  days: z.array(z.object({ date: z.string(), sun: z.object({ rise: Hhmm, transit: Hhmm, set: Hhmm }), moon: z.object({ rise: Hhmm, set: Hhmm }) })),
});
const usno = Usno.parse(usnoFixture);

const MINUTE = 6e4;
const HOUR = 36e5;
const { width: W } = HERO_V2_ASSETS;
const TOLERANCE = 0.005 * W;
const atUtc = (date: string, hhmm: string | null): Date => {
  if (!hhmm) throw new Error(`missing time on ${date}`);
  return new Date(`${date}T${hhmm}:00Z`);
};
const shift = (date: Date, minutes: number): Date => new Date(date.getTime() + minutes * MINUTE);
const phaseAt = (name: string, index = 0): Date => {
  const found = usno.phases.filter((p) => p.phase === name)[index];
  if (!found) throw new Error(`no ${name}`);
  return new Date(found.utc.replace('Z', ':00Z'));
};

type Event = { body: 'sun' | 'moon'; kind: 'rise' | 'set'; at: Date };
const events: Event[] = usno.days.flatMap(({ date, sun, moon }) => [
  { body: 'sun' as const, kind: 'rise' as const, at: atUtc(date, sun.rise) },
  { body: 'sun' as const, kind: 'set' as const, at: atUtc(date, sun.set) },
  ...(moon.rise ? [{ body: 'moon' as const, kind: 'rise' as const, at: atUtc(date, moon.rise) }] : []),
  ...(moon.set ? [{ body: 'moon' as const, kind: 'set' as const, at: atUtc(date, moon.set) }] : []),
]);
const eventsOf = (body: 'sun' | 'moon'): Event[] => events.filter((e) => e.body === body);
const targetX = (kind: 'rise' | 'set'): number => (kind === 'rise' ? V2_SKY.riseX : V2_SKY.setX);

describe('V2 sky projection (PR 02d, C2): the map of G-1 in the 4637 x 2608 frame', () => {
  it('the constants are the measured ones: horizon 1685, rise on the east shore behind the Corcovado (summit 4085; L3: 4350 so the path crosses its slope), set to the left, December noon at the painted sun', () => {
    expect(V2_SKY.horizon).toBe(1685);
    expect(HERO_V2_RELIEF['dia-parcial'].horizon).toBe(V2_SKY.horizon);
    expect(V2_SKY.riseX).toBe(4350);
    expect(V2_SKY.riseX).toBeGreaterThan(4085);
    expect(V2_SKY.setX).toBeLessThan(0.25 * W);
    expect(V2_SKY.topY).toBeGreaterThan(300);
    expect(V2_SKY.topY).toBeLessThan(600);
  });

  it('sun: rises at riseX and sets at setX within ±1 min of the USNO minute, and `above` flips within ±2 min', () => {
    expect(eventsOf('sun')).toHaveLength(8);
    for (const { kind, at } of eventsOf('sun')) {
      for (const offset of [-1, 0, 1]) expect(Math.abs(v2SkyPoint('dia-parcial', 'sun', shift(at, offset)).x - targetX(kind))).toBeLessThanOrEqual(TOLERANCE);
      expect([v2SkyPoint('dia-parcial', 'sun', shift(at, -2)).above, v2SkyPoint('dia-parcial', 'sun', shift(at, 2)).above]).toEqual(kind === 'rise' ? [false, true] : [true, false]);
    }
  });

  it('sun: December noon is at topY, June noon lower, the equinoxes between; noon x is the midpoint of the run', () => {
    const noon = Object.fromEntries(usno.days.map(({ date, sun }) => [date, v2SkyPoint('dia-parcial', 'sun', atUtc(date, sun.transit))]));
    for (const p of Object.values(noon)) expect(Math.abs(p.x - (V2_SKY.riseX + V2_SKY.setX) / 2)).toBeLessThanOrEqual(TOLERANCE);
    expect(Math.abs((noon['2026-12-21']?.y ?? NaN) - V2_SKY.topY)).toBeLessThanOrEqual(8);
    const june = noon['2026-06-21']?.y ?? NaN;
    expect(june).toBeGreaterThan(V2_SKY.topY + 300);
    for (const date of ['2026-03-20', '2026-09-23']) {
      expect(noon[date]?.y).toBeGreaterThan(V2_SKY.topY);
      expect(noon[date]?.y).toBeLessThan(june);
    }
  });

  it('moon: the same map, rise at riseX and set at setX (±1 min), and every hour above the horizon of a lunar month lies between them', () => {
    expect(eventsOf('moon')).toHaveLength(8);
    for (const { kind, at } of eventsOf('moon')) {
      for (const offset of [-1, 0, 1]) expect(Math.abs(v2SkyPoint('noche-parcial', 'moon', shift(at, offset)).x - targetX(kind))).toBeLessThanOrEqual(TOLERANCE);
    }
    const start = new Date('2026-12-21T00:00:00Z').getTime();
    let above = 0;
    for (let h = 0; h < 30 * 24; h += 1) {
      const p = v2SkyPoint('noche-parcial', 'moon', new Date(start + h * HOUR));
      if (!p.above) continue;
      above += 1;
      expect(p.x).toBeGreaterThanOrEqual(V2_SKY.setX - TOLERANCE);
      expect(p.x).toBeLessThanOrEqual(V2_SKY.riseX + TOLERANCE);
    }
    expect(above).toBeGreaterThan(200);
  });

  it('it is the map of production: the run from rise to set and the share of the climb are those of the G-1 projection, only in the new frame', () => {
    // Pinned from production's `projectSky` (the 1921 x 819 picture): [altitude, azimuth, share of the run from the rise to the set, share of the climb from the horizon to the top]. That module
    // is shared only by the Hero sun and the kitchen (its own test keeps it so), so the values are carried here instead of importing it.
    const production = [[10, 80, 0.080754, 0.322238], [25, 20, 0.364855, 0.635861], [40, 0, 0.5, 0.821061], [55, 340, 0.557931, 0.930424], [30, 300, 0.764977, 0.708693], [5, 275, 0.956809, 0.175228], [-5, 100, -0.029826, -0.208862], [65, 10, 0.47947, 0.977128]] as const;
    for (const [alt, az, run, lift] of production) {
      const now = v2ProjectSky(alt, az);
      expect((now.x - V2_SKY.riseX) / (V2_SKY.setX - V2_SKY.riseX)).toBeCloseTo(run, 5);
      expect((V2_SKY.horizon - now.y) / (V2_SKY.horizon - V2_SKY.topY)).toBeCloseTo(lift, 5);
    }
  });

  it('rises behind the Corcovado: at the rise the sun is at the mountain and under the silhouette of every scene, so it is hidden', () => {
    for (const { date, sun } of usno.days) {
      for (const scene of HERO_V2_SCENES) {
        const p = v2SkyPoint(scene, 'sun', atUtc(date, sun.rise));
        expect(p.x).toBeGreaterThan(3880);
        expect(p.x).toBeLessThan(4400);
        expect(p.hidden).toBe(true);
      }
    }
  });

  it('is hidden exactly when its centre is under the silhouette, and always when it is under its scene `reliefAt` (every scene, every hour of two days)', () => {
    let hidden = 0;
    let shown = 0;
    for (const scene of HERO_V2_SCENES) {
      for (let h = 0; h < 48; h += 0.5) {
        for (const body of ['sun', 'moon'] as const) {
          const p = v2SkyPoint(scene, body, new Date(Date.UTC(2026, 5, 21) + h * HOUR));
          expect(p.hidden).toBe(p.y > skyReliefAt(p.x));
          if (p.y > reliefAt(scene, p.x)) expect(p.hidden).toBe(true);
          if (p.hidden) hidden += 1;
          else shown += 1;
        }
      }
    }
    expect(hidden).toBeGreaterThan(100);
    expect(shown).toBeGreaterThan(100);
    // December noon is well above any roof; the summit is at (4085, 1138).
    expect(v2SkyPoint('dia-parcial', 'sun', atUtc('2026-12-21', '16:53')).hidden).toBe(false);
    expect(reliefAt('dia-parcial', 4085)).toBe(1138);
  });
});

describe('the sun and the moon pass behind the relief (L3 of PR 02d: «el sol al amanecer no pasa por detras del corcovado y al atardecer no pasa por atras de las montañas»)', () => {
  /** Half of the sun's disc, master px (hero-v2-sun.tsx: 2.6 % of the frame's width). */
  const DISC_RADIUS = 0.013 * W;
  /** Any scene: `hidden` is the same on the six masters, the sun's path is one. */
  const SCENE = 'dia-parcial';
  const dates = usno.days.map((d) => d.date);
  const track = (date: string, from: 'rise' | 'set'): { m: number; x: number; y: number; hidden: boolean; gap: number }[] => {
    const day = usno.days.find((d) => d.date === date);
    if (!day) throw new Error(`no ${date}`);
    const base = atUtc(date, day.sun[from]);
    // Rising: from the USNO rise to 3 h after it; setting: the 3 h before the set. One sample a minute.
    const [first, last] = from === 'rise' ? [0, 180] : [-180, 0];
    const out = [];
    for (let m = first ?? 0; m <= (last ?? 0); m += 1) {
      const p = v2SkyPoint(SCENE, 'sun', shift(base, m));
      out.push({ m, x: p.x, y: p.y, hidden: p.hidden, gap: skyReliefAt(p.x) - p.y });
    }
    return out;
  };
  /** Minutes in which the disc is cut by the silhouette: the centre within one radius of it. */
  const cutMinutes = (points: { gap: number }[]): number => points.filter((p) => Math.abs(p.gap) < DISC_RADIUS).length;

  it('rise: the centre comes out from behind the Corcovado (its slopes, x 3880-4300, within 250 px of the summit) in every season but June, when the flat arc passes behind the houses', () => {
    for (const date of dates) {
      const points = track(date, 'rise');
      expect(points[0]?.hidden).toBe(true);
      const out = points.find((p) => !p.hidden);
      if (!out) throw new Error(`the sun never comes out on ${date}`);
      if (date === '2026-06-21') continue;
      expect(out.x).toBeGreaterThan(3880);
      expect(out.x).toBeLessThan(4300);
      expect(out.y).toBeLessThan(1138 + 250);
    }
  });

  it('rise and set: the disc is cut by the silhouette for a while (10 to 70 minutes), the centre never jumps, and it crosses once', () => {
    for (const date of dates) {
      for (const from of ['rise', 'set'] as const) {
        const points = track(date, from);
        const cut = cutMinutes(points);
        expect(cut, `${date} ${from}`).toBeGreaterThanOrEqual(10);
        expect(cut, `${date} ${from}`).toBeLessThanOrEqual(70);
        for (let i = 1; i < points.length; i += 1) {
          expect(Math.hypot((points[i]?.x ?? 0) - (points[i - 1]?.x ?? 0), (points[i]?.y ?? 0) - (points[i - 1]?.y ?? 0))).toBeLessThan(20);
        }
        let flips = 0;
        for (let i = 1; i < points.length; i += 1) if (points[i]?.hidden !== points[i - 1]?.hidden) flips += 1;
        expect(flips, `${date} ${from}`).toBeLessThanOrEqual(3);
      }
    }
  });

  it('set: the centre goes down behind the hills of the west shore (x 700-1400) in every season, with its disc cut by them', () => {
    for (const date of dates) {
      const points = track(date, 'set');
      const gone = [...points].reverse().find((p) => !p.hidden);
      if (!gone) throw new Error(`the sun is hidden all along on ${date}`);
      expect(gone.x).toBeGreaterThan(700);
      expect(gone.x).toBeLessThan(1400);
      expect(points[points.length - 1]?.hidden).toBe(true);
    }
  });

  it('the silhouette the sun and the moon are cut by is the highest ridge measured in any scene (the six masters paint one landscape; each measure may lie on the near forest, never above the ridge)', () => {
    for (const scene of HERO_V2_SCENES) {
      for (let x = 0; x <= W; x += 7) expect(skyReliefAt(x)).toBeLessThanOrEqual(reliefAt(scene, x) + 1e-6);
    }
    // The far west hills are up to 150 px higher than the near forest the day masters were measured on; the Corcovado's summit stays.
    expect(skyReliefAt(1100)).toBeLessThan(1360);
    expect(reliefAt('dia-parcial', 1100)).toBeGreaterThan(1450);
    expect(skyReliefAt(4085)).toBeLessThanOrEqual(1138);
    expect(skyReliefAt(4085)).toBeGreaterThan(1130);
  });

  it('`hidden`, for the sun and for the moon, is the centre under that silhouette, and the clip cuts the same line (vertices within 1.5 px of it)', () => {
    for (let h = 0; h < 72; h += 0.25) {
      for (const body of ['sun', 'moon'] as const) {
        const p = v2SkyPoint('atardecer-parcial', body, new Date(Date.UTC(2026, 11, 20) + h * HOUR));
        expect(p.hidden).toBe(p.y > skyReliefAt(p.x));
      }
    }
    const clip = v2SkyClip();
    expect(clip.startsWith('polygon(0% -100%,100% -100%,')).toBe(true);
    const inner = clip.slice('polygon('.length, -1).split(',').slice(2);
    expect(inner.length).toBeGreaterThan(500);
    for (const vertex of inner) {
      const [px, py] = vertex.replace(/%/g, '').split(' ').map((v) => parseFloat(v));
      if (px === undefined || py === undefined) throw new Error(vertex);
      // The percentages are rounded to .01 %, half a pixel of x: on a wall, read the line within that half pixel.
      const near = Array.from({ length: 21 }, (_, k) => (k - 10) / 20).map((dx) => Math.abs((py / 100) * HERO_V2_ASSETS.height - skyReliefAt((px / 100) * W + dx)));
      expect(Math.min(...near)).toBeLessThan(1.5);
    }
  });
});

describe('the painted light of each master and the sun disc (D1)', () => {
  it('zones are measured for the five scenes that paint a light; the clear night paints none', () => {
    for (const scene of HERO_V2_SCENES) {
      const zone = PAINTED_LIGHT[scene];
      if (scene === 'noche-parcial') {
        expect(zone).toBeNull();
        continue;
      }
      expect(zone).not.toBeNull();
      if (!zone) continue;
      expect(zone.rx).toBeGreaterThan(200);
      expect(zone.ry).toBeGreaterThan(200);
      expect(zone.cx).toBeGreaterThan(0);
      expect(zone.cx).toBeLessThan(W);
    }
    // The day lights sit in the right half of the sky, the dusk glow on the left, the night's moonlight behind the clouds on the right.
    expect(PAINTED_LIGHT['dia-parcial']?.cx).toBeGreaterThan(0.6 * W);
    expect(PAINTED_LIGHT['atardecer-parcial']?.cx).toBeLessThan(0.25 * W);
  });

  it('the disc is off inside the zone, whole well outside it, and fades smoothly between (never a hard step)', () => {
    for (const scene of HERO_V2_SCENES) {
      const zone = PAINTED_LIGHT[scene];
      if (!zone) {
        expect(discFree(scene, 100, 100)).toBe(1);
        expect(paintedRho(scene, 100, 100)).toBe(Infinity);
        continue;
      }
      expect(discFree(scene, zone.cx, zone.cy)).toBe(0);
      expect(discFree(scene, zone.cx + 0.99 * zone.rx, zone.cy)).toBe(0);
      expect(discFree(scene, zone.cx + 2 * zone.rx, zone.cy)).toBe(1);
      let last = 0;
      for (let k = 1; k <= 20; k += 1) {
        const f = discFree(scene, zone.cx + (1 + k / 20) * zone.rx, zone.cy);
        expect(f).toBeGreaterThanOrEqual(last);
        expect(f - last).toBeLessThan(0.25);
        last = f;
      }
    }
  });

  it('the drawn sun disc is never inside the painted-light zone: over four days of the year, every scene, every 5 minutes', () => {
    let drawn = 0;
    let haloInside = 0;
    for (const { date, sun } of usno.days) {
      const noon = atUtc(date, sun.transit);
      for (const scene of HERO_V2_SCENES) {
        for (let m = -600; m <= 600; m += 5) {
          const s = v2Sun(shift(noon, m), { scene, weather: 'despejado' });
          if (!s) continue;
          if (s.disc > 0) {
            drawn += 1;
            expect(paintedRho(scene, s.x, s.y)).toBeGreaterThanOrEqual(1);
          }
          if (paintedRho(scene, s.x, s.y) < 1 && s.halo > 0) haloInside += 1;
        }
      }
    }
    expect(drawn).toBeGreaterThan(500);
    // D1: near the painted light only the halo stays (it is not a second disc).
    expect(haloInside).toBeGreaterThan(0);
  });
});

describe('the sun (PR 02d, S2, S3)', () => {
  const noon = atUtc('2026-12-21', '16:53');
  it('is neutral and whole at noon in free sky, warm low, and gone below −6°; rain and fog let none through', () => {
    const high = v2Sun(noon, { scene: 'atardecer-parcial', weather: 'despejado' });
    expect(high?.warmth).toBe(0);
    expect(high?.halo).toBeGreaterThan(0.99);
    expect(high?.disc).toBeGreaterThan(0.99);
    const low = v2Sun(atUtc('2026-12-21', '23:50'), { scene: 'atardecer-parcial', weather: 'despejado' });
    expect(low?.warmth).toBeGreaterThan(0.4);
    expect(v2Sun(atUtc('2026-12-21', '04:00'), { scene: 'noche-parcial', weather: 'despejado' })).toBeNull();
    expect(v2Sun(noon, { scene: 'dia-parcial', weather: 'lluvia' })).toBeNull();
    expect(v2Sun(noon, { scene: 'dia-cubierto', weather: 'nublado' })?.halo).toBeCloseTo(0.4, 5);
  });

  it('the halo is out where it touches the copy and whole from 0.12 frame widths away (boxes in master widths)', () => {
    const base = v2Sun(noon, { scene: 'atardecer-parcial', weather: 'despejado' });
    if (!base) throw new Error('no sun');
    const x = base.x / W;
    const y = base.y / W;
    const on = v2Sun(noon, { scene: 'atardecer-parcial', weather: 'despejado', boxes: [{ x0: x - 0.01, y0: y - 0.01, x1: x + 0.01, y1: y + 0.01 }] });
    expect(on?.halo).toBe(0);
    expect(on?.disc).toBe(0);
    const near = v2Sun(noon, { scene: 'atardecer-parcial', weather: 'despejado', boxes: [{ x0: x - 0.2, y0: y - 0.01, x1: x - 0.1, y1: y + 0.01 }] });
    expect(near?.halo).toBeGreaterThan(0);
    expect(near?.halo).toBeLessThan(1);
    const far = v2Sun(noon, { scene: 'atardecer-parcial', weather: 'despejado', boxes: [{ x0: x - 0.6, y0: y - 0.01, x1: x - 0.4, y1: y + 0.01 }] });
    expect(far?.halo).toBeGreaterThan(0.99);
  });
});

describe('the moon (PR 02d, C4): intensity from its phase and its altitude', () => {
  it('is 0 below the horizon and for the new moon, and the full moon high in a dark sky is the brightest (1)', () => {
    expect(moonLight(1, -3, -30)).toBe(0);
    expect(moonLight(1, -0.9, -30)).toBe(0);
    expect(moonLight(0, 60, -30)).toBe(0);
    expect(moonLight(1, 70, -30)).toBeCloseTo(1, 5);
  });

  it('grows with the lit fraction and with the altitude, never decreasing', () => {
    for (const altitude of [2, 10, 30, 60]) {
      let last = -1;
      for (let f = 0; f <= 1.0001; f += 0.05) {
        const value = moonLight(f, altitude, -30);
        expect(value).toBeGreaterThanOrEqual(last);
        last = value;
      }
    }
    for (const fraction of [0.1, 0.5, 1]) {
      let last = -1;
      for (let alt = -5; alt <= 80; alt += 1) {
        const value = moonLight(fraction, alt, -30);
        expect(value).toBeGreaterThanOrEqual(last);
        last = value;
      }
    }
    expect(moonLight(1, 60, -30)).toBeGreaterThan(moonLight(0.5, 60, -30));
    expect(moonLight(1, 60, -30)).toBeGreaterThan(moonLight(1, 8, -30));
  });

  it('fades in twilight: the same moon is dimmer with the sun near the horizon than in the dark, and never zero by itself', () => {
    const dark = moonLight(1, 40, -30);
    const dusk = moonLight(1, 40, -6);
    const day = moonLight(1, 40, 5);
    expect(dusk).toBeLessThan(dark);
    expect(day).toBeLessThan(dusk);
    expect(day).toBeGreaterThan(0);
  });

  it('at the USNO full moon it is drawn full and bright, at the first quarter half lit and dimmer, both at the same altitude', () => {
    const full = phaseAt('Full Moon');
    const quarter = phaseAt('First Quarter');
    // Pick the instant of each night's culmination (the moon is highest), so only the phase differs.
    const culmination = (date: Date): Date => {
      let best = date;
      let top = -90;
      for (let m = -720; m <= 720; m += 10) {
        const at = shift(date, m);
        const altitude = moonPosition(at, ANCUD.latitude, ANCUD.longitude).altitude;
        if (altitude > top) [top, best] = [altitude, at];
      }
      return best;
    };
    const f = culmination(full);
    const q = culmination(quarter);
    const fa = v2Moon(f, { scene: 'noche-parcial', weather: 'despejado', sunAltitude: -40 });
    const qa = v2Moon(q, { scene: 'noche-parcial', weather: 'despejado', sunAltitude: -40 });
    expect(fa?.fraction).toBeGreaterThanOrEqual(0.97);
    expect(Math.abs((qa?.fraction ?? 0) - 0.5)).toBeLessThan(0.07);
    expect(fa && qa && fa.lit > qa.lit).toBe(true);
  });

  it('the real moon (no ?luna) is where the V2 map puts it, not at the place production draws it (browser check of PR 02d: the production arc position had overwritten x and y)', () => {
    const at = new Date('2026-12-22T04:00:00Z');
    const moon = v2Moon(at, { scene: 'noche-parcial', weather: 'despejado', sunAltitude: -40 });
    const point = v2SkyPoint('noche-parcial', 'moon', at);
    expect(moon).not.toBeNull();
    expect(moon?.x).toBe(point.x);
    expect(moon?.y).toBe(point.y);
    expect(moon?.altitude).toBe(point.altitude);
    expect(moon?.x).toBeGreaterThan(1000);
  });

  it('the new moon is not drawn; the weather table of production attenuates it (nublado .4, lluvia 0)', () => {
    const newMoon = phaseAt('New Moon');
    for (let m = -600; m <= 600; m += 30) expect(v2Moon(shift(newMoon, m), { scene: 'noche-parcial', weather: 'despejado', sunAltitude: -40 })).toBeNull();
    const full = { scene: 'noche-parcial', sunAltitude: -40, phase: 0.5 } as const;
    const clear = v2Moon(new Date('2026-01-03T10:00:00Z'), { ...full, weather: 'despejado' });
    const cloudy = v2Moon(new Date('2026-01-03T10:00:00Z'), { ...full, weather: 'nublado' });
    expect(cloudy?.visibility).toBeCloseTo(0.4, 5);
    expect(cloudy?.lit).toBeCloseTo((clear?.lit ?? 0) * 0.4, 5);
    expect(v2Moon(new Date('2026-01-03T10:00:00Z'), { ...full, weather: 'lluvia' })).toBeNull();
  });

  it('a forced phase (?luna) puts the moon at the apex of the arc, lit on the left when waxing and on the right when waning, as production', () => {
    const date = new Date('2026-07-01T03:00:00Z');
    const waxing = v2Moon(date, { scene: 'noche-parcial', weather: 'despejado', sunAltitude: -40, phase: 0.25 });
    const waning = v2Moon(date, { scene: 'noche-parcial', weather: 'despejado', sunAltitude: -40, phase: 0.75 });
    expect(waxing?.limbRotationDeg).toBe(90);
    expect(waning?.limbRotationDeg).toBe(270);
    expect(waxing?.fraction).toBeCloseTo(0.5, 5);
    expect(waxing?.hidden).toBe(false);
    expect(waxing?.x).toBeCloseTo((V2_SKY.riseX + V2_SKY.setX) / 2, 0);
  });

  it('the moon disc fades inside the painted moonlight of the covered night (no second moon)', () => {
    const zone = PAINTED_LIGHT['noche-cubierto'];
    if (!zone) throw new Error('no zone');
    expect(zone.cx).toBeGreaterThan(0);
    expect(discFree('noche-cubierto', zone.cx, zone.cy)).toBe(0);
  });
});

describe('the light on the water (C5): values of the 02c uniforms', () => {
  const clearSun = (at: string) => v2Sun(atUtc('2026-12-21', at), { scene: 'atardecer-parcial', weather: 'despejado' });

  it('the glint is under the sun (x in band uv), grows brighter low and with the wave, and is off at night and while the sun is behind the relief', () => {
    const sun = clearSun('16:53');
    if (!sun) throw new Error('no sun');
    const calm = v2WaterLight({ sun, moon: null, energy: 0.2 });
    const rough = v2WaterLight({ sun, moon: null, energy: 1.5 });
    expect(calm.sunGlint[0]).toBeCloseTo(sun.x / W, 12);
    expect(calm.sunGlint[1]).toBeGreaterThan(0);
    expect(rough.sunGlint[2]).toBeGreaterThan(calm.sunGlint[2]);
    expect(rough.sunGlint[1]).toBe(calm.sunGlint[1]);
    expect(calm.moonPath).toEqual([0, 0, 0]);
    expect(v2WaterLight({ sun: null, moon: null, energy: 1 }).sunGlint).toEqual([0, 0, 0]);
    // Behind the mountain at the rise: the sun is not seen, so nothing glints.
    const rising = v2Sun(atUtc('2026-12-21', '09:20'), { scene: 'dia-parcial', weather: 'despejado' });
    expect(rising?.hidden).toBe(true);
    expect(v2WaterLight({ sun: rising ?? null, moon: null, energy: 1 }).sunGlint[1]).toBe(0);
  });

  it('the moon path is under the moon, brighter the fuller and higher it is, wider with the wave, and off when it is down or behind the relief', () => {
    const date = new Date('2026-01-03T04:00:00Z');
    const moon = v2Moon(date, { scene: 'noche-parcial', weather: 'despejado', sunAltitude: -40, phase: 0.5 });
    if (!moon) throw new Error('no moon');
    const calm = v2WaterLight({ sun: null, moon, energy: 0.2 });
    const rough = v2WaterLight({ sun: null, moon, energy: 1.5 });
    expect(calm.moonPath[0]).toBeCloseTo(moon.x / W, 12);
    expect(calm.moonPath[1]).toBeGreaterThan(0);
    expect(rough.moonPath[2]).toBeGreaterThan(calm.moonPath[2]);
    const dimmer = v2Moon(date, { scene: 'noche-parcial', weather: 'despejado', sunAltitude: -40, phase: 0.25 });
    expect(v2WaterLight({ sun: null, moon: dimmer ?? null, energy: 0.2 }).moonPath[1]).toBeLessThan(calm.moonPath[1]);
    expect(v2WaterLight({ sun: null, moon: null, energy: 1 }).moonPath).toEqual([0, 0, 0]);
  });
});

describe('shooting stars: lanes in free sky above the relief (C7)', () => {
  it('every lane, along its whole run, is above the relief of every scene by at least 40 px, inside the master', () => {
    expect(METEOR_LANES.length).toBe(2);
    for (const lane of METEOR_LANES) {
      for (let k = 0; k <= 40; k += 1) {
        const p = meteorExtent(lane, k / 40);
        expect(p.x).toBeGreaterThan(0);
        expect(p.x).toBeLessThan(W);
        expect(p.y).toBeGreaterThan(0);
        for (const scene of HERO_V2_SCENES) expect(p.y).toBeLessThan(reliefAt(scene, p.x) - 40);
      }
    }
  });

  it('keeps the production cycle: two streaks, the second three minutes after the first (delays 30 s and 210 s) in the 420 s cycle', () => {
    expect(METEOR_LANES.map((lane) => lane.delay)).toEqual([30, 210]);
    expect(METEOR_LANES.every((lane) => lane.cycle === 420)).toBe(true);
  });
});

describe('the silhouette clip', () => {
  it('is the scene polyline closed over the top of the frame, in frame percentages, so the sky is inside and the hills are cut', () => {
    for (const scene of HERO_V2_SCENES) {
      const clip = v2ReliefClip(scene);
      expect(clip.startsWith('polygon(0% -100%,100% -100%,')).toBe(true);
      expect(clip.split('%,').length).toBe(HERO_V2_RELIEF[scene].polyline.length + 4);
      expect(clip.endsWith('0% ' + ((HERO_V2_RELIEF[scene].polyline[0]?.[1] ?? 0) / HERO_V2_ASSETS.height * 100).toFixed(2) + '%)')).toBe(true);
    }
    // The summit of the Corcovado (4085, 1138) is a vertex of the day silhouette.
    expect(v2ReliefClip('dia-parcial')).toContain(`${((4085 / W) * 100).toFixed(2)}% ${((1138 / HERO_V2_ASSETS.height) * 100).toFixed(2)}%`);
  });
});

describe('what the hero shows at an instant (the one function of the sun, the moon and the water)', () => {
  const now = new Date('2026-12-21T12:00:00Z');
  const base = { scene: 'dia-parcial', weather: 'despejado', t: 0.5 } as const;

  it('by day: the sun of the scene minute (explorer mode) or of the clock, and no moon (production gate: the night cast, t > 0.75)', () => {
    const noon = v2SkyState(now, { ...base, minutes: 13 * 60 + 53 });
    expect(noon.sun?.altitude).toBeGreaterThan(70);
    expect(noon.moon).toBeNull();
    expect(v2SkyState(now, base).sun?.x).toBeCloseTo(v2Sun(now, base)?.x ?? NaN, 9);
  });

  it('at night (t = 1) the sun is not drawn and a forced moon is lit by the weight of the night cast (myth)', () => {
    const night = { scene: 'noche-parcial', weather: 'despejado', minutes: 2 * 60 } as const;
    expect(v2SkyState(now, { ...night, t: 1 }).sun).toBeNull();
    const full = v2SkyState(now, { ...night, t: 0.9, phase: 0.5 }).moon;
    const direct = v2Moon(now, { scene: 'noche-parcial', weather: 'despejado', sunAltitude: -40, phase: 0.5 });
    expect(coastVars(0.9).myth).toBeGreaterThan(0);
    expect(full?.lit).toBeCloseTo((direct?.lit ?? 0) * coastVars(0.9).myth, 2);
    expect(v2SkyState(now, { ...night, t: 0.6, phase: 0.5 }).moon).toBeNull();
  });
});

describe('the stylesheet carries the lanes of the shooting stars (the markup is CSS only)', () => {
  const css = readFileSync(join(process.cwd(), 'src/app/globals.css'), 'utf8');
  it('.hero-v2-meteors lays each streak at the lane of METEOR_LANES, in frame percentages, with the production cycle', () => {
    METEOR_LANES.forEach((lane, i) => {
      const rule = new RegExp(`\\.hero-v2-meteors i:nth-child\\(${i + 1}\\) \\{([^}]*)\\}`).exec(css)?.[1] ?? '';
      const read = (name: string): number => Number(new RegExp(`--${name}: (-?[\\d.]+)`).exec(rule)?.[1] ?? NaN);
      expect(read('x')).toBeCloseTo((lane.x / W) * 100, 2);
      expect(read('y')).toBeCloseTo((lane.y / HERO_V2_ASSETS.height) * 100, 2);
      expect(read('a')).toBe(lane.angle);
      expect(read('l')).toBeCloseTo((lane.length / W) * 100, 2);
    });
    expect(css).toMatch(/\.hero-v2-meteors i \{[^}]*animation: meteor 420s linear 30s infinite/);
  });
});

describe('?minuto: the shift of the instant the V2 sky uses (development)', () => {
  const now = new Date('2026-12-21T12:00:00Z');
  const base = { scene: 'dia-parcial', weather: 'despejado', t: 0.5 } as const;
  const rise = 6 * 60 + 9;

  it('moves the scene minute by that many minutes, before or after, and 0 or none changes nothing', () => {
    const plain = v2SkyState(now, { ...base, minutes: rise }).sun;
    try {
      setSkyShift(30);
      expect(v2SkyState(now, { ...base, minutes: rise }).sun?.x).toBeCloseTo(v2Sun(ancudInstant(now, rise + 30), base)?.x ?? NaN, 9);
      setSkyShift(-45);
      expect(v2SkyState(now, { ...base, minutes: 20 * 60 }).sun?.y).toBeCloseTo(v2Sun(ancudInstant(now, 20 * 60 - 45), base)?.y ?? NaN, 9);
      setSkyShift(0);
      expect(v2SkyState(now, { ...base, minutes: rise }).sun?.x).toBeCloseTo(plain?.x ?? NaN, 9);
    } finally {
      setSkyShift(0);
    }
  });

  it('without a scene minute it shifts the real clock, and the moon goes with it', () => {
    const night = { scene: 'noche-parcial', weather: 'despejado', t: 0.9, phase: 0.5 } as const;
    try {
      setSkyShift(90);
      expect(v2SkyState(now, base).sun?.x).toBeCloseTo(v2Sun(new Date(now.getTime() + 90 * 6e4), base)?.x ?? NaN, 9);
      expect(v2SkyState(now, night).moon?.x).toBeCloseTo(v2Moon(new Date(now.getTime() + 90 * 6e4), { scene: 'noche-parcial', weather: 'despejado', sunAltitude: -40, phase: 0.5 })?.x ?? NaN, 9);
    } finally {
      setSkyShift(0);
    }
  });
});

describe('the raw night fields of v2SkyState (PR 05): the sun\'s altitude and the moon\'s fraction and altitude, never cut', () => {
  const at = new Date('2026-12-22T04:00:00Z');
  const base = { scene: 'noche-parcial', weather: 'despejado', t: 1 } as const;

  it('are the real ones of the instant, not the drawn ones', () => {
    const { night } = v2SkyState(at, base);
    expect(night.sunAltitude).toBeCloseTo(sunPosition(at, ANCUD.latitude, ANCUD.longitude).altitude, 9);
    expect(night.moonAltitude).toBeCloseTo(moonPosition(at, ANCUD.latitude, ANCUD.longitude).altitude, 9);
    expect(night.moonFraction).toBeCloseTo(moonSky(at).fraction, 9);
    expect(night.sunAltitude).toBeLessThan(-18);
  });

  it('keep the altitude below the horizon and below the drawn floor of -18 degrees', () => {
    let below: Date | undefined;
    for (let hour = 0; hour < 24 && !below; hour++) {
      const date = new Date(at.getTime() + hour * 60 * MINUTE);
      if (moonPosition(date, ANCUD.latitude, ANCUD.longitude).altitude < -30) below = date;
    }
    if (!below) throw new Error('the moon never goes under -30 degrees in 24 h');
    const { night, moon } = v2SkyState(below, base);
    expect(moon).toBeNull();
    expect(night.moonAltitude).toBeLessThan(-30);
    expect(night.moonAltitude).toBeCloseTo(moonPosition(below, ANCUD.latitude, ANCUD.longitude).altitude, 9);
  });

  it('with a forced phase the fraction is its own and the moon sits at the apex of its arc (60 degrees), or at the development altitude', () => {
    expect(v2SkyState(at, { ...base, phase: 0.5 }).night).toMatchObject({ moonFraction: 1, moonAltitude: 60 });
    expect(v2SkyState(at, { ...base, phase: 0.25 }).night.moonFraction).toBeCloseTo(phaseFraction(0.25), 12);
    expect(v2SkyState(at, { ...base, phase: 0.25, moonAltitude: 32 }).night).toMatchObject({ moonAltitude: 32 });
    expect(v2SkyState(at, { ...base, phase: 0.25, moonAltitude: -12 }).night.moonAltitude).toBe(-12);
  });

  it('follow the scene minute for the sun, and leave sun and moon as they were', () => {
    const twilight = v2SkyState(at, { scene: 'noche-parcial', weather: 'despejado', t: 0.9, minutes: 20 * 60 + 30 });
    expect(twilight.night.sunAltitude).toBeCloseTo(sunPosition(ancudInstant(at, 20 * 60 + 30), ANCUD.latitude, ANCUD.longitude).altitude, 9);
    expect(twilight.sun).toEqual(v2SkyState(at, { scene: 'noche-parcial', weather: 'despejado', t: 0.9, minutes: 20 * 60 + 30 }).sun);
  });
});
