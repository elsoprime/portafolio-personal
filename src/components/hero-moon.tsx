'use client';

import { useEffect, useState } from 'react';
import { coastVars } from '@/lib/hero-fx';
import { cssVars } from '@/lib/css-vars';
import { getHeroScene, subscribeHeroScene } from '@/lib/hero-scene-store';
import type { MoonSky } from '@/lib/moon-sky';

type Shown = { sky: MoonSky; visibility: number; mask: string };

const MINUTE = 6e4;
const percent = (fraction: number): string => `${(fraction * 100).toFixed(2)}%`;

/**
 * The real moon of Ancud on the hero (stage B2, odd/tasks/b-luna-real.md): the full-moon picture on the arc of `moonSky` (B1), its phase
 * cut by an SVG mask (moon-phase-mask.ts) and a still column of light on the water under it. Shown only at night (t > 0.75, the gate of
 * the night cast) with the moon above the horizon and the weather letting it through (`moonVisibility`); otherwise nothing is rendered,
 * so its image is never requested by day or on a moonless night, and without JavaScript nothing appears. It follows the clock once a
 * minute, with no animation. In development `?luna=<phase>` (or `llena`) forces it at the apex of the arc with that phase.
 */
export function HeroMoon() {
  const [shown, setShown] = useState<Shown | null>(null);

  useEffect(() => {
    const development = process.env.NODE_ENV === 'development';
    let cancelled = false;

    const update = async (): Promise<void> => {
      const scene = getHeroScene();
      if (!scene || coastVars(scene.t).myth <= 0) {
        setShown(null);
        return;
      }
      const [{ moonAtApex, moonSky, moonVisibility }, { phaseMaskUrl }, phase] = await Promise.all([
        import('@/lib/moon-sky'),
        import('@/lib/moon-phase-mask'),
        development ? import('@/lib/full-moon').then(({ parseMoonPhase }) => parseMoonPhase(window.location.search, true)) : undefined,
      ]);
      if (cancelled) return;
      const sky = phase === undefined ? moonSky(new Date()) : moonAtApex(phase);
      const visibility = moonVisibility(scene.weather);
      setShown(sky.above && visibility > 0 && sky.fraction > 0 ? { sky, visibility, mask: phaseMaskUrl(sky.fraction, sky.limbRotationDeg) } : null);
    };

    const unsubscribe = subscribeHeroScene(() => void update());
    void update();
    const timer = window.setInterval(() => void update(), MINUTE);
    return () => {
      cancelled = true;
      unsubscribe();
      window.clearInterval(timer);
    };
  }, []);

  if (!shown) return null;
  const { sky, visibility, mask } = shown;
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
      </i>
      <i className='moon-path' />
    </div>
  );
}
