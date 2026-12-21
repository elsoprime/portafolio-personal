'use client';

import { useAfterPaint } from '@/components/use-after-paint';

/**
 * A painting of the coast (the owner's launches, the Caleuche). Its `href` is set only after the page has loaded and is idle, so the
 * three small AVIFs do not compete with the LCP background. The box is fixed by `width`/`height` inside the SVG viewBox: nothing shifts.
 */
export function CoastImage({ id, src, width, height }: { id?: string; src: string; width: number; height: number }) {
  const ready = useAfterPaint();
  return <image id={id} href={ready ? src : undefined} width={width} height={height} />;
}
