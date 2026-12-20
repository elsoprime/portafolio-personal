import { describe, expect, it } from 'vitest';
import { WEATHER_STATES } from '@/lib/weather-states';
import { WEATHER_FX, activeLayers, heroVars } from '@/lib/hero-fx';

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

  it('turns the night layers on from the first bit of night, not before', () => {
    expect(activeLayers({ weather: 'despejado', t: 0 })).not.toContain('night');
    expect(activeLayers({ weather: 'despejado', t: 0.5 })).not.toContain('night');
    expect(activeLayers({ weather: 'despejado', t: 0.55 })).toContain('night');
    expect(activeLayers({ weather: 'despejado', t: 1 })).toContain('night');
  });
});

describe('heroVars', () => {
  it('writes the stacked opacities, the night level and the weather intensities', () => {
    expect(heroVars({ t: 0, weather: 'despejado' })).toMatchObject({ '--o-tarde': '0', '--o-night': '0', '--night': '0', '--fx-rain': '0' });
    expect(heroVars({ t: 0.75, weather: 'lluvia' })).toMatchObject({ '--o-tarde': '1', '--o-night': '0.5', '--night': '0.5', '--fx-rain': '1', '--fx-overcast': '0.8' });
    expect(heroVars({ t: 1, weather: 'niebla' })).toMatchObject({ '--o-night': '1', '--night': '1', '--fx-mist': '1' });
  });
});
