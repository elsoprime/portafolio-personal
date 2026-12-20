/**
 * Night life of the hero, in the coordinates of the background (1921 x 819 source pixels): the twinkling stars and the
 * mythology of Chiloé (D5: brujo chilote, Voladora, Pincoya, Trauco; no Imbunche, no broom witches). The Caleuche is the
 * owner's painting (D8), part of the coast layer (hero-coast.tsx), not a silhouette here.
 * The schedules (period, offset, visible share) come from the scene they replace; the stylesheet animates them.
 */
import { HERO_ASSETS } from '@/lib/hero-assets';

export type Star = { x: number; y: number; r: number; delay: number; duration: number };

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
    delay: Number((rnd() * 6).toFixed(1)),
    duration: Number((2.5 + rnd() * 4).toFixed(1)),
  }));
}

export type Flyer = { id: string; shape: 'brujo' | 'voladora'; y: number; scale: number; period: number; offset: number; direction: 1 | -1 };

/** Figures crossing the sky: each is on screen for about half of its period. */
export const FLYERS = [
  { id: 'brujo-1', shape: 'brujo', y: 135, scale: 0.84, period: 30, offset: 3, direction: 1 },
  { id: 'voladora', shape: 'voladora', y: 70, scale: 0.96, period: 24, offset: 13, direction: -1 },
  { id: 'brujo-2', shape: 'brujo', y: 34, scale: 0.6, period: 37, offset: 22, direction: -1 },
] as const satisfies readonly Flyer[];

/** Viewbox of each silhouette, to place it by its bottom centre. */
export const SHAPE_BOX = {
  brujo: { width: 100, height: 40 },
  voladora: { width: 100, height: 40 },
  pincoya: { width: 60, height: 60 },
  trauco: { width: 30, height: 50 },
} as const;

/**
 * Where the still figures stand (background pixels, bottom centre) and how big they are drawn. The Pincoya and the Trauco
 * stand on small rock skerries in the open water of the bay between the island and the houses, in front of the horizon
 * (`HERO_ASSETS.horizon`, never over the hills or the sky): see `mythBox`.
 */
export const MYTH_PLACES = {
  pincoya: { x: 560, y: 606, scale: 0.6, period: 70, offset: 20 },
  /** Peeks over `rock`, which hides its legs: `y` is where its feet would be, `rock` the rock's bottom centre and scale. */
  trauco: { x: 705, y: 578, scale: 0.55, period: 40, offset: 4, rock: { y: 584, scale: 0.8 } },
} as const;

/** Viewbox of the skerry the Trauco hides behind (`ROCK` in myth-paths.ts). */
export const ROCK_BOX = { width: 60, height: 20 } as const;

export type Box = { x: number; y: number; width: number; height: number };

/** Box (render pixels, top left) of a silhouette drawn `scale` times its viewbox with its bottom centre at `(x, y)`. */
export function mythBox(size: { width: number; height: number }, x: number, y: number, scale: number): Box {
  const { width, height } = size;
  return { x: x - (width * scale) / 2, y: y - height * scale, width: width * scale, height: height * scale };
}

/** Boxes of everything that stands on the skerries: the Pincoya, the Trauco and its rock. Their tops must be under the horizon. */
export function mythStandingBoxes(): Record<'pincoya' | 'trauco' | 'rock', Box> {
  const { pincoya, trauco } = MYTH_PLACES;
  return {
    pincoya: mythBox(SHAPE_BOX.pincoya, pincoya.x, pincoya.y, pincoya.scale),
    trauco: mythBox(SHAPE_BOX.trauco, trauco.x, trauco.y, trauco.scale),
    rock: mythBox(ROCK_BOX, trauco.x, trauco.rock.y, trauco.rock.scale),
  };
}
