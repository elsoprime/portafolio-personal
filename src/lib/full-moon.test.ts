import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { FULL_MOON_FRACTION, isFullMoon, parseMoonOverride, parseMoonPhase } from './full-moon';
import usnoFixture from './__fixtures__/usno-ancud.json';

// Official reference: the USNO primary phases of 2026-2027 (provenance in the fixture's `source`). All times UTC.
const Usno = z.object({ phases: z.array(z.object({ utc: z.string(), phase: z.enum(['New Moon', 'First Quarter', 'Full Moon', 'Last Quarter']) })) });
const phases = Usno.parse(usnoFixture).phases.map((p) => ({ phase: p.phase, date: new Date(p.utc.replace('Z', ':00Z')) }));
const fullMoons = phases.filter((p) => p.phase === 'Full Moon').map((p) => p.date);
const DAY = 864e5;

/** The spans of 2026-2027 where `isFullMoon` holds, sampled every 10 minutes. */
function fullMoonWindows(): { start: number; end: number }[] {
  const windows: { start: number; end: number }[] = [];
  let start: number | null = null;
  for (let t = Date.UTC(2025, 11, 20); t <= Date.UTC(2028, 0, 10); t += 6e5) {
    const full = isFullMoon(new Date(t));
    if (full && start === null) start = t;
    if (!full && start !== null) {
      windows.push({ start, end: t });
      start = null;
    }
  }
  return windows;
}

describe('isFullMoon (illuminated fraction ≥ 0.97)', () => {
  it('uses the 0.97 threshold of the evaluation', () => {
    expect(FULL_MOON_FRACTION).toBe(0.97);
  });

  it('holds at every USNO full moon of 2026-2027', () => {
    expect(fullMoons).toHaveLength(25);
    for (const date of fullMoons) expect(isFullMoon(date), date.toISOString()).toBe(true);
  });

  it('does not hold at any USNO new moon or quarter', () => {
    for (const { phase, date } of phases.filter((p) => p.phase !== 'Full Moon')) expect(isFullMoon(date), `${phase} ${date.toISOString()}`).toBe(false);
  });

  it('is one window of about three nights per lunation, each around one USNO full moon', () => {
    const windows = fullMoonWindows();
    expect(windows).toHaveLength(fullMoons.length);
    for (const [index, window] of windows.entries()) {
      const full = fullMoons[index];
      expect(full, `window ${index}`).toBeDefined();
      if (!full) continue;
      expect(full.getTime()).toBeGreaterThan(window.start);
      expect(full.getTime()).toBeLessThan(window.end);
      const days = (window.end - window.start) / DAY;
      expect(days, full.toISOString()).toBeGreaterThan(2.5);
      expect(days, full.toISOString()).toBeLessThan(4);
    }
  });
});

describe('parseMoonOverride (development-only ?luna)', () => {
  it('forces a full moon with ?luna=llena, in any case and accents', () => {
    expect(parseMoonOverride('?luna=llena', true)).toEqual({ full: true });
    expect(parseMoonOverride('?hora=noche&luna=LLENA', true)).toEqual({ full: true });
  });

  it('forces a phase (0 new, 0.5 full): full only near 0.5', () => {
    expect(parseMoonOverride('?luna=0.5', true)).toEqual({ full: true });
    expect(parseMoonOverride('?luna=0.47', true)).toEqual({ full: true });
    expect(parseMoonOverride('?luna=0.3', true)).toEqual({ full: false });
    expect(parseMoonOverride('?luna=0', true)).toEqual({ full: false });
    expect(parseMoonOverride('?luna=1', true)).toEqual({ full: false });
  });

  it('ignores a missing or invalid value', () => {
    for (const search of ['', '?hora=noche', '?luna=', '?luna=nueva', '?luna=2', '?luna=-0.5', '?luna=0.5x']) expect(parseMoonOverride(search, true), search).toBeUndefined();
  });

  it('is ignored outside development', () => {
    expect(parseMoonOverride('?luna=llena', false)).toBeUndefined();
    expect(parseMoonOverride('?luna=0.5', false)).toBeUndefined();
  });
});

describe('parseMoonPhase (development-only ?luna for the moon layer, B2)', () => {
  it('reads the phase (0 new, 0.5 full) and llena as 0.5', () => {
    expect(parseMoonPhase('?hora=noche&luna=0.25', true)).toBe(0.25);
    expect(parseMoonPhase('?luna=0.75', true)).toBe(0.75);
    expect(parseMoonPhase('?luna=Llena', true)).toBe(0.5);
    expect(parseMoonPhase('?luna=1', true)).toBe(1);
  });

  it('ignores a missing or invalid value, and any value outside development', () => {
    for (const search of ['', '?luna=nueva', '?luna=2', '?luna=-0.5']) expect(parseMoonPhase(search, true), search).toBeUndefined();
    expect(parseMoonPhase('?luna=0.25', false)).toBeUndefined();
  });
});
