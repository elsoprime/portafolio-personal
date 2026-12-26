'use client';

import { useEffect, useState } from 'react';
import { cssVars } from '@/lib/css-vars';
import { getHeroScene, subscribeHeroScene } from '@/lib/hero-scene-store';
import type { SunSky } from '@/lib/sun-sky';

const MINUTE = 6e4;
const percent = (fraction: number): string => `${(fraction * 100).toFixed(3)}%`;

/**
 * The sun of Ancud on the hero (G-2 B, odd/tasks/g2-cielo-sol.md): a disc and a halo in CSS at the place `sunSky` gives for the instant, cut by
 * the skyline (`.sun` in globals.css). The server renders it for its own instant (`initial`, null at night), so without JavaScript the page
 * already shows the sun; the client then keeps it once a minute with the ephemeris loaded on demand (as hero-moon.tsx), following the
 * scene minute of the HUD in explorer mode (D6) and the scene's weather (D7). By night (scene time 1) it renders nothing and loads nothing.
 */
export function HeroSun({ initial }: { initial: SunSky | null }) {
  const [sky, setSky] = useState(initial);

  useEffect(() => {
    let cancelled = false;
    // Only the latest update may draw: an earlier one still waiting for its chunk must not put back the sun of the time it started with.
    let latest = 0;

    const update = async (): Promise<void> => {
      const run = ++latest;
      const scene = getHeroScene();
      if (!scene) return;
      if (scene.t >= 1) {
        setSky(null);
        return;
      }
      const { ancudInstant, sunSky } = await import('@/lib/sun-sky');
      if (cancelled || run !== latest) return;
      const now = new Date();
      setSky(sunSky(scene.minutes === undefined ? now : ancudInstant(now, scene.minutes), { weather: scene.weather }));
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

  if (!sky) return null;
  return (
    <div
      className='sun'
      style={cssVars({
        '--sun-x': percent(sky.x),
        '--sun-y': percent(sky.y),
        '--sun-warm': sky.warmth.toFixed(3),
        '--sun-halo': sky.halo.toFixed(3),
        '--sun-disc': sky.disc.toFixed(3),
      })}
    >
      <i className='sun-halo' />
      <i className='sun-disc' />
    </div>
  );
}
