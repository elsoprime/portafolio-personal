import type { HeroAssets } from '@/types/hero';
import { HERO_FRAMING, hotspotRect, type Size } from '@/lib/hero-layout';

/**
 * Entering a house is a CSS zoom of the picture toward it (S5). This computes the transform for the hero: the zoom
 * grows from the middle of the house box (through `artLayout`), then moves the house to where the panel leaves it free:
 * the right of the screen next to the left panel on a desktop, the top part above the bottom sheet on a phone.
 */
export const ZOOM = {
  /** Share of the hero height the house should fill once entered, desktop and phone. */
  fill: 0.5,
  fillNarrow: 0.26,
  minScale: 1.6,
  maxScale: 3.4,
  /** Where the middle of the house ends up, as a share of the hero: desktop (x clamped between the two) and phone. */
  desktop: { y: 0.46, minX: 0.6, maxX: 0.85 },
  narrow: { x: 0.5, y: 0.28 },
  /** Phones: the bottom sheet covers this share of the hero from the bottom, so the picture may lift off the bottom edge up to there. */
  sheet: 0.58,
} as const;

export type HouseZoom = {
  /** Transform origin and the house centre (px, relative to the hero). */
  originX: number;
  originY: number;
  /** Shift applied after the scale, px. */
  translateX: number;
  translateY: number;
  scale: number;
};

type Geometry = Pick<HeroAssets, 'width' | 'height' | 'houses'>;

const clamp = (min: number, value: number, max: number): number => Math.max(min, Math.min(value, max));

/**
 * `transform: translate(T) scale(s)` with this origin keeps the zoomed hero covering the viewport: T may only move the edges up to the
 * viewport edge. `hidden` is how much of the far edge (right or bottom) may lift off it because something else covers that part.
 */
function coverShift(wanted: number, origin: number, size: number, scale: number, hidden = 0): number {
  return clamp(-(scale - 1) * (size - origin) - hidden, wanted, (scale - 1) * origin);
}

export function houseZoom(hero: Size, assets: Geometry, index: number, framing = HERO_FRAMING): HouseZoom {
  const rect = hotspotRect(hero, assets, index, framing);
  const originX = rect.x + rect.width / 2;
  const originY = rect.y + rect.height / 2;
  const narrow = hero.width <= framing.narrowMax;
  const scale = clamp(ZOOM.minScale, (hero.height * (narrow ? ZOOM.fillNarrow : ZOOM.fill)) / rect.height, ZOOM.maxScale);
  const targetX = narrow ? hero.width * ZOOM.narrow.x : clamp(hero.width * ZOOM.desktop.minX, originX, hero.width * ZOOM.desktop.maxX);
  const targetY = hero.height * (narrow ? ZOOM.narrow.y : ZOOM.desktop.y);
  return {
    originX,
    originY,
    scale,
    translateX: coverShift(targetX - originX, originX, hero.width, scale),
    translateY: coverShift(targetY - originY, originY, hero.height, scale, narrow ? hero.height * ZOOM.sheet : 0),
  };
}
