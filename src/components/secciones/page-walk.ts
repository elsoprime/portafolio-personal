import { cache } from 'react';
import { approximateSunHours, getAncudClock } from '@/lib/ancud-time';
import { env } from '@/lib/env';
import { walkLayout, type WalkLayout } from '@/lib/secciones-walk';
import { getSiteContext } from '@/lib/site';
import { fetchAncudWeather } from '@/lib/weather';

/** The footer is the last segment of the walk. */
export const FOOTER_SEGMENT = 'pie';

export type PageWalk = { ids: string[]; layout: WalkLayout };

/**
 * The walk of this request (server only): the home is rendered per visit (personal#45), so the sections, the bands and the footer paint the
 * visit's hour in their first frame. Same instant and sun hours as the Hero and the arc clock: HERO_SCENE_NOW (dev/tests) or now, Open-Meteo's
 * sunrise and sunset or the seasonal approximation. Once per request (React cache): every section reads the same walk.
 */
export const getPageWalk = cache(async (): Promise<PageWalk> => {
  const [{ sections }, weather] = await Promise.all([getSiteContext(), fetchAncudWeather()]);
  const now = env.HERO_SCENE_NOW ? new Date(env.HERO_SCENE_NOW) : new Date();
  const clock = getAncudClock(now);
  const sun = weather ? { sunrise: weather.sunrise, sunset: weather.sunset } : approximateSunHours(clock);
  const ids = [...sections.map((section) => section.id), FOOTER_SEGMENT];
  return { ids, layout: walkLayout(clock.hour + clock.minute / 60, sun, ids) };
});
