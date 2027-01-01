import { describe, expect, it } from 'vitest';
import { HERO_V2_ASSETS, HERO_V2_SCENES, HERO_V2_SCENE_ASSETS } from './hero-v2-assets';
import { heroV2Assets, heroV2Coverage, heroV2Scene } from './hero-v2-scene';
import { WEATHER_STATES } from './weather-states';

describe('heroV2Scene: phase x coverage', () => {
  // t: 0 = day, 0.5 = dawn or dusk, 1 = night (ancud-time.ts); the site's own phase is dominantPhase(t) (hero-phase.ts).
  const cases = [
    [0, 'despejado', 'dia-parcial'],
    [0, 'nublado', 'dia-cubierto'],
    [0.5, 'despejado', 'atardecer-parcial'],
    [0.5, 'nublado', 'atardecer-cubierto'],
    [1, 'despejado', 'noche-parcial'],
    [1, 'nublado', 'noche-cubierto'],
  ] as const;
  for (const [t, weather, scene] of cases) {
    it(`t=${t} and ${weather} -> ${scene}`, () => expect(heroV2Scene({ t, weather })).toBe(scene));
  }

  it('follows the site phase: the picture that weighs most (dominantPhase), so dawn and dusk both use the tarde scene', () => {
    expect(heroV2Scene({ t: 0.2, weather: 'despejado' })).toBe('dia-parcial');
    expect(heroV2Scene({ t: 0.3, weather: 'despejado' })).toBe('atardecer-parcial');
    expect(heroV2Scene({ t: 0.45, weather: 'despejado' })).toBe('atardecer-parcial');
    expect(heroV2Scene({ t: 0.55, weather: 'nublado' })).toBe('atardecer-cubierto');
    expect(heroV2Scene({ t: 0.8, weather: 'nublado' })).toBe('noche-cubierto');
    expect(heroV2Scene({ t: 0.7, weather: 'nublado' })).toBe('atardecer-cubierto');
  });

  it('is cubierto only when the weather is nublado; every other state is parcial (until PR 04)', () => {
    for (const weather of WEATHER_STATES) expect(heroV2Coverage(weather)).toBe(weather === 'nublado' ? 'cubierto' : 'parcial');
    for (const weather of WEATHER_STATES) expect(heroV2Scene({ t: 0, weather }).endsWith(weather === 'nublado' ? '-cubierto' : '-parcial')).toBe(true);
  });

  it('missing data falls back to parcial, and to day without a time', () => {
    expect(heroV2Coverage(undefined)).toBe('parcial');
    expect(heroV2Coverage(null)).toBe('parcial');
    expect(heroV2Scene({ t: 1 })).toBe('noche-parcial');
    expect(heroV2Scene({ t: 1, weather: null })).toBe('noche-parcial');
    expect(heroV2Scene({ weather: 'nublado' })).toBe('dia-cubierto');
    expect(heroV2Scene({ t: Number.NaN, weather: 'nublado' })).toBe('dia-cubierto');
    expect(heroV2Scene({})).toBe('dia-parcial');
    expect(heroV2Scene({ t: null, weather: null })).toBe('dia-parcial');
  });

  it('only ever picks one of the six scenes of the manifest', () => {
    expect([...HERO_V2_SCENES].sort()).toEqual(['atardecer-cubierto', 'atardecer-parcial', 'dia-cubierto', 'dia-parcial', 'noche-cubierto', 'noche-parcial']);
    for (const t of [0, 0.1, 0.25, 0.5, 0.75, 0.9, 1]) for (const weather of [...WEATHER_STATES, undefined]) expect(HERO_V2_SCENES).toContain(heroV2Scene({ t, weather }));
  });
});

describe('heroV2Assets: the files of a scene', () => {
  it('serves each scene at the widths of the manifest and never at 4637', () => {
    for (const scene of HERO_V2_SCENES) {
      const assets = heroV2Assets(scene);
      expect(Object.keys(assets.files).map(Number)).toEqual([...HERO_V2_ASSETS.widths]);
      expect(Object.keys(assets.skyFiles).map(Number)).toEqual([...HERO_V2_ASSETS.widths]);
      for (const file of [...Object.values(assets.files), ...Object.values(assets.skyFiles)]) expect(file).toMatch(/\.[0-9a-f]{8}\.webp$/);
      expect(Object.keys(assets.files)).not.toContain('4637');
      expect(assets.masterSha256).toMatch(/^[0-9a-f]{64}$/);
      expect(assets.sky.zenith).toMatch(/^#[0-9a-f]{6}$/);
    }
  });

  it('names the files of each derived scene after the scene; a scene not derived yet shows the día parcial files', () => {
    expect(Object.keys(HERO_V2_SCENE_ASSETS)).toContain('dia-parcial');
    for (const scene of HERO_V2_SCENES) {
      const expected = Object.keys(HERO_V2_SCENE_ASSETS).includes(scene) ? scene : 'dia-parcial';
      expect(heroV2Assets(scene).files[1920]).toMatch(new RegExp(`^${expected}-1920\\.`));
      expect(heroV2Assets(scene).skyFiles[1920]).toMatch(new RegExp(`^${expected}-cielo-1920\\.`));
    }
  });
});

// PR 04: with the real atmosphere the coverage comes from the WMO code and the cloud cover; without it, the PR 02 fallback stays.
describe('heroV2Scene: real atmosphere', () => {
  it('uses the code, not the HUD label: código 2 with strong wind (label «viento») is parcial, código 3 is cubierto', () => {
    expect(heroV2Scene({ t: 0, weather: 'viento', atmosphere: { windSpeed: 55, weatherCode: 2 } })).toBe('dia-parcial');
    expect(heroV2Scene({ t: 0, weather: 'viento', atmosphere: { windSpeed: 55, weatherCode: 3 } })).toBe('dia-cubierto');
    expect(heroV2Scene({ t: 0, weather: 'nublado', atmosphere: { windSpeed: 5, weatherCode: 2 } })).toBe('dia-parcial');
  });

  it('asks the cloud cover for rain: 70 % and up is cubierto', () => {
    expect(heroV2Scene({ t: 1, weather: 'lluvia', atmosphere: { windSpeed: 5, weatherCode: 63, cloudCover: 90 } })).toBe('noche-cubierto');
    expect(heroV2Scene({ t: 1, weather: 'lluvia', atmosphere: { windSpeed: 5, weatherCode: 63, cloudCover: 40 } })).toBe('noche-parcial');
  });

  it('falls back to the PR 02 rule when the atmosphere cannot decide or is absent', () => {
    expect(heroV2Scene({ t: 0, weather: 'nublado', atmosphere: { windSpeed: 55 } })).toBe('dia-cubierto');
    expect(heroV2Scene({ t: 0, weather: 'despejado', atmosphere: { windSpeed: 55, cloudCover: 100 } })).toBe('dia-parcial');
    expect(heroV2Scene({ t: 0, weather: 'nublado' })).toBe('dia-cubierto');
    expect(heroV2Scene({ t: 0, weather: 'lluvia' })).toBe('dia-parcial');
  });
});
