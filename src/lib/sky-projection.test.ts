import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { moonPosition, sunPosition } from './astro';
import { ANCUD } from './ancud-time';
import { RELIEF } from './sky-relief';
import { horizonY, litSideDeg, projectSky, reliefClipPath, reliefY, skyPoint } from './sky-projection';
import usnoFixture from './__fixtures__/usno-ancud.json';

// Official reference: U.S. Naval Observatory API (provenance in the fixture's `source`). All times UTC.
const Hhmm = z.string().regex(/^\d{2}:\d{2}$/).nullable();
const Usno = z.object({
  days: z.array(
    z.object({
      date: z.string(),
      sun: z.object({ rise: Hhmm, transit: Hhmm, set: Hhmm }),
      moon: z.object({ rise: Hhmm, set: Hhmm }),
    }),
  ),
});
const usno = Usno.parse(usnoFixture);

const MINUTE = 6e4;
const HOUR = 36e5;
const DAY = 864e5;
const ASPECT = 1921 / 819;
const RISE_X = 0.865;
const SET_X = 0.205;
const NOON_X = 0.535;

const atUtc = (date: string, hhmm: string | null): Date => {
  if (!hhmm) throw new Error(`missing time on ${date}`);
  return new Date(`${date}T${hhmm}:00Z`);
};
const shift = (date: Date, minutes: number): Date => new Date(date.getTime() + minutes * MINUTE);

type Event = { body: 'sun' | 'moon'; kind: 'rise' | 'set'; at: Date };
const events: Event[] = usno.days.flatMap(({ date, sun, moon }) => [
  { body: 'sun' as const, kind: 'rise' as const, at: atUtc(date, sun.rise) },
  { body: 'sun' as const, kind: 'set' as const, at: atUtc(date, sun.set) },
  ...(moon.rise ? [{ body: 'moon' as const, kind: 'rise' as const, at: atUtc(date, moon.rise) }] : []),
  ...(moon.set ? [{ body: 'moon' as const, kind: 'set' as const, at: atUtc(date, moon.set) }] : []),
]);
const eventsOf = (body: 'sun' | 'moon'): Event[] => events.filter((e) => e.body === body);
const targetX = (kind: 'rise' | 'set'): number => (kind === 'rise' ? RISE_X : SET_X);

