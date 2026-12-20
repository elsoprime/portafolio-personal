/** Shape of the generated hero manifest (`src/lib/hero-assets.ts`, written by `scripts/hero-assets.mjs`). Coordinates are source pixels. */

export const HERO_PHASES = ['day', 'tarde', 'night'] as const;
export type HeroPhase = (typeof HERO_PHASES)[number];

export type HouseIndex = 0 | 1 | 2 | 3;

export type HeroBox = { x: number; y: number; width: number; height: number };

export type HeroAssets = {
  /** Size of the render every layer is aligned to. */
  width: number;
  height: number;
  /** Widths each image is available in (`<name>-<width>.<format>` under `/hero/`). */
  widths: readonly number[];
  formats: readonly ['avif', 'webp'];
  /** The four houses, left to right: Proyectos, Sobre mí, Galería, Contacto. */
  houses: readonly [HeroBox, HeroBox, HeroBox, HeroBox];
  /** Source-pixel row where the sea starts (the horizon): the lowest of the three plates' measured edge. */
  horizon: number;
  /** Average colour of the top and bottom rows of each plate, to continue the picture above and below it on narrow screens. */
  skyTop: Readonly<Record<HeroPhase, string>>;
  seaBottom: Readonly<Record<HeroPhase, string>>;
};
