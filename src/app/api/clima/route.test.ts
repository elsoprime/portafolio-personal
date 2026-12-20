import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock(import('@/lib/weather'), async (importOriginal) => ({ ...(await importOriginal()), fetchAncudWeather: vi.fn() }));

import { fetchAncudWeather } from '@/lib/weather';
import { GET } from './route';

const sample = { temperature: 12.8, state: 'llovizna', windSpeed: 8.8, isDay: false, sunrise: 6.25, sunset: 21.5 } as const;

afterEach(() => {
  vi.resetAllMocks();
});

describe('GET /api/clima', () => {
  it('returns the weather as JSON, cacheable for 15 minutes', async () => {
    vi.mocked(fetchAncudWeather).mockResolvedValue(sample);

    const response = await GET();

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(sample);
    expect(response.headers.get('cache-control')).toBe('public, s-maxage=900, stale-while-revalidate=900');
  });

  it('returns 503 weather_unavailable, uncached, when there is no weather', async () => {
    vi.mocked(fetchAncudWeather).mockResolvedValue(null);

    const response = await GET();

    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: 'weather_unavailable' });
    expect(response.headers.get('cache-control')).toBe('no-store');
  });
});
