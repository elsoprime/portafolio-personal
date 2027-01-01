'use client';

import { useEffect, useState } from 'react';
import { cssVars } from '@/lib/css-vars';
import { getHeroScene, subscribeHeroScene } from '@/lib/hero-scene-store';
import { HERO_V2_ASSETS, type HeroV2Scene } from '@/lib/hero-v2-assets';
import type { V2Sun } from '@/lib/hero-v2-sky';
import type { TextBox } from '@/lib/sun-sky';

const MINUTE = 6e4;
const { width: W, height: H } = HERO_V2_ASSETS;

/**
 * The copy's text as drawn now, one box per line, in master widths (x and y over the frame's width, the unit `v2Sun` measures the halo's distance in): the frame is the PR 01 one, so it follows the
 * viewport and the copy is sized by it. Undefined while the copy is not in the page.
 */
function measureCopy(): TextBox[] | undefined {
  const frame = document.querySelector('.hero-v2 > .hero-v2-frame')?.getBoundingClientRect();
  const copy = document.querySelector('.hero-copy');
  if (!frame || frame.width === 0 || !copy) return undefined;
  const boxes: TextBox[] = [];
  for (const selector of ['.kicker', '.title', '.headline', '.desc', '.hint']) {
    const element = copy.querySelector(selector);
    if (!element || getComputedStyle(element).display === 'none') continue;
    const range = document.createRange();
    range.selectNodeContents(element);
    for (const r of range.getClientRects()) {
      if (r.width > 1 && r.height > 1) boxes.push({ x0: (r.left - frame.left) / frame.width, y0: (r.top - frame.top) / frame.width, x1: (r.right - frame.left) / frame.width, y1: (r.bottom - frame.top) / frame.width });
    }
  }
  return boxes.length > 0 ? boxes : undefined;
}

type Shown = { sun: V2Sun; clip: string };

/**
 * The sun of Ancud on the V2 hero (PR 02d, D-sol and D1): a halo and a disc in CSS at the place `v2Sun` gives for the instant, in the PR 01 frame and cut by the highest ridge of the six masters (`v2SkyClip`, L3), so it
 * rises behind the Corcovado and sets behind the west shore. The halo is warm by altitude and dims near the copy; the disc fades out inside the painted light of the master (D1: no second disc on it). The
 * ephemeris loads on demand and the sun follows the scene minute of the HUD in explorer mode and the scene's weather, once a minute like production (hero-sun.tsx). By night (scene time 1) it renders nothing.
 */
export function HeroV2Sun({ scene }: { scene: HeroV2Scene }) {
  const [shown, setShown] = useState<Shown | null>(null);

  useEffect(() => {
    let cancelled = false;
    // Only the latest update may draw: an earlier one still waiting for its chunk must not put back the sun of the time it started with.
    let latest = 0;

    const update = async (): Promise<void> => {
      const run = ++latest;
      const hero = getHeroScene();
      if (!hero) return;
      if (hero.t >= 1) {
        setShown(null);
        return;
      }
      const sky = await import('@/lib/hero-v2-sky');
      if (cancelled || run !== latest) return;
      const { sun } = sky.v2SkyState(new Date(), { scene, weather: hero.weather, t: hero.t, minutes: hero.minutes, boxes: measureCopy() });
      setShown(sun && { sun, clip: sky.v2SkyClip() });
    };

    const unsubscribe = subscribeHeroScene(() => void update());
    void update();
    const timer = window.setInterval(() => void update(), MINUTE);
    // The copy moves with the window and slides in on load: measure it again when either settles.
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
  }, [scene]);

  if (!shown) return null;
  const { sun, clip } = shown;
  return (
    <div
      className='hero-v2-sun'
      data-scene={scene}
      style={{
        clipPath: clip,
        ...cssVars({
          '--x': ((sun.x / W) * 100).toFixed(3),
          '--y': ((sun.y / H) * 100).toFixed(3),
          '--warm': sun.warmth.toFixed(3),
          '--halo': sun.halo.toFixed(3),
          '--disc': sun.disc.toFixed(3),
        }),
      }}
    >
      <i className='hero-v2-sun-halo' />
      <i className='hero-v2-sun-disc' />
    </div>
  );
}
