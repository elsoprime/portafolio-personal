import { HERO_V2_ASSETS } from '@/lib/hero-v2-assets';

/**
 * The single transform of the new desktop hero (Cielo Vivo V2, PR 01): the master (HERO_V2_ASSETS, 4637 x 2608) is as wide as the hero and rests
 * on its bottom edge, whatever the hero's proportion. `scale = heroWidth / 4637`, `top = heroHeight - 2608 * scale`: every picture, box and anchor
 * goes through `point`, with no other zoom (the 10 % pull-back is already in the master). A hero wider than the master's 16:9 has `top < 0` and
 * crops only sky (nothing below y = 1099 up to 3.07 : 1); a taller one has `top > 0` and `skyBand` px of sky colour above the picture.
 */
export function heroV2Layout(width: number, height: number) {
  const scale = width / HERO_V2_ASSETS.width;
  const top = height - HERO_V2_ASSETS.height * scale;
  return {
    width,
    height,
    scale,
    top,
    skyBand: Math.max(0, top),
    /** A master pixel in hero pixels. */
    point: (x: number, y: number) => ({ x: x * scale, y: top + y * scale }),
  };
}
