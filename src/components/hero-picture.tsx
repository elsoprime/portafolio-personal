'use client';

import { preload } from 'react-dom';
import { HERO_PLACEHOLDERS } from '@/lib/hero-assets';
import { HERO_MEDIA, heroImage, heroSizes } from '@/lib/hero-image';
import type { HeroPhase } from '@/types/hero';

/**
 * Asks for the LCP image before the `<img>` is parsed: one preload per branch of the `<picture>`, with the same media, srcset and sizes, so the
 * browser fetches only the matching one and picks the same file as the picture (one download). Not `<Image preload>`: it has no `media`.
 * Called here, in a client component, on purpose: `/` renders per request (`connection()`), and a hint issued by a server component travels as a
 * Flight `HL` row that Fizz only acts on while its own work loop runs, so in the streamed render it is dropped. Called during the Fizz render of
 * a client component it reaches the HTML (see .atl/cache-fase-inicial/preload-diagnostico.md).
 */
function preloadLcp(image: ReturnType<typeof heroImage>, sizes: string): void {
  preload(image.src, { as: 'image', fetchPriority: 'high', imageSrcSet: image.srcSet, imageSizes: sizes, media: HERO_MEDIA.wide });
  preload(image.src, { as: 'image', fetchPriority: 'high', imageSrcSet: image.phoneSrcSet, imageSizes: sizes, media: HERO_MEDIA.phone });
}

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
  if (eager) preloadLcp(image, sizes);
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
