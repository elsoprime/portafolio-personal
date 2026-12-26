/**
 * The HUD clock's sprites (stage hud-reloj-arco, T1, D-T8): the owner's art from scripts/hud/source/, written by scripts/hero-assets.mjs
 * (writeHudSprites) as AVIF and WebP under /hero/hud/ with fixed names. Sizes are the published files' (checked by hud-assets.test.ts).
 */

export type HudImage = { width: number; height: number; avif: string; webp: string };
/** A button plate, a 9-slice background: `slice` is its border-image-slice in source px (`y` top and bottom, `x` left and right). */
export type HudButton = HudImage & { slice: { y: number; x: number } };
export type MoonSprite = { index: 1 | 2 | 3 | 4 | 5 | 6; mirror: boolean; dim: boolean };

const image = (name: string, width: number, height: number): HudImage => ({ width, height, avif: `/hero/hud/${name}.avif`, webp: `/hero/hud/${name}.webp` });

export const HUD_SPRITES = {
  /** The clean frame (lámina 03/04), 2472 x 946 native; the 1236 px one for phones and DPR 1. */
  marco: [image('marco-1236', 1236, 473), image('marco-2472', 2472, 946)],
  medallon: [image('medallon-256', 256, 256), image('medallon-512', 512, 512)],
  sol: image('sol', 192, 192),
  /** Northern-hemisphere order: waxing crescent, first quarter, waxing gibbous, full, waning gibbous, waning crescent (see moonSprite). */
  lunas: [1, 2, 3, 4, 5, 6].map((i) => image(`luna-${i}`, 128, 128)),
} as const;

/**
 * The plates at native size. Slices measured on the alpha silhouette: x clears the rounded ends and, on «activo», its corner plates (they end at
 * x 95 and start at x 334, so the artboard's 84 would stretch them); y keeps the straight run of the sides (they move ≤ 3 px between the slices).
 */
export const HUD_BUTTONS = {
  activo: { ...image('boton-activo', 430, 162), slice: { y: 62, x: 96 } },
  cristal: { ...image('boton-cristal', 423, 153), slice: { y: 58, x: 78 } },
  chico: { ...image('boton-chico', 255, 124), slice: { y: 46, x: 60 } },
} as const satisfies Record<string, HudButton>;

/** Where each northern sprite sits in the cycle (0 new … 0.5 full … 1). Last quarter has no sprite: it is the first quarter mirrored. */
const NORTHERN: readonly { phase: number; index: MoonSprite['index']; mirror: boolean }[] = [
  { phase: 0.125, index: 1, mirror: false },
  { phase: 0.25, index: 2, mirror: false },
  { phase: 0.375, index: 3, mirror: false },
  { phase: 0.5, index: 4, mirror: false },
  { phase: 0.625, index: 5, mirror: false },
  { phase: 0.75, index: 2, mirror: true },
  { phase: 0.875, index: 6, mirror: false },
];

/** Below this lit fraction the moon is nearly new: shown as the dim waxing crescent. */
const DIM_LIT = 0.03;

/**
 * The sprite for a lunar phase (`moonPhase`, 0 new … 0.5 full … 1) as seen from Ancud. The nearest northern sprite, then mirrored for the
 * southern hemisphere (the lit side swaps): so the waxing moons show their light on the left, and last quarter is luna-2 unmirrored.
 * Lit fraction (1 − cos 2πφ) / 2 under 3 % (within ~0.055 of new) → luna-1, mirrored, dim.
 */
export function moonSprite(phase: number): MoonSprite {
  const p = ((phase % 1) + 1) % 1;
  if ((1 - Math.cos(2 * Math.PI * p)) / 2 < DIM_LIT) return { index: 1, mirror: true, dim: true };
  let best = NORTHERN[0] ?? { phase: 0.125, index: 1, mirror: false };
  for (const sprite of NORTHERN) if (Math.abs(sprite.phase - p) < Math.abs(best.phase - p)) best = sprite;
  return { index: best.index, mirror: !best.mirror, dim: false };
}
