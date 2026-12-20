/**
 * Night life of the hero, in the coordinates of the background (1921 x 819 source pixels): the twinkling stars. The Caleuche and the
 * brujos are the owner's designs (D8, D14), part of the coast layer (hero-coast.tsx).
 */
import { HERO_ASSETS } from '@/lib/hero-assets';

export type Star = { x: number; y: number; r: number };

/** Small deterministic generator, so the server and the client agree on the stars. */
function lcg(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 16807) % 2147483647;
    return state / 2147483647;
  };
}

/** Highest row the sky is clear in the whole width: the hills of the islands start below it. */
export const SKY_BOTTOM = 330;

/** Stars over the open sky (above the hills of the islands), on top of the ones baked in the background. */
export function nightStars(count = 56, seed = 11): Star[] {
  const rnd = lcg(seed);
  return Array.from({ length: count }, () => ({
    x: Math.round(rnd() * HERO_ASSETS.width),
    y: Math.round(10 + rnd() * (SKY_BOTTOM - 20)),
    r: Number((0.9 + rnd() * 1.4).toFixed(1)),
  }));
}
