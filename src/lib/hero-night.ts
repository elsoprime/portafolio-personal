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

/**
 * Where the still figures stand (render pixels, bottom centre) and how big they are drawn. The Pincoya and the Trauco
 * stand on small rock skerries in the bay, in front of the horizon (never over the mountain or the sky): see `mythBox`.
 */
export const MYTH_PLACES = {
  caleuche: { y: 374, scale: 1.1, period: 110, offset: 25 },
  pincoya: { x: 1232, y: 378, scale: 0.5, period: 70, offset: 20 },
  /** Peeks over `rock`, which hides its legs: `y` is where its feet would be, `rock` the rock's bottom centre and scale. */
  trauco: { x: 905, y: 366, scale: 0.45, period: 40, offset: 4, rock: { y: 370, scale: 0.75 } },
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
