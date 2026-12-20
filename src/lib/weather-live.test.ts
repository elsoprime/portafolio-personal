import { describe, expect, it, vi } from 'vitest';
import { WEATHER_REFRESH_MS, fetchLiveWeather, parseLiveWeather, shouldRefreshWeather } from './weather-live';

const payload = { temperature: 12.8, state: 'llovizna', windSpeed: 8.8, isDay: false, sunrise: 6.25, sunset: 21.4 };

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
}

describe('parseLiveWeather', () => {
  it('accepts what /api/clima returns', () => {
    expect(parseLiveWeather(payload)).toEqual(payload);
  });

  it.each([
    ['null', null],
    ['an error body', { error: 'weather_unavailable' }],
    ['an unknown state', { ...payload, state: 'tormenta' }],
    ['a temperature as text', { ...payload, temperature: '12.8' }],
    ['a missing sunset', { ...payload, sunset: undefined }],
  ])('returns null for %s', (_name, body) => {
    expect(parseLiveWeather(body)).toBeNull();
  });
});

describe('fetchLiveWeather', () => {
  it('asks /api/clima and returns the parsed weather', async () => {
    const fetcher = vi.fn(() => Promise.resolve(jsonResponse(payload)));
    expect(await fetchLiveWeather(fetcher)).toEqual(payload);
    expect(fetcher).toHaveBeenCalledWith('/api/clima', expect.objectContaining({ cache: 'no-store' }));
  });

  it('returns null on 503, on invalid JSON, on an invalid body and on a network error', async () => {
    expect(await fetchLiveWeather(() => Promise.resolve(jsonResponse({ error: 'weather_unavailable' }, 503)))).toBeNull();
    expect(await fetchLiveWeather(() => Promise.resolve(new Response('<html>', { status: 200 })))).toBeNull();
    expect(await fetchLiveWeather(() => Promise.resolve(jsonResponse({ nope: 1 })))).toBeNull();
    expect(await fetchLiveWeather(() => Promise.reject(new TypeError('offline')))).toBeNull();
  });
});

describe('shouldRefreshWeather', () => {
  it('refreshes after 15 minutes, only while the page is visible', () => {
    expect(WEATHER_REFRESH_MS).toBe(15 * 60_000);
    expect(shouldRefreshWeather({ lastFetchedAt: 0, now: WEATHER_REFRESH_MS - 1, hidden: false })).toBe(false);
    expect(shouldRefreshWeather({ lastFetchedAt: 0, now: WEATHER_REFRESH_MS, hidden: false })).toBe(true);
    expect(shouldRefreshWeather({ lastFetchedAt: 0, now: WEATHER_REFRESH_MS * 3, hidden: true })).toBe(false);
  });
});
