import { CoastImage } from '@/components/hero-coast-image';
import { COAST_BOATS } from '@/lib/hero-image';
import { HERO_ASSETS } from '@/lib/hero-assets';

/** What a cabin shows at night: the lamp halo, the lit windows and the reflection of the light on the water (hero-lab/assets/coast.svg). Each launch has its own windows. */
const CABINS = {
  orange: {
    halo: 111,
    windows: 'M91 38l4 -.3v8h-4ZM96 37.5l4 -.4v8h-4ZM110 35l4 -.4v11h-4ZM115 34.5l4 -.4 -1 11h-3ZM124 34l6 -.5 -2 11h-6Z',
    reflection: 'translate(111 85)',
  },
  green: {
    halo: 117,
    windows: 'M101 33l7 -.5v12l-7 .4ZM109 32.5l3 -.3v12h-3ZM119 31l6 -.5 -2 12h-5ZM128 30l6 -.5 -3 12h-5Z',
    reflection: 'translate(117 81)',
  },
} as const;

function CabinLight({ name }: { name: keyof typeof CABINS }) {
  const cabin = CABINS[name];
  return (
    <g className='cabin-light'>
      <ellipse cx={cabin.halo} cy='39' rx='34' ry='21' fill='url(#marea-lamp-halo)' />
      <path fill='url(#marea-lamplight)' d={cabin.windows} />
      <g transform={cabin.reflection} stroke='#ffc275' strokeLinecap='round' fill='none'>
        <path opacity='.78' d='M-10 1h8m2 0h11M-8 3h13M-4 5h12' />
        <path opacity='.4' d='M-14 7h10m3 0h7M-6 10h9M-2 13h11M-8 16h7M1 20h4' />
      </g>
    </g>
  );
}

/** Anchorage of the lab (S17): the orange launch at 1.42x and the green one, mirrored, at 1.28x. At a narrow aspect globals.css moves them (the lab's `max-aspect-ratio: 13/10` transforms). */
const ORANGE = 'translate(542 541) scale(1.42)';
const GREEN = 'translate(1688 554) scale(-1.28 1.28)';

/**
 * The life on the water, inline SVG in background pixels (it scales with the picture), taken from the owner's lab
 * (hero-lab/assets/coast.svg, S17): two launches moored to the pier that rock in place (they do not sail) with a lamp in each cabin at night,
 * black-necked swans, gulls and a flock by day, and in the last quarter of the cycle (night) the Caleuche at the back of the channel.
 * (The lab's old broom brujos are gone: the figures of the night are the `HeroMyth` cast.) Ids are prefixed `marea-` (no clashes) and the
 * animations live in globals.css under `.coast` and `.coast-legend`.
 * Brightness and visibility follow the light of the moment through `--sunlight`, `--life` and `--myth` on `.hero`.
 * Two SVGs on purpose: the dimming is a CSS filter, which is cheap on an SVG root (the compositor applies it) and very expensive on a
 * group inside an animated SVG (the main thread re-filters it every frame: 250 ms/s measured). The launches and the day life go in the
 * filtered one; what must not dim at night (the Caleuche and the cabin lamps, which rock in step with their launch) goes in the other.
 */
export function HeroCoast() {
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
          <path className='mooring mooring-orange' d='M778 599Q803 607 808 546' />
          <path className='mooring mooring-green' d='M1475 605Q1454 593 1466 549' />
          <g className='berth berth-orange' transform={ORANGE}>
            <g className='boat'>
              <use href='#marea-orange' />
              <use href='#marea-orange' transform='translate(0 120) scale(1 -.43)' opacity='.32' mask='url(#marea-breaks)' />
            </g>
          </g>
          <g className='berth berth-green' transform={GREEN}>
            <g className='boat second'>
              <use href='#marea-green' />
              <use href='#marea-green' transform='translate(0 114) scale(1 -.43)' opacity='.32' mask='url(#marea-breaks)' />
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
              <g className='bob'>
                <g className='wing'>
                  <path d='M-38 -6Q-20 -21 0 0Q19 -18 37 -9Q19 -11 0 4Q-17 -12 -38 -6' fill='#fdf9ef' stroke='#466077' />
                  <path d='M-38 -6l13 -6 -3 6M37 -9l-12 -3 3 4' fill='#1d3344' />
                </g>
                <path d='M-8 1L7 -2L13 1L0 5Z' fill='white' />
              </g>
            </g>
          </g>
          <g transform='translate(1320 236) scale(.62)'>
            <g className='gull trailing'>
              <g className='bob'>
                <path className='wing' d='M-32 -12Q-12 -13 0 0Q13 -14 32 -9Q13 -10 0 5Q-15 -9 -32 -12' fill='#fef9ed' stroke='#536c7a' />
              </g>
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
          <linearGradient id='marea-lamplight' x2='.3' y2='1'>
            <stop stopColor='#d68642' />
            <stop offset='.72' stopColor='#ffe4a2' />
            <stop offset='1' stopColor='#ffa756' />
          </linearGradient>
          <radialGradient id='marea-lamp-halo'>
            <stop stopColor='#ffab48' stopOpacity='.5' />
            <stop offset='1' stopColor='#ffae55' stopOpacity='0' />
          </radialGradient>
          <radialGradient id='marea-ghost'>
            <stop stopColor='#9af7ea' stopOpacity='.52' />
            <stop offset='1' stopColor='#a6deff' stopOpacity='0' />
          </radialGradient>
        </defs>
        <g className='berth berth-orange' transform={ORANGE}>
          <g className='boat'>
            <CabinLight name='orange' />
          </g>
        </g>
        <g className='berth berth-green' transform={GREEN}>
          <g className='boat second'>
            <CabinLight name='green' />
          </g>
        </g>
        <g className='legend'>
          <g transform='translate(659 450) scale(.88)'>
            <g className='marea-caleuche'>
              <ellipse cx='74' cy='64' rx='119' ry='48' fill='url(#marea-ghost)' opacity='.46' />
              <CoastImage src={COAST_BOATS.caleuche} width={148} height={99} />
              <ellipse cx='74' cy='91' rx='104' ry='11' fill='url(#marea-ghost)' opacity='.75' />
              <path d='M15 96h84M26 99h42M33 102h18' stroke='#8edae0' opacity='.36' />
            </g>
          </g>
        </g>
      </svg>
    </>
  );
}
