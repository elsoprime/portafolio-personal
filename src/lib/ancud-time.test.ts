import { describe, expect, it } from 'vitest';
import {
  ANCUD,
  approximateSunHours,
  formatClock,
  getAncudClock,
  moonPhase,
  parseLocalHour,
  sceneTime,
  solarBlend,
  visitorTime,
} from './ancud-time';
import { sunPosition } from './astro';

/** Distance between two phases on the 0..1 circle (0 and 1 are the same new moon). */
function phaseDistance(a: number, b: number): number {
  const d = Math.abs(a - b);
  return Math.min(d, 1 - d);
}

describe('ANCUD', () => {
  it('names the place and its time zone', () => {
    expect(ANCUD.name).toBe('Ancud');
    expect(ANCUD.region).toBe('Chiloé');
    expect(ANCUD.timeZone).toBe('America/Santiago');
    expect(ANCUD.latitude).toBeCloseTo(-41.87, 2);
    expect(ANCUD.longitude).toBeCloseTo(-73.82, 2);
  });
});

describe('Ancud clock', () => {
  it('formats a fixed summer instant (UTC-3)', () => {
    const clock = getAncudClock(new Date(Date.UTC(2024, 0, 15, 15, 30)));
    expect(clock).toEqual({ year: 2024, month: 1, day: 15, hour: 12, minute: 30 });
    expect(formatClock(clock)).toBe('12:30');
  });

  it('formats a fixed winter instant (UTC-4)', () => {
    const clock = getAncudClock(new Date(Date.UTC(2024, 6, 15, 15, 30)));
    expect(formatClock(clock)).toBe('11:30');
  });

  it('pads hours and minutes and uses 00 at midnight', () => {
    expect(formatClock({ hour: 0, minute: 5 })).toBe('00:05');
    expect(formatClock(getAncudClock(new Date(Date.UTC(2024, 0, 15, 3, 0))))).toBe('00:00');
  });
});

describe('moonPhase', () => {
  it('is about 0 at the new moon of 2024-01-11', () => {
    expect(phaseDistance(moonPhase(new Date(Date.UTC(2024, 0, 11, 11, 57))), 0)).toBeLessThan(0.03);
  });

  it('is about 0.5 at the full moon of 2024-01-25', () => {
    expect(moonPhase(new Date(Date.UTC(2024, 0, 25, 17, 54)))).toBeCloseTo(0.5, 1);
    expect(phaseDistance(moonPhase(new Date(Date.UTC(2024, 0, 25, 17, 54))), 0.5)).toBeLessThan(0.03);
  });

  it('is exactly 0 at the reference new moon and stays within [0, 1)', () => {
    expect(moonPhase(new Date(Date.UTC(2000, 0, 6, 18, 14)))).toBe(0);
    const before = moonPhase(new Date(Date.UTC(1990, 5, 1)));
    expect(before).toBeGreaterThanOrEqual(0);
    expect(before).toBeLessThan(1);
  });
});

describe('sceneTime', () => {
  const sunrise = 7;
  const sunset = 20;

  it('is night before dawn, dawn at sunrise, day after', () => {
    expect(sceneTime(3, sunrise, sunset)).toMatchObject({ t: 1, morning: true, phase: 'noche' });
    expect(sceneTime(6.25, sunrise, sunset)).toMatchObject({ t: 1, phase: 'noche' });
    expect(sceneTime(7, sunrise, sunset)).toMatchObject({ t: 0.5, morning: true, phase: 'amanecer' });
    expect(sceneTime(7.75, sunrise, sunset)).toMatchObject({ t: 0, phase: 'dia' });
  });

  it('is day at noon and until sunset minus 45 minutes', () => {
    expect(sceneTime(12, sunrise, sunset)).toMatchObject({ t: 0, morning: false, phase: 'dia' });
    expect(sceneTime(19.25, sunrise, sunset)).toMatchObject({ t: 0, phase: 'dia' });
  });

  it('is dusk at sunset and night 45 minutes later', () => {
    expect(sceneTime(20, sunrise, sunset)).toMatchObject({ t: 0.5, morning: false, phase: 'atardecer' });
    expect(sceneTime(20.75, sunrise, sunset)).toMatchObject({ t: 1, phase: 'noche' });
    expect(sceneTime(23.9, sunrise, sunset)).toMatchObject({ t: 1, phase: 'noche' });
  });

  it('switches phase at t = 0.25 and t = 0.75', () => {
    // morning: t = 1 - (h - 6.25) / 1.5
    expect(sceneTime(7.375, sunrise, sunset).phase).toBe('amanecer'); // t = 0.25
    expect(sceneTime(7.4, sunrise, sunset).phase).toBe('dia');
    expect(sceneTime(6.625, sunrise, sunset).phase).toBe('noche'); // t = 0.75
    expect(sceneTime(6.7, sunrise, sunset).phase).toBe('amanecer');
  });
});

