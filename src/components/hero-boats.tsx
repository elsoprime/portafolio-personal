import { cssVars } from '@/lib/css-vars';
import { HERO_ASSETS } from '@/lib/hero-assets';
import { HERO_BOATS, REFLECTION_SCALE, boatGeometry } from '@/lib/hero-boats';

const percent = (fraction: number): string => `${(fraction * 100).toFixed(3)}%`;

/**
 * The two launches of the hero (stage lanchas-realistas): each one a box in percent of the picture (HERO_BOATS, one per placement), so it
 * follows the picture at any size, whose bottom is the waterline. In it, back to front: the reflection (the box mirrored about the waterline), the ripples on the
 * waterline and the hull (last), each riding the same swell; the box clips the hull at the waterline. Decoration only: hidden from assistive
 * tech and from the pointer. The swell, the darkening by tarde and night and which of them a screen shows are in globals.css (`.lanchas`).
 */
export function HeroBoats() {
  return (
    <div className='lanchas' aria-hidden='true'>
      {HERO_BOATS.map((boat) => {
        const [first] = boat.placements;
        const image = boatGeometry(boat, first).image;
        // One set of --x/--y/--w/--h/--heave per placement (suffix: its index); the stylesheet picks one by container aspect.
        const placed: Record<`--${string}`, string> = {};
        boat.placements.forEach((at, i) => {
          const g = boatGeometry(boat, at);
          placed[`--x-${i}`] = percent(g.left / HERO_ASSETS.width);
          placed[`--y-${i}`] = percent(g.top / HERO_ASSETS.height);
          placed[`--w-${i}`] = percent(g.width / HERO_ASSETS.width);
          placed[`--h-${i}`] = percent(g.height / HERO_ASSETS.height);
          placed[`--heave-${i}`] = percent(boat.swell.heave / (g.image.height * g.height));
        });
        const sprite = <i className='lancha-img' />;
        return (
          <div
            className='lancha'
            data-boat={boat.name}
            key={boat.name}
            style={cssVars({
              ...placed,
              '--img-x': percent(image.left),
              '--img-w': percent(image.width),
              '--img-h': percent(image.height),
              '--img-below': percent(image.below),
              '--wl': percent(boat.sprite.waterline / boat.sprite.height),
              '--mirror': String(-REFLECTION_SCALE),
              '--pitch': `${boat.swell.pitch}deg`,
              '--period': `${boat.swell.period}s`,
            })}
          >
            <i className='lancha-reflejo'>{sprite}</i>
            <i className='lancha-ondas'>
              <i />
              <i />
              <i />
            </i>
            <i className='lancha-casco'>{sprite}</i>
          </div>
        );
      })}
    </div>
  );
}
