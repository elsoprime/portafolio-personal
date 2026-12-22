import { afterEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { moonPosition, moonTimes, sunPosition } from './astro';
import { ANCUD } from './ancud-time';
import { moonAtApex, moonSky, moonVisibility } from './moon-sky';
import { WEATHER_STATES } from './weather-states';
import usnoFixture from './__fixtures__/usno-ancud.json';

// Official reference: U.S. Naval Observatory API (provenance in the fixture's `source`). All times UTC.
const Hhmm = z.string().regex(/^\d{2}:\d{2}$/).nullable();
const Usno = z.object({
  phases: z.array(z.object({ utc: z.string(), phase: z.enum(['New Moon', 'First Quarter', 'Full Moon', 'Last Quarter']) })),
  days: z.array(z.object({ date: z.string(), moon: z.object({ rise: Hhmm, set: Hhmm }) })),
});
const usno = Usno.parse(usnoFixture);

const HOUR = 36e5;
const MINUTE = 6e4;
const atUtc = (date: string, hhmm: string): Date => new Date(`${date}T${hhmm}:00Z`);
const shift = (date: Date, ms: number): Date => new Date(date.getTime() + ms);
const midpoint = (a: Date, b: Date): Date => new Date((a.getTime() + b.getTime()) / 2);

/** Picture fractions from the stage spec (b-luna-real.md, technical decisions). */
const HORIZON_Y = 0.42;
const APEX_Y = 0.14;
const MID_X = 0.65;

type Event = { kind: 'rise' | 'set'; at: Date };
const events: Event[] = usno.days.flatMap(({ date, moon }) => [
  ...(moon.rise ? [{ kind: 'rise' as const, at: atUtc(date, moon.rise) }] : []),
  ...(moon.set ? [{ kind: 'set' as const, at: atUtc(date, moon.set) }] : []),
]);

/** The other end of each USNO event's interval: the computed set after a rise or the computed rise before a set. */
function otherEnd({ kind, at }: Event): Date {
  const end = kind === 'rise' ? moonTimes(at, ANCUD.latitude, ANCUD.longitude).set : moonTimes(shift(at, -24 * HOUR), ANCUD.latitude, ANCUD.longitude).rise;
  if (!end) throw new Error(`no ${kind === 'rise' ? 'set' : 'rise'} around ${at.toISOString()}`);
  return end;
}

describe('moonSky shape (acceptance 1)', () => {
  it('returns every field, with the painted moon diameter', () => {
    const sky = moonSky(atUtc('2026-12-22', '03:00'));
    expect(Object.keys(sky).sort()).toEqual(['above', 'diameter', 'fraction', 'limbRotationDeg', 'progress', 'waxing', 'x', 'y']);
    expect(sky.diameter).toBe(0.026);
    expect(sky.limbRotationDeg).toBeGreaterThanOrEqual(0);
    expect(sky.limbRotationDeg).toBeLessThan(360);
  });
});

describe('moonSky along the arc against USNO rise and set (acceptance 1 and 2)', () => {
  it('is on the horizon at x 0.50/0.80 two minutes inside each USNO rise and set', () => {
    expect(events).toHaveLength(8);
    const max = { progress: 0, y: 0, x: 0 };
    for (const event of events) {
      const inside = shift(event.at, (event.kind === 'rise' ? 2 : -2) * MINUTE);
      const sky = moonSky(inside);
      const label = `${event.kind} ${event.at.toISOString()}`;
      expect(sky.above, label).toBe(true);
      const progressError = event.kind === 'rise' ? sky.progress : 1 - sky.progress;
      const xError = Math.abs(sky.x - (event.kind === 'rise' ? 0.5 : 0.8));
      max.progress = Math.max(max.progress, progressError);
      max.y = Math.max(max.y, Math.abs(sky.y - HORIZON_Y));
      max.x = Math.max(max.x, xError);
      expect(progressError, label).toBeLessThanOrEqual(0.02);
      expect(Math.abs(sky.y - HORIZON_Y), label).toBeLessThanOrEqual(0.02);
      expect(xError, label).toBeLessThanOrEqual(0.01);
    }
    console.info(`horizon: max |progress| ${max.progress.toFixed(4)}, max |y-0.42| ${max.y.toFixed(4)}, max |x-end| ${max.x.toFixed(4)}`);
  });

  it('is below the horizon two minutes outside each USNO rise and set', () => {
    for (const event of events) {
      const outside = shift(event.at, (event.kind === 'rise' ? -2 : 2) * MINUTE);
      expect(moonSky(outside).above, `${event.kind} ${event.at.toISOString()}`).toBe(false);
    }
  });

  it('is below the horizon hours before the rise and after the set', () => {
    for (const event of events) {
      const outside = shift(event.at, (event.kind === 'rise' ? -1 : 1) * HOUR);
      expect(moonSky(outside).above, `${event.kind} ${event.at.toISOString()}`).toBe(false);
    }
  });

  it('is at the apex (x 0.65, y 0.14) halfway through each interval', () => {
    const max = { progress: 0, x: 0, y: 0 };
    for (const event of events) {
      const sky = moonSky(midpoint(event.at, otherEnd(event)));
      const label = `${event.kind} ${event.at.toISOString()}`;
      expect(sky.above, label).toBe(true);
      max.progress = Math.max(max.progress, Math.abs(sky.progress - 0.5));
      max.x = Math.max(max.x, Math.abs(sky.x - MID_X));
      max.y = Math.max(max.y, Math.abs(sky.y - APEX_Y));
      expect(Math.abs(sky.progress - 0.5), label).toBeLessThanOrEqual(0.01);
      expect(Math.abs(sky.x - MID_X), label).toBeLessThanOrEqual(0.005);
      expect(Math.abs(sky.y - APEX_Y), label).toBeLessThanOrEqual(0.005);
    }
    console.info(`apex: max |progress-0.5| ${max.progress.toFixed(4)}, max |x-0.65| ${max.x.toFixed(4)}, max |y-0.14| ${max.y.toFixed(4)}`);
  });
});

describe('lit limb on screen (acceptance 3)', () => {
  const newMoons = usno.phases.filter((p) => p.phase === 'New Moon').map((p) => new Date(p.utc));
  /** First instant, from three days after `newMoon`, with the sky dark (sun below -6°) and the moon above 5°. */
  function eveningMoon(newMoon: Date, latitude: number): Date {
    for (let t = newMoon.getTime() + 72 * HOUR; t < newMoon.getTime() + 120 * HOUR; t += 10 * MINUTE) {
      const date = new Date(t);
      if (sunPosition(date, latitude, ANCUD.longitude).altitude < -6 && moonPosition(date, latitude, ANCUD.longitude).altitude > 5) return date;
    }
    throw new Error(`no evening moon after ${newMoon.toISOString()}`);
  }
  /** Stage-A rule: limbRotationDeg counts counterclockwise from screen up, so sin > 0 is the left half. */
  const side = (deg: number): number => Math.sin((deg * Math.PI) / 180);

  it('leaves a waxing moon lit on the left from Ancud after every USNO new moon', () => {
    expect(newMoons.length).toBeGreaterThan(20);
    let min = Infinity;
    for (const newMoon of newMoons) {
      const date = eveningMoon(newMoon, ANCUD.latitude);
      const sky = moonSky(date);
      expect(sky.above, date.toISOString()).toBe(true);
      expect(sky.waxing, date.toISOString()).toBe(true);
      min = Math.min(min, side(sky.limbRotationDeg));
      expect(side(sky.limbRotationDeg), date.toISOString()).toBeGreaterThan(0);
    }
    console.info(`limb Ancud: min sin(limbRotation) ${min.toFixed(3)}`);
  });

  it('flips to the right at the same longitude in the northern hemisphere (control)', () => {
    let max = -Infinity;
    for (const newMoon of newMoons) {
      const north = { latitude: -ANCUD.latitude, longitude: ANCUD.longitude };
      const sky = moonSky(eveningMoon(newMoon, north.latitude), north);
      max = Math.max(max, side(sky.limbRotationDeg));
      expect(side(sky.limbRotationDeg)).toBeLessThan(0);
    }
    console.info(`limb north control: max sin(limbRotation) ${max.toFixed(3)}`);
  });

  it('reports a nearly full disc at USNO full moons and a nearly dark one at new moons', () => {
    for (const { utc, phase } of usno.phases) {
      const { fraction } = moonSky(new Date(utc));
      if (phase === 'Full Moon') expect(fraction, utc).toBeGreaterThan(0.99);
      if (phase === 'New Moon') expect(fraction, utc).toBeLessThan(0.01);
    }
  });
});

describe('moonAtApex (development ?luna, B2)', () => {
  it('puts the moon at the apex of the arc, above the horizon, with the disc of moonSky', () => {
    const sky = moonAtApex(0.25);
    expect(Object.keys(sky).sort()).toEqual(Object.keys(moonSky(atUtc('2026-12-22', '03:00'))).sort());
    expect(sky).toMatchObject({ above: true, progress: 0.5, x: MID_X, y: APEX_Y, diameter: 0.026 });
  });

  it('lights the fraction of the phase: new 0, quarters a half, full 1', () => {
    expect(moonAtApex(0).fraction).toBeCloseTo(0, 6);
    expect(moonAtApex(0.25).fraction).toBeCloseTo(0.5, 6);
    expect(moonAtApex(0.5).fraction).toBeCloseTo(1, 6);
    expect(moonAtApex(0.75).fraction).toBeCloseTo(0.5, 6);
  });

  it('is waxing before full and lit on the left (as seen from Ancud), waning after and lit on the right', () => {
    expect(moonAtApex(0.25)).toMatchObject({ waxing: true, limbRotationDeg: 90 });
    expect(moonAtApex(0.75)).toMatchObject({ waxing: false, limbRotationDeg: 270 });
  });
});

describe('moonVisibility (acceptance 4)', () => {
  it('follows the cloud table of the stage spec', () => {
    const table = Object.fromEntries(WEATHER_STATES.map((state) => [state, moonVisibility(state)]));
    expect(table).toEqual({ despejado: 1, viento: 1, nublado: 0.4, llovizna: 0.25, lluvia: 0, niebla: 0 });
  });
});

describe('purity (acceptance 5)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('never reads the clock and returns the same result for the same instant', () => {
    vi.spyOn(Date, 'now').mockImplementation(() => {
      throw new Error('Date.now() called');
    });
    const instant = atUtc('2026-12-22', '03:00');
    expect(moonSky(instant)).toEqual(moonSky(new Date(instant.getTime())));
  });
});
