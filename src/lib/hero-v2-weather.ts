import type { HeroV2Coverage } from '@/lib/hero-v2-scene';
import { WEATHER_FX } from '@/lib/hero-fx';
import type { Weather } from '@/lib/weather';

/**
 * Cielo Vivo V2, PR 04: what the real weather says about the sky, as pure functions (no network, no DOM). Three things stay apart:
 * coverage (how covered the sky is), electricity (a storm) and wind (for the waves now, for the clouds' drift in PR 06).
 * Nothing here draws; the HUD publishes the atmosphere in «Tiempo real» only (hero-scene-store.ts) and the scene and the water read it.
 */

/** The optional fields of `/api/clima` the V2 hero uses. `windSpeed` is the sustained wind (km/h); a gust is an instant value, not a sustained wind. */
export type HeroAtmosphere = {
  windSpeed: number;
  weatherCode?: number;
  windGust?: number;
  /** Degrees, kept for the clouds' drift (PR 06); nothing reads it yet. */
  windDirection?: number;
  cloudCover?: number;
};

/** The development parameters (`?viento ?racha ?direccion ?nubes ?electrica`, scene-override.ts). */
export type ForcedAtmosphere = Partial<Omit<HeroAtmosphere, 'weatherCode'>> & { electrical?: boolean };

/** WMO codes whose coverage the code alone does not say: fog, drizzle, rain, snow, showers and thunderstorms (the cloud cover decides). */
const OPEN_SKY_CODES: ReadonlySet<number> = new Set([0, 1, 2]);
const OVERCAST_CODE = 3;
/** D1: from this cloud cover (%) a fog, precipitation or storm sky is cubierto. Tuned by eye in the preview. */
export const CLOUD_COVER_OVERCAST = 70;

/**
 * Thunderstorm codes, as Open-Meteo documents them (open-meteo.com/en/docs, «WMO Weather interpretation codes»): 95 thunderstorm, 96 with slight hail,
 * 97 heavy thunderstorm, 99 with heavy hail. Only these enable electricity; wind and gusts never do.
 */
export const ELECTRICAL_CODES: ReadonlySet<number> = new Set([95, 96, 97, 99]);
/** The code the `?electrica` development parameter stands for. */
const DEV_ELECTRICAL_CODE = 95;

const STORM_FOG_PRECIPITATION_CODES: ReadonlySet<number> = new Set([45, 48, 51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 71, 73, 75, 77, 80, 81, 82, 85, 86, ...ELECTRICAL_CODES]);

/** `null` means «cannot say»: the caller keeps the PR 02 rule (cubierto only for the site's «nublado»). */
export function atmosphereCoverage(atmosphere: HeroAtmosphere): HeroV2Coverage | null {
  const { weatherCode, cloudCover } = atmosphere;
  if (weatherCode === undefined) return null;
  if (weatherCode === OVERCAST_CODE) return 'cubierto';
  if (OPEN_SKY_CODES.has(weatherCode)) return 'parcial';
  if (STORM_FOG_PRECIPITATION_CODES.has(weatherCode) && cloudCover !== undefined) return cloudCover >= CLOUD_COVER_OVERCAST ? 'cubierto' : 'parcial';
  return null;
}

export const isElectrical = (atmosphere: HeroAtmosphere): boolean => atmosphere.weatherCode !== undefined && ELECTRICAL_CODES.has(atmosphere.weatherCode);

/** D2: the sustained wind (km/h) that reaches the strongest waves; below it the mapping is linear from calm. */
export const WAVE_WIND_MAX_KMH = 40;
/** D2: period (s) of the slow wave that carries the gust's excess, as in the lab. */
export const GUST_PERIOD_S = 8;

const clamp01 = (value: number): number => Math.min(1, Math.max(0, value));

/**
 * The wind for the waves, 0..1: sustained wind / 40 km/h, plus the gust's excess over it (also / 40 km/h) times a slow wave of 8 s (0 at seconds 0, 1 at 4),
 * never above 1. No gust, or one not above the wind, adds nothing: no motion is invented.
 */
export function waveWind({ windSpeed, windGust }: Pick<HeroAtmosphere, 'windSpeed' | 'windGust'>, seconds: number): number {
  const sustained = clamp01(windSpeed / WAVE_WIND_MAX_KMH);
  const excess = windGust === undefined ? 0 : clamp01((windGust - windSpeed) / WAVE_WIND_MAX_KMH);
  const wave = 0.5 - 0.5 * Math.cos((2 * Math.PI * seconds) / GUST_PERIOD_S);
  return clamp01(sustained + excess * wave);
}

/** The 0..1 wave wind as the `wind` of production's `waveEnergy`: calm is «despejado»'s wind, 1 is «viento»'s, linear in between. */
export const fxWindOf = (wind01: number): number => WEATHER_FX.despejado.wind + (WEATHER_FX.viento.wind - WEATHER_FX.despejado.wind) * clamp01(wind01);

/** The atmosphere of a real weather: the wind speed plus the optional fields that are there. */
export function atmosphereOf(weather: Weather): HeroAtmosphere {
  return {
    windSpeed: weather.windSpeed,
    ...(weather.weatherCode === undefined ? {} : { weatherCode: weather.weatherCode }),
    ...(weather.windGust === undefined ? {} : { windGust: weather.windGust }),
    ...(weather.windDirection === undefined ? {} : { windDirection: weather.windDirection }),
    ...(weather.cloudCover === undefined ? {} : { cloudCover: weather.cloudCover }),
  };
}

/** The real atmosphere (if any) with the development parameters over it, field by field. `undefined` when there is neither. */
export function composeAtmosphere(weather: Weather | null, forced: ForcedAtmosphere | undefined): HeroAtmosphere | undefined {
  const { electrical, ...fields } = forced ?? {};
  const base = weather ? atmosphereOf(weather) : undefined;
  if (!base && Object.keys(fields).length === 0 && !electrical) return undefined;
  return { windSpeed: 0, ...base, ...fields, ...(electrical ? { weatherCode: DEV_ELECTRICAL_CODE } : {}) };
}

export function sameAtmosphere(a: HeroAtmosphere | undefined, b: HeroAtmosphere | undefined): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  return a.windSpeed === b.windSpeed && a.weatherCode === b.weatherCode && a.windGust === b.windGust && a.windDirection === b.windDirection && a.cloudCover === b.cloudCover;
}
