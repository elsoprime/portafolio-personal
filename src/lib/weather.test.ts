import { afterEach, describe, expect, it, vi } from 'vitest';
import fixture from './__fixtures__/open-meteo-ancud.json';
import { OPEN_METEO_URL, WIND_THRESHOLD_KMH, WeatherDataSchema, WeatherSchema, fetchAncudWeather, weatherState } from './weather';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('weatherState', () => {
  const calm = 5;

  it.each([
    [0, 'despejado'],
    [1, 'despejado'],
    [2, 'nublado'],
    [3, 'nublado'],
    [45, 'niebla'],
    [48, 'niebla'],
    [51, 'llovizna'],
    [53, 'llovizna'],
    [55, 'llovizna'],
    [56, 'llovizna'],
    [57, 'llovizna'],
    [61, 'lluvia'],
    [63, 'lluvia'],
    [65, 'lluvia'],
    [66, 'lluvia'],
    [67, 'lluvia'],
    [71, 'lluvia'],
    [75, 'lluvia'],
    [77, 'lluvia'],
    [80, 'lluvia'],
    [82, 'lluvia'],
    [85, 'lluvia'],
    [86, 'lluvia'],
    [95, 'lluvia'],
    [96, 'lluvia'],
    [99, 'lluvia'],
  ] as const)('maps WMO code %i to %s in calm air', (code, state) => {
    expect(weatherState(code, calm)).toBe(state);
  });

  it('falls back to nublado for a code outside the WMO table', () => {
    expect(weatherState(42, calm)).toBe('nublado');
  });

  it('turns clear or cloudy skies into viento at or above the wind threshold', () => {
    expect(weatherState(0, WIND_THRESHOLD_KMH)).toBe('viento');
    expect(weatherState(3, WIND_THRESHOLD_KMH + 10)).toBe('viento');
    expect(weatherState(0, WIND_THRESHOLD_KMH - 1)).toBe('despejado');
  });

  it('keeps precipitation and fog over the wind', () => {
    expect(weatherState(63, 80)).toBe('lluvia');
    expect(weatherState(51, 80)).toBe('llovizna');
    expect(weatherState(45, 80)).toBe('niebla');
  });
});

describe('WeatherSchema', () => {
  it('parses the captured Open-Meteo response into the domain shape', () => {
    expect(WeatherSchema.parse(fixture)).toEqual({
      temperature: 12.8,
      state: 'llovizna',
      weatherCode: 51,
      windSpeed: 8.8,
      isDay: false,
      sunrise: 6.25,
      sunset: 21 + 29 / 60,
    });
  });

  it('rejects a response without the current block', () => {
    expect(WeatherSchema.safeParse({ ...fixture, current: undefined }).success).toBe(false);
  });

  it('rejects a wrong temperature type and an empty daily block', () => {
    expect(WeatherSchema.safeParse({ ...fixture, current: { ...fixture.current, temperature_2m: '12' } }).success).toBe(false);
    expect(WeatherSchema.safeParse({ ...fixture, daily: { sunrise: [], sunset: [] } }).success).toBe(false);
  });
});

// PR 04 (meteorology): four optional fields beside the contract; each one is range-checked on its own and dropped when invalid.
describe('WeatherSchema: optional atmosphere fields', () => {
  const withCurrent = (extra: Record<string, unknown>) => ({ ...fixture, current: { ...fixture.current, ...extra } });

  it('carries the code, gust, direction and cloud cover when present and valid', () => {
    const parsed = WeatherSchema.parse(withCurrent({ wind_gusts_10m: 80, wind_direction_10m: 270, cloud_cover: 90 }));
    expect(parsed).toMatchObject({ weatherCode: 51, windGust: 80, windDirection: 270, cloudCover: 90 });
  });

  it('accepts the range edges', () => {
    expect(WeatherSchema.parse(withCurrent({ wind_gusts_10m: 0, wind_direction_10m: 360, cloud_cover: 100 }))).toMatchObject({ windGust: 0, windDirection: 360, cloudCover: 100 });
    expect(WeatherSchema.parse(withCurrent({ wind_direction_10m: 0, cloud_cover: 0 }))).toMatchObject({ windDirection: 0, cloudCover: 0 });
  });

  it.each([
    ['wind_gusts_10m', -1, 'windGust'],
    ['wind_direction_10m', 361, 'windDirection'],
    ['wind_direction_10m', -5, 'windDirection'],
    ['cloud_cover', 101, 'cloudCover'],
    ['cloud_cover', '80', 'cloudCover'],
    ['cloud_cover', null, 'cloudCover'],
  ] as const)('drops only %s=%s and keeps the rest valid', (name, value, key) => {
    const parsed = WeatherSchema.parse(withCurrent({ wind_gusts_10m: 30, wind_direction_10m: 90, cloud_cover: 50, [name]: value }));
    expect(parsed).not.toHaveProperty(key);
    expect(parsed).toMatchObject({ temperature: 12.8, state: 'llovizna', windSpeed: 8.8 });
  });

  it('drops a weather code that is not a WMO-sized integer', () => {
    expect(WeatherSchema.parse(withCurrent({ weather_code: 3.5 }))).not.toHaveProperty('weatherCode');
    expect(WeatherSchema.parse(withCurrent({ weather_code: 100 }))).not.toHaveProperty('weatherCode');
  });

  it('leaves state, wind speed and the viento threshold as they were', () => {
    const parsed = WeatherSchema.parse(withCurrent({ weather_code: 0, wind_speed_10m: 55, wind_gusts_10m: 80, wind_direction_10m: 270, cloud_cover: 10 }));
    expect(parsed).toMatchObject({ state: 'viento', windSpeed: 55, weatherCode: 0 });
  });
});

