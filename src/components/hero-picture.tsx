import { heroImage, heroSizes, type HeroLayerName } from '@/lib/hero-image';
import type { HeroPhase } from '@/types/hero';

/**
 * One pre-optimized render layer: AVIF, then WebP, then the largest WebP as the plain `<img>`. It is a plain
 * `<picture>` rather than `next/image` because the files are already encoded at their widths (the image optimizer
 * would only re-encode them). `eager` is for the picture of the current time of day: it is the LCP.
 */
export function HeroPicture({ layer, phase, eager = false }: { layer: HeroLayerName; phase: HeroPhase; eager?: boolean }) {
  const image = heroImage(layer, phase);
  const sizes = heroSizes();
  return (
    <picture>
      <source type='image/avif' srcSet={image.avif} sizes={sizes} />
      <source type='image/webp' srcSet={image.webp} sizes={sizes} />
      <img
        src={image.src}
        width={image.width}
        height={image.height}
        alt=''
        decoding='async'
        loading={eager ? 'eager' : 'lazy'}
        fetchPriority={eager ? 'high' : 'low'}
        draggable={false}
      />
    </picture>
  );
}
