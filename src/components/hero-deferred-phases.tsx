'use client';

import { HeroPicture } from '@/components/hero-picture';
import { useAfterPaint } from '@/components/use-after-paint';
import type { HeroLayerName } from '@/lib/hero-image';
import type { HeroPhase } from '@/types/hero';

/** The renders of the other times of day: mounted (and so downloaded) after first paint, so only the current one is on the LCP path. */
export function HeroDeferredPhases({ layer, phases }: { layer: HeroLayerName; phases: readonly HeroPhase[] }) {
  const ready = useAfterPaint();
  if (!ready) return null;
  return phases.map((phase) => (
    <div className='phase' data-phase={phase} key={phase}>
      <HeroPicture layer={layer} phase={phase} />
    </div>
  ));
}
