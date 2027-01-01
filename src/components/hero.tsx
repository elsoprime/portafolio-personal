import { HeroArt } from '@/components/hero-art';
import { HeroHotspots } from '@/components/hero-hotspots';
import { HeroHud } from '@/components/hero-hud';
import { ConsoleMadera, ExplorarMadera, GithubMadera } from '@/components/hero-madera';
import { HeroMotion } from '@/components/hero-motion';
import { HeroV2 } from '@/components/hero-v2';
import type { Profile } from '@/types/content';
import { formatClock, getAncudClock } from '@/lib/ancud-time';
import { cssVars } from '@/lib/css-vars';
import { env } from '@/lib/env';
import { activeLayers, heroVars } from '@/lib/hero-fx';
import { dominantPhase } from '@/lib/hero-phase';
import { computeSceneInputs } from '@/lib/scene-inputs';
import { sunDimVar } from '@/lib/sun-light';
import { sunSky } from '@/lib/sun-sky';
import type { Weather } from '@/lib/weather';

/** The picture is the render of the current time of day (the one a no-JS visitor sees); the HUD then drives the blend, so snap to it. */
const SNAPPED_T = { day: 0, tarde: 0.5, night: 1 } as const;

/**
 * Hero. The copy and the picture are server-rendered: the picture is the MAREA background of the current
 * time of day (the LCP), crossfaded and animated with CSS; the HUD and the hotspots are the only client JavaScript.
 * The portrait does not live here: it belongs to Sobre mí (S7).
 */
export function Hero({ profile, weather }: { profile: Profile; weather: Weather | null }) {
  // HERO_SCENE_NOW is the dev/test-only fixed instant of the e2e server (unset, and ignored, in production).
  const now = env.HERO_SCENE_NOW ? new Date(env.HERO_SCENE_NOW) : new Date();
  const initialClock = formatClock(getAncudClock(now));
  const inputs = computeSceneInputs({ now, weather: weather ? { state: weather.state, sunrise: weather.sunrise, sunset: weather.sunset } : null });
  const phase = dominantPhase(inputs.time.t);
  return (
    <section
      className='hero'
      id='hero'
      aria-labelledby='hero-name'
      data-fx={activeLayers({ weather: inputs.weather, t: SNAPPED_T[phase] }).join(' ')}
      data-weather={inputs.weather}
      data-motion='running'
      // The low-sun veil (stage C) uses the real scene time, not the snapped one: the HUD computes it the same way, so it does not move after hydration.
      style={{ ...heroVars({ t: SNAPPED_T[phase], weather: inputs.weather }), ...cssVars({ '--sun-dim': sunDimVar(now, inputs.time.t) }) }}
    >
      {/* The sun for the server's instant (null by night): without JavaScript the page already has it; the client keeps it once a minute. */}
      <HeroArt phase={phase} sun={sunSky(now, { weather: inputs.weather })} />

      <div className='hero-scrim' aria-hidden='true' />

      <HeroHotspots />
      <HeroMotion />
      {/* Cielo Vivo V2 (desktop, `?hero=v2`, development only): renders nothing otherwise. */}
      {process.env.NODE_ENV === 'development' ? <HeroV2 /> : null}

      <div className='hero-fade'>
        <div className='hero-copy'>
          <p className='kicker load-in' style={cssVars({ '--d': 0 })}>
            <span className='prompt'>~$</span> {profile.heroCommand}
          </p>
          <h1 className='title load-in' id='hero-name' style={cssVars({ '--d': 1 })}>
            {profile.displayName}
          </h1>
          <p className='headline load-in' style={cssVars({ '--d': 2 })}>
            <span className='gradient-text'>{profile.headline}</span>
          </p>
          {/* The status line (Ancud, its time and the weather) lives in the arc clock (stage hud-reloj-arco, S8). */}
          <p className='desc load-in' style={cssVars({ '--d': 3 })}>
            {profile.heroDescription}
          </p>
          <div className='cta-row load-in' style={cssVars({ '--d': 4 })}>
            {/* Option 04 «madera de palafito» (stage botones-pala-dalca, P7): hero-madera.tsx. On a phone, past the Hero, the console opens from the navbar. */}
            <ExplorarMadera />
            <ConsoleMadera className='hero-console' />
            {profile.githubUrl ? <GithubMadera href={profile.githubUrl} label={`GitHub de ${profile.githubUrl.replace(/^https?:\/\/github\.com\//, '')}`} /> : null}
          </div>
          <p className='hint load-in' style={cssVars({ '--d': 5 })}>
            Haz clic en una casa del muelle.
          </p>
        </div>
      </div>

      <HeroHud weather={weather} initialClock={initialClock} />
    </section>
  );
}
