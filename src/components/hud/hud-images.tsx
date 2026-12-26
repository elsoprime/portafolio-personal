import type { CSSProperties } from 'react';
import { HUD_BUTTONS, type HudImage, type MoonSprite } from '@/lib/hud-assets';

/** The owner's sprites (hud-assets.ts) as AVIF with a WebP fallback. Decorative: every one sits next to text that says the same. */
export function HudPicture({ images, sizes, className, style }: { images: readonly HudImage[]; sizes?: string; className?: string; style?: CSSProperties }) {
  const [first] = images;
  if (!first) return null;
  const srcSet = (kind: 'avif' | 'webp'): string => (images.length > 1 ? images.map((image) => `${image[kind]} ${image.width}w`).join(', ') : first[kind]);
  return (
    <picture className={className}>
      <source type='image/avif' srcSet={srcSet('avif')} sizes={sizes} />
      <img src={first.webp} srcSet={images.length > 1 ? srcSet('webp') : undefined} sizes={sizes} width={first.width} height={first.height} alt='' draggable={false} decoding='async' style={style} />
    </picture>
  );
}

/** The moon sprite of the phase, mirrored for Ancud (`moonSprite`); nearly new it is drawn dim. */
export const moonStyle = (sprite: MoonSprite): CSSProperties => ({ transform: sprite.mirror ? 'scaleX(-1)' : undefined, opacity: sprite.dim ? 0.35 : undefined });

const imageSet = (image: HudImage): string => `image-set(url("${image.avif}") type("image/avif"), url("${image.webp}") type("image/webp"))`;

/**
 * The three button plates as 9-slice border images (lámina 03): per plate its source, its slice in plate pixels and the border widths as a
 * fraction of the plate height (so the CSS multiplies them by the button height). Set on the clock only once its plates may load (D-T8).
 */
export function plateVars(): Record<`--${string}`, string> {
  const vars: Record<`--${string}`, string> = {};
  for (const name of ['activo', 'cristal', 'chico'] as const) {
    const plate = HUD_BUTTONS[name];
    vars[`--bi-${name}`] = imageSet(plate);
    vars[`--bi-${name}-slice`] = `${plate.slice.y} ${plate.slice.x}`;
    vars[`--bi-${name}-wy`] = (plate.slice.y / plate.height).toFixed(3);
    vars[`--bi-${name}-wx`] = (plate.slice.x / plate.height).toFixed(3);
  }
  return vars;
}
