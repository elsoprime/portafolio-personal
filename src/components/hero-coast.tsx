import { COAST, COAST_NARROW, type CoastName } from '@/lib/hero-coast';
import { CoastImage } from '@/components/hero-coast-image';
import { COAST_BOATS } from '@/lib/hero-image';
import { HERO_ASSETS } from '@/lib/hero-assets';
import type { CSSProperties } from 'react';
import { cssVars } from '@/lib/css-vars';

/** Phone placement of a painting, as variables the stylesheet applies under the narrow breakpoint (`.coast .place`); it scales about the painting's top left corner. */
const narrow = (name: CoastName): CSSProperties => ({
  ...cssVars({
    '--dx': `${COAST_NARROW[name].dx}px`,
    '--dy': `${COAST_NARROW[name].dy}px`,
    '--ds': COAST_NARROW[name].scale,
  }),
  transformOrigin: `${COAST[name].left}px ${COAST[name].top}px`,
});

/**
 * The life on the water, inline SVG in background pixels (it scales with the picture), adapted from the owner's lab
 * (hero-lab/assets/coast.svg): two launches moored to the pier that rock in place (they do not sail), black-necked swans,
 * gulls and a flock by day, and in the last quarter of the cycle (night) the Caleuche at the back of the channel and the two brujos
 * (the lab's broom figures, D14) crossing the sky. Ids are prefixed `marea-` (no clashes) and the animations live in globals.css
 * under `.coast` and `.coast-legend`.
 * Brightness and visibility follow the light of the moment through `--sunlight`, `--life` and `--myth` on `.hero`.
 * Two SVGs on purpose: the dimming is a CSS filter, which is cheap on an SVG root (the compositor applies it) and very expensive on a
 * group inside an animated SVG (the main thread re-filters it every frame: 250 ms/s measured). The launches and the day life go in the
 * filtered one; the Caleuche and the brujos, which must not dim at night, in the other.
 */
