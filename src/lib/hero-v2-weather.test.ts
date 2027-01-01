import { describe, expect, it } from 'vitest';
import { WEATHER_FX } from './hero-fx';
import {
  ELECTRICAL_CODES,
  GUST_PERIOD_S,
  WAVE_WIND_MAX_KMH,
  atmosphereCoverage,
  atmosphereOf,
  composeAtmosphere,
  fxWindOf,
  isElectrical,
  sameAtmosphere,
  waveWind,
} from './hero-v2-weather';
import { waveEnergy } from './hero-water';

// Fixed data, no network. Coverage: the code decides when it says so; fog, precipitation and storm ask the cloud cover (D1: 70 % and up is cubierto).
describe('atmosphereCoverage', () => {
  it('code 3 is cubierto and 0, 1, 2 are parcial whatever the cloud cover says', () => {
    expect(atmosphereCoverage({ windSpeed: 0, weatherCode: 3 })).toBe('cubierto');
    expect(atmosphereCoverage({ windSpeed: 0, weatherCode: 3, cloudCover: 5 })).toBe('cubierto');
    for (const weatherCode of [0, 1, 2]) {
      expect(atmosphereCoverage({ windSpeed: 0, weatherCode })).toBe('parcial');
      expect(atmosphereCoverage({ windSpeed: 0, weatherCode, cloudCover: 100 })).toBe('parcial');
    }
  });

  it.each([45, 48, 51, 55, 57, 61, 65, 67, 71, 75, 77, 80, 82, 85, 86, 95, 96, 97, 99])('code %i: cloud cover 70 is cubierto, 69.9 is parcial', (weatherCode) => {
    expect(atmosphereCoverage({ windSpeed: 0, weatherCode, cloudCover: 70 })).toBe('cubierto');
    expect(atmosphereCoverage({ windSpeed: 0, weatherCode, cloudCover: 100 })).toBe('cubierto');
    expect(atmosphereCoverage({ windSpeed: 0, weatherCode, cloudCover: 69.9 })).toBe('parcial');
    expect(atmosphereCoverage({ windSpeed: 0, weatherCode, cloudCover: 0 })).toBe('parcial');
  });

  it('is null (the PR 02 fallback) with no code, an unknown code, or precipitation without cloud cover', () => {
    expect(atmosphereCoverage({ windSpeed: 55 })).toBeNull();
    expect(atmosphereCoverage({ windSpeed: 55, cloudCover: 100 })).toBeNull();
    expect(atmosphereCoverage({ windSpeed: 0, weatherCode: 42, cloudCover: 100 })).toBeNull();
    expect(atmosphereCoverage({ windSpeed: 0, weatherCode: 63 })).toBeNull();
  });

  it('ignores strong wind: code 2 with 55 km/h stays parcial (the HUD label says «Viento», the code wins)', () => {
    expect(atmosphereCoverage({ windSpeed: 55, windGust: 80, weatherCode: 2 })).toBe('parcial');
    expect(atmosphereCoverage({ windSpeed: 55, windGust: 80, weatherCode: 3 })).toBe('cubierto');
  });
});

describe('isElectrical', () => {
  it('is true only for the thunderstorm codes (95, 96, 97, 99 as Open-Meteo documents them)', () => {
    expect([...ELECTRICAL_CODES].sort((a, b) => a - b)).toEqual([95, 96, 97, 99]);
    for (const code of [95, 96, 97, 99]) expect(isElectrical({ windSpeed: 0, weatherCode: code })).toBe(true);
  });

  it('is false for every other code, for an absent code, and however strong the wind or the gust', () => {
    for (const weatherCode of [0, 1, 2, 3, 45, 63, 65, 82, 86, 94, 98, 100, 42]) expect(isElectrical({ windSpeed: 90, windGust: 120, weatherCode })).toBe(false);
    expect(isElectrical({ windSpeed: 55, windGust: 80 })).toBe(false);
    expect(isElectrical({ windSpeed: 55, windGust: 80, weatherCode: 0 })).toBe(false);
    expect(isElectrical({ windSpeed: 55, windGust: 80, weatherCode: 3 })).toBe(false);
  });
});