describe('WeatherDataSchema: the /api/clima body', () => {
  const old = { temperature: 12.8, state: 'llovizna', windSpeed: 8.8, isDay: false, sunrise: 6.25, sunset: 21.4 };

  it('accepts an old body without the new fields (for example one cached by the CDN)', () => {
    expect(WeatherDataSchema.parse(old)).toEqual(old);
  });

  it('accepts the four fields, some of them, or none', () => {
    expect(WeatherDataSchema.parse({ ...old, weatherCode: 95, windGust: 80, windDirection: 270, cloudCover: 90 })).toMatchObject({ weatherCode: 95, windGust: 80 });
    expect(WeatherDataSchema.parse({ ...old, cloudCover: 40 })).toEqual({ ...old, cloudCover: 40 });
  });

  it('drops an out-of-range field without invalidating the body', () => {
    const parsed = WeatherDataSchema.parse({ ...old, windGust: -3, windDirection: 400, cloudCover: 55 });
    expect(parsed).toEqual({ ...old, cloudCover: 55 });
  });
});

describe('fetchAncudWeather', () => {
  it('requests Open-Meteo for Ancud with a 15 minute revalidation and returns the parsed weather', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(fixture));
    vi.stubGlobal('fetch', fetchMock);

    const weather = await fetchAncudWeather();

    expect(weather?.state).toBe('llovizna');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit & { next?: { revalidate?: number } }];
    const parsed = new URL(url);
    expect(`${parsed.origin}${parsed.pathname}`).toBe('https://api.open-meteo.com/v1/forecast');
    expect(url).toBe(OPEN_METEO_URL);
    expect(parsed.searchParams.get('latitude')).toBe('-41.8667');
    expect(parsed.searchParams.get('longitude')).toBe('-73.8167');
    expect(parsed.searchParams.get('current')).toBe('temperature_2m,weather_code,wind_speed_10m,wind_gusts_10m,wind_direction_10m,cloud_cover,is_day');
    expect(parsed.searchParams.get('wind_speed_unit')).toBe('kmh');
    expect(parsed.searchParams.get('daily')).toBe('sunrise,sunset');
    expect(parsed.searchParams.get('timezone')).toBe('America/Santiago');
    expect(parsed.searchParams.get('forecast_days')).toBe('1');
    expect(init.next?.revalidate).toBe(900);
  });

  it('returns null and logs a data-free warning on a non-2xx response', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({ reason: 'secret-detail' }, 500)));
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);

    expect(await fetchAncudWeather()).toBeNull();
    expect(warn).toHaveBeenCalledTimes(1);
    expect(String(warn.mock.calls[0]?.[0])).toContain('500');
    expect(String(warn.mock.calls[0]?.[0])).not.toContain('secret-detail');
  });

  it('returns null on a network error', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('fetch failed')));
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);

    expect(await fetchAncudWeather()).toBeNull();
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it('returns null on a schema mismatch without logging the payload', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({ current: { temperature_2m: 'hot-secret' } })));
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);

    expect(await fetchAncudWeather()).toBeNull();
    expect(warn).toHaveBeenCalledTimes(1);
    expect(String(warn.mock.calls[0]?.[0])).not.toContain('hot-secret');
  });

  it('returns null when the body is not JSON', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('<html>', { status: 200 })));
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);

    expect(await fetchAncudWeather()).toBeNull();
  });
});
