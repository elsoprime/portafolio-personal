'use client';

import { useEffect, useState } from 'react';
import { cssVars } from '@/lib/css-vars';

/** Where the moon disc is drawn: centre and diameter in percent of the picture's width and height (1921 x 819). */
export type MoonDisc = { x: number; y: number; diameter: number };

/**
 * DEVELOPMENT ONLY, removed by stage B: a plain pale circle at the former painted moon (≈ 65 % x, 16 % y; `oldSun` in
 * hero-lab/solar.frag), so the crossing can be seen with `?luna=…` before the real moon layer exists.
 */
const PROVISIONAL_DISC: MoonDisc = { x: 65.4, y: 16.4, diameter: 3.6 };

type Shown = { disc: MoonDisc; provisional: boolean; full: boolean };

/**
 * Full-moon crossing (C6, C11): on full-moon nights the Voladora's silhouette passes slowly over the moon disc, once every few minutes
 * (`.full-moon` in globals.css). It lives inside `.myth-cast`, so it shares its night gate (t > 0.75), and its image stays off the network
 * by day; the silhouette is only rendered on a full moon. Without a disc it renders nothing: until stage B gives the real moon's `disc`,
 * production shows nothing new. In development `?luna=llena` (or a phase, `?luna=0.3`) draws the provisional disc and forces the phase.
 */
export function HeroFullMoon({ disc }: { disc?: MoonDisc }) {
  const [shown, setShown] = useState<Shown | null>(null);

  useEffect(() => {
    const development = process.env.NODE_ENV === 'development';
    if (!disc && !development) return;
    let cancelled = false;
    void import('@/lib/full-moon').then(({ isFullMoon, parseMoonOverride }) => {
      if (cancelled) return;
      const override = parseMoonOverride(window.location.search, development);
      if (override) setShown({ disc: disc ?? PROVISIONAL_DISC, provisional: !disc, full: override.full });
      else if (disc) setShown({ disc, provisional: false, full: isFullMoon(new Date()) });
    });
    return () => {
      cancelled = true;
    };
  }, [disc]);

  if (!shown || (!shown.provisional && !shown.full)) return null;
  const { disc: at, provisional, full } = shown;
  return (
    <div className='full-moon' style={cssVars({ '--moon-x': `${at.x}%`, '--moon-y': `${at.y}%`, '--moon-d': `${at.diameter}%` })}>
      {provisional ? <i className='full-moon-provisional' /> : null}
      {full ? <i className='full-moon-voladora' /> : null}
    </div>
  );
}
