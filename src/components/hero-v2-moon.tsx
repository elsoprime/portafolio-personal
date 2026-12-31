'use client';

import { useEffect, useState } from 'react';
import { coastVars } from '@/lib/hero-fx';
import { cssVars } from '@/lib/css-vars';
import { getHeroScene, subscribeHeroScene } from '@/lib/hero-scene-store';
import { HERO_V2_ASSETS, type HeroV2Scene } from '@/lib/hero-v2-assets';
import type { V2Moon } from '@/lib/hero-v2-sky';

const MINUTE = 6e4;
const { width: W, height: H } = HERO_V2_ASSETS;

type Shown = { moon: V2Moon; mask: string; full: boolean; clip: string };

/**
 * The real moon on the V2 hero (PR 02d): `luna.webp` (production's picture) under the phase mask (`moon-phase-mask.ts`) with a glow that follows the lit shape, in the PR 01 frame and cut by the scene's relief.
 * Where it is and how bright come from `v2Moon`: its place from the shared map, its light from the phase AND the altitude (0 below the horizon, dimmer in twilight), the weather's attenuation table of
 * production until PR 06, and no disc inside the painted moonlight of the covered night (no second moon). Shown only in the night cast (`myth` > 0), so its image is never requested by day; without JavaScript
 * nothing appears. Once a minute, like production (hero-moon.tsx); in development `?luna=<phase>` (or `llena`) forces it at the apex of the arc. On a full moon (fraction >= .97) the Voladora crosses its disc.
 */
export function HeroV2Moon({ scene }: { scene: HeroV2Scene }) {
  const [shown, setShown] = useState<Shown | null>(null);

  useEffect(() => {
    let cancelled = false;
    // Only the latest update may draw (a slider focus notifies just before the new time): an earlier one still waiting for its chunks must not put back the moon of the time it started with.
    let latest = 0;

    const update = async (): Promise<void> => {
      const run = ++latest;
      const hero = getHeroScene();
      if (!hero || coastVars(hero.t).myth <= 0) {
        setShown(null);
        return;
      }
      const [sky, { phaseMaskUrl }] = await Promise.all([import('@/lib/hero-v2-sky'), import('@/lib/moon-phase-mask')]);
      if (cancelled || run !== latest) return;
      const phase = sky.parseMoonPhase(window.location.search, process.env.NODE_ENV === 'development');
      const { moon } = sky.v2SkyState(new Date(), { scene, weather: hero.weather, t: hero.t, minutes: hero.minutes, phase });
      setShown(moon && { moon, mask: phaseMaskUrl(moon.fraction, moon.limbRotationDeg), full: moon.fraction >= sky.FULL_MOON_FRACTION, clip: sky.v2ReliefClip(scene) });
    };

    const unsubscribe = subscribeHeroScene(() => void update());
    void update();
    const timer = window.setInterval(() => void update(), MINUTE);
    return () => {
      cancelled = true;
      unsubscribe();
      window.clearInterval(timer);
    };
  }, [scene]);

  if (!shown) return null;
  const { moon, mask, full, clip } = shown;
  return (
    <div
      className='hero-v2-moon'
      data-scene={scene}
      style={{
        clipPath: clip,
        ...cssVars({
          '--x': ((moon.x / W) * 100).toFixed(3),
          '--y': ((moon.y / H) * 100).toFixed(3),
          '--d': '2.6',
          '--sight': moon.sight.toFixed(3),
          '--lit': moon.lit.toFixed(3),
        }),
      }}
    >
      <i className='hero-v2-moon-glow'>
        <i className='hero-v2-moon-disc' style={{ maskImage: `url("${mask}")`, WebkitMaskImage: `url("${mask}")` }} />
        {full ? (
          <i className='hero-v2-moon-crossing'>
            <i className='hero-v2-moon-voladora' />
          </i>
        ) : null}
      </i>
    </div>
  );
}

/**
 * The shooting stars (production's stage D, ported): two streaks in free sky above the relief, CSS only. `.hero-v2-meteors` shows at night (`data-fx~='myth'`) with a clear or windy sky and no reduced motion, on the
 * 420 s cycle of production; the lanes are in the stylesheet (kept equal to `METEOR_LANES` of hero-v2-sky.ts by a test).
 */
export function HeroV2Meteors() {
  return (
    <div className='hero-v2-meteors' aria-hidden='true'>
      <i />
      <i />
    </div>
  );
}
