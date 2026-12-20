import { fetchAncudWeather, WEATHER_REVALIDATE_SECONDS } from '@/lib/weather';

// Route Handlers are not cached by default (Next 16). The upstream fetch is cached 15 minutes by the
// data cache (`next.revalidate`); the response is cacheable by the CDN for the same time. A 503 is never cached.
// No input parameters: nothing to parse from the request.
export async function GET() {
  const weather = await fetchAncudWeather();
  if (!weather) {
    return Response.json({ error: 'weather_unavailable' }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }
  return Response.json(weather, {
    headers: {
      'Cache-Control': `public, s-maxage=${WEATHER_REVALIDATE_SECONDS}, stale-while-revalidate=${WEATHER_REVALIDATE_SECONDS}`,
    },
  });
}
