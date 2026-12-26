import { artBoxVars } from '@/components/art-box-vars';
import { HeroBoats } from '@/components/hero-boats';
import { HeroCoast } from '@/components/hero-coast';
import { HeroDeferredPhases } from '@/components/hero-deferred-phases';
import { HeroMoon } from '@/components/hero-moon';
import { HeroPicture } from '@/components/hero-picture';
import { HeroSun } from '@/components/hero-sun';
import { HeroWaterLoader } from '@/components/hero-water-loader';
import { HERO_ASSETS } from '@/lib/hero-assets';
import type { SunSky } from '@/lib/sun-sky';
import { HERO_PHASES, type HeroPhase } from '@/types/hero';

const others = (phase: HeroPhase): HeroPhase[] => HERO_PHASES.filter((p) => p !== phase);

/**
 * The picture of the hero: the three MAREA backgrounds (day, tarde, night: the same camera, 1921 x 819) stacked and
 * crossfaded with CSS opacity (`--o-tarde`, `--o-night`, set by the server for `phase` and by the HUD later). Over them sit the
 * WebGL water (when the device and the visitor allow it: it draws the same picture with the sea moving and takes over the shimmer
 * and the mist), the two launches (stage lanchas-realistas: on the water, so the veils after them darken them), the sun (G-2 B, only above −6°), the real moon (night only, stage B2), the shooting stars (stage D, CSS only), the low-sun veil (stage C, `--sun-dim`), the clouds and the CSS water shimmer, then the
 * coast layer (swans and gulls) and the mist;
 * over everything the rain and the wind streaks. The overcast is a grey cast over the sky only (it never covers the houses or the sea: S16/L38). Which of them show is up to `data-fx` and the `--fx-*` variables of the hero.
 * Only `phase` (the current one, the LCP) is in the HTML; the others arrive after first paint.
 * The picture box is sized and placed by CSS alone, so the server-rendered page is already framed.
 */
export function HeroArt({ phase, sun }: { phase: HeroPhase; sun: SunSky | null }) {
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
              <HeroPicture phase={phase} eager />
            </div>
            <HeroDeferredPhases phases={others(phase)} />
            <HeroWaterLoader />
            <HeroBoats />
            <HeroSun initial={sun} />
            <HeroMoon />
            <div className='meteors' aria-hidden='true'>
              <i />
              <i />
            </div>
            <div className='blend-dip' />
            <div className='sun-dim' />
            <div className='fx fx-clouds'>
              <i />
              <i />
              <i />
            </div>
            <div className='fx fx-shimmer'>
              <i />
              <i />
            </div>
            <div className='fx fx-overcast' />
          </div>
          <div className='layer layer-front'>
            <HeroCoast />
            <div className='fx fx-mist'>
              <i />
              <i />
            </div>
          </div>
        </div>
      </div>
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
