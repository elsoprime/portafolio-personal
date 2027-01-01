'use client';

import { useEffect, useRef, useState } from 'react';
import { useReducedMotion } from '@/components/use-reduced-motion';
import { getHeroScene, subscribeHeroScene } from '@/lib/hero-scene-store';
import { HERO_V2_ASSETS } from '@/lib/hero-v2-assets';
import { TWINKLE_HZ, nightLevels, starGlow, starLight, twinkleStep } from '@/lib/hero-v2-night';
import { NIGHT_GALAXY, NIGHT_STARS } from '@/lib/hero-v2-night-data';
import { loadSceneOverride } from '@/lib/load-scene-override';

const MINUTE = 6e4;
const { width: W, height: H } = HERO_V2_ASSETS;
/** The rows of the master the stars' canvas covers: every one of the 22 stars is above row 920. */
const STARS_ROWS = 930;
/** The light added to a star: cold white, the lab's. */
const LIGHT = '235,244,255';
const pct = (value: number, total: number): string => `${(value / total) * 100}%`;

type Levels = { opacity: number; twinkle: number };

/**
 * The night of the partial night (Cielo Vivo V2, PR 05, N2 with the lunar attenuation of N4): one layer in the scene's frame, above the master and below the sun, the moon and the water (it is inside the scene's own layer, so
 * it fades with it). `hero-v2.tsx` mounts it, as its own chunk, only when the scene is the partial night with a clear, windy or cloudy sky and no electricity (`nightEligible`); nothing is requested before that, and not the
 * band either while the sun leaves the sky no darkness (opacity 0).
 *  - The band: the lab's Milky Way cropped to its rectangle (`NIGHT_GALAXY`), screen blend, its opacity 0.041 x darkness x (1 - A)^1.65 (`nightLevels`) from the raw sun and moon of the instant `v2SkyState` gives, once a minute and on every
 *    change the HUD publishes. Until PR 06 separates the clouds, the master's own cover the band and the stars: a mask from the lab's cloud layer (D1) on the band, and each star weighed by how open it is.
 *  - The twinkle: a single 2D canvas with the 22 painted stars (seed 74109), at 15 Hz, each with its own cycle of 3 to 9 s. Only light is added, at the star's fixed position and radius, under a screen blend; the painted image is never filtered.
 *    The canvas is drawn at the scale it is served at (frame width x pixel ratio, never above the master's).
 *  - Pauses: the HUD's pause, a hidden tab and the hero out of view stop the loop, leaving the last frame; with reduced motion it never starts. There is no other timer, and the still band stays.
 */
export function HeroV2Night() {
  const reduced = useReducedMotion();
  const [levels, setLevels] = useState<Levels | null>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const twinkle = useRef(0);

  useEffect(() => {
    let cancelled = false;
    // Only the latest update may set the levels (an earlier one still waiting for its chunk must not put back the sky of the time it started with).
    let latest = 0;
    const update = async (): Promise<void> => {
      const run = ++latest;
      const hero = getHeroScene();
      if (!hero) return;
      const [sky, override] = await Promise.all([import('@/lib/hero-v2-sky'), loadSceneOverride(window.location.search)]);
      if (cancelled || run !== latest) return;
      const phase = sky.parseMoonPhase(window.location.search, process.env.NODE_ENV === 'development');
      const { night } = sky.v2SkyState(new Date(), { scene: 'noche-parcial', weather: hero.weather, t: hero.t, minutes: hero.minutes, phase, moonAltitude: override?.moonAltitude });
      const next = nightLevels(night);
      twinkle.current = next.twinkle;
      setLevels((previous) => (previous && previous.opacity === next.opacity && previous.twinkle === next.twinkle ? previous : next));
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

  const twinkling = levels !== null && levels.twinkle > 0;
  useEffect(() => {
    const element = canvas.current;
    const context = element?.getContext('2d');
    if (!element || !context || reduced || !twinkling) return;
    const hero = document.getElementById('hero');
    const origin = performance.now();
    let scale = 1;
    let timer = 0;

    const draw = (): void => {
      const seconds = twinkleStep((performance.now() - origin) / 1000) / TWINKLE_HZ;
      context.setTransform(scale, 0, 0, scale, 0, 0);
      for (const [x, y, v, bg, open] of NIGHT_STARS) {
        context.clearRect(x - 4, y - 4, 9, 9);
        const alpha = starGlow(starLight(x, y, seconds, twinkle.current) * open, v, bg);
        if (alpha <= 0.002) continue;
        const glow = context.createRadialGradient(x + 0.5, y + 0.5, 0, x + 0.5, y + 0.5, 3);
        glow.addColorStop(0, `rgba(${LIGHT},${alpha})`);
        glow.addColorStop(1, `rgba(${LIGHT},0)`);
        context.fillStyle = glow;
        context.fillRect(x - 3, y - 3, 7, 7);
      }
    };
    const running = (): boolean => !document.hidden && hero?.dataset.offscreen !== 'true' && getHeroScene()?.paused !== true;
    const tick = (): void => {
      timer = 0;
      draw();
      if (running()) timer = window.setTimeout(tick, 1000 / TWINKLE_HZ);
    };
    const sync = (): void => {
      window.clearTimeout(timer);
      timer = 0;
      if (running()) tick();
    };
    // Resizing the backing store clears it: refit to the served scale and draw the frame again, running or not.
    const refit = (): void => {
      scale = Math.min(1, (element.clientWidth * window.devicePixelRatio) / W);
      element.width = Math.max(1, Math.round(W * scale));
      element.height = Math.max(1, Math.round(STARS_ROWS * scale));
      draw();
    };
    refit();
    const fit = new ResizeObserver(refit);
    fit.observe(element);
    const unsubscribe = subscribeHeroScene(sync);
    const watch = new MutationObserver(sync);
    if (hero) watch.observe(hero, { attributes: true, attributeFilter: ['data-offscreen'] });
    document.addEventListener('visibilitychange', sync);
    sync();
    return () => {
      window.clearTimeout(timer);
      fit.disconnect();
      watch.disconnect();
      unsubscribe();
      document.removeEventListener('visibilitychange', sync);
    };
  }, [reduced, twinkling]);

  if (!levels) return null;
  const { x, y, width, height, file, mask } = NIGHT_GALAXY;
  return (
    <div className='hero-v2-night'>
      {levels.opacity > 0 ? (
        // A decorative texture placed by percentages of the frame, like the scene's own pictures: next/image has no say here.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          className='hero-v2-night-band'
          src={`/hero/v2/${file}`}
          width={width}
          height={height}
          alt=''
          decoding='async'
          draggable={false}
          style={{ left: pct(x, W), top: pct(y, H), width: pct(width, W), height: pct(height, H), opacity: levels.opacity, maskImage: `url(/hero/v2/${mask})`, WebkitMaskImage: `url(/hero/v2/${mask})` }}
        />
      ) : null}
      {twinkling ? <canvas ref={canvas} className='hero-v2-night-stars' /> : null}
    </div>
  );
}
