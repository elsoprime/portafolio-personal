import { cache } from 'react';
import { escena, type Escena } from '@/lib/atmosfera';
import { getAncudClock } from '@/lib/ancud-time';
import { env } from '@/lib/env';

/**
 * The scene of this request (server only): the home is rendered per visit (personal#45), so the sections, the bands and the footer
 * paint the visit's hour in their first frame. Same instant as the Hero and the arc clock: HERO_SCENE_NOW (dev/tests) or now.
 * One single hour for everything (owner's L9): the sections no longer walk 12 h ahead of the Hero — they all share this hour, its
 * canvas colours and its AA inks (atmosfera.ts). Once per request (React cache): every section reads the same scene.
 */
export const getPageWalk = cache(async (): Promise<Escena> => {
  const now = env.HERO_SCENE_NOW ? new Date(env.HERO_SCENE_NOW) : new Date();
  const clock = getAncudClock(now);
  return escena(clock.hour + clock.minute / 60);
});
