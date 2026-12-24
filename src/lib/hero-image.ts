import { HERO_ASSETS, HERO_FILES } from '@/lib/hero-assets';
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

/**
 * Where phones end (M6.3 S7): the `<source>` of the picture and the two LCP preloads use these complementary queries, so a screen up to
 * 900 px wide only ever sees the phone widths and anything wider can get 2560 and 3840.
 */
export const HERO_MEDIA = { wide: '(min-width: 901px)', phone: '(max-width: 900px)' } as const;

const FILES: Readonly<Record<HeroPhase, Readonly<Record<number, string>>>> = HERO_FILES;

/** URL of a background at one of the manifest's widths (its content-hashed name). */
export function heroFile(phase: HeroPhase, width: number): string {
  const name = FILES[phase][width];
  if (!name) throw new Error(`hero-assets.ts has no ${phase} background at ${width} px (run npm run hero:assets)`);
  return `/hero/marea/${name}`;
}

/** The widths a phone may get: up to the picture's own 1921 px. */
const PHONE_WIDTHS = HERO_ASSETS.widths.filter((width) => width <= HERO_ASSETS.width);

export type HeroImage = { srcSet: string; phoneSrcSet: string; src: string; width: number; height: number };

/**
 * `srcset` strings of a background (WebP: it keeps the painted texture at half the bytes of an AVIF of the same detail): every width for screens
 * wider than a phone (`srcSet`, the `<source>`), the phone widths for the `<img>` itself (`phoneSrcSet`), and the 1921 picture as its `src`.
 */
export function heroImage(phase: HeroPhase): HeroImage {
  const srcSet = (widths: readonly number[]): string => widths.map((width) => `${heroFile(phase, width)} ${width}w`).join(', ');
  return { srcSet: srcSet(HERO_ASSETS.widths), phoneSrcSet: srcSet(PHONE_WIDTHS), src: heroFile(phase, HERO_ASSETS.width), width: HERO_ASSETS.width, height: HERO_ASSETS.height };
}

/**
 * The owner's Caleuche (D8), AVIF with alpha: only the «Explorar proyectos» hover scene uses it since stage M6.3 (S8), so it is fetched on the
 * first hover and never preloaded. (The launches left the hero with it; their sources wait in scripts/marea/source/ for the redesign.)
 */
export const CALEUCHE_IMAGE = '/hero/marea/caleuche.avif';
