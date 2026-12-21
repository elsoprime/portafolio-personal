import { WeatherDataSchema, type Weather } from './weather';

/** Client-side refresh of the live weather from `/api/clima`; every failure returns null and the caller keeps the last good value. */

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