describe('sky projection (G-1)', () => {
  it('1 · sun rises at x 0.865 and sets at x 0.205 within ±1 min of the USNO minute, and `above` flips within ±2 min', () => {
    expect(eventsOf('sun')).toHaveLength(8);
    for (const { kind, at } of eventsOf('sun')) {
      for (const offset of [-1, 0, 1]) {
        expect(Math.abs(skyPoint('sun', shift(at, offset)).x - targetX(kind))).toBeLessThanOrEqual(0.005);
      }
      const before = skyPoint('sun', shift(at, -2)).above;
      const after = skyPoint('sun', shift(at, 2)).above;
      expect([before, after]).toEqual(kind === 'rise' ? [false, true] : [true, false]);
    }
  });

  it('2 · noon is at x 0.535; y is 0.166 in December, 0.30 in June and between them at the equinoxes', () => {
    const noonY: Record<string, number> = {};
    for (const { date, sun } of usno.days) {
      const p = skyPoint('sun', atUtc(date, sun.transit));
      expect(Math.abs(p.x - NOON_X)).toBeLessThanOrEqual(0.005);
      noonY[date] = p.y;
    }
    expect(Math.abs((noonY['2026-12-21'] ?? NaN) - 0.166)).toBeLessThanOrEqual(0.003);
    expect(Math.abs((noonY['2026-06-21'] ?? NaN) - 0.3)).toBeLessThanOrEqual(0.003);
    for (const date of ['2026-03-20', '2026-09-23']) {
      expect(noonY[date]).toBeGreaterThan(0.166);
      expect(noonY[date]).toBeLessThan(0.3);
      expect(Math.abs((noonY[date] ?? NaN) - 0.21)).toBeLessThanOrEqual(0.02);
    }
  });

  it('3 · the moon uses the same map: rise at 0.865, set at 0.205 (±1 min), `above` flips within ±3 min, and every hour above the horizon of a lunar month lies in x 0.205–0.865', () => {
    expect(eventsOf('moon')).toHaveLength(8);
    for (const { kind, at } of eventsOf('moon')) {
      for (const offset of [-1, 0, 1]) {
        expect(Math.abs(skyPoint('moon', shift(at, offset)).x - targetX(kind))).toBeLessThanOrEqual(0.005);
      }
      const before = skyPoint('moon', shift(at, -3)).above;
      const after = skyPoint('moon', shift(at, 3)).above;
      expect([before, after]).toEqual(kind === 'rise' ? [false, true] : [true, false]);
    }
    const start = new Date('2026-12-21T00:00:00Z').getTime();
    let above = 0;
    for (let h = 0; h < 30 * 24; h += 1) {
      const p = skyPoint('moon', new Date(start + h * HOUR));
      if (!p.above) continue;
      above += 1;
      expect(p.x).toBeGreaterThanOrEqual(SET_X - 0.005);
      expect(p.x).toBeLessThanOrEqual(RISE_X + 0.005);
    }
    expect(above).toBeGreaterThan(200);
  });

  /** Samples of one local day (05:00–29:00 UTC holds one whole sun day all year) where the sun is above the horizon, every 3 min. */
  const sunDay = (dayStart: number): ReturnType<typeof skyPoint>[] => {
    const points: ReturnType<typeof skyPoint>[] = [];
    for (let m = 5 * 60; m <= 29 * 60; m += 3) {
      const p = skyPoint('sun', new Date(dayStart + m * MINUTE));
      if (p.above) points.push(p);
    }
    return points;
  };
  const yearStarts = Array.from({ length: 92 }, (_, i) => Date.UTC(2026, 0, 1) + i * 4 * DAY);

  it('4 · over a year x always decreases through the day and y has a single minimum', () => {
    for (const dayStart of yearStarts) {
      const points = sunDay(dayStart);
      expect(points.length).toBeGreaterThan(100);
      let turns = 0;
      let last = 0;
      for (let i = 1; i < points.length; i += 1) {
        const [a, b] = [points[i - 1], points[i]];
        if (!a || !b) throw new Error('missing sample');
        expect(b.x).toBeLessThan(a.x);
        const sign = Math.sign(b.y - a.y);
        if (sign !== 0 && last !== 0 && sign !== last) turns += 1;
        if (sign !== 0) last = sign;
      }
      expect(turns).toBe(1);
      const first = points[1]?.y ?? NaN;
      const start = points[0]?.y ?? NaN;
      expect(first).toBeLessThan(start); // rises first
    }
  });

  it('5 · above the relief, |dy/dx| (dy over 1921/819) stays ≤ 1.35 all year', () => {
    let max = 0;
    for (const dayStart of yearStarts) {
      const points = sunDay(dayStart);
      for (let i = 1; i < points.length; i += 1) {
        const [a, b] = [points[i - 1], points[i]];
        if (!a || !b || a.hidden || b.hidden) continue;
        max = Math.max(max, Math.abs((b.y - a.y) / ASPECT / (b.x - a.x)));
      }
    }
    expect(max).toBeGreaterThan(0.5);
    expect(max).toBeLessThanOrEqual(1.35);
  });

  describe('6 · lit side', () => {
    const moon = { x: 0.5, y: 0.3 };
    it('points at the drawn sun: left 90, up 0, right 270, down 180', () => {
      const at = (dx: number, dy: number): number => litSideDeg(moon, { x: moon.x + dx, y: moon.y + dy });
      expect(Math.abs(at(-0.1, 0) - 90)).toBeLessThanOrEqual(1);
      expect(Math.min(at(0, -0.1), 360 - at(0, -0.1))).toBeLessThanOrEqual(1);
      expect(Math.abs(at(0.1, 0) - 270)).toBeLessThanOrEqual(1);
      expect(Math.abs(at(0, 0.1) - 180)).toBeLessThanOrEqual(1);
    });

    it('for three real instants, moving from the moon along the angle reaches the drawn sun (< 1°)', () => {
      for (const iso of ['2026-12-21T18:00:00Z', '2026-06-21T23:00:00Z', '2026-09-23T04:00:00Z']) {
        const date = new Date(iso);
        const m = skyPoint('moon', date);
        const s = skyPoint('sun', date);
        const angle = litSideDeg(m, s);
        const dir = { x: -Math.sin((angle * Math.PI) / 180), y: -Math.cos((angle * Math.PI) / 180) };
        const to = { x: (s.x - m.x) * ASPECT, y: s.y - m.y };
        const between = Math.acos((dir.x * to.x + dir.y * to.y) / Math.hypot(to.x, to.y));
        expect((between * 180) / Math.PI).toBeLessThan(1);
      }
    });

    it('with the sun below the horizon (night moon) it is finite and in [0, 360)', () => {
      const date = new Date('2026-12-21T05:00:00Z'); // 02:00 local, sun far below
      const s = skyPoint('sun', date);
      expect(s.above).toBe(false);
      const angle = litSideDeg(skyPoint('moon', date), s);
      expect(Number.isFinite(angle)).toBe(true);
      expect(angle).toBeGreaterThanOrEqual(0);
      expect(angle).toBeLessThan(360);
    });
  });

  it('7 · below the horizon: `above` false, x in [0.12, 0.95], everything finite and altitude floored at −18°', () => {
    let belowCount = 0;
    let floored = 0;
    for (const dayStart of yearStarts) {
      for (let h = 0; h < 24; h += 1) {
        const date = new Date(dayStart + h * HOUR);
        for (const body of ['sun', 'moon'] as const) {
          const p = skyPoint(body, date);
          expect([p.x, p.y, p.altitude].every(Number.isFinite)).toBe(true);
          expect(p.altitude).toBeGreaterThanOrEqual(-18);
          const raw = body === 'sun' ? sunPosition(date, ANCUD.latitude, ANCUD.longitude) : moonPosition(date, ANCUD.latitude, ANCUD.longitude);
          expect(p.above).toBe(raw.altitude >= -0.833);
          if (raw.altitude < -18) {
            floored += 1;
            expect(p.altitude).toBe(-18);
          }
          if (!p.above) {
            belowCount += 1;
            expect(p.x).toBeGreaterThanOrEqual(0.12);
            expect(p.x).toBeLessThanOrEqual(0.95);
          }
        }
      }
    }
    expect(belowCount).toBeGreaterThan(1000);
    expect(floored).toBeGreaterThan(0);
  });

  it('8 · relief: measured values, table range, hidden at the horizon and visible at noon', () => {
    expect(Math.abs(reliefY(0.865) - 0.469)).toBeLessThanOrEqual(0.01);
    expect(Math.abs(reliefY(0.205) - 0.513)).toBeLessThanOrEqual(0.01);
    expect(Math.abs(reliefY(0.535) - 0.462)).toBeLessThanOrEqual(0.01);
    expect(RELIEF).toHaveLength(480);
    for (const v of RELIEF) {
      expect(v).toBeGreaterThanOrEqual(0.39);
      expect(v).toBeLessThanOrEqual(0.58);
    }
    for (const { body, at } of events.filter((e) => e.body === 'sun')) {
      expect(skyPoint(body, at).hidden).toBe(true);
    }
    for (const { date, sun } of usno.days) {
      expect(skyPoint('sun', atUtc(date, sun.transit)).hidden).toBe(false);
    }
    for (const x of [0.2, 0.5, 0.865]) {
      expect(horizonY(x)).toBeGreaterThan(reliefY(x));
    }
  });

  it('map: projectSky places the horizon crossings and noon on the fixed columns and horizonY runs 0.52 → 0.54', () => {
    const noon = projectSky(70, 0);
    expect(Math.abs(noon.x - NOON_X)).toBeLessThanOrEqual(0.005);
    expect(horizonY(0.95)).toBeCloseTo(0.52, 6);
    expect(horizonY(0.1)).toBeCloseTo(0.54, 6);
  });

  describe('relief clip path (G-2 D4: the sun is cut by the skyline)', () => {
    const polygon = reliefClipPath();
    const points = [...polygon.matchAll(/(-?[\d.]+)% (-?[\d.]+)%/g)].map((m) => ({ x: Number(m[1]) / 100, y: Number(m[2]) / 100 }));

    it('is a polygon: the top corners, then the skyline from the right edge to the left, in picture percentages', () => {
      expect(polygon).toMatch(/^polygon\(0% 0%,100% 0%,/);
      expect(points).toHaveLength(2 + 481);
      expect(points[2]?.x).toBe(1);
      expect(points[points.length - 1]?.x).toBe(0);
    });

    it('follows reliefY at its 481 columns (right to left), to the two decimals of a percent it is written with', () => {
      points.slice(2).forEach((point, i) => {
        expect(Math.abs(point.x - (1 - i / 480))).toBeLessThanOrEqual(5.1e-5);
        expect(Math.abs(point.y - reliefY(1 - i / 480))).toBeLessThanOrEqual(5.1e-5);
      });
    });

    it('is the polygon the stylesheet carries for .sun (globals.css): regenerate it when sky-relief.ts changes', () => {
      const css = readFileSync(join(__dirname, '..', 'app', 'globals.css'), 'utf8');
      expect(css.includes(`clip-path: ${polygon};`)).toBe(true);
    });
  });

  describe('9 · purity', () => {
    const source = readFileSync(join(__dirname, 'sky-projection.ts'), 'utf8');
    it('uses no DOM, network or clock and only the allowed local imports', () => {
      expect(source).not.toMatch(/\b(document|window|navigator|fetch|XMLHttpRequest|localStorage)\b/);
      expect(source).not.toMatch(/Date\.now|new Date\(\s*\)/);
      const imports = [...source.matchAll(/from '([^']+)'/g)].map((m) => m[1]);
      expect(imports.sort()).toEqual(['./ancud-time', './astro', './sky-relief']);
    });

    it('is shared only by the Hero sun and the kitchen environment and their tests', () => {
      const consumers: string[] = [];
      const walk = (dir: string): void => {
        for (const name of readdirSync(dir)) {
          const full = join(dir, name);
          if (statSync(full).isDirectory()) walk(full);
          else if (/\.tsx?$/.test(name) && full !== join(__dirname, 'sky-projection.test.ts') && /sky-projection/.test(readFileSync(full, 'utf8'))) consumers.push(full);
        }
      };
      walk(join(__dirname, '..'));
      expect(consumers.sort()).toEqual([
        join(__dirname, 'kitchen-environment.test.ts'),
        join(__dirname, 'kitchen-environment.ts'),
        join(__dirname, 'sun-sky.test.ts'),
        join(__dirname, 'sun-sky.ts'),
      ]);
    });
  });
});
