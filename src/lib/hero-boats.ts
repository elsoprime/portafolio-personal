import type { Rect } from '@/lib/hero-layout';

/**
 * The two launches of the hero (stage lanchas-realistas, odd/tasks/lanchas-realistas.md, D1): the yellow one in front on the left, the green
 * one far off in the channel, in 1921 x 819 picture px, on free water away from every bird route, the HUD and the moon's column (S1; the
 * zones are guarded by hero-boats.test.ts). The sprites come from scripts/hero-assets.mjs (LAUNCHES), levelled: their waterline is a row.
 */
/** Where a boat is drawn, in picture px: left edge and width of the hull, the row of its waterline, and the hero aspect (width / height) it needs. */
export type BoatPlacement = { minAspect: number; x: number; width: number; waterline: number };

export type HeroBoat = {
  name: 'lancha-amarilla' | 'lancha-verde';
  /**
   * Its placements, from the narrowest hero that shows it: a wider hero shows more of the picture's left, so a placement further left (and
   * bigger) fits whole there; the stylesheet switches them by container aspect (`.lancha` in globals.css). Narrower than the first, it is hidden.
   */
  placements: readonly BoatPlacement[];
  /** The published sprite: its size and the row of its waterline, in sprite px (the hull goes on under it, clipped on the stage). */
  sprite: { width: number; height: number; waterline: number };
  /**
   * The swell (L11: «se ve muy estática»): heave up and down by `heave` picture px, pitch by `pitch` degrees about the middle of the waterline,
   * a quarter out of step, over `period` seconds each way. The far boat moves less; the periods are not multiples, so the two never sync.
   */
  swell: { heave: number; pitch: number; period: number };
};

/**
 * The yellow launch (L16: «muy pequeña ... que los cisnes puedan estar tranquilos»): the swans, the small one and the chick reach left to
 * x 560 (the small swan's wake; hero-boats.test.ts follows them through their swim), so the launch ends short of it, on the open water left of
 * them, and needs the picture's left in view: from 16:9 (1920 x 1080, a 1440 x 810 window) at 1.3 times its first size (258 px, waterline 765),
 * from 1.95 (a 1920 x 950 browser window, a 1366 x 657 laptop) at 1.7 times (340 px, lower: waterline 785, closer to the camera). On narrower
 * heroes (1440 x 900 is 1.6) whole it would cover the swans' water, so it is hidden, never moved toward them.
 */
export const HERO_BOATS = [
  {
    name: 'lancha-amarilla',
    placements: [
      { minAspect: 16 / 9, x: 291, width: 258, waterline: 765 },
      { minAspect: 1.95, x: 209, width: 340, waterline: 785 },
    ],
    sprite: { width: 800, height: 382, waterline: 354 },
    swell: { heave: 3.5, pitch: 1.2, period: 3.7 },
  },
  // The green launch: its sprite is cut along its own bottom (L26, `contour` in LAUNCHES): level at the fenders' bottom amidships (its waterline
  // row) and rising with the hull toward the stern and the rudder, with a foam line along the cut, so it meets the water from bow to stern and
  // the whole green band shows. Nothing of it is under the cut, so the stage does not clip it (globals.css).
  { name: 'lancha-verde', placements: [{ minAspect: 0, x: 645, width: 130, waterline: 545 }], sprite: { width: 640, height: 341, waterline: 340 }, swell: { heave: 1.75, pitch: 0.6, period: 5.3 } },
] as const satisfies readonly HeroBoat[];

/** The reflection: the hull mirrored about its waterline and squashed to this share of its height, like the lab's boats (coast.svg). */
export const REFLECTION_SCALE = 0.43;

/**
 * The box that clips the hull at the waterline reaches this share of the hull's height above it and of its width to each side, so the swell
 * never lifts the mast or the funnel, nor swings the bow or the stern, out of it.
 */
export const BOAT_MARGIN = { top: 0.1, side: 0.015 };

/**
 * Where a boat sits in one of its placements, in picture px: its box (`left`, `width`, and from `top` down to the waterline, `height`), the hull
 * plus BOAT_MARGIN; and the sprite inside it, as shares of the box (`image`: left, width and height; `below`: how far it goes on under the
 * waterline, clipped there).
 */
export function boatGeometry(boat: HeroBoat, at: BoatPlacement): { left: number; width: number; top: number; height: number; image: { left: number; width: number; height: number; below: number } } {
  const scale = at.width / boat.sprite.width;
  const hull = boat.sprite.waterline * scale;
  const width = at.width * (1 + 2 * BOAT_MARGIN.side);
  const height = hull * (1 + BOAT_MARGIN.top);
  return {
    left: at.x - at.width * BOAT_MARGIN.side,
    width,
    top: at.waterline - height,
    height,
    image: { left: (at.width * BOAT_MARGIN.side) / width, width: at.width / width, height: (boat.sprite.height * scale) / height, below: ((boat.sprite.height - boat.sprite.waterline) * scale) / height },
  };
}

/** The picture area a boat covers: its box (the hull never leaves it) and the reflection, its box mirrored about the waterline and squashed. */
export function boatRect(boat: HeroBoat, at: BoatPlacement): Rect {
  const g = boatGeometry(boat, at);
  return { x: g.left, y: g.top, width: g.width, height: g.height * (1 + REFLECTION_SCALE) };
}
