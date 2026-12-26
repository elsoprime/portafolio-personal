import { getAncudClock, moonPhase } from '@/lib/ancud-time';
import { HUD_SPRITES, moonSprite, type HudImage } from '@/lib/hud-assets';
import { moonSky } from '@/lib/moon-sky';
import { skyArc, type SkyPoint } from '@/lib/secciones-walk';

/**
 * The night sky over a band of the home (L25): the real moon of that instant, with the owner's HUD sprite of its phase mirrored for Ancud,
 * where it is on its arc between its rise and its set; the stars when it is below the horizon or nearly new (the dim sprite). It needs the
 * ephemeris (moon-sky.ts → astro.ts): the server calls it for the first paint and the client updater loads it with a dynamic import, so it
 * stays out of the page's initial JavaScript, as in the HUD.
 */
export type NightSky = ({ kind: 'luna'; image: HudImage; mirror: boolean } & SkyPoint) | { kind: 'estrellas' };

/**
 * The instant of scene hour `sceneHour` (decimal, may pass 24) on the Ancud day of `now`: the band's moment of the walk. From the start of
 * `now`'s minute, so the server and the client place the moon the same within that minute.
 */
export function bandInstant(now: Date, sceneHour: number): Date {
  const clock = getAncudClock(now);
  const minute = Math.floor(now.getTime() / 60_000) * 60_000;
  return new Date(minute + Math.round((sceneHour * 60 - (clock.hour * 60 + clock.minute)) * 60_000));
}

/** `forcedPhase`: the development `?luna` (0 new … 0.5 full), drawn at the apex like the Hero's moon. */
export function nightSky(instant: Date, forcedPhase?: number): NightSky {
  const sky = forcedPhase === undefined ? moonSky(instant) : null;
  const sprite = moonSprite(forcedPhase ?? moonPhase(instant));
  if (sprite.dim || (sky && !sky.above)) return { kind: 'estrellas' };
  const image = HUD_SPRITES.lunas[sprite.index - 1] ?? HUD_SPRITES.sol;
  return { kind: 'luna', image, mirror: sprite.mirror, ...skyArc(sky ? sky.progress : 0.5) };
}
