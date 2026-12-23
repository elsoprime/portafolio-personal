'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useReducedMotion } from '@/components/use-reduced-motion';
import { formatClock, getAncudClock, scenePhase, visitorTime } from '@/lib/ancud-time';
import { activeLayers, heroVars } from '@/lib/hero-fx';
import { heroTone, midPhaseLabel, phaseLabel, sceneTimeToSlider, shouldRefreshWeather, sliderToSceneTime } from '@/lib/hero-hud';
import type { Weather, WeatherState } from '@/lib/weather';
import { WEATHER_LABELS, WEATHER_STATES } from '@/lib/weather-states';
import { loadSceneOverride } from '@/lib/load-scene-override';
import { computeSceneInputs } from '@/lib/scene-inputs';
import { markSceneInteraction, publishHeroScene } from '@/lib/hero-scene-store';

type TimeMode = { kind: 'live' } | { kind: 'manual'; t: number; morning: boolean };
type WeatherMode = { kind: 'live' } | { kind: 'manual'; state: WeatherState };

/** Until the clock is read on the client the slider rests at dusk, as in the artboard. */
const RESTING_TIME = { t: 0.5, morning: false } as const;
/** The weather is checked once a minute; it is fetched every 15 minutes (`shouldRefreshWeather`). */
const WEATHER_CHECK_MS = 60_000;

// Development override: start loading it as soon as this module runs, not after hydration (the effect below reads it).
if (typeof window !== 'undefined') void loadSceneOverride(window.location.search);

const asWeatherState = (value: string): WeatherState | undefined => WEATHER_STATES.find((state) => state === value);

/**
 * Bottom bar of the hero: Ancud place and time, the visitor's time, the scene time slider ("Hora real" returns to
 * the live Ancud time), the weather (live from the server, or chosen by hand) and pause.
 * It drives the image scene by writing CSS variables and data attributes on `.hero` (see `heroVars`); the stylesheet
 * does the crossfade, the weather layers and the pause. No React state per frame, nothing to load.
 */
