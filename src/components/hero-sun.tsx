'use client';

import { useEffect, useState } from 'react';
import { cssVars } from '@/lib/css-vars';
import { getHeroScene, subscribeHeroScene } from '@/lib/hero-scene-store';
import type { SunSky, TextBox } from '@/lib/sun-sky';

const MINUTE = 6e4;
/**
 * The copy's text as drawn now, one box per line, as fractions of the picture (the box of `.layer-back`, which the sun layer shares): the picture is
 * framed by the viewport and the copy is sized by it, so no fixed geometry fits every layout. Undefined while the copy is not in the page.
 */
function measureCopy(): TextBox[] | undefined {
  const picture = document.querySelector('#escena .layer-back')?.getBoundingClientRect();
  const copy = document.querySelector('.hero-copy');
  if (!picture || picture.width === 0 || !copy) return undefined;
  const boxes: TextBox[] = [];
  for (const selector of ['.kicker', '.title', '.headline', '.desc', '.hint']) {
    const element = copy.querySelector(selector);
    if (!element || getComputedStyle(element).display === 'none') continue;
    const range = document.createRange();
    range.selectNodeContents(element);
    for (const r of range.getClientRects()) {
      if (r.width > 1 && r.height > 1) boxes.push({ x0: (r.left - picture.left) / picture.width, y0: (r.top - picture.top) / picture.height, x1: (r.right - picture.left) / picture.width, y1: (r.bottom - picture.top) / picture.height });
    }
  }
  return boxes.length > 0 ? boxes : undefined;
}

/** A fraction of the picture as a plain percent number: globals.css reads it as cqw/cqh in `translate` (no unit here). */
const percent = (fraction: number): string => (fraction * 100).toFixed(3);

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
      // On a phone the arc is drawn at 55 % of its climb (globals.css, D5): the copy is dimmed by the displayed place.
      const arc = window.matchMedia('(max-width: 900px)').matches ? 0.55 : 1;
      setSky(sunSky(scene.minutes === undefined ? now : ancudInstant(now, scene.minutes), { weather: scene.weather, boxes: measureCopy(), arc }));
    };

    const unsubscribe = subscribeHeroScene(() => void update());
    void update();
    const timer = window.setInterval(() => void update(), MINUTE);
    // The copy moves with the window and slides in on load (`.load-in`): measure it again when either settles.
    const remeasure = (): void => void update();
    window.addEventListener('resize', remeasure);
    document.addEventListener('animationend', remeasure, true);
    return () => {
      cancelled = true;
      window.removeEventListener('resize', remeasure);
      document.removeEventListener('animationend', remeasure, true);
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
