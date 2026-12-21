import type { HeroPhase } from '@/types/hero';

/**
 * How the three backgrounds (day, tarde, night) blend for a scene time `t` (0 = day, 0.5 = dawn or dusk, 1 = night,
 * see `sceneTime` in `ancud-time.ts`). Dawn and dusk both use the "tarde" picture: the sky is the golden-hour one.
 *
 * The pictures are three different skies (the sun sits in a different place in each), so a straight crossfade shows two
 * half-suns and a muddy middle. The blend is therefore eased: each half of the day holds one picture for the first
 * third and the other for the last third, and only the middle third crosses over. The ends and the exact middle are unchanged.
 */

export type PhaseWeights = Record<HeroPhase, number>;

const clamp01 = (n: number): number => Math.min(1, Math.max(0, Number.isFinite(n) ? n : 0));

/** Where the crossfade starts and ends inside each half of the day (0..1 of the half). */
const CROSS_FROM = 0.4;
const CROSS_TO = 0.6;

/** Smoothstep over the crossing band: 0 before it, 1 after it, 0.5 in the middle. */
export function easeBlend(x: number): number {
  const u = clamp01((clamp01(x) - CROSS_FROM) / (CROSS_TO - CROSS_FROM));
  return u * u * (3 - 2 * u);
}

/** Share of each picture; always sums to 1. */
export function phaseWeights(t: number): PhaseWeights {
  const x = clamp01(t);
  if (x <= 0.5) {
    const blend = easeBlend(2 * x);
    return { day: 1 - blend, tarde: blend, night: 0 };
  }
  const blend = easeBlend(2 * x - 1);
  return { day: 0, tarde: 1 - blend, night: blend };
}

/**
 * Opacity of each stacked image so the result equals `phaseWeights`: "day" is the opaque bottom, "tarde" fades in over it
 * and "night" over both (blending an opaque layer at `a` over what is below gives `a` of it and `1 - a` of the rest).
 */
export function phaseOpacities(t: number): Record<Exclude<HeroPhase, 'day'>, number> {
  const x = clamp01(t);
  return { tarde: x <= 0.5 ? easeBlend(2 * x) : 1, night: x <= 0.5 ? 0 : easeBlend(2 * x - 1) };
}

/** How dark the middle of a crossfade gets at most (0..1 of black-blue over the picture). */
const DIP_MAX = 0.3;

/**
 * A veil over the picture that is darkest at the exact middle of each crossfade and gone wherever one picture holds. Two different skies
 * mixed half and half show a ghost of both suns and a muddy (greenish at dusk) glow; dipping the brightness through the middle hides
 * most of it, like the sky passing through twilight, and costs nothing at rest.
 */
export function blendDip(t: number): number {
  const x = clamp01(t);
  const blend = x <= 0.5 ? easeBlend(2 * x) : easeBlend(2 * x - 1);
  return DIP_MAX * 4 * blend * (1 - blend);
}

/** The picture that weighs most: the one to load first (ties go to the earlier one of day, tarde, night). */
export function dominantPhase(t: number): HeroPhase {
  const { day, tarde, night } = phaseWeights(t);
  if (day >= tarde && day >= night) return 'day';
  return tarde >= night ? 'tarde' : 'night';
}
