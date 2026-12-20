import type { HeroPhase } from '@/types/hero';

/**
 * How the three renders (day, tarde, night) blend for a scene time `t` (0 = day, 0.5 = dawn or dusk, 1 = night,
 * see `sceneTime` in `ancud-time.ts`). Dawn and dusk both use the "tarde" render: the sky is the golden-hour one.
 */

export type PhaseWeights = Record<HeroPhase, number>;

const clamp01 = (n: number): number => Math.min(1, Math.max(0, Number.isFinite(n) ? n : 0));

/** Share of each render in the picture; always sums to 1. */
export function phaseWeights(t: number): PhaseWeights {
  const x = clamp01(t);
  if (x <= 0.5) return { day: 1 - 2 * x, tarde: 2 * x, night: 0 };
  return { day: 0, tarde: 2 - 2 * x, night: 2 * x - 1 };
}

/**
 * Opacity of each stacked image so the result equals `phaseWeights`: "day" is the opaque bottom, "tarde" fades in over it
 * and "night" over both (blending an opaque layer at `a` over what is below gives `a` of it and `1 - a` of the rest).
 */
export function phaseOpacities(t: number): Record<Exclude<HeroPhase, 'day'>, number> {
  const x = clamp01(t);
  return { tarde: Math.min(1, 2 * x), night: Math.max(0, 2 * x - 1) };
}

/** The render that weighs most: the one to load first (ties go to the earlier one of day, tarde, night). */
export function dominantPhase(t: number): HeroPhase {
  const { day, tarde, night } = phaseWeights(t);
  if (day >= tarde && day >= night) return 'day';
  return tarde >= night ? 'tarde' : 'night';
}
