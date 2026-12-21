import { HERO_PLACEHOLDERS } from '@/lib/hero-assets';
import { heroImage, heroSizes } from '@/lib/hero-image';
import type { HeroPhase } from '@/types/hero';

/**
 * One pre-optimized background (1921 x 819, WebP at 960 and 1921 px wide) as a plain `<img>` with `srcset`, not `next/image`: the files are already
 * encoded at their widths (the image optimizer would only re-encode them). `eager` is for the background of the current time of day: it is the LCP,
 * and it gets the blurred first paint (D22): the inline 32 px placeholder of the manifest under it, in the same box, painted with the HTML (no request,
 * no JavaScript) and covered by the opaque sharp picture once it has arrived.
 */
export function HeroPicture({ phase, eager = false }: { phase: HeroPhase; eager?: boolean }) {
  const image = heroImage(phase);
  return (
    <>
      {eager ? <i className='phase-blur' style={{ backgroundImage: `url("${HERO_PLACEHOLDERS[phase]}")` }} /> : null}
      {/* A plain <img>: the file is already encoded at its widths, next/image would only re-encode it. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={image.src}
        srcSet={image.webp}
        sizes={heroSizes()}
        width={image.width}
        height={image.height}
        alt=''
        decoding='async'
        loading={eager ? 'eager' : 'lazy'}
        fetchPriority={eager ? 'high' : 'low'}
        draggable={false}
      />
    </>
  );
}
