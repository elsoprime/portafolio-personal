'use client';

import { useEffect, useState } from 'react';
import { HeroPicture } from '@/components/hero-picture';
import { useAfterPaint } from '@/components/use-after-paint';
import { phaseWeights } from '@/lib/hero-phase';
import { getHeroScene, sceneInteracted, subscribeHeroScene } from '@/lib/hero-scene-store';
import type { HeroPhase } from '@/types/hero';

/**
 * The backgrounds of the other times of day, on demand: one is mounted (and so downloaded) after first paint, and only once it
 * weighs in the blend (`phaseWeights` > 0) or the visitor first touches the time slider, which prefetches them so a drag does not
 * flash. Once mounted it stays. Until then only the current one is on the network.
 */
export function HeroDeferredPhases({ phases }: { phases: readonly HeroPhase[] }) {
  const ready = useAfterPaint();
  const [wanted, setWanted] = useState<readonly HeroPhase[]>([]);
  useEffect(() => {
    const update = (): void => {
      const scene = getHeroScene();
      const weights = scene ? phaseWeights(scene.t) : null;
      setWanted((previous) => {
        const next = phases.filter((phase) => previous.includes(phase) || sceneInteracted() || (weights?.[phase] ?? 0) > 0);
        return next.length === previous.length ? previous : next;
      });
    };
    update();
    return subscribeHeroScene(update);
  }, [phases]);
  if (!ready) return null;
  return wanted.map((phase) => (
    <div className='phase' data-phase={phase} key={phase}>
      <HeroPicture phase={phase} />
    </div>
  ));
}
