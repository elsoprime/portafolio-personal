import type { Rect } from '@/lib/hero-layout';

/**
 * The boats of the hero (stage lanchas-realistas, odd/tasks/lanchas-realistas.md): the yellow launch in front on the left (D1), the launch ANCUD
 * seen from astern beside the green stilt house (T3, S6) and the sailboat far off in the channel, where the green launch was (T5, L40), in 1921 x
 * 819 picture px, on free water away from every bird route and the HUD (S1; the zones are guarded by hero-boats.test.ts). The sprites come from
 * scripts/hero-assets.mjs (LAUNCHES), levelled: their waterline is a row.
 */
/**
 * Where a boat is drawn, in picture px: left edge and width of the hull, the row of its waterline, and the hero aspect (width / height) it needs;
 * with `maxHeight`, only on desktop heroes (wider than 900 CSS px) at most that many CSS px tall.
 */
export type BoatPlacement = { minAspect: number; maxHeight?: number; x: number; width: number; waterline: number };

export type HeroBoat = {
  name: 'lancha-amarilla' | 'lancha-ancud' | 'velero';
  /**
   * Its placements, from the narrowest hero that shows it: a wider hero shows more of the picture's left, so a placement further left (and
   * bigger) fits whole there; the stylesheet switches them by container aspect (`.lancha` in globals.css). Narrower than the first, it is hidden.
   * A placement with `maxHeight` is switched by container height instead (the sailboat's on short desktops).
   */
  placements: readonly BoatPlacement[];
  /** The published sprite: its size and the row of its waterline, in sprite px (the hull goes on under it, clipped on the stage). */
  sprite: { width: number; height: number; waterline: number };
  /**
   * The swell (L11: «se ve muy estática»): heave up and down by `heave` picture px, pitch by `pitch` degrees about the middle of the waterline,
   * a quarter out of step, over `period` seconds each way. The far boat moves less; the periods are not multiples, so the two never sync.
   */
  swell: { heave: number; pitch: number; period: number };
  /**
   * How far the reflection reaches under the waterline, as a share of the boat's box height, when it must stop short of REFLECTION_SCALE (the
   * stylesheet clips it there): ANCUD's would reach into the birds' water under it.
   */
  reflection?: number;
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
  /*
   * ANCUD (T3, S6, D7; L45: «calcular correctamente el tamaño respecto al entorno»), seen from astern, right of the green stilt house and in front
   * of the second group of houses, above the birds' water (y 690 from x 1380). Its size from the scene (day.webp, picture px):
   * - the green house: its door is 51.6 px tall (y 477.7-529.3), 2.0 m, so 25.8 px/m at its piles' waterline (y 607); its railing (25.7 px, 1.0 m)
   *   and the door's width (20.7 px, 0.8 m) agree;
   * - the yellow launch (owner approved, L33): its wheelhouse is 180 of its sprite's 800 px, 58 px at 258 px wide, 1.9 m: 30.5 px/m at y 765;
   * - between the two, at ANCUD's waterline (y 676): 25.8 + (676 - 607) / (765 - 607) x 4.7 = 27.9 px/m. (Read as a pinhole view with the
   *   horizon at the far shore, y 536, the scale would double from the house to y 676; the illustration is not drawn that way: the second group
   *   of houses, 18 px higher, is half the size of the green one, and the yellow launch would be 3 m long. Hence the scene's own gradient.)
   * A Chiloé working launch of 2.7 m beam is then 75 px at the gunwale, which is 562 of the sprite's 634 source px (the fender and the tyre hang
   * outside it): 84 px wide. The owner found it small (L47: «El de Ancud un poco más grande»), so it is 1.2 times that: 100 px wide (gunwale 89 px,
   * 3.2 m at 27.9 px/m). Above the water it stands 125 px; the owner's art draws the wheelhouse low for its beam, 40 px above the deck. «ANCUD»
   * is 8.7 px tall, 11.4 CSS px at 1920 x 1080. The swell is gentler than the yellow launch's, on its own period; the reflection stops at y 688
   * (`reflection`). Its box spans x 1554.5-1657.5: whole on screen from aspect 1.58 (1440 x 900 is 1.6); 1024 x 768 (1.33) and phones would cut
   * it, so it is hidden there (globals.css). At night the moon's column (to x 1602) may pass behind it (odd/tasks,
   * «Dónde va el bote de popa»).
   */
  {
    name: 'lancha-ancud',
    placements: [{ minAspect: 1.58, x: 1556, width: 100, waterline: 676 }],
    sprite: { width: 400, height: 511, waterline: 502 },
    swell: { heave: 1.2, pitch: 0.5, period: 4.3 },
    reflection: 0.09,
  },
  /*
   * The sailboat (T5, L40), on the green launch's water (waterline 545), on every screen, levelled and cut like the yellow launch (L49, L51:
   * shear 0.115 along its red bottom, a straight cut 25 px under it, a band of red from stern to bow; LAUNCHES): the stage clips it at the
   * waterline, with a sailboat-only 1 % fade (globals.css). Its masthead stands 1.25 times its width above the water, and
   * every x of the channel is under the hero copy on desktops, so its size is set by the buttons and the hint above it:
   * - 116 px wide (hull 98 px, x 658-757, about centred on C's 710), the masthead at y 399: at 1440 x 900 the buttons end at screen y 430 (picture 391),
   *   the sprite starts at 438. At C's footprint (hull 130 px) its sails rose to y 359, behind «Abrir consola» and GitHub.
   * - On desktop heroes under 900 px tall (1366 x 768, 1024 x 768, 1440 x 810...) that size meets the buttons, and at 1024 x 768 the sails are
   *   under the hint too (it ends at screen y 432, picture 461): there it is 60 px wide (hull 51 px, x 683-734, same centre and waterline), the
   *   masthead at y 470, 9 screen px under the hint with room for the swell. (At 1366 x 768 alone 70 px would do; one size covers both.)
   * e2e/hero-boats.spec.ts measures it against the copy at 1440 x 900, 1920 x 1080, 1920 x 950, 390 x 844, 1366 x 768 and 1024 x 768.
   */
  {
    name: 'velero',
    placements: [
      { minAspect: 0, x: 658, width: 116, waterline: 545 },
      { minAspect: 0, maxHeight: 899, x: 683.2, width: 60, waterline: 545 },
    ],
    sprite: { width: 480, height: 622, waterline: 603 },
    swell: { heave: 1.75, pitch: 0.6, period: 5.3 },
  },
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

/** The picture area a boat covers: its box (the hull never leaves it) and the reflection, its box mirrored about the waterline and squashed (and clipped, `reflection`). */
export function boatRect(boat: HeroBoat, at: BoatPlacement): Rect {
  const g = boatGeometry(boat, at);
  return { x: g.left, y: g.top, width: g.width, height: g.height * (1 + Math.min(REFLECTION_SCALE, boat.reflection ?? REFLECTION_SCALE)) };
}
