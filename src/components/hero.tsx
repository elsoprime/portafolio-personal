import Link from 'next/link';
import { ConsoleButton } from '@/components/console-button';
import { HeroArt } from '@/components/hero-art';
import { HeroHotspots } from '@/components/hero-hotspots';
import { HeroHud } from '@/components/hero-hud';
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
            <Link className='cta-primary' href='/#proyectos'>
              Explorar proyectos →
            </Link>
            <ConsoleButton className='pill hero-console' label='Abrir consola' />
            {profile.githubUrl ? (
              <a
                className='pill social'
                href={profile.githubUrl}
                aria-label={`GitHub de ${profile.githubUrl.replace(/^https?:\/\/github\.com\//, '')}`}
              >
                <svg viewBox='0 0 16 16' aria-hidden='true'>
                  <path d='M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8z' />
                </svg>
              </a>
            ) : null}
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
