/**
 * Night life of the hero, in the coordinates of the render (1600 x 680 source pixels): the twinkling stars and the
 * mythology of Chiloé (D5: brujo chilote, Voladora, Caleuche, Pincoya, Trauco; no Imbunche, no broom witches).
 * The schedules (period, offset, visible share) come from the scene they replace; the stylesheet animates them.
 */

export type Star = { x: number; y: number; r: number; delay: number; duration: number };

/** Small deterministic generator, so the server and the client agree on the stars. */
function lcg(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 16807) % 2147483647;
    return state / 2147483647;
  };
}

/** Stars over the sky, above the cordillera (y < 300), on top of the ones baked in the render. */
export function nightStars(count = 56, seed = 11): Star[] {
  const rnd = lcg(seed);
  return Array.from({ length: count }, () => ({
    x: Math.round(rnd() * 1600),
    y: Math.round(10 + rnd() * 270),
    r: Number((0.9 + rnd() * 1.4).toFixed(1)),
    delay: Number((rnd() * 6).toFixed(1)),
    duration: Number((2.5 + rnd() * 4).toFixed(1)),
  }));
}

export type Flyer = { id: string; shape: 'brujo' | 'voladora'; y: number; scale: number; period: number; offset: number; direction: 1 | -1 };

/** Figures crossing the sky: each is on screen for about half of its period. */
export const FLYERS = [
  { id: 'brujo-1', shape: 'brujo', y: 112, scale: 0.7, period: 30, offset: 3, direction: 1 },
  { id: 'voladora', shape: 'voladora', y: 58, scale: 0.8, period: 24, offset: 13, direction: -1 },
  { id: 'brujo-2', shape: 'brujo', y: 28, scale: 0.5, period: 37, offset: 22, direction: -1 },
] as const satisfies readonly Flyer[];

/** Viewbox of each silhouette, to place it by its bottom centre. */
export const SHAPE_BOX = {
  brujo: { width: 100, height: 40 },
  voladora: { width: 100, height: 40 },
  caleuche: { width: 100, height: 46 },
  pincoya: { width: 60, height: 60 },
  trauco: { width: 30, height: 50 },
} as const;

/** Warm portholes and lanterns of the Caleuche (viewbox coordinates of its silhouette). */
export const CALEUCHE_LIGHTS = [
  [22, 39], [34, 39], [46, 39], [58, 39], [70, 39], [82, 39], [9, 29], [30.2, 4], [50.2, 1], [70.2, 9],
] as const satisfies readonly (readonly [number, number])[];

/** Where the still figures stand (render pixels, bottom centre) and how big they are drawn. */
export const MYTH_PLACES = {
  caleuche: { y: 374, scale: 1.1, period: 110, offset: 25 },
  pincoya: { x: 1262, y: 312, scale: 0.42, period: 70, offset: 20 },
  trauco: { x: 1200, y: 170, scale: 0.45, period: 40, offset: 4 },
} as const;
