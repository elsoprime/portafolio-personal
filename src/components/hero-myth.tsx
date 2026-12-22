import { HeroFullMoon } from '@/components/hero-full-moon';

/**
 * The night cast of the lab (S17, hero-lab/mitos): the Brujo and the Voladora cross the sky, the Pincoya rises with the tide, and the Trauco and
 * the Invunche stand still on their islets. Pure markup: the sprites, the positions and the animations are CSS (`.myth-cast` in globals.css), which
 * keeps the whole group out of the layout, and so its images off the network, until the last quarter of the cycle (`data-fx~='myth'`).
 * It sits after the coast SVGs and under the house hotspots, and it never takes a click. On full-moon nights it also holds the Voladora's
 * crossing of the moon disc (HeroFullMoon), which renders nothing until the moon layer gives it a disc.
 */
export function HeroMyth() {
  return (
    <div className='myth-cast' aria-hidden='true'>
      <span className='myth-brujo' />
      <span className='myth-voladora' />
      <span className='myth-pincoya' />
      <div className='islet islet-trauco'>
        <span className='myth-trauco' />
      </div>
      <div className='islet islet-invunche'>
        <span className='myth-invunche' />
      </div>
      <HeroFullMoon />
    </div>
  );
}
