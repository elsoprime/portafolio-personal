import { HERO_PLACEHOLDERS } from '@/lib/hero-assets';
import { HERO_MEDIA, heroImage, heroSizes } from '@/lib/hero-image';
import type { HeroPhase } from '@/types/hero';

/**
 * One pre-optimized background (1921 x 819) as a plain `<picture>`, not `next/image`: the files are already encoded at their widths (the image
 * optimizer would only re-encode them). Screens wider than a phone choose among 960, 1921, 2560 and 3840 px (the `<source>`, M6.3 S7); phones
 * only ever see the `<img>`'s 960 and 1921. `eager` is for the background of the current time of day: it is the LCP, and it gets the blurred first
 * paint (D22): the inline 32 px placeholder of the manifest under it, in the same box, painted with the HTML (no request, no JavaScript) and
 * covered by the opaque sharp picture once it has arrived.
 */
export function HeroPicture({ phase, eager = false }: { phase: HeroPhase; eager?: boolean }) {
  const image = heroImage(phase);
  const sizes = heroSizes();
  return (
    <>
      {eager ? <i className='phase-blur' style={{ backgroundImage: `url("${HERO_PLACEHOLDERS[phase]}")` }} /> : null}
      <picture>
        <source media={HERO_MEDIA.wide} srcSet={image.srcSet} sizes={sizes} />
        {/* A plain <img>: the file is already encoded at its widths, next/image would only re-encode it. */}
        <img
          src={image.src}
          srcSet={image.phoneSrcSet}
          sizes={sizes}
          width={image.width}
          height={image.height}
          alt=''
          decoding='async'
          loading={eager ? 'eager' : 'lazy'}
          fetchPriority={eager ? 'high' : 'low'}
          draggable={false}
        />
      </picture>
    </>
  );
}
