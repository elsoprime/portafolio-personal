import type { NightSky } from '@/components/secciones/band-sky';
import { cssVars } from '@/lib/css-vars';
import { HUD_SPRITES } from '@/lib/hud-assets';
import type { WalkBand as Band } from '@/lib/secciones-walk';

/** Every band painting comes in these widths (scripts/secciones-assets.mjs): 1440 x 617 at the largest. */
const WIDTHS = [780, 1200, 1440];
const srcSet = (name: string, format: 'avif' | 'webp') => WIDTHS.map((width) => `/secciones/${name}-${width}.${format} ${width}w`).join(', ');
/** Full width on desktop; on a phone the band is 320 px tall, so the painting covers it about 750 px wide. */
const SIZES = '(max-width: 900px) 750px, 100vw';
/** The moon element always exists, so the client can show it; it is only drawn (and its sprite requested) when the sky is the moon. */
const DEFAULT_MOON = HUD_SPRITES.lunas[3] ?? HUD_SPRITES.sol;

/** One version of the band's painting: lazy, decorative. Only the versions the hour needs are drawn (display), so only they load. */
function Painting({ band, version }: { band: Band; version: 'dia' | 'noche' }) {
  const name = `${band.id}-${version}`;
  return (
    <picture className={`band-${version}`}>
      <source type='image/avif' srcSet={srcSet(name, 'avif')} sizes={SIZES} />
      <img className='reveal' src={`/secciones/${name}-1440.webp`} srcSet={srcSet(name, 'webp')} sizes={SIZES} width={1440} height={617} alt='' loading='lazy' decoding='async' />
    </picture>
  );
}

/**
 * A band of the home (A, L25), in its fixed gap: the painting at the hour of its place in the walk, the day and the night versions crossfaded
 * by it (`--night`), faded at the edges into the sections around it, and the live sky over it: the sun on its arc by day, the real moon with
 * its phase or the stars by night (band-sky.ts); a band with an anchor (banda2, L30) rests both on that point of its painting instead, placed by
 * globals.css with the painting's own crop (`--px`/`--py`, `data-anclado`), so it stays on the bay's horizon at any width. Decorative, no text. Rendered by the server for the visit's minute; the client updater
 * (walk-follower.tsx) rewrites the same attributes and variables when the hour changes. The paintings are the owner's: banda1 (palafitos)
 * and banda2 (village with its wooden church), baked by scripts/secciones-assets.mjs.
 */
export function WalkBand({ band, sky }: { band: Band; sky: NightSky | undefined }) {
  const astro = band.sun ? 'sol' : (sky?.kind ?? 'estrellas');
  const point = band.anchor ? null : (band.sun ?? (sky?.kind === 'luna' ? sky : null));
  const moon = sky?.kind === 'luna' ? sky : null;
  return (
    <div
      className='band'
      data-banda={band.id}
      data-version={band.version}
      data-astro={astro}
      data-anclado={band.anchor ? '' : undefined}
      aria-hidden='true'
      style={cssVars({
        '--above': band.above,
        '--below': band.below,
        '--band-night': band.night.toFixed(3),
        ...(band.anchor ? { '--px': String(band.anchor.x), '--py': String(band.anchor.y) } : {}),
        ...(point ? { '--ax': `${(point.x * 100).toFixed(2)}%`, '--ay': `${(point.y * 100).toFixed(2)}%` } : {}),
      })}
    >
      <Painting band={band} version='dia' />
      <Painting band={band} version='noche' />
      <span className='band-cielo'>
        <span className='band-sol' />
        <span className='band-estrellas' />
        <picture className='band-luna'>
          <source type='image/avif' srcSet={(moon?.image ?? DEFAULT_MOON).avif} />
          <img
            src={(moon?.image ?? DEFAULT_MOON).webp}
            width={128}
            height={128}
            alt=''
            loading='lazy'
            decoding='async'
            style={moon?.mirror ? { transform: 'scaleX(-1)' } : undefined}
          />
        </picture>
      </span>
    </div>
  );
}
