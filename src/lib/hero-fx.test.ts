import { describe, expect, it } from 'vitest';
import { WEATHER_STATES } from '@/lib/weather-states';
import { WEATHER_FX, activeLayers, coastVars, corcovadoVars, heroVars } from '@/lib/hero-fx';

describe('weather layers', () => {
  it('has a mapping for every weather state', () => {
    expect(Object.keys(WEATHER_FX).sort()).toEqual([...WEATHER_STATES].sort());
  });

  it('turns on rain only for llovizna and lluvia, lighter for the drizzle', () => {
    expect(activeLayers({ weather: 'lluvia', t: 0 })).toContain('rain');
    expect(activeLayers({ weather: 'llovizna', t: 0 })).toContain('rain');
    for (const state of ['despejado', 'nublado', 'niebla', 'viento'] as const) expect(activeLayers({ weather: state, t: 0 })).not.toContain('rain');
    expect(WEATHER_FX.llovizna.rain).toBeLessThan(WEATHER_FX.lluvia.rain);
    expect(WEATHER_FX.lluvia.rain).toBe(1);
  });

  it('niebla is the mistiest, viento the windiest, nublado the greyest of the dry ones, despejado has no mist or overcast', () => {
    const states = [...WEATHER_STATES];
    expect(states.reduce((a, b) => (WEATHER_FX[a].mist >= WEATHER_FX[b].mist ? a : b))).toBe('niebla');
    expect(states.reduce((a, b) => (WEATHER_FX[a].wind >= WEATHER_FX[b].wind ? a : b))).toBe('viento');
    expect(WEATHER_FX.nublado.overcast).toBeGreaterThan(WEATHER_FX.niebla.overcast);
    expect(activeLayers({ weather: 'despejado', t: 0 })).not.toContain('mist');
    expect(activeLayers({ weather: 'despejado', t: 0 })).not.toContain('overcast');
  });

  it('keeps every intensity inside 0..1', () => {
    const values = Object.values(WEATHER_FX).flatMap((fx) => Object.values(fx));
    expect(Math.min(...values)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...values)).toBeLessThanOrEqual(1);
  });
});

describe('activeLayers', () => {
  it('turns the wind streaks on for viento only', () => {
    for (const state of WEATHER_STATES) expect(activeLayers({ weather: state, t: 0 }).includes('wind')).toBe(state === 'viento');
  });

  it('turns the myth layer (the night cast, the Caleuche, the cabin lamps) on only past t = 0.75, as the lab hides it at 75 of 100 or less', () => {
    for (const t of [0, 0.5, 0.55, 0.74, 0.75]) expect(activeLayers({ weather: 'despejado', t })).not.toContain('myth');
    expect(activeLayers({ weather: 'despejado', t: 0.76 })).toContain('myth');
    expect(activeLayers({ weather: 'despejado', t: 1 })).toContain('myth');
  });

  it('keeps the day life (swans, gulls, flock) animated while it is still seen (--life > 0) and pauses it in the full night (Aves A1, H3)', () => {
    for (const t of [0, 0.5, 0.75, 0.79]) {
      expect(coastVars(t).life).toBeGreaterThan(0);
      expect(activeLayers({ weather: 'despejado', t })).toContain('daylife');
    }
    for (const t of [0.8, 0.9, 1]) {
      expect(coastVars(t).life).toBe(0);
      expect(activeLayers({ weather: 'despejado', t })).not.toContain('daylife');
    }
    for (const state of WEATHER_STATES) expect(activeLayers({ weather: state, t: 0 })).toContain('daylife');
  });
});

describe('heroVars', () => {
  it('writes the stacked opacities, the night level and the weather intensities', () => {
    expect(heroVars({ t: 0, weather: 'despejado' })).toMatchObject({ '--o-tarde': '0', '--o-night': '0', '--night': '0', '--dip': '0', '--fx-rain': '0' });
    expect(heroVars({ t: 0.25, weather: 'despejado' })).toMatchObject({ '--dip': '0.3' });
    expect(heroVars({ t: 0.75, weather: 'lluvia' })).toMatchObject({ '--o-tarde': '1', '--o-night': '0.5', '--night': '0.5', '--fx-rain': '1', '--fx-overcast': '0.8' });
    expect(heroVars({ t: 1, weather: 'niebla' })).toMatchObject({ '--o-night': '1', '--night': '1', '--fx-mist': '1' });
  });
});

describe('corcovadoVars', () => {
  it('is untouched by day, warmer and a little darker at dusk, and dark and blue at night (the lab formulas)', () => {
    expect(corcovadoVars(0)).toEqual({ peak: 1, warm: 0, blue: 0 });
    const dusk = corcovadoVars(0.5);
    expect(dusk.peak).toBeCloseTo(0.83, 10);
    expect(dusk.warm).toBeCloseTo(0.56, 10);
    expect(dusk.blue).toBe(0);
    const night = corcovadoVars(1);
    expect(night.peak).toBeCloseTo(0.35, 10);
    expect(night.warm).toBeCloseTo(0.7, 10);
    expect(night.blue).toBe(160);
  });

  it('is written as CSS variables, the hue in degrees', () => {
    expect(heroVars({ t: 0, weather: 'despejado' })).toMatchObject({ '--peak': '1', '--warm': '0', '--blue': '0deg' });
    expect(heroVars({ t: 1, weather: 'despejado' })).toMatchObject({ '--peak': '0.35', '--warm': '0.7', '--blue': '160deg' });
  });
});

describe('coastVars', () => {
  it('has all the day life and full light at noon, and the opposite at night', () => {
    expect(coastVars(0)).toEqual({ life: 1, myth: 0, sunlight: 1 });
    expect(coastVars(1)).toEqual({ life: 0, myth: 1, sunlight: 0.4 });
  });

  it('dims the boats in the golden hour without showing the Caleuche', () => {
    expect(coastVars(0.5)).toEqual({ life: 1, myth: 0, sunlight: 0.75 });
  });

  it('shows the Caleuche only in the last part of the night', () => {
    expect(coastVars(0.7).myth).toBe(0);
    expect(coastVars(0.9).myth).toBe(1);
    expect(coastVars(0.8).myth).toBeGreaterThan(0);
  });

  it('is written as CSS variables for the stylesheet', () => {
    expect(heroVars({ t: 1, weather: 'despejado' })).toMatchObject({ '--life': '0', '--myth': '1', '--sunlight': '0.4' });
  });
});
