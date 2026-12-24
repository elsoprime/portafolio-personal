import { HeroBirds } from '@/components/hero-birds';
import { HERO_ASSETS } from '@/lib/hero-assets';

/**
 * The life on the water, inline SVG in background pixels (it scales with the picture), taken from the owner's lab
 * (hero-lab/assets/coast.svg, S17): black-necked swans by day (the birds that cross the sky are `HeroBirds`, drawn by a script).
 * The two launches and the Caleuche left the hero in stage M6.3 (S8: the launches come back redesigned in their own PR, the Caleuche
 * in the kitchen view). Ids are prefixed `marea-` (no clashes) and the animations live in globals.css under `.coast`.
 * Brightness and visibility follow the light of the moment through `--sunlight` and `--life` on `.hero`; the dimming is a CSS filter on the
 * SVG root, cheap there (the compositor applies it) and very expensive on a group inside an animated SVG (250 ms/s measured).
 */
export function HeroCoast() {
  const viewBox = `0 0 ${HERO_ASSETS.width} ${HERO_ASSETS.height}`;
  return (
    <>
      <svg className='coast' viewBox={viewBox} preserveAspectRatio='none' aria-hidden='true' focusable='false'>
        <defs>
          <g id='marea-swan'>
            <path d='M-18 22L38 21L16 24L-8 23' fill='#d9f5ff' opacity='.8' />
            <path d='M0 12Q16 10 26 16L29 20Q8 24 4 17Z' fill='#fff7e3' />
            <path d='M7 14Q16 17 25 16Q14 22 7 14' fill='#adbfca' />
            <path d='M26 18C35 12 22 3 31 2' fill='none' stroke='#0d202a' strokeWidth='3.5' />
            <path d='M30 1L37 4H30Z' fill='#e74e26' />
            <path d='M4 24L31 24L21 26L26 28L9 26Z' fill='#d8eef3' opacity='.54' />
          </g>
        </defs>

        <g className='daylife'>
          <g transform='translate(716 688)'>
            <g className='swan'>
              <use href='#marea-swan' />
              <use href='#marea-swan' transform='translate(-49 16) scale(.82)' />
            </g>
          </g>
        </g>
      </svg>
      {/* The birds the script moves live outside the filtered SVG: inside it, each frame re-painted the whole coast. */}
      <HeroBirds />
    </>
  );
}
