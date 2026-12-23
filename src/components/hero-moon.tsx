'use client';

import { useEffect, useState } from 'react';
import { coastVars } from '@/lib/hero-fx';
import { cssVars } from '@/lib/css-vars';
import { getHeroScene, publishHeroMoon, subscribeHeroScene } from '@/lib/hero-scene-store';
import type { MoonSky } from '@/lib/moon-sky';

type Shown = { sky: MoonSky; visibility: number; mask: string; full: boolean };

const MINUTE = 6e4;
const percent = (fraction: number): string => `${(fraction * 100).toFixed(2)}%`;

/**
 * The real moon of Ancud on the hero (stage B2, odd/tasks/b-luna-real.md): the full-moon picture on the arc of `moonSky` (B1), its phase
 * cut by an SVG mask (moon-phase-mask.ts) and a still column of light on the water under it. Shown only at night (t > 0.75, the gate of
 * the night cast) with the moon above the horizon and the weather letting it through (`moonVisibility`); otherwise nothing is rendered,
 * so its image is never requested by day or on a moonless night, and without JavaScript nothing appears. It follows the clock once a
 * minute, with no animation. In development `?luna=<phase>` (or `llena`) forces it at the apex of the arc with that phase.
 * Stage B3: it publishes where it is and how bright (`publishHeroMoon`) for the reflection on the WebGL water, and on a full moon
 * (`isFullMoon`, or a forced phase at least as full) the Voladora crosses its disc (C6/C11, `.moon-voladora` in globals.css).
 */
export function HeroMoon() {
  const [shown, setShown] = useState<Shown | null>(null);

  useEffect(() => {
    const development = process.env.NODE_ENV === 'development';
    let cancelled = false;
    // Only the latest update may draw: an earlier one still waiting for its chunks (a slider focus notifies just before the new time) must not
    // put back the moon of the time it started with.
    let latest = 0;

    const update = async (): Promise<void> => {
      const run = ++latest;
      const scene = getHeroScene();
      const myth = scene ? coastVars(scene.t).myth : 0;
      if (!scene || myth <= 0) {
        setShown(null);
        publishHeroMoon(null);
        return;
      }
      const [{ moonAtApex, moonSky, moonVisibility }, { phaseMaskUrl }, { FULL_MOON_FRACTION, isFullMoon, parseMoonPhase }] = await Promise.all([
        import('@/lib/moon-sky'),
        import('@/lib/moon-phase-mask'),
        import('@/lib/full-moon'),
      ]);
      if (cancelled || run !== latest) return;
      const now = new Date();
      const phase = parseMoonPhase(window.location.search, development);
      const sky = phase === undefined ? moonSky(now) : moonAtApex(phase);
      const visibility = moonVisibility(scene.weather);
      if (!sky.above || visibility <= 0 || sky.fraction <= 0) {
        setShown(null);
        publishHeroMoon(null);
        return;
      }
      const full = phase === undefined ? isFullMoon(now) : sky.fraction >= FULL_MOON_FRACTION;
      setShown({ sky, visibility, mask: phaseMaskUrl(sky.fraction, sky.limbRotationDeg), full });
      // The same light as the static column (`--moon-lit` under the `--myth` of `.moon`), as wide as it: 2.6 diameters.
      publishHeroMoon({ x: sky.x, lit: sky.fraction * visibility * myth, width: sky.diameter * 2.6 });
    };

    const unsubscribe = subscribeHeroScene(() => void update());
    void update();
    const timer = window.setInterval(() => void update(), MINUTE);
    return () => {
      cancelled = true;
      publishHeroMoon(null);
      unsubscribe();
      window.clearInterval(timer);
    };
  }, []);

  if (!shown) return null;
  const { sky, visibility, mask, full } = shown;
  return (
    <div
      className='moon'
      style={cssVars({
        '--moon-x': percent(sky.x),
        '--moon-y': percent(sky.y),
        '--moon-d': percent(sky.diameter),
        '--moon-sight': visibility,
        '--moon-lit': (sky.fraction * visibility).toFixed(3),
      })}
    >
      <i className='moon-glow'>
        <i className='moon-disc' style={{ maskImage: `url("${mask}")`, WebkitMaskImage: `url("${mask}")` }} />
        {full ? (
          <i className='moon-crossing'>
            <i className='moon-voladora' />
          </i>
        ) : null}
      </i>
      <i className='moon-path' />
    </div>
  );
}
