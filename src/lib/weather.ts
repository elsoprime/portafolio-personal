import { z } from 'zod';
import { ANCUD, parseLocalHour } from './ancud-time';

/**
 * Open-Meteo weather for Ancud, mapped to the artboard's six scene states.
 *
 * Weather is not essential content: any failure (network, non-2xx, invalid JSON, schema mismatch)
 * returns null in every environment and logs a warning without response data.
 * Credit: Open-Meteo (CC BY 4.0), shown in the footer.
 */

import { WEATHER_STATES } from './weather-states';

export { WEATHER_LABELS, WEATHER_STATES } from './weather-states';
export const WeatherStateSchema = z.enum(WEATHER_STATES);
export type WeatherState = z.infer<typeof WeatherStateSchema>;

/** Wind speed (km/h, 10 m) from which clear or cloudy skies become `viento` (Beaufort 6, strong breeze). */
export const WIND_THRESHOLD_KMH = 40;

/**
 * WMO weather code -> scene state:
 *
 * | WMO code                         | Meaning                          | State      |
 * | -------------------------------- | -------------------------------- | ---------- |
 * | 0, 1                             | clear, mainly clear              | despejado  |
 * | 2, 3                             | partly cloudy, overcast          | nublado    |
 * | 45, 48                           | fog, rime fog                    | niebla     |
 * | 51, 53, 55, 56, 57               | drizzle, freezing drizzle        | llovizna   |
 * | 61, 63, 65, 66, 67               | rain, freezing rain              | lluvia     |
 * | 80, 81, 82                       | rain showers                     | lluvia     |
 * | 71, 73, 75, 77, 85, 86           | snow (no snow in the scene)      | lluvia     |
 * | 95, 96, 99                       | thunderstorm (no storm state)    | lluvia     |
 * | any other code                   | unknown                          | nublado    |
 *
 * Snow and thunderstorms have no state in the artboard; `lluvia` is the closest (grey, heavy,
 * precipitating). Wind override: with a state of `despejado` or `nublado` and wind at or above
 * WIND_THRESHOLD_KMH the state is `viento`; fog and precipitation keep their state.
 */
const CODE_STATES: Readonly<Record<number, WeatherState>> = {
  0: 'despejado',
  1: 'despejado',
  2: 'nublado',
  3: 'nublado',
  45: 'niebla',
  48: 'niebla',
  51: 'llovizna',
  53: 'llovizna',
  55: 'llovizna',
  56: 'llovizna',
  57: 'llovizna',
  61: 'lluvia',
  63: 'lluvia',
  65: 'lluvia',
  66: 'lluvia',
  67: 'lluvia',
  71: 'lluvia',
  73: 'lluvia',
  75: 'lluvia',
  77: 'lluvia',
  80: 'lluvia',
  81: 'lluvia',
  82: 'lluvia',
  85: 'lluvia',
  86: 'lluvia',
  95: 'lluvia',
  96: 'lluvia',
  99: 'lluvia',
};

export function weatherState(code: number, windKmh: number): WeatherState {
  const base = CODE_STATES[code] ?? 'nublado';
  if ((base === 'despejado' || base === 'nublado') && windKmh >= WIND_THRESHOLD_KMH) return 'viento';
  return base;
}

/**
 * The atmosphere fields (PR 04), all optional and each checked on its own: a value out of range (or of another type) leaves only that field
 * absent and the rest valid, and a body without them (an old one cached by the CDN) still parses. Units: km/h, degrees, percent.
 */
const atmosphereFields = {
  weatherCode: z.number().int().min(0).max(99).optional().catch(undefined),
  windGust: z.number().min(0).optional().catch(undefined),
  windDirection: z.number().min(0).max(360).optional().catch(undefined),
  cloudCover: z.number().min(0).max(100).optional().catch(undefined),
};

/** Domain weather of Ancud: also the body of `/api/clima`, which the browser parses with this schema. */
export const WeatherDataSchema = z.object({
  temperature: z.number(),
  state: WeatherStateSchema,
  windSpeed: z.number(),
  isDay: z.boolean(),
  sunrise: z.number(),
  sunset: z.number(),
  ...atmosphereFields,
});
export type Weather = z.infer<typeof WeatherDataSchema>;

/** Open-Meteo forecast response -> domain weather (sunrise and sunset as decimal local hours in Ancud). */
export const WeatherSchema = z
  .object({
    current: z.object({
      temperature_2m: z.number(),
      weather_code: z.number(),
      wind_speed_10m: z.number(),
      is_day: z.number(),
      wind_gusts_10m: atmosphereFields.windGust,
      wind_direction_10m: atmosphereFields.windDirection,
      cloud_cover: atmosphereFields.cloudCover,
    }),
    daily: z.object({
      sunrise: z.tuple([z.string()], z.string()),
      sunset: z.tuple([z.string()], z.string()),
    }),
  })
  .transform((raw, ctx) => {
    const sunrise = parseLocalHour(raw.daily.sunrise[0]);
    const sunset = parseLocalHour(raw.daily.sunset[0]);
    if (sunrise === null || sunset === null) {
      ctx.addIssue({ code: 'custom', message: 'sunrise or sunset is not a local timestamp', path: ['daily'] });
      return z.NEVER;
    }
    const weatherCode = atmosphereFields.weatherCode.parse(raw.current.weather_code);
    return {
      temperature: raw.current.temperature_2m,
      state: weatherState(raw.current.weather_code, raw.current.wind_speed_10m),
      windSpeed: raw.current.wind_speed_10m,
      isDay: raw.current.is_day === 1,
      sunrise,
      sunset,
      ...(weatherCode === undefined ? {} : { weatherCode }),
      ...(raw.current.wind_gusts_10m === undefined ? {} : { windGust: raw.current.wind_gusts_10m }),
      ...(raw.current.wind_direction_10m === undefined ? {} : { windDirection: raw.current.wind_direction_10m }),
      ...(raw.current.cloud_cover === undefined ? {} : { cloudCover: raw.current.cloud_cover }),
    } satisfies Weather;
  });

const params = new URLSearchParams({
  latitude: String(ANCUD.latitude),
  longitude: String(ANCUD.longitude),
  current: 'temperature_2m,weather_code,wind_speed_10m,wind_gusts_10m,wind_direction_10m,cloud_cover,is_day',
  wind_speed_unit: 'kmh',
  daily: 'sunrise,sunset',
  timezone: ANCUD.timeZone,
  forecast_days: '1',
});

export const OPEN_METEO_URL = `https://api.open-meteo.com/v1/forecast?${params.toString()}`;

/** Revalidation of the cached fetch: 15 minutes. */
export const WEATHER_REVALIDATE_SECONDS = 900;

export async function fetchAncudWeather(): Promise<Weather | null> {
  try {
    const response = await fetch(OPEN_METEO_URL, { next: { revalidate: WEATHER_REVALIDATE_SECONDS } });
    if (!response.ok) {
      console.warn(`[weather] Open-Meteo responded ${response.status}`);
      return null;
    }
    const parsed = WeatherSchema.safeParse(await response.json());
    if (!parsed.success) {
      console.warn(
        `[weather] Open-Meteo response did not match the schema at: ${parsed.error.issues.map((i) => i.path.join('.')).join(', ')}`,
      );
      return null;
    }
    return parsed.data;
  } catch (error) {
    console.warn(`[weather] Open-Meteo request failed (${error instanceof Error ? error.name : 'unknown error'})`);
    return null;
  }
}