describe('solarBlend', () => {
  /** Instant between `from` and `to` (UTC ms) where Ancud's geometric solar altitude crosses `altitude`. */
  function sunAt(altitude: number, from: number, to: number): Date {
    const below = (t: number): boolean =>
      sunPosition(new Date(t), ANCUD.latitude, ANCUD.longitude).altitude < altitude;
    const rising = below(from);
    let lo = from;
    let hi = to;
    while (hi - lo > 1000) {
      const mid = (lo + hi) / 2;
      if (below(mid) === rising) lo = mid;
      else hi = mid;
    }
    return new Date(hi);
  }
  // 2026-12-21 in Ancud (UTC-3): sunrise ≈ 06:17, solar noon ≈ 13:53, sunset ≈ 21:30 local.
  const dawn = Date.UTC(2026, 11, 21, 6);
  const noon = Date.UTC(2026, 11, 21, 17);
  const dusk = Date.UTC(2026, 11, 22, 4);

  it('is full day in the early afternoon and full night at local midnight', () => {
    expect(solarBlend(new Date(Date.UTC(2026, 11, 21, 17, 30)))).toEqual({ t: 0, morning: false, phase: 'dia' });
    expect(solarBlend(new Date(Date.UTC(2026, 11, 21, 3)))).toMatchObject({ t: 1, phase: 'noche' });
  });

  it('ramps from night at -6° to day at +6° of solar altitude, mid-way at 0°', () => {
    expect(solarBlend(sunAt(-6, dawn, noon)).t).toBeCloseTo(1, 3);
    expect(solarBlend(sunAt(0, dawn, noon))).toMatchObject({ morning: true, phase: 'amanecer' });
    expect(solarBlend(sunAt(0, dawn, noon)).t).toBeCloseTo(0.5, 3);
    expect(solarBlend(sunAt(6, dawn, noon)).t).toBeCloseTo(0, 3);
    expect(solarBlend(sunAt(0, noon, dusk))).toMatchObject({ morning: false, phase: 'atardecer' });
    expect(solarBlend(sunAt(0, noon, dusk)).t).toBeCloseTo(0.5, 3);
  });
});

describe('sun hours', () => {
  it('parses the local hour from an Open-Meteo timestamp', () => {
    expect(parseLocalHour('2026-12-20T06:15')).toBe(6.25);
    expect(parseLocalHour('2026-12-20T21:30')).toBe(21.5);
    expect(parseLocalHour('nonsense')).toBeNull();
  });

  it('approximates a later sunset in summer than in winter (southern hemisphere)', () => {
    const summer = approximateSunHours({ year: 2024, month: 12, day: 21 });
    const winter = approximateSunHours({ year: 2024, month: 6, day: 21 });
    expect(summer.sunset).toBeGreaterThan(winter.sunset);
    expect(summer.sunrise).toBeLessThan(winter.sunrise);
    expect(summer.sunset).toBeCloseTo(21.5, 1);
    expect(winter.sunrise).toBeCloseTo(8.8, 1);
  });
});

describe('visitorTime', () => {
  const instant = new Date(Date.UTC(2024, 0, 15, 15, 30)); // 12:30 in Ancud

  it('says same time for America/Santiago', () => {
    expect(visitorTime(instant, 'America/Santiago')).toEqual({
      zone: 'Santiago',
      clock: '12:30',
      differenceMinutes: 0,
      text: 'Tu hora (Santiago): 12:30 · misma hora que Ancud',
    });
  });

  it('reports hours ahead for UTC', () => {
    const result = visitorTime(instant, 'UTC');
    expect(result?.differenceMinutes).toBe(180);
    expect(result?.text).toBe('Tu hora (UTC): 15:30 · +3 h respecto de Ancud');
  });

  it('reports hours ahead for Europe/Madrid', () => {
    expect(visitorTime(instant, 'Europe/Madrid')?.text).toBe('Tu hora (Madrid): 16:30 · +4 h respecto de Ancud');
  });

  it('reports hours and minutes for a half-hour zone (Asia/Kolkata)', () => {
    const result = visitorTime(instant, 'Asia/Kolkata');
    expect(result?.differenceMinutes).toBe(510);
    expect(result?.text).toBe('Tu hora (Kolkata): 21:00 · +8 h 30 min respecto de Ancud');
  });

  it('uses a minus sign behind Ancud and replaces underscores in the zone name', () => {
    const result = visitorTime(instant, 'America/Los_Angeles');
    expect(result?.differenceMinutes).toBe(-300);
    expect(result?.text).toBe('Tu hora (Los Angeles): 07:30 · −5 h respecto de Ancud');
  });

  it('wraps across midnight to the shortest difference', () => {
    // 2024-01-15 02:00 UTC = 23:00 (14th) in Ancud; Madrid is 03:00 on the 15th.
    const result = visitorTime(new Date(Date.UTC(2024, 0, 15, 2, 0)), 'Europe/Madrid');
    expect(result?.differenceMinutes).toBe(240);
  });

  it('returns null for an invalid time zone', () => {
    expect(visitorTime(instant, 'Not/AZone')).toBeNull();
  });
});
