'use client';

import { useAfterPaint } from '@/components/use-after-paint';

/**
 * The owner's Corcovado painting (S17), a transparent 1100 x 550 cut-out above the backgrounds and the water, behind the houses (the clip-path
 * in `.corcovado` follows the roofs). Mounted only after the page has loaded and is idle, so it never competes with the LCP background; the
 * box is fixed by CSS (percentages of the picture), so nothing shifts when it arrives.
 */
export function HeroCorcovado() {
  const ready = useAfterPaint();
  if (!ready) return null;
  return (
    <picture>
      <source type='image/avif' srcSet='/hero/marea/corcovado.avif' />
      <img className='corcovado' src='/hero/marea/corcovado.webp' alt='' width={1100} height={550} decoding='async' fetchPriority='low' draggable={false} />
    </picture>
  );
}
