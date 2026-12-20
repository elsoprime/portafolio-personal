'use client';

import { useEffect } from 'react';

const REDUCED = '(prefers-reduced-motion: reduce)';
const MOUSE = '(hover: hover) and (pointer: fine)';

/**
 * Two small behaviours of the hero scene, written as attributes and variables on `.hero` (no React state):
 *  - `data-offscreen`: set while the hero is out of view, so the CSS animations stop;
 *  - `--px` / `--py` (-1..1): where the pointer is, for the few-pixel parallax between the picture layers.
 *    Only with a mouse (not touch), without reduced motion and while the scene is not paused.
 */
export function HeroMotion() {
  useEffect(() => {
    const hero = document.getElementById('hero');
    if (!hero) return;

    const visibility = new IntersectionObserver(([entry]) => {
      hero.dataset.offscreen = String(entry ? !entry.isIntersecting : false);
    });
    visibility.observe(hero);

    const reduced = window.matchMedia(REDUCED);
    const mouse = window.matchMedia(MOUSE);
    let frame = 0;
    const set = (x: number, y: number): void => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        hero.style.setProperty('--px', x.toFixed(3));
        hero.style.setProperty('--py', y.toFixed(3));
      });
    };
    const onMove = (event: PointerEvent): void => {
      if (event.pointerType !== 'mouse' || reduced.matches || !mouse.matches || hero.dataset.motion === 'paused') return;
      const rect = hero.getBoundingClientRect();
      set(((event.clientX - rect.left) / rect.width) * 2 - 1, ((event.clientY - rect.top) / rect.height) * 2 - 1);
    };
    const onLeave = (): void => set(0, 0);
    hero.addEventListener('pointermove', onMove);
    hero.addEventListener('pointerleave', onLeave);
    return () => {
      visibility.disconnect();
      cancelAnimationFrame(frame);
      hero.removeEventListener('pointermove', onMove);
      hero.removeEventListener('pointerleave', onLeave);
      hero.style.removeProperty('--px');
      hero.style.removeProperty('--py');
    };
  }, []);
  return null;
}
