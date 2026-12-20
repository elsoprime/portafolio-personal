import { HERO_ASSETS } from '@/lib/hero-assets';
import { HERO_FRAMING, houseCluster } from '@/lib/hero-layout';
import type { HeroPhase } from '@/types/hero';

/** URLs of the hero images under `/hero/marea/` (written by `npm run hero:assets`). */

/**
 * Rendered width of the picture for the `sizes` attribute: `artLayout`'s width, in viewport units
 * (cover: the wider of the viewport and the aspect-scaled viewport height, capped at the width that fits the houses).
 */
export function heroSizes(): string {
  const aspectVh = (HERO_ASSETS.width / HERO_ASSETS.height) * 100;
  const cluster = houseCluster(HERO_ASSETS);
  const fitVw = ((HERO_FRAMING.houseFit * HERO_ASSETS.width) / (cluster.right - cluster.left)) * 100;
  return `max(100vw, min(max(100vw, ${aspectVh.toFixed(1)}vh), ${fitVw.toFixed(1)}vw))`;
}

const fileName = (phase: HeroPhase, width: number, format: string): string => `/hero/marea/${phase}-${width}.${format}`;

export type HeroImage = { webp: string; src: string; width: number; height: number };

/** `srcset` string of a background (WebP: it keeps the painted texture at half the bytes of an AVIF of the same detail), plus the largest as the `<img>` `src`. */
export function heroImage(phase: HeroPhase): HeroImage {
  const srcSet = (format: string): string => HERO_ASSETS.widths.map((width) => `${fileName(phase, width, format)} ${width}w`).join(', ');
  const largest = Math.max(...HERO_ASSETS.widths);
  return { webp: srcSet('webp'), src: fileName(phase, largest, 'webp'), width: HERO_ASSETS.width, height: HERO_ASSETS.height };
}

/** The owner's boats and the Caleuche (D8), AVIF with alpha, drawn inside the coast SVG. */
export const COAST_BOATS = {
  orange: '/hero/marea/lancha-0.avif',
  green: '/hero/marea/lancha-1.avif',
  caleuche: '/hero/marea/caleuche.avif',
} as const;
