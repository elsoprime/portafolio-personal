import { HERO_ASSETS } from '@/lib/hero-assets';
import { artLayout, type Size } from '@/lib/hero-layout';

/**
 * The owner's boats and the Caleuche (D8) on the water of the background, in background pixels. They are the coast layer of the
 * hero (`hero-coast.tsx`), drawn as they were designed in the lab (hero-lab/assets/coast.svg); only the placement is adapted.
 * Each box is where the painting sits on the wide (desktop) picture.
 */

export type Box = { left: number; top: number; width: number; height: number };

export const COAST = {
  /** Orange launch, moored to the left corner of the pier. */
  orange: { left: 611, top: 542, width: 170, height: 85 },
  /** Green launch (drawn mirrored), moored to the right end of the pier. */
  green: { left: 1482, top: 577, width: 143, height: 71 },
  /** The Caleuche, a ghost ship at the back of the channel; only in the last part of the night. */
  caleuche: { left: 659, top: 450, width: 130, height: 87 },
} as const satisfies Record<string, Box>;

export type CoastName = keyof typeof COAST;

/**
 * On a phone the picture is framed on the houses and shows less than half of its width, so the launches and the Caleuche are
 * moved (and the Caleuche made smaller) to stay in it: the launches in front of the pier, the Caleuche left of the houses.
 * `dx`/`dy` are background pixels, `scale` is about the box's top left corner.
 */
export const COAST_NARROW = {
  orange: { dx: 85, dy: 38, scale: 1 },
  green: { dx: 0, dy: 24, scale: 1 },
  caleuche: { dx: 34, dy: 14, scale: 0.72 },
} as const satisfies Record<CoastName, { dx: number; dy: number; scale: number }>;

/** Where a painting sits on a phone. */
export function narrowBox(name: CoastName): Box {
  const box = COAST[name];
  const { dx, dy, scale } = COAST_NARROW[name];
  return { left: box.left + dx, top: box.top + dy, width: box.width * scale, height: box.height * scale };
}

/** The part of the background (source pixels) a hero of this size shows: horizontally what is not cropped, vertically from the top to the picture's bottom edge. */
export function visibleWindow(hero: Size): Box {
  const art = artLayout(hero, HERO_ASSETS);
  const left = Math.max(0, -art.x / art.scale);
  const right = Math.min(HERO_ASSETS.width, (hero.width - art.x) / art.scale);
  return { left, top: 0, width: right - left, height: HERO_ASSETS.height };
}
