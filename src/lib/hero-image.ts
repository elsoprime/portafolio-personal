import { HERO_ASSETS } from '@/lib/hero-assets';
import { HERO_FRAMING, houseCluster } from '@/lib/hero-layout';
import type { HeroPhase } from '@/types/hero';

/** URLs of the hero images under `/hero/` (written by `npm run hero:assets`). */

export type HeroLayerName = 'plate' | 'front' | 'windows';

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

const fileName = (layer: HeroLayerName, phase: HeroPhase, width: number, format: string): string => `/hero/${layer === 'windows' ? 'windows-night' : `${layer}-${phase}`}-${width}.${format}`;

export type HeroImage = { avif: string; webp: string; src: string; width: number; height: number };

/** `srcset` strings (AVIF, WebP) of a layer, plus the largest WebP as the `<img>` fallback. */
export function heroImage(layer: HeroLayerName, phase: HeroPhase): HeroImage {
  const srcSet = (format: string): string => HERO_ASSETS.widths.map((width) => `${fileName(layer, phase, width, format)} ${width}w`).join(', ');
  const largest = Math.max(...HERO_ASSETS.widths);
  return { avif: srcSet('avif'), webp: srcSet('webp'), src: fileName(layer, phase, largest, 'webp'), width: HERO_ASSETS.width, height: HERO_ASSETS.height };
}
