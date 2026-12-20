'use client';

import dynamic from 'next/dynamic';
import { useAfterPaint } from '@/components/use-after-paint';
import { useReducedMotion } from '@/components/use-reduced-motion';

/** The water is its own chunk: it is fetched after first paint, so the first JavaScript only carries this small loader. */
const HeroWater = dynamic(() => import('@/components/hero-water').then((module) => module.HeroWater), { ssr: false });

/** Mounts the WebGL water once the page has painted and is idle, and never with reduced motion (no canvas at all then). */
export function HeroWaterLoader() {
  const ready = useAfterPaint();
  const reduced = useReducedMotion();
  return ready && !reduced ? <HeroWater /> : null;
}
