import { HeroArt } from '@/components/hero-art';
import { HeroHotspots } from '@/components/hero-hotspots';
import { HeroHud } from '@/components/hero-hud';
import { ConsoleMadera, ExplorarMadera, GithubMadera } from '@/components/hero-madera';
import { HeroMotion } from '@/components/hero-motion';
import type { Profile } from '@/types/content';
import { AncudClock } from '@/components/ancud-clock';
import { formatClock, getAncudClock } from '@/lib/ancud-time';
import { cssVars } from '@/lib/css-vars';
import { env } from '@/lib/env';
import { activeLayers, heroVars } from '@/lib/hero-fx';
import { dominantPhase } from '@/lib/hero-phase';
import { computeSceneInputs } from '@/lib/scene-inputs';
import { sunDimVar } from '@/lib/sun-light';
import { WEATHER_LABELS, type Weather } from '@/lib/weather';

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
      <HeroArt phase={phase} />

      <div className='hero-scrim' aria-hidden='true' />

      <HeroHotspots />
      <HeroMotion />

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
          <p className='status load-in' style={cssVars({ '--d': 3 })}>
            <span className='dot' aria-hidden='true' />
            Status: construyendo desde Ancud, Chiloé · <AncudClock initial={initialClock} />
            {weather ? ` · ${Math.round(weather.temperature)} °C, ${WEATHER_LABELS[weather.state].toLowerCase()}` : null}
          </p>
          <p className='desc load-in' style={cssVars({ '--d': 4 })}>
            {profile.heroDescription}
          </p>
          <div className='cta-row load-in' style={cssVars({ '--d': 5 })}>
            {/* Option 04 «madera de palafito» (stage botones-pala-dalca, P7): hero-madera.tsx. On a phone, past the Hero, the console opens from the navbar. */}
            <ExplorarMadera />
            <ConsoleMadera className='hero-console' />
            {profile.githubUrl ? <GithubMadera href={profile.githubUrl} label={`GitHub de ${profile.githubUrl.replace(/^https?:\/\/github\.com\//, '')}`} /> : null}
          </div>
          <p className='hint load-in' style={cssVars({ '--d': 6 })}>
            Haz clic en una casa del muelle.
          </p>
        </div>
      </div>

      <HeroHud weather={weather} initialClock={initialClock} />
    </section>
  );
}
