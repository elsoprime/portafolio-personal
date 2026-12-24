import { HERO_ASSETS } from '@/lib/hero-assets';
import { HERO_FRAMING, houseCluster } from '@/lib/hero-layout';
import type { HeroPhase } from '@/types/hero';

/** URLs of the hero images under `/hero/marea/` (written by `npm run hero:assets`). */

/**
 * Rendered width of the picture for the `sizes` attribute: `artLayout`'s width, in viewport units
 * (cover: the wider of the viewport and the aspect-scaled viewport height, capped at the width that fits the houses).
 * The aspect term carries the hero container's floor (`.hero` is max(700px, 100vh) tall): a short viewport renders
 * the picture at the aspect of that 700px floor, so it is offered no smaller than that either — without it a
 * 334px-tall window was offered 783px for a 1115px box and picked the 960px file (the pixelated palafitos).
 */
export function heroSizes(): string {
  const aspectVh = (HERO_ASSETS.width / HERO_ASSETS.height) * 100;
  const aspectFloorPx = (HERO_FRAMING.minHeroHeight * HERO_ASSETS.width) / HERO_ASSETS.height;
  const cluster = houseCluster(HERO_ASSETS);
  const fitVw = ((HERO_FRAMING.houseFit * HERO_ASSETS.width) / (cluster.right - cluster.left)) * 100;
  return `max(100vw, min(max(100vw, max(${aspectFloorPx.toFixed(1)}px, ${aspectVh.toFixed(1)}vh)), ${fitVw.toFixed(1)}vw))`;
}

const fileName = (phase: HeroPhase, width: number, format: string): string => `/hero/marea/${phase}-${width}.${format}`;

export type HeroImage = { webp: string; src: string; width: number; height: number };

/** `srcset` string of a background (WebP: it keeps the painted texture at half the bytes of an AVIF of the same detail), plus the largest as the `<img>` `src`. */
export function heroImage(phase: HeroPhase): HeroImage {
  const srcSet = (format: string): string => HERO_ASSETS.widths.map((width) => `${fileName(phase, width, format)} ${width}w`).join(', ');
  const largest = Math.max(...HERO_ASSETS.widths);
  return { webp: srcSet('webp'), src: fileName(phase, largest, 'webp'), width: HERO_ASSETS.width, height: HERO_ASSETS.height };
}

/**
 * The owner's Caleuche (D8), AVIF with alpha: only the «Explorar proyectos» hover scene uses it since stage M6.3 (S8), so it is fetched on the
 * first hover and never preloaded. (The launches left the hero with it; their sources wait in scripts/marea/source/ for the redesign.)
 */
export const CALEUCHE_IMAGE = '/hero/marea/caleuche.avif';
