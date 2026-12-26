import { describe, expect, it } from 'vitest';
import { sceneTime } from './ancud-time';
import { PLATE, astroKind, formatMinutes, hudMode, keyMinutes, minutesAtPoint, minutesToSceneTime, railPoint, sceneTimeToMinutes } from './hud-clock';

const SUN = { sunrise: 6.25, sunset: 21.5 };

describe('the rail of the arc', () => {
  it('puts 00:00 at the left foot, 12:00 at the top and 24:00 at the right foot', () => {
    const left = railPoint(0);
    const top = railPoint(720);
    const right = railPoint(1440);
    expect(left.x).toBeLessThan(top.x);
    expect(right.x).toBeGreaterThan(top.x);
    expect(left.y).toBeCloseTo(right.y, 6);
    expect(top.y).toBeLessThan(left.y);
    expect(Math.abs(top.x - PLATE.width / 2)).toBeLessThanOrEqual(1);
  });

  it('turns a point on the plate back into the minutes there, in 5-minute steps, inside the day', () => {
    for (const minutes of [0, 5, 360, 720, 1085, 1435]) {
      const { x, y } = railPoint(minutes);
      expect(minutesAtPoint(x, y)).toBe(minutes);
    }
    expect(minutesAtPoint(railPoint(723).x, railPoint(723).y)).toBe(725);
    // Below the feet of the arch it clamps to the nearest end of the day.
    expect(minutesAtPoint(0, PLATE.height)).toBe(0);
    expect(minutesAtPoint(PLATE.width, PLATE.height)).toBe(1435);
  });
});

describe('minutes and the scene time', () => {
  it('reads the scene time of a minute with the sun hours, like the live clock', () => {
    expect(minutesToSceneTime(13 * 60, SUN)).toEqual(sceneTime(13, SUN.sunrise, SUN.sunset));
    expect(minutesToSceneTime(60, SUN).phase).toBe('noche');
    expect(minutesToSceneTime(13 * 60, SUN).phase).toBe('dia');
  });

  it('places a slider time on the arc inside its dawn or dusk blend, and round-trips it', () => {
    expect(sceneTimeToMinutes(0.5, false, SUN)).toBe(21.5 * 60);
    expect(sceneTimeToMinutes(0.5, true, SUN)).toBe(6.25 * 60);
    expect(sceneTimeToMinutes(0, false, SUN)).toBe((21.5 - 0.75) * 60);
    expect(sceneTimeToMinutes(1, false, SUN)).toBe((21.5 + 0.75) * 60);
    expect(sceneTimeToMinutes(1, true, SUN)).toBe((6.25 - 0.75) * 60);
    for (const t of [0.1, 0.3, 0.5, 0.7, 0.9]) {
      for (const morning of [true, false]) {
        const back = minutesToSceneTime(sceneTimeToMinutes(t, morning, SUN), SUN);
        expect(back.morning).toBe(morning);
        expect(Math.abs(back.t - t)).toBeLessThan(0.012);
      }
    }
  });

  it('keeps the arc inside the day even with sun hours near midnight', () => {
    expect(sceneTimeToMinutes(1, false, { sunrise: 0.2, sunset: 23.8 })).toBe(1435);
    expect(sceneTimeToMinutes(1, true, { sunrise: 0.2, sunset: 23.8 })).toBe(0);
  });
});

describe('the keyboard on «Hora de la escena»', () => {
  it('moves 15 minutes with the arrows, an hour with the page keys and goes to the ends with Home and End', () => {
    expect(keyMinutes(600, 'ArrowRight')).toBe(615);
    expect(keyMinutes(600, 'ArrowUp')).toBe(615);
    expect(keyMinutes(600, 'ArrowLeft')).toBe(585);
    expect(keyMinutes(600, 'ArrowDown')).toBe(585);
    expect(keyMinutes(600, 'PageUp')).toBe(660);
    expect(keyMinutes(600, 'PageDown')).toBe(540);
    expect(keyMinutes(600, 'Home')).toBe(0);
    expect(keyMinutes(600, 'End')).toBe(1435);
    expect(keyMinutes(10, 'ArrowLeft')).toBe(0);
    expect(keyMinutes(1430, 'PageUp')).toBe(1435);
    expect(keyMinutes(600, 'a')).toBeUndefined();
  });
});

describe('what the clock shows', () => {
  it('formats minutes as HH:MM', () => {
    expect(formatMinutes(0)).toBe('00:00');
    expect(formatMinutes(13 * 60 + 5)).toBe('13:05');
    expect(formatMinutes(1435)).toBe('23:55');
  });

  it('draws the moon in the night of the scene and the sun the rest of the time', () => {
    expect(astroKind(0)).toBe('sol');
    expect(astroKind(0.5)).toBe('sol');
    expect(astroKind(0.74)).toBe('sol');
    expect(astroKind(0.75)).toBe('luna');
    expect(astroKind(1)).toBe('luna');
  });

  it('is in «Tiempo real» only while both the time and the weather are live', () => {
    expect(hudMode('live', 'live')).toBe('live');
    expect(hudMode('manual', 'live')).toBe('explorer');
    expect(hudMode('live', 'manual')).toBe('explorer');
    expect(hudMode('manual', 'manual')).toBe('explorer');
  });
});
