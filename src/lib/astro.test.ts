import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { moonIllumination, moonPosition, moonTimes, sunPosition, sunTimes } from './astro';
import usnoFixture from './__fixtures__/usno-ancud.json';

// Official reference: U.S. Naval Observatory API (provenance in the fixture's `source`). All times UTC.
const Hhmm = z.string().regex(/^\d{2}:\d{2}$/).nullable();
const Usno = z.object({
  phases: z.array(z.object({ utc: z.string(), phase: z.enum(['New Moon', 'First Quarter', 'Full Moon', 'Last Quarter']) })),
  days: z.array(
    z.object({
      date: z.string(),
      sun: z.object({ civilDawn: Hhmm, rise: Hhmm, transit: Hhmm, set: Hhmm, civilDusk: Hhmm }),
      moon: z.object({ rise: Hhmm, transit: Hhmm, set: Hhmm }),
    }),
  ),
});
const usno = Usno.parse(usnoFixture);

/** The USNO location (-41.87, -73.83), not the rounded ANCUD constant, so we compare like with like. */
const LAT = -41.87;
const LON = -73.83;
const HOUR = 36e5;
const MINUTE = 6e4;

const dayStart = (date: string): Date => new Date(`${date}T00:00:00Z`);
const atUtc = (date: string, hhmm: string): Date => new Date(`${date}T${hhmm}:00Z`);
const minutesBetween = (a: Date, b: Date): number => Math.abs(a.getTime() - b.getTime()) / MINUTE;

/** Compares one computed event with the USNO time: both null, or both present within `limit` minutes. */
function eventError(computed: Date | null, date: string, expected: string | null): number {
  if (expected === null) {
    expect(computed).toBeNull();
    return 0;
  }
  expect(computed).not.toBeNull();
  return computed ? minutesBetween(computed, atUtc(date, expected)) : Infinity;
}

describe('moon phases against the 99 USNO primary phases (2026-2027)', () => {
  const target = { 'New Moon': 0, 'First Quarter': 0.25, 'Full Moon': 0.5, 'Last Quarter': 0.75 } as const;
  /** Signed phase offset in (-0.5, 0.5]. */
  const offset = (date: Date, phase: number): number => {
    const d = (((moonIllumination(date).phase - phase) % 1) + 1) % 1;
    return d > 0.5 ? d - 1 : d;
  };

  it('reaches each quarter within 2 h of the USNO instant', () => {
    expect(usno.phases).toHaveLength(99);
    let max = 0;
    for (const { utc, phase } of usno.phases) {
      const official = new Date(utc);
      let lo = official.getTime() - 12 * HOUR;
      let hi = official.getTime() + 12 * HOUR;
      expect(offset(new Date(lo), target[phase])).toBeLessThan(0);
      expect(offset(new Date(hi), target[phase])).toBeGreaterThan(0);
      while (hi - lo > 1000) {
        const mid = (lo + hi) / 2;
        if (offset(new Date(mid), target[phase]) < 0) lo = mid;
        else hi = mid;
      }
      const error = Math.abs(lo - official.getTime()) / MINUTE;
      max = Math.max(max, error);
      expect(error, `${phase} ${utc}`).toBeLessThanOrEqual(120);
    }
    console.info(`phases: max error ${max.toFixed(1)} min`);
  });
});

describe('sun against USNO for Ancud', () => {
  it('rises and sets within 2 min, civil dawn and dusk within 2 min, transit within 1 min', () => {
    const max = { riseSet: 0, civil: 0, transit: 0 };
    for (const { date, sun } of usno.days) {
      const times = sunTimes(dayStart(date), LAT, LON);
      for (const key of ['rise', 'set'] as const) {
        const error = eventError(times[key], date, sun[key]);
        max.riseSet = Math.max(max.riseSet, error);
        expect(error, `${date} ${key}`).toBeLessThanOrEqual(2);
      }
      for (const key of ['civilDawn', 'civilDusk'] as const) {
        const error = eventError(times[key], date, sun[key]);
        max.civil = Math.max(max.civil, error);
        expect(error, `${date} ${key}`).toBeLessThanOrEqual(2);
      }
      const error = eventError(times.transit, date, sun.transit);
      max.transit = Math.max(max.transit, error);
      expect(error, `${date} transit`).toBeLessThanOrEqual(1);
    }
    console.info(`sun: max error rise/set ${max.riseSet.toFixed(2)} min, civil ${max.civil.toFixed(2)} min, transit ${max.transit.toFixed(2)} min`);
  });

  it('culminates at about 71.6° at the December solstice and 24.7° at the June solstice', () => {
    const december = sunPosition(atUtc('2026-12-21', '16:53'), LAT, LON).altitude;
    const june = sunPosition(atUtc('2026-06-21', '16:57'), LAT, LON).altitude;
    expect(Math.abs(december - (90 + LAT + 23.44))).toBeLessThanOrEqual(0.5);
    expect(Math.abs(june - (90 + LAT - 23.44))).toBeLessThanOrEqual(0.5);
    console.info(`noon altitude: December ${december.toFixed(2)}°, June ${june.toFixed(2)}°`);
  });
});

describe('moon against USNO for Ancud', () => {
  it('rises and sets within 5 min', () => {
    let max = 0;
    for (const { date, moon } of usno.days) {
      const times = moonTimes(dayStart(date), LAT, LON);
      for (const key of ['rise', 'set'] as const) {
        const error = eventError(times[key], date, moon[key]);
        max = Math.max(max, error);
        expect(error, `${date} ${key}`).toBeLessThanOrEqual(5);
      }
    }
    console.info(`moon: max error rise/set ${max.toFixed(2)} min`);
  });
});

describe('bright limb of a waxing moon', () => {
  /** First hour, from three days after `newMoon`, with the sky dark (sun below -6°) and the moon above 5°. */
  function eveningMoon(newMoon: Date, lat: number): Date {
    for (let t = newMoon.getTime() + 72 * HOUR; t < newMoon.getTime() + 120 * HOUR; t += 10 * MINUTE) {
      const date = new Date(t);
      if (sunPosition(date, lat, LON).altitude < -6 && moonPosition(date, lat, LON).altitude > 5) return date;
    }
    throw new Error(`no evening moon after ${newMoon.toISOString()}`);
  }
  /**
   * brightLimbAngle is the position angle from celestial north through east; the parallactic angle is the
   * angle of the zenith measured the same way. Their difference is the angle from "up" counterclockwise as
   * the observer sees the sky (east is left of north), so the bright limb is on the left when its sine > 0.
   */
  const limbSide = (date: Date, lat: number): number =>
    Math.sin(((moonIllumination(date).brightLimbAngle - moonPosition(date, lat, LON).parallacticAngle) * Math.PI) / 180);

  const newMoons = usno.phases.filter((p) => p.phase === 'New Moon').map((p) => new Date(p.utc));

  it('is waxing and lit on the left as seen from Ancud, three to five days after every USNO new moon', () => {
    expect(newMoons.length).toBeGreaterThan(20);
    for (const newMoon of newMoons) {
      const date = eveningMoon(newMoon, LAT);
      expect(moonIllumination(date).waxing).toBe(true);
      expect(limbSide(date, LAT), date.toISOString()).toBeGreaterThan(0);
    }
  });

  it('is lit on the right from the same longitude in the northern hemisphere (control)', () => {
    for (const newMoon of newMoons) {
      expect(limbSide(eveningMoon(newMoon, -LAT), -LAT)).toBeLessThan(0);
    }
  });
});
