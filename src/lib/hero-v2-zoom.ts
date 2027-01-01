import { heroV2Layout } from '@/lib/hero-v2-layout';
import { HERO_V2_ASSETS } from '@/lib/hero-v2-assets';
import { ZOOM, type HouseZoom } from '@/lib/house-zoom';
import type { Size } from '@/lib/hero-layout';

const clamp = (min: number, value: number, max: number): number => Math.max(min, Math.min(value, max));

/** The D4 house box of the V2 hero in hero pixels: the master's box through the single transform (hero-v2-layout.ts). */
export function heroV2HouseRect(hero: Size, index: number): { x: number; y: number; width: number; height: number } {
  const box = HERO_V2_ASSETS.houses[index];
  if (!box) throw new Error(`no house ${index}`);
  const layout = heroV2Layout(hero.width, hero.height);
  const { x, y } = layout.point(box.x, box.y);
  return { x, y, width: box.width * layout.scale, height: box.height * layout.scale };
}

/**
 * Where the room's warm veil starts in the V2 hero, as a fraction of the D4 box of the yellow house (index 1): the centre of its lit balcony window (L4).
 * Measured on the 3840 night master (`noche-parcial-3840`, scale 3840/4637) inside that box: the warm pixels (r > 170, r > b + 70) of the window's panes span
 * x 0.506-0.611 and y 0.365-0.523 of the box (the balcony slab hides the rest), so the centre is (0.5585, 0.444). The production hero keeps `light` of kitchen-entry.ts.
 */
export const HERO_V2_LIGHT = { x: 0.5585, y: 0.444 } as const;

/**
 * Entering a house of the V2 hero (PR 03, D1): the same zoom as the current hero (`ZOOM` of house-zoom.ts: fill, limits and where the house lands)
 * but on the house box of the 4637 x 2608 frame, applied to `.hero-v2` with the same five variables. Desktop only (V2 has no phone), so the phone branch
 * does not exist. `translate(T) scale(s)` about the origin keeps the picture covering the hero: T may only move the edges up to the viewport edge.
 */
export function heroV2Zoom(hero: Size, index: number): HouseZoom {
  const rect = heroV2HouseRect(hero, index);
  const originX = rect.x + rect.width / 2;
  const originY = rect.y + rect.height / 2;
  const scale = clamp(ZOOM.minScale, (hero.height * ZOOM.fill) / rect.height, ZOOM.maxScale);
  const targetX = clamp(hero.width * ZOOM.desktop.minX, originX, hero.width * ZOOM.desktop.maxX);
  const targetY = hero.height * ZOOM.desktop.y;
  const shift = (wanted: number, origin: number, size: number): number => clamp(-(scale - 1) * (size - origin), wanted, (scale - 1) * origin);
  return { originX, originY, scale, translateX: shift(targetX - originX, originX, hero.width), translateY: shift(targetY - originY, originY, hero.height) };
}
