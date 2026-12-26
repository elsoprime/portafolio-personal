'use client';

import { useEffect } from 'react';
import { getHeroScene, subscribeHeroScene } from '@/lib/hero-scene-store';
import { loadSceneOverride } from '@/lib/load-scene-override';
import { walkLayout, type SkyPoint } from '@/lib/secciones-walk';

const place = (element: HTMLElement, point: SkyPoint): void => {
  element.style.setProperty('--ax', `${(point.x * 100).toFixed(2)}%`);
  element.style.setProperty('--ay', `${(point.y * 100).toFixed(2)}%`);
};

/**
 * Keeps the walk of the home (A, lámina v3, L25) on the hour of the arc clock: on every notice of the scene (a new minute in «Tiempo real», a
 * move of the explorer) it recomputes the layout for the rendered segments (`[data-walk]`, in page order) and rewrites their colours and
 * tone, and the bands (`[data-banda]`): their version, colours and sky (a band with an anchor keeps the fixed place the server gave its sun and
 * moon). A night band needs the moon of its instant: the ephemeris loads
 * on demand (band-sky.ts), as in the HUD. The server painted the same walk for the visit's minute, so on load nothing changes. The colours
 * are registered (@property in globals.css), so they ease over 0.8 s, and change at once with reduced motion.
 */
export function WalkFollower() {
  useEffect(() => {
    let run = 0;
    const apply = (): void => {
      const scene = getHeroScene();
      if (!scene || scene.clockMinutes === undefined || scene.sunrise === undefined || scene.sunset === undefined) return;
      const segments = Array.from(document.querySelectorAll<HTMLElement>('[data-walk]'));
      const layout = walkLayout(scene.clockMinutes / 60, { sunrise: scene.sunrise, sunset: scene.sunset }, segments.map((element) => element.dataset.walk ?? ''));
      segments.forEach((element, index) => {
        const segment = layout.segments[index];
        if (!segment) return;
        element.style.setProperty('--from', segment.from);
        element.style.setProperty('--to', segment.to);
        element.dataset.tone = segment.tone;
      });

      const nights: Array<{ element: HTMLElement; hour: number; anchored: boolean }> = [];
      for (const band of layout.bands) {
        const element = document.querySelector<HTMLElement>(`[data-banda="${band.id}"]`);
        if (!element) continue;
        element.style.setProperty('--above', band.above);
        element.style.setProperty('--below', band.below);
        element.style.setProperty('--band-night', band.night.toFixed(3));
        element.dataset.version = band.version;
        if (band.sun) {
          element.dataset.astro = 'sol';
          if (!band.anchor) place(element, band.sun);
        } else nights.push({ element, hour: band.hour, anchored: band.anchor !== null });
      }
      if (nights.length === 0) return;

      const current = ++run;
      void Promise.all([import('@/components/secciones/band-sky'), loadSceneOverride(window.location.search)]).then(([{ bandInstant, nightSky }, override]) => {
        if (current !== run) return;
        for (const { element, hour, anchored } of nights) {
          const sky = nightSky(bandInstant(new Date(), hour), override?.moon);
          element.dataset.astro = sky.kind;
          if (sky.kind !== 'luna') continue;
          if (!anchored) place(element, sky);
          const source = element.querySelector('.band-luna source');
          const img = element.querySelector<HTMLImageElement>('.band-luna img');
          if (source?.getAttribute('srcset') !== sky.image.avif) source?.setAttribute('srcset', sky.image.avif);
          if (img && img.getAttribute('src') !== sky.image.webp) img.setAttribute('src', sky.image.webp);
          if (img) img.style.transform = sky.mirror ? 'scaleX(-1)' : '';
        }
      });
    };
    apply();
    return subscribeHeroScene(apply);
  }, []);
  return null;
}
