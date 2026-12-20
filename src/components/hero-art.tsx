import { preload } from 'react-dom';
import { artBoxVars } from '@/components/art-box-vars';
import { HeroDeferredPhases } from '@/components/hero-deferred-phases';
import { HeroNightSky } from '@/components/hero-night-sky';
import { HeroPicture } from '@/components/hero-picture';
import { HERO_ASSETS } from '@/lib/hero-assets';
import { heroImage, heroSizes, type HeroLayerName } from '@/lib/hero-image';
import { HERO_PHASES, type HeroPhase } from '@/types/hero';

/** Asks for the LCP images before the `<img>` is parsed. AVIF only: a browser without it ignores the hint and the `<picture>` falls back to WebP. */
function preloadLcp(phase: HeroPhase): void {
  const sizes = heroSizes();
  const layers: HeroLayerName[] = phase === 'night' ? ['plate', 'front', 'windows'] : ['plate', 'front'];
  for (const layer of layers) {
    const image = heroImage(layer, phase);
    preload(image.src, { as: 'image', imageSrcSet: image.avif, imageSizes: sizes, type: 'image/avif', fetchPriority: layer === 'plate' ? 'high' : 'auto' });
  }
}

/** Half the height (source px) of the soft band over the horizon on phones. */
const HAZE = 22;

const others = (phase: HeroPhase): HeroPhase[] => HERO_PHASES.filter((p) => p !== phase);

/**
 * The picture of the hero: for each time of day a plate (sea, cordillera, sky) and a front layer (houses and boats)
 * stacked and crossfaded with CSS opacity (`--o-tarde`, `--o-night`, set by the server for `phase` and by the HUD later).
 * Over the plate sit the night sky (stars, mythology), the clouds and the water shimmer; over the houses the mist, the window glow;
 * over everything the overcast, the rain and the wind streaks. Which of them show is up to `data-fx` and the `--fx-*` variables of the hero.
 * Only `phase` (the current one, the LCP) is in the HTML; the others arrive after first paint.
 * The picture box is sized and placed by CSS alone, so the server-rendered page is already framed.
 */
export function HeroArt({ phase }: { phase: HeroPhase }) {
  preloadLcp(phase);
  return (
    <div className='stage' id='escena'>
      <div className='sky-fill' aria-hidden='true'>
        {HERO_PHASES.map((p) => (
          <i data-phase={p} key={p} style={{ background: `linear-gradient(${HERO_ASSETS.skyTop[p]} 50%, ${HERO_ASSETS.seaBottom[p]} 50%)` }} />
        ))}
      </div>
      <div className='hero-art art-box' style={artBoxVars()} aria-hidden='true'>
        <div className='layers'>
          <div className='layer layer-back'>
            <div className='phase' data-phase={phase}>
              <HeroPicture layer='plate' phase={phase} eager />
            </div>
            <HeroDeferredPhases layer='plate' phases={others(phase)} />
            <i className='horizon-haze' style={{ top: `${((HERO_ASSETS.horizon - HAZE) / HERO_ASSETS.height) * 100}%`, height: `${((2 * HAZE) / HERO_ASSETS.height) * 100}%` }} />
            <HeroNightSky />
            <div className='fx fx-clouds'>
              <i />
              <i />
              <i />
            </div>
            <div className='fx fx-shimmer'>
              <i />
              <i />
            </div>
          </div>
          <div className='layer layer-front'>
            <div className='phase' data-phase={phase}>
              <HeroPicture layer='front' phase={phase} eager />
            </div>
            <HeroDeferredPhases layer='front' phases={others(phase)} />
            <div className='fx fx-mist'>
              <i />
              <i />
            </div>
            <div className='windows'>
              {phase === 'night' ? (
                <div className='phase' data-phase='night'>
                  <HeroPicture layer='windows' phase='night' eager />
                </div>
              ) : (
                <HeroDeferredPhases layer='windows' phases={['night']} />
              )}
            </div>
          </div>
        </div>
      </div>
      <div className='fx fx-overcast' aria-hidden='true' />
      <div className='fx fx-rain' aria-hidden='true'>
        <i />
        <i />
      </div>
      <div className='fx fx-wind' aria-hidden='true'>
        <i />
        <i />
        <i />
      </div>
    </div>
  );
}
