import { cssVars } from '@/lib/css-vars';
import { HERO_ASSETS } from '@/lib/hero-assets';
import { PERCH_BOX, PERCH_SPRITE } from '@/lib/hero-boat-gull';
import { HERO_BOATS, REFLECTION_SCALE, boatGeometry } from '@/lib/hero-boats';

const percent = (fraction: number): string => `${(fraction * 100).toFixed(3)}%`;

/**
 * The boats of the hero (stage lanchas-realistas): each one a box in percent of the picture (HERO_BOATS, one per placement), so it
 * follows the picture at any size, whose bottom is the waterline. In it, back to front: the reflection (the box mirrored about the waterline), the ripples on the
 * waterline and the hull (last), each riding the same swell; the box clips the hull at the waterline, and `--refl-clip` the reflection where it
 * must stop short (HeroBoat.reflection). Decoration only: hidden from assistive
 * tech and from the pointer. The swell, the darkening by tarde and night and which of them a screen shows are in globals.css (`.lanchas`).
 * The yellow launch's hull sprite carries the canvas of the gull that lands on it (hero-boat-gull.ts, T4), centred on its feet on the wheelhouse
 * roof: hero-birds.tsx draws it and shows it (`data-gull`) while the gull stands there, so it rides the swell with the hull.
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
        const hull =
          boat.name === 'lancha-amarilla' ? (
            <i className='lancha-img'>
              <canvas
                className='lancha-gaviota'
                style={cssVars({
                  '--gx': percent((PERCH_SPRITE.x - PERCH_BOX / 2) / boat.sprite.width),
                  '--gy': percent((PERCH_SPRITE.y - PERCH_BOX / 2) / boat.sprite.height),
                  '--gw': percent(PERCH_BOX / boat.sprite.width),
                  '--gh': percent(PERCH_BOX / boat.sprite.height),
                })}
              />
            </i>
          ) : (
            sprite
          );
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
              ...('reflection' in boat ? { '--refl-clip': percent(1 - boat.reflection / REFLECTION_SCALE) } : {}),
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
            <i className='lancha-casco'>{hull}</i>
          </div>
        );
      })}
    </div>
  );
}
