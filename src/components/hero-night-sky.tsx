import { cssVars } from '@/lib/css-vars';
import { HERO_ASSETS } from '@/lib/hero-assets';
import { FLYERS, MYTH_PLACES, ROCK_BOX, SHAPE_BOX, mythBox, nightStars, type Box } from '@/lib/hero-night';
import { ROCK, SILHOUETTES } from '@/lib/myth-paths';

const STARS = nightStars();
/** Stars twinkle by group, each group on its own rhythm. */
const STAR_GROUPS = [
  { dur: '3.1s', delay: '0s' },
  { dur: '4.7s', delay: '-1.4s' },
  { dur: '6.2s', delay: '-3.3s' },
] as const;
const SILHOUETTE = '#05060b';
/** A touch lighter than the figures, so the Trauco reads against the rock it hides behind. */
const ROCK_FILL = '#10141f';

/** A silhouette placed by its bottom centre `(x, y)` in background pixels, drawn `scale` times its viewbox. */
const place = (shape: keyof typeof SHAPE_BOX, x: number, y: number, scale: number): string => transform(mythBox(SHAPE_BOX[shape], x, y, scale), scale);
const transform = (box: Box, scale: number): string => `translate(${box.x.toFixed(1)} ${box.y.toFixed(1)}) scale(${scale})`;

/**
 * The night over the background, as inline SVG in background pixels (it scales with the picture): twinkling stars, a rare shooting
 * star and the mythology of Chiloé (D5): brujo chilote and Voladora crossing the sky, the Pincoya on her rock and the Trauco
 * peeking over another, both on skerries in the bay in front of the horizon (the Caleuche is part of the coast layer). Everything is CSS-animated on its schedule, visible only at night
 * (`--night`, `[data-fx~=night]`) and hidden with reduced motion. No Imbunche, no broom witches.
 */
export function HeroNightSky() {
  const pincoya = MYTH_PLACES.pincoya;
  const trauco = MYTH_PLACES.trauco;
  return (
    <svg className='night-sky' viewBox={`0 0 ${HERO_ASSETS.width} ${HERO_ASSETS.height}`} preserveAspectRatio='none' aria-hidden='true' focusable='false'>
      <defs>
        <radialGradient id='myth-aura'>
          <stop offset='0' stopColor='#73b3ff' stopOpacity='0.35' />
          <stop offset='1' stopColor='#73b3ff' stopOpacity='0' />
        </radialGradient>
        <radialGradient id='myth-teal'>
          <stop offset='0' stopColor='#4de6d9' stopOpacity='0.55' />
          <stop offset='1' stopColor='#4de6d9' stopOpacity='0' />
        </radialGradient>
        <linearGradient id='shoot-trail' x1='0' x2='1'>
          <stop offset='0' stopColor='#fff' stopOpacity='0' />
          <stop offset='1' stopColor='#fff' stopOpacity='0.95' />
        </linearGradient>
      </defs>

      <g className='stars'>
        {STAR_GROUPS.map((group, g) => (
          <g className='star-group' key={g} style={cssVars({ '--delay': group.delay, '--dur': group.dur })}>
            {STARS.filter((_, i) => i % STAR_GROUPS.length === g).map((star, i) => (
              <circle className='star' key={i} cx={star.x} cy={star.y} r={star.r} />
            ))}
          </g>
        ))}
      </g>

      <g transform='translate(250 40)'>
        <g className='shooting-star'>
          <line x1='0' y1='0' x2='90' y2='38' stroke='url(#shoot-trail)' strokeWidth='1.6' strokeLinecap='round' />
        </g>
      </g>

      <g className='myth'>
        {FLYERS.map((flyer) => (
          <g className={flyer.direction > 0 ? 'flyer fly-right' : 'flyer fly-left'} key={flyer.id} style={cssVars({ '--period': `${flyer.period}s`, '--offset': `${flyer.offset}s` })}>
            <g transform={`translate(0 ${flyer.y})`}>
              <g className='bob'>
                <path d={SILHOUETTES[flyer.shape]} fill={SILHOUETTE} transform={`scale(${flyer.scale * flyer.direction} ${flyer.scale})`} />
              </g>
            </g>
          </g>
        ))}

        <g className='pincoya' style={cssVars({ '--period': `${pincoya.period}s`, '--offset': `${pincoya.offset}s` })}>
          <ellipse cx={pincoya.x} cy={pincoya.y - 14} rx='22' ry='20' fill='url(#myth-teal)' />
          <path data-figure='pincoya' d={SILHOUETTES.pincoya} fill={SILHOUETTE} transform={place('pincoya', pincoya.x, pincoya.y, pincoya.scale)} />
          <path className='reflection' d={SILHOUETTES.pincoya} transform={`translate(0 ${pincoya.y * 2}) scale(1 -1) ${place('pincoya', pincoya.x, pincoya.y, pincoya.scale)}`} />
          {[0, 1, 2].map((ring) => (
            <ellipse className='ring' key={ring} cx={pincoya.x} cy={pincoya.y + 3} rx='34' ry='4.5' style={cssVars({ '--delay': `${ring * 1.6}s` })} />
          ))}
        </g>

        <g className='trauco' style={cssVars({ '--period': `${trauco.period}s`, '--offset': `${trauco.offset}s` })}>
          <ellipse cx={trauco.x} cy={trauco.y - 10} rx='14' ry='14' fill='url(#myth-teal)' />
          <path data-figure='trauco' d={SILHOUETTES.trauco} fill={SILHOUETTE} transform={place('trauco', trauco.x, trauco.y, trauco.scale)} />
        </g>
        <path data-figure='rock' d={ROCK} fill={ROCK_FILL} transform={transform(mythBox(ROCK_BOX, trauco.x, trauco.rock.y, trauco.rock.scale), trauco.rock.scale)} />
      </g>
    </svg>
  );
}