// D2: sustained wind 0..40 km/h maps linearly onto production's wave-energy range (despejado 0.15 .. viento 1); the gust only adds its excess, with a slow wave.
describe('wave wind (D2)', () => {
  const energyAt = (windSpeed: number, windGust?: number, seconds = 0): number => waveEnergy(fxWindOf(waveWind({ windSpeed, ...(windGust === undefined ? {} : { windGust }) }, seconds)));

  it('calm equals «despejado» and 40 km/h or more equals «viento»', () => {
    expect(WAVE_WIND_MAX_KMH).toBe(40);
    expect(energyAt(0)).toBeCloseTo(waveEnergy(WEATHER_FX.despejado.wind), 10);
    expect(energyAt(40)).toBeCloseTo(waveEnergy(WEATHER_FX.viento.wind), 10);
    expect(energyAt(95)).toBeCloseTo(waveEnergy(WEATHER_FX.viento.wind), 10);
  });

  it('grows continuously and monotonically with the wind', () => {
    let last = -Infinity;
    for (let w = 0; w <= 40; w += 1) {
      const e = energyAt(w);
      expect(e).toBeGreaterThan(last);
      last = e;
    }
    expect(energyAt(20)).toBeCloseTo((energyAt(0) + energyAt(40)) / 2, 10);
  });

  it('no gust, or a gust not above the wind, invents no motion at any time', () => {
    for (const s of [0, 1.3, 2, 4, 6.5, 8]) {
      expect(energyAt(25, undefined, s)).toBe(energyAt(25));
      expect(energyAt(25, 25, s)).toBe(energyAt(25));
      expect(energyAt(25, 10, s)).toBe(energyAt(25));
    }
  });

  it('a gust adds only its excess, slowly (about 8 s), and never passes the maximum', () => {
    expect(GUST_PERIOD_S).toBe(8);
    expect(waveWind({ windSpeed: 25, windGust: 30 }, 0)).toBeCloseTo(25 / 40, 10);
    expect(waveWind({ windSpeed: 25, windGust: 30 }, 4)).toBeCloseTo(30 / 40, 10);
    expect(waveWind({ windSpeed: 25, windGust: 30 }, 8)).toBeCloseTo(25 / 40, 10);
    for (let s = 0; s < 16; s += 0.25) {
      const w = waveWind({ windSpeed: 25, windGust: 30 }, s);
      expect(w).toBeGreaterThanOrEqual(25 / 40 - 1e-12);
      expect(w).toBeLessThanOrEqual(30 / 40 + 1e-12);
    }
    for (let s = 0; s < 16; s += 0.25) expect(waveWind({ windSpeed: 55, windGust: 80 }, s)).toBe(1);
    for (let s = 0; s < 16; s += 0.25) expect(energyAt(35, 80, s)).toBeLessThanOrEqual(waveEnergy(WEATHER_FX.viento.wind) + 1e-12);
  });
});

describe('atmosphereOf, composeAtmosphere and sameAtmosphere', () => {
  const real = { temperature: 10, state: 'lluvia', windSpeed: 12, isDay: true, sunrise: 6, sunset: 21, weatherCode: 63, windGust: 30, windDirection: 250, cloudCover: 95 } as const;

  it('keeps only the atmosphere fields of the weather, direction included (for PR 06)', () => {
    expect(atmosphereOf(real)).toEqual({ windSpeed: 12, weatherCode: 63, windGust: 30, windDirection: 250, cloudCover: 95 });
    expect(atmosphereOf({ temperature: 10, state: 'nublado', windSpeed: 3, isDay: true, sunrise: 6, sunset: 21 })).toEqual({ windSpeed: 3 });
  });

  it('composes the real atmosphere with the development parameters: the parameter wins field by field', () => {
    expect(composeAtmosphere(real, undefined)).toEqual(atmosphereOf(real));
    expect(composeAtmosphere(real, { windSpeed: 55, windGust: 80 })).toEqual({ windSpeed: 55, weatherCode: 63, windGust: 80, windDirection: 250, cloudCover: 95 });
    expect(composeAtmosphere(null, { cloudCover: 80, electrical: true })).toEqual({ windSpeed: 0, weatherCode: 95, cloudCover: 80 });
    expect(isElectrical(composeAtmosphere(real, { electrical: true }) ?? { windSpeed: 0 })).toBe(true);
  });

  it('wind alone never makes the composed atmosphere electrical', () => {
    const composed = composeAtmosphere({ ...real, weatherCode: 0 }, { windSpeed: 55, windGust: 80 });
    expect(composed && isElectrical(composed)).toBe(false);
    const bare = composeAtmosphere(null, { windSpeed: 55, windGust: 80 });
    expect(bare && isElectrical(bare)).toBe(false);
  });

  it('is undefined with neither real weather nor parameters', () => {
    expect(composeAtmosphere(null, undefined)).toBeUndefined();
    expect(composeAtmosphere(null, {})).toBeUndefined();
  });

  it('compares by value', () => {
    expect(sameAtmosphere(undefined, undefined)).toBe(true);
    expect(sameAtmosphere({ windSpeed: 1, windGust: 2 }, { windSpeed: 1, windGust: 2 })).toBe(true);
    expect(sameAtmosphere({ windSpeed: 1 }, { windSpeed: 1, windGust: 2 })).toBe(false);
    expect(sameAtmosphere({ windSpeed: 1 }, undefined)).toBe(false);
  });
});
