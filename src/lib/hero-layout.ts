import type { HeroAssets, HeroBox } from '@/types/hero';

/**
 * Where the render sits in the hero, and where the houses land on it. The picture is not a plain `object-fit: cover`:
 * on a phone the render (2.35:1) is a thin band, so covering the tall hero would crop away most of the four houses.
 * Instead the picture is sized so the houses fill most of the width, anchored to the bottom, with the sky continuing
 * above it. On wide screens that size is the cover size, so it is `cover` there.
 *
 * `artLayout` is the reference for the stylesheet (`.hero-art` in globals.css computes the same thing with container
 * query units, so the server-rendered page needs no JavaScript to be framed); e2e compares the two.
 */

export const HERO_FRAMING = {
  /** Share of the hero width the four houses fill at most: 0.8 makes the picture 208 % of the hero width on a phone (the lab: 212vw), the widest that still shows the orange launch (left edge x 624) and the four house boxes (right edge x 1537) whole. */
  houseFit: 0.8,
  /** Where the middle of the houses sits, as a share of the hero width on wide screens. With the lab's anchor (60 % of the picture at 60 % of the screen) the picture starts 276 px left of a 1440 px hero and the green launch (right edge at x 1688) is in frame. */
  focusX: 0.61,
  /** The same on narrow screens: a phone shows about x 619-1542 of the picture (the lab: 609-1515) with the Caleuche, both launches and every house in frame. */
  focusXNarrow: 0.594,
  /** Up to this viewport width the narrow focus is used (the stylesheet's mobile breakpoint). */
  narrowMax: 900,
  /** The `.hero` container never gets shorter than this (globals.css: height max(700px, 100vh)), so the picture's
   * aspect-scaled `sizes` floor: below it the viewport height no longer describes what is rendered. */
  minHeroHeight: 700,
  /** Narrow screens only: px kept free under the picture, for the HUD (about 200 px tall there): the launches moored in front of the pier must not hide behind it. */
  insetNarrow: 210,
  /** When the picture is taller than the hero, this share of the overflow is cropped from the top (the rest from the bottom). */
  cropTop: 0.6,
} as const;

export type Size = { width: number; height: number };
export type Rect = { x: number; y: number; width: number; height: number };
type Geometry = Pick<HeroAssets, 'width' | 'height' | 'houses'>;

/** The four houses as one block: its left and right edge (source px) and its middle as a share of the render width. */
export function houseCluster(assets: Geometry): { left: number; right: number; center: number } {
  const left = Math.min(...assets.houses.map((house) => house.x));
  const right = Math.max(...assets.houses.map((house) => house.x + house.width));
  return { left, right, center: (left + right) / 2 / assets.width };
}

const clamp = (min: number, value: number, max: number): number => Math.max(min, Math.min(value, max));

/** Size and position (px, relative to the hero) of the picture for a hero of size `hero`. */
export function artLayout(hero: Size, assets: Geometry, framing = HERO_FRAMING): Rect & { scale: number } {
  const aspect = assets.width / assets.height;
  const cluster = houseCluster(assets);
  const cover = Math.max(hero.width, hero.height * aspect);
  const fit = (hero.width * framing.houseFit * assets.width) / (cluster.right - cluster.left);
  const width = Math.max(hero.width, Math.min(cover, fit));
  const height = width / aspect;
  const narrow = hero.width <= framing.narrowMax;
  const focus = narrow ? framing.focusXNarrow : framing.focusX;
  const inset = narrow ? framing.insetNarrow : 0;
  const x = clamp(hero.width - width, focus * hero.width - cluster.center * width, 0);
  const spare = hero.height - height;
  const y = Math.max(spare - inset, Math.min(0, spare) * framing.cropTop);
  return { x, y, width, height, scale: width / assets.width };
}

/** A house box as percentages of the picture: the hotspot is positioned inside the picture box, so it follows it at any size. */
export function hotspotPercent(box: HeroBox, assets: Pick<HeroAssets, 'width' | 'height'>): { left: number; top: number; width: number; height: number } {
  return {
    left: (box.x / assets.width) * 100,
    top: (box.y / assets.height) * 100,
    width: (box.width / assets.width) * 100,
    height: (box.height / assets.height) * 100,
  };
}

/** A house box in px relative to the hero (through `artLayout`). */
export function hotspotRect(hero: Size, assets: Geometry, index: number, framing = HERO_FRAMING): Rect {
  const art = artLayout(hero, assets, framing);
  const box = assets.houses[index];
  if (!box) throw new RangeError(`no house ${index}`);
  return { x: art.x + box.x * art.scale, y: art.y + box.y * art.scale, width: box.width * art.scale, height: box.height * art.scale };
}
