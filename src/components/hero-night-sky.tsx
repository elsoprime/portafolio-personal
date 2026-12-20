import { cssVars } from '@/lib/css-vars';
import { HERO_ASSETS } from '@/lib/hero-assets';
import { nightStars } from '@/lib/hero-night';

const STARS = nightStars();
/** Stars twinkle by group, each group on its own rhythm. */
const STAR_GROUPS = [
  { dur: '3.1s', delay: '0s' },
  { dur: '4.7s', delay: '-1.4s' },
  { dur: '6.2s', delay: '-3.3s' },
] as const;

/**
 * The night over the background, as inline SVG in background pixels (it scales with the picture): twinkling stars, a rare shooting
 * star (the Caleuche and the brujos are part of the coast layer). Everything is CSS-animated, visible only at night
 * (`--night`, `[data-fx~=night]`) and hidden with reduced motion (the shooting star).
 */
export function HeroNightSky() {
  return (
    <svg className='night-sky' viewBox={`0 0 ${HERO_ASSETS.width} ${HERO_ASSETS.height}`} preserveAspectRatio='none' aria-hidden='true' focusable='false'>
      <defs>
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
    </svg>
  );
}
