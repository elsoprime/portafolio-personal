import { WeatherDataSchema, type Weather } from './weather';

/** Client-side refresh of the live weather from `/api/clima`; every failure keeps the last good value (the caller ignores null). */

export const WEATHER_REFRESH_MS = 15 * 60_000;

/** The `/api/clima` body, or null when it is not a valid weather payload. */
export function parseLiveWeather(body: unknown): Weather | null {
  const parsed = WeatherDataSchema.safeParse(body);
  return parsed.success ? parsed.data : null;
}

type Fetcher = (input: string, init: { cache: 'no-store'; signal?: AbortSignal }) => Promise<Response>;

export async function fetchLiveWeather(fetcher: Fetcher = fetch, signal?: AbortSignal): Promise<Weather | null> {
  try {
    const response = await fetcher('/api/clima', { cache: 'no-store', signal });
    if (!response.ok) return null;
    const body: unknown = await response.json();
    return parseLiveWeather(body);
  } catch {
    return null;
  }
}

/** Refresh every 15 minutes, never while the tab is hidden. */
export function shouldRefreshWeather({ lastFetchedAt, now, hidden }: { lastFetchedAt: number; now: number; hidden: boolean }): boolean {
  return !hidden && now - lastFetchedAt >= WEATHER_REFRESH_MS;
}