export function HeroCoast() {
  const { orange, green, caleuche } = COAST;
  const viewBox = `0 0 ${HERO_ASSETS.width} ${HERO_ASSETS.height}`;
  return (
    <>
      <svg className='coast' viewBox={viewBox} preserveAspectRatio='none' aria-hidden='true' focusable='false'>
        <defs>
          <pattern id='marea-lines' width='20' height='10' patternUnits='userSpaceOnUse'>
            <path d='M0 3H20M0 7H20' stroke='white' strokeWidth='3' />
          </pattern>
          <mask id='marea-breaks'>
            <rect width='180' height='100' fill='url(#marea-lines)' />
          </mask>
          <CoastImage id='marea-orange' src={COAST_BOATS.orange} width={170} height={85} />
          <CoastImage id='marea-green' src={COAST_BOATS.green} width={170} height={85} />
          <g id='marea-swan'>
            <path d='M-18 22L38 21L16 24L-8 23' fill='#d9f5ff' opacity='.8' />
            <path d='M0 12Q16 10 26 16L29 20Q8 24 4 17Z' fill='#fff7e3' />
            <path d='M7 14Q16 17 25 16Q14 22 7 14' fill='#adbfca' />
            <path d='M26 18C35 12 22 3 31 2' fill='none' stroke='#0d202a' strokeWidth='3.5' />
            <path d='M30 1L37 4H30Z' fill='#e74e26' />
            <path d='M4 24L31 24L21 26L26 28L9 26Z' fill='#d8eef3' opacity='.54' />
          </g>
          <path id='marea-bird' d='M-13 -5Q-7 -7 0 0Q6 -7 13 -5L0 3Z' />
        </defs>

        <g className='anchorage'>
          <path className='mooring' d='M774 586Q793 596 808 546' />
          <path className='mooring' d='M1492 610Q1476 601 1466 549' />
          <g className='place' style={narrow('orange')}>
            <g transform={`translate(${orange.left} ${orange.top})`}>
              <g className='boat'>
                <use href='#marea-orange' />
                <use href='#marea-orange' transform='translate(0 121) scale(1 -.43)' opacity='.28' mask='url(#marea-breaks)' />
              </g>
            </g>
          </g>
          <g className='place' style={narrow('green')}>
            <g transform={`translate(${green.left + green.width} ${green.top}) scale(-.84 .84)`}>
              <g className='boat second'>
                <use href='#marea-green' />
                <use href='#marea-green' transform='translate(0 116) scale(1 -.43)' opacity='.27' mask='url(#marea-breaks)' />
              </g>
            </g>
          </g>
        </g>

        <g className='daylife'>
          <g transform='translate(716 688)'>
            <g className='swan'>
              <use href='#marea-swan' />
              <use href='#marea-swan' transform='translate(-49 16) scale(.82)' />
            </g>
          </g>
          <g transform='translate(1480 209)'>
            <g className='gull'>
              <g className='wing'>
                <path d='M-38 -6Q-20 -21 0 0Q19 -18 37 -9Q19 -11 0 4Q-17 -12 -38 -6' fill='#fdf9ef' stroke='#466077' />
                <path d='M-38 -6l13 -6 -3 6M37 -9l-12 -3 3 4' fill='#1d3344' />
              </g>
              <path d='M-8 1L7 -2L13 1L0 5Z' fill='white' />
            </g>
          </g>
          <g transform='translate(1320 236) scale(.62)'>
            <g className='gull trailing'>
              <path className='wing' d='M-32 -12Q-12 -13 0 0Q13 -14 32 -9Q13 -10 0 5Q-15 -9 -32 -12' fill='#fef9ed' stroke='#536c7a' />
            </g>
          </g>
          <g transform='translate(990 186)' fill='#263e4a'>
            <g className='flock'>
              <use href='#marea-bird' />
              <use href='#marea-bird' x='-28' y='11' />
              <use href='#marea-bird' x='-51' y='4' />
              <use href='#marea-bird' x='22' y='13' />
            </g>
          </g>
        </g>
      </svg>
      <svg className='coast-legend' viewBox={viewBox} preserveAspectRatio='none' aria-hidden='true' focusable='false'>
        <defs>
          <radialGradient id='marea-ghost'>
            <stop stopColor='#9af7ea' stopOpacity='.52' />
            <stop offset='1' stopColor='#a6deff' stopOpacity='0' />
          </radialGradient>
          <g id='marea-brujo' fill='#061322'>
            <path d='M-22 10L28 -2M5 -8L-2 3L9 7L6 15' stroke='#061322' strokeWidth='3' fill='none' />
            <path d='M-15 5L-33 7L-27 10L-34 16L-15 12ZM7 -10Q-3 -13 -9 -7L-24 -3L-14 -1L-27 4L0 3ZM1 -14L10 -26L12 -16L19 -13Z' />
            <circle cx='8' cy='-11' r='4.6' />
            <path d='M2 -9L15 -1L18 -3' stroke='#061322' strokeWidth='3' />
          </g>
        </defs>
        <g className='legend'>
          <g className='place' style={narrow('caleuche')}>
            <g transform={`translate(${caleuche.left} ${caleuche.top}) scale(.88)`}>
              <g className='marea-caleuche'>
                <ellipse cx='74' cy='64' rx='119' ry='48' fill='url(#marea-ghost)' opacity='.46' />
                <CoastImage src={COAST_BOATS.caleuche} width={148} height={99} />
                <ellipse cx='74' cy='91' rx='104' ry='11' fill='url(#marea-ghost)' opacity='.75' />
                <path d='M15 96h84M26 99h42M33 102h18' stroke='#8edae0' opacity='.36' />
              </g>
            </g>
          </g>
          <g transform='translate(1120 164)'>
            <g className='brujo'>
              <use href='#marea-brujo' />
            </g>
          </g>
          <g transform='translate(1030 211) scale(.7)'>
            <g className='brujo late'>
              <use href='#marea-brujo' />
            </g>
          </g>
        </g>
      </svg>
    </>
  );
}
