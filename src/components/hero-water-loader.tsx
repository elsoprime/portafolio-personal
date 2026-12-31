'use client';

import { useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import { useAfterPaint } from '@/components/use-after-paint';
import { useReducedMotion } from '@/components/use-reduced-motion';
import { loadSceneOverride } from '@/lib/load-scene-override';

/** The water is its own chunk: it is fetched after first paint, so the first JavaScript only carries this small loader. */
const HeroWater = dynamic(() => import('@/components/hero-water').then((module) => module.HeroWater), { ssr: false });

/** Where the new hero exists (hero-v2.tsx): with `?hero=v2` on a desktop its own water replaces this one, so this one is never created. */
const DESKTOP = '(min-width: 901px)';

/**
 * Mounts the WebGL water once the page has painted and is idle, and never with reduced motion (no canvas at all then). With the development
 * `?hero=v2` preview on a desktop it stays unmounted: the page keeps a single WebGL context, the V2 water's (Cielo Vivo V2 PR 02c, C2). In
 * production the override always resolves to nothing, so the water mounts as before.
 */
export function HeroWaterLoader() {
  const ready = useAfterPaint();
  const reduced = useReducedMotion();
  const [replaced, setReplaced] = useState<boolean | null>(null);
  useEffect(() => {
    void loadSceneOverride(window.location.search).then((override) => setReplaced(override?.hero === 'v2' && window.matchMedia(DESKTOP).matches));
  }, []);
  return ready && !reduced && replaced === false ? <HeroWater /> : null;
}