export function HeroHud({ weather, initialClock }: { weather: Weather | null; initialClock: string }) {
  const hudRef = useRef<HTMLDivElement>(null);
  const reducedMotion = useReducedMotion();
  const [now, setNow] = useState<Date | null>(null);
  const [liveWeather, setLiveWeather] = useState<Weather | null>(weather);
  const [timeMode, setTimeMode] = useState<TimeMode>({ kind: 'live' });
  const [weatherMode, setWeatherMode] = useState<WeatherMode>({ kind: 'live' });
  const [overrideLoaded, setOverrideLoaded] = useState(false);
  const [pausedChoice, setPausedChoice] = useState(false);
  const [announcement, setAnnouncement] = useState('');

  // Ancud clock: read right after mount, then on every minute boundary.
  useLayoutEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const tick = (): void => {
      const date = new Date();
      setNow(date);
      timer = setTimeout(tick, 60_000 - (date.getTime() % 60_000) + 50);
    };
    tick();
    return () => clearTimeout(timer);
  }, []);

  // Development only: ?hora and ?clima start the HUD in manual mode, matching what the scene started with.
  useEffect(() => {
    let cancelled = false;
    void loadSceneOverride(window.location.search).then((override) => {
      if (cancelled) return;
      if (override?.time) setTimeMode({ kind: 'manual', t: override.time.t, morning: override.time.morning });
      if (override?.weather) setWeatherMode({ kind: 'manual', state: override.weather });
      setOverrideLoaded(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Live weather: refreshed every 15 minutes while the page is visible; a failed refresh keeps the last good value.
  useEffect(() => {
    let lastFetchedAt = Date.now();
    const abort = new AbortController();
    const refresh = async (): Promise<void> => {
      lastFetchedAt = Date.now();
      const { fetchLiveWeather } = await import('@/lib/weather-live');
      const next = await fetchLiveWeather(undefined, abort.signal);
      if (next) setLiveWeather(next);
    };
    const check = (): void => {
      if (shouldRefreshWeather({ lastFetchedAt, now: Date.now(), hidden: document.hidden })) void refresh();
    };
    const timer = setInterval(check, WEATHER_CHECK_MS);
    document.addEventListener('visibilitychange', check);
    return () => {
      abort.abort();
      clearInterval(timer);
      document.removeEventListener('visibilitychange', check);
    };
  }, []);

  const liveTime = now ? computeSceneInputs({ now, weather: liveWeather }).time : null;
  const time = timeMode.kind === 'manual' ? timeMode : (liveTime ?? RESTING_TIME);
  const phase = scenePhase(time.t, time.morning);
  const weatherState: WeatherState = weatherMode.kind === 'manual' ? weatherMode.state : (liveWeather?.state ?? 'despejado');
  const timeKnown = timeMode.kind === 'manual' || liveTime !== null;

  // The scene: opacity of the three renders and the weather layers, as variables on the hero (the CSS eases them).
  useLayoutEffect(() => {
    const hero = hudRef.current?.closest<HTMLElement>('.hero');
    if (!hero || !overrideLoaded || !timeKnown) return;
    for (const [name, value] of Object.entries(heroVars({ t: time.t, weather: weatherState }))) hero.style.setProperty(name, value);
    hero.dataset.fx = activeLayers({ weather: weatherState, t: time.t }).join(' ');
    hero.dataset.weather = weatherState;
  }, [overrideLoaded, timeKnown, time.t, weatherState]);

  // The low-sun veil (stage C): in «Hora real» the real height of the sun, on the minute tick, the same value the server rendered; by hand
  // (the slider or ?hora) neutral. The ephemeris stays out of the initial JavaScript (dynamic import, like hero-moon.tsx).
  const liveT = timeMode.kind === 'live' ? liveTime?.t : undefined;
  useLayoutEffect(() => {
    const hero = hudRef.current?.closest<HTMLElement>('.hero');
    if (!hero || !overrideLoaded || !timeKnown) return;
    if (liveT === undefined || !now) {
      hero.style.setProperty('--sun-dim', '0');
      return;
    }
    let cancelled = false;
    void import('@/lib/sun-light').then(({ sunDimVar }) => {
      if (!cancelled) hero.style.setProperty('--sun-dim', sunDimVar(now, liveT));
    });
    return () => {
      cancelled = true;
    };
  }, [overrideLoaded, timeKnown, liveT, now]);

  // The hero (and the navbar over it) take the light or the dark palette to stay readable over the sky of the moment.
  useLayoutEffect(() => {
    if (!timeKnown) return;
    const root = document.documentElement;
    root.dataset.heroTone = heroTone(time.t);
    return () => {
      delete root.dataset.heroTone;
    };
  }, [timeKnown, time.t]);

  const paused = reducedMotion || pausedChoice;

  // Pause freezes the scene animations (clouds, rain, water, stars, figures); the time and the weather still change.
  useLayoutEffect(() => {
    const hero = hudRef.current?.closest<HTMLElement>('.hero');
    if (hero) hero.dataset.motion = paused ? 'paused' : 'running';
  }, [paused]);
  // The WebGL water follows the same scene (time, weather, pause) through a one-way notice: the HUD stays the only time source.
  useLayoutEffect(() => {
    if (overrideLoaded && timeKnown) publishHeroScene({ t: time.t, weather: weatherState, paused });
  }, [overrideLoaded, timeKnown, time.t, weatherState, paused]);
  const clock = now ? formatClock(getAncudClock(now)) : initialClock;
  const visitor = now ? visitorTime(now, Intl.DateTimeFormat().resolvedOptions().timeZone)?.text : undefined;
  const liveShown = weatherMode.kind === 'live' && liveWeather !== null;

  const weatherText = liveShown
    ? `${Math.round(liveWeather.temperature)} °C · ${WEATHER_LABELS[liveWeather.state]}`
    : weatherMode.kind === 'manual'
      ? `Simulado · ${WEATHER_LABELS[weatherMode.state]}`
      : 'Clima en vivo no disponible';
  const weatherNote = liveShown
    ? 'Clima en vivo: Open-Meteo (CC BY 4.0)'
    : weatherMode.kind === 'manual'
      ? 'Clima simulado por ti · en vivo: Open-Meteo (CC BY 4.0)'
      : 'Clima en vivo no disponible por ahora.';

  const goLive = (): void => {
    setTimeMode({ kind: 'live' });
    setAnnouncement(`Hora real de Ancud: ${liveTime ? phaseLabel(liveTime.t, liveTime.morning).toLowerCase() : 'actualizando'}.`);
  };
  const chooseWeather = (value: string): void => {
    const state = asWeatherState(value);
    if (!state) return;
    setWeatherMode(liveWeather && state === liveWeather.state ? { kind: 'live' } : { kind: 'manual', state });
    setAnnouncement(`Clima de la escena: ${WEATHER_LABELS[state].toLowerCase()}.`);
  };

  return (
    <div
      className='hud'
      ref={hudRef}
      role='group'
      aria-label='Controles de la escena'
      data-scene-mode={timeMode.kind}
      data-scene-time={time.t.toFixed(2)}
      data-scene-phase={phase}
      data-scene-weather={weatherState}
      data-weather-mode={weatherMode.kind}
      data-live-weather={liveWeather ? `${Math.round(liveWeather.temperature)} °C · ${WEATHER_LABELS[liveWeather.state]}` : undefined}
    >
      <div className='hud-place'>
        <span className='place-name'>
          <svg viewBox='0 0 24 24' aria-hidden='true'>
            <path d='M12 22s7-6.2 7-12a7 7 0 0 0-14 0c0 5.8 7 12 7 12z' />
            <circle cx='12' cy='10' r='2.5' />
          </svg>
          Ancud, Chiloé · <time className='hud-clock'>{clock}</time>
        </span>
        <span className='dim'>
          <span className='hud-coords'>41°52′S 73°49′W · </span>
          <span className='hud-weather'>{weatherText}</span>
        </span>
        <span className='dim hud-visitor'>{visitor ?? 'Tu hora: --:--'}</span>
      </div>
      <div className='hud-time hud-scene'>
        <label htmlFor='hud-time-range'>Hora de la escena</label>
        <input
          type='range'
          id='hud-time-range'
          min={0}
          max={100}
          step={1}
          value={sceneTimeToSlider(time.t)}
          aria-valuetext={phaseLabel(time.t, time.morning)}
          onPointerDown={markSceneInteraction}
          onFocus={markSceneInteraction}
          onChange={(event) => {
            const next = sliderToSceneTime(event.currentTarget.valueAsNumber, time.morning);
            setTimeMode({ kind: 'manual', t: next.t, morning: next.morning });
          }}
        />
        <div className='ticks' aria-hidden='true'>
          <span>Día</span>
          <span>{midPhaseLabel(time.morning)}</span>
          <span>Noche</span>
        </div>
        <p className='weather-note'>{weatherNote}</p>
        <p className='weather-note landscape-note'>Paisaje inspirado en Chiloé: palafitos de Castro y mar interior. Ilustración generada con IA y editada por Esteban Leonardo.</p>
      </div>
      <div className='hud-actions'>
        <button className='pill hud-scene' type='button' aria-pressed={timeMode.kind === 'live'} onClick={goLive}>
          <span aria-hidden='true'>{timeMode.kind === 'live' ? '●' : '○'}</span> Hora real
        </button>
        <label className='pill weather-pill hud-scene'>
          <span className='sr-only'>{liveShown ? 'Clima de la escena (en vivo)' : 'Clima de la escena'}</span>
          <span aria-hidden='true'>Clima</span>
          <select value={weatherState} onChange={(event) => chooseWeather(event.currentTarget.value)}>
            {WEATHER_STATES.map((state) => (
              <option value={state} key={state}>
                {WEATHER_LABELS[state]}
              </option>
            ))}
          </select>
        </label>
        <button className='pill hud-scene' type='button' disabled={reducedMotion} onClick={() => setPausedChoice(!pausedChoice)}>
          {reducedMotion ? 'Movimiento reducido' : paused ? 'Reanudar' : 'Pausar'}
        </button>
      </div>
      <p className='sr-only' role='status'>
        {announcement}
      </p>
    </div>
  );
}
