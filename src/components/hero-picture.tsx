import { heroImage, heroSizes } from '@/lib/hero-image';
import type { HeroPhase } from '@/types/hero';

/**
 * One pre-optimized background (1921 x 819): AVIF, then WebP, then the largest WebP as the plain `<img>`. It is a plain
 * `<picture>` rather than `next/image` because the files are already encoded at their widths (the image optimizer
 * would only re-encode them). `eager` is for the background of the current time of day: it is the LCP.
 */
export function HeroPicture({ phase, eager = false }: { phase: HeroPhase; eager?: boolean }) {
  const image = heroImage(phase);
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
