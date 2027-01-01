'use client';

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { ArcOverlay, ArcSky, WeatherIcon } from '@/components/hud/arc-layers';
import { HudPicture, moonStyle, plateVars } from '@/components/hud/hud-images';
import { useFold } from '@/components/hud/use-fold';
import { useReducedMotion } from '@/components/use-reduced-motion';
import { approximateSunHours, formatClock, getAncudClock, moonPhase, scenePhase, visitorTime } from '@/lib/ancud-time';
import { cssVars } from '@/lib/css-vars';
import { activeLayers, heroVars } from '@/lib/hero-fx';
import { heroTone, midPhaseLabel, phaseLabel, sceneTimeToSlider, shouldRefreshWeather, sliderToSceneTime } from '@/lib/hero-hud';
import { composeAtmosphere, type ForcedAtmosphere } from '@/lib/hero-v2-weather';
import { HUD_SPRITES, moonSprite } from '@/lib/hud-assets';
import { GEO, PLATE, astroKind, formatMinutes, hudMode, keyMinutes, minutesAtPoint, minutesToSceneTime, railPoint, sceneTimeToMinutes } from '@/lib/hud-clock';
import type { Weather, WeatherState } from '@/lib/weather';
import { WEATHER_LABELS, WEATHER_STATES } from '@/lib/weather-states';
import { loadSceneOverride } from '@/lib/load-scene-override';
import { computeSceneInputs } from '@/lib/scene-inputs';
import { markSceneInteraction, publishHeroScene } from '@/lib/hero-scene-store';

/** `minutes` is where the sun or the moon sits on the arc when it was set there (a drag, the keys); from the slider or `?hora` it follows `t`. */
type TimeMode = { kind: 'live' } | { kind: 'manual'; t: number; morning: boolean; minutes: number | null };
type WeatherMode = { kind: 'live' } | { kind: 'manual'; state: WeatherState };

/** Until the clock is read on the client the slider rests at dusk, as in the artboard. */
const RESTING_TIME = { t: 0.5, morning: false } as const;
/** The weather is checked once a minute; it is fetched every 15 minutes (`shouldRefreshWeather`). */
const WEATHER_CHECK_MS = 60_000;

// Development override: start loading it as soon as this module runs, not after hydration (the effect below reads it).
if (typeof window !== 'undefined') void loadSceneOverride(window.location.search);

const asWeatherState = (value: string): WeatherState | undefined => WEATHER_STATES.find((state) => state === value);

/** Plate rectangle → its place on the plate, in percent (the centre on both layouts; the side pieces on desktop only). */
const geo = ({ x, y, w, h }: { x: number; y: number; w: number; h: number }) =>
  cssVars({ '--gx': pct(x, PLATE.width), '--gy': pct(y, PLATE.height), '--gw': pct(w, PLATE.width), '--gh': pct(h, PLATE.height) });
const pct = (value: number, of: number): string => `${((value / of) * 100).toFixed(3)}%`;
const clockMinutes = (clock: string): number => Number(clock.slice(0, 2)) * 60 + Number(clock.slice(3, 5));
/** Development `?hora=HH:MM` (the e2e of the home sections, which follow the hour): a minute of the day, or undefined. */
const queryMinutes = (search: string): number | undefined => {
  const match = /^(\d{1,2}):(\d{2})$/.exec(new URLSearchParams(search).get('hora') ?? '');
  return match && Number(match[1]) < 24 && Number(match[2]) < 60 ? Number(match[1]) * 60 + Number(match[2]) : undefined;
};

/** The phrase of each phase in the clock's announcements and labels (lámina 03). */
const PHASE_TEXT = { dia: 'de día', amanecer: 'amanecer', atardecer: 'atardecer', noche: 'de noche' } as const;

/**
 * The arc clock of the hero (stage hud-reloj-arco, T2; lámina 03): folded as the owner's medallion with the sun or the moon and the Ancud
 * time; open, the plate with the live sky, the sun or the moon on the rail of the day, the scene time, the weather, «Tiempo real» (the
 * time and the weather of Ancud) and «Modo explorador» (drag the sun or the moon, pick the weather), pause and the visitor's time. On a
 * phone (≤ 900 px, T3, lámina 04) the same DOM shows only the arch of the plate, with the side pieces in a wood sheet under it (globals.css).
 * It drives the image scene by writing CSS variables and data attributes on `.hero` (see `heroVars`); the stylesheet
 * does the crossfade, the weather layers and the pause. No React state per frame.
 */
export function HeroHud({ weather, initialClock }: { weather: Weather | null; initialClock: string }) {
  const hudRef = useRef<HTMLDivElement>(null);
  const plateRef = useRef<HTMLDivElement>(null);
  const rangeRef = useRef<HTMLInputElement>(null);
  const medallionRef = useRef<HTMLButtonElement>(null);
  const reducedMotion = useReducedMotion();
  const [now, setNow] = useState<Date | null>(null);
  const [liveWeather, setLiveWeather] = useState<Weather | null>(weather);
  const [timeMode, setTimeMode] = useState<TimeMode>({ kind: 'live' });
  const [weatherMode, setWeatherMode] = useState<WeatherMode>({ kind: 'live' });
  const [overrideLoaded, setOverrideLoaded] = useState(false);
  const [pausedChoice, setPausedChoice] = useState(false);
  const [announcement, setAnnouncement] = useState('');
  const [pinned, setPinned] = useState(false);
  const [forcedMoon, setForcedMoon] = useState<number | undefined>(undefined);
  const [forcedAtmosphere, setForcedAtmosphere] = useState<ForcedAtmosphere | undefined>(undefined);
  const [idle, setIdle] = useState(false);
  const [dragging, setDragging] = useState(false);
  const { expanded, opened, wake, poke, fold, hold } = useFold(hudRef, pinned);
  // Folding from inside (Plegar) gives the focus back to the medallion without opening it again; opening from the medallion hands it to
  // «Hora de la escena» once the panel shows (a hidden control cannot take it).
  const refocus = useRef(false);
  /** The server's sun hours, for the development `?hora=HH:MM` (read once, when the override loads). */
  const serverWeather = useRef(weather);
  const focusRange = useRef(false);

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
      if (override?.time) setTimeMode({ kind: 'manual', t: override.time.t, morning: override.time.morning, minutes: null });
      // `override` exists only in development: there `?hora=HH:MM` also sets the clock, at that minute.
      const forcedMinutes = override && !override.time ? queryMinutes(window.location.search) : undefined;
      if (forcedMinutes !== undefined) {
        const scene = minutesToSceneTime(forcedMinutes, serverWeather.current ?? approximateSunHours(getAncudClock(new Date())));
        setTimeMode({ kind: 'manual', t: scene.t, morning: scene.morning, minutes: forcedMinutes });
      }
      if (override?.weather) setWeatherMode({ kind: 'manual', state: override.weather });
      if (override?.hud === 'abierto') setPinned(true);
      setForcedMoon(override?.moon);
      setForcedAtmosphere(override?.atmosphere);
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

  // The low-sun veil (stage C): in «Tiempo real» the real height of the sun, on the minute tick, the same value the server rendered; by hand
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

  // Lazy sprites (D-T8): the frame, the moons and the button plates come with the first unfold, or on desktop at the first idle moment.
  useEffect(() => {
    if (!window.matchMedia('(min-width: 901px)').matches || !('requestIdleCallback' in window)) return;
    const id = window.requestIdleCallback(() => setIdle(true));
    return () => window.cancelIdleCallback(id);
  }, []);
  const assets = idle || opened;

  useEffect(() => {
    if (expanded && focusRange.current) rangeRef.current?.focus({ preventScroll: true });
    if (expanded) focusRange.current = false;
    if (expanded || !refocus.current) return;
    medallionRef.current?.focus({ preventScroll: true });
    refocus.current = false;
  }, [expanded]);

  const clock = now ? formatClock(getAncudClock(now)) : initialClock;
  const visitor = now ? visitorTime(now, Intl.DateTimeFormat().resolvedOptions().timeZone) : null;
  const liveShown = weatherMode.kind === 'live' && liveWeather !== null;
  const mode = hudMode(timeMode.kind, weatherMode.kind);

  // Where the sun or the moon sits: the Ancud minute in «Tiempo real»; by hand the minute it was put at, or the place of the slider time.
  const ancud = now ? getAncudClock(now) : null;
  const liveMinutes = ancud ? ancud.hour * 60 + ancud.minute : clockMinutes(initialClock);
  const sun = liveWeather ?? approximateSunHours(ancud ?? getAncudClock(new Date()));
  const minutes = timeMode.kind === 'manual' ? (timeMode.minutes ?? sceneTimeToMinutes(timeMode.t, timeMode.morning, sun)) : liveMinutes;
  // The WebGL water and the sun follow the same scene (time, weather, pause) through a one-way notice: the HUD stays the only time source. By hand the sun also gets the minute (G-2 D6).
  // The home sections follow the clock's minute in both modes (atmosfera-store.ts: their single visual hour travels to it).
  const sceneMinutes = timeMode.kind === 'manual' ? minutes : undefined;
  // PR 04: the real atmosphere (code, wind, gust, cloud cover) travels with the scene only in «Tiempo real»; a simulated weather (?clima= or the explorer's choice) publishes none,
  // so the scene is never a mix. The development parameters (?viento= ...) stand in for it, over the real data, while the weather is not simulated.
  const atmosphere = useMemo(
    () => (weatherMode.kind === 'live' ? composeAtmosphere(timeMode.kind === 'live' ? liveWeather : null, forcedAtmosphere) : undefined),
    [weatherMode.kind, timeMode.kind, liveWeather, forcedAtmosphere],
  );
  useLayoutEffect(() => {
    if (overrideLoaded && timeKnown)
      publishHeroScene({
        t: time.t,
        weather: weatherState,
        paused,
        ...(sceneMinutes === undefined ? {} : { minutes: sceneMinutes }),
        clockMinutes: minutes,
        sunrise: sun.sunrise,
        sunset: sun.sunset,
        ...(atmosphere ? { atmosphere } : {}),
      });
  }, [overrideLoaded, timeKnown, time.t, weatherState, paused, sceneMinutes, minutes, sun.sunrise, sun.sunset, atmosphere]);
  const kind = astroKind(time.t);
  const moon = now && kind === 'luna' ? moonSprite(forcedMoon ?? moonPhase(now)) : null;
  const rail = railPoint(minutes);
  const valueText = `${formatMinutes(minutes)} · ${phaseLabel(time.t, time.morning)}`;

  const weatherText = liveShown
    ? `${Math.round(liveWeather.temperature)} °C · ${WEATHER_LABELS[liveWeather.state]}`
    : weatherMode.kind === 'manual'
      ? `${WEATHER_LABELS[weatherMode.state]} · simulado`
      : 'Clima en vivo no disponible';
  const weatherNote = liveShown
    ? 'Clima en vivo: Open-Meteo (CC BY 4.0)'
    : weatherMode.kind === 'manual'
      ? 'Clima simulado por ti · en vivo: Open-Meteo (CC BY 4.0)'
      : 'Clima en vivo no disponible por ahora.';

  const setSceneMinutes = (next: number): void => {
    const scene = minutesToSceneTime(next, sun);
    setTimeMode({ kind: 'manual', t: scene.t, morning: scene.morning, minutes: next });
  };
  const goLive = (): void => {
    setTimeMode({ kind: 'live' });
    setWeatherMode({ kind: 'live' });
    setAnnouncement(`Tiempo real: ${formatMinutes(liveMinutes)} en Ancud, ${liveTime ? PHASE_TEXT[liveTime.phase] : 'actualizando'}.`);
  };
  const goExplorer = (): void => {
    if (mode === 'explorer') return;
    setTimeMode({ kind: 'manual', t: time.t, morning: time.morning, minutes: liveMinutes });
    setAnnouncement('Modo explorador: mueve el sol o la luna por el arco y elige el clima.');
  };
  const chooseWeather = (value: string): void => {
    const state = asWeatherState(value);
    if (!state) return;
    setWeatherMode(liveWeather && state === liveWeather.state ? { kind: 'live' } : { kind: 'manual', state });
    setAnnouncement(`Clima de la escena: ${WEATHER_LABELS[state].toLowerCase()}.`);
  };
  const onRangeKey = (event: KeyboardEvent<HTMLInputElement>): void => {
    const next = keyMinutes(minutes, event.key);
    if (next === undefined) return;
    event.preventDefault();
    setSceneMinutes(next);
  };

  // The sun or the moon is the slider's visible thumb (D-T2): a drag on it or on the ring of the arc moves «Hora de la escena».
  const minutesAt = (event: PointerEvent): number | null => {
    const box = plateRef.current?.getBoundingClientRect();
    if (!box || box.width === 0) return null;
    return minutesAtPoint(((event.clientX - box.left) / box.width) * PLATE.width, ((event.clientY - box.top) / box.height) * PLATE.height);
  };
  const endDrag = (): void => {
    if (!dragging) return;
    hold(false);
    setDragging(false);
    poke();
  };
  const drag = {
    onPointerDown: (event: PointerEvent<Element>): void => {
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      const next = minutesAt(event);
      if (next === null) return;
      event.preventDefault();
      event.currentTarget.setPointerCapture(event.pointerId);
      hold(true);
      setDragging(true);
      rangeRef.current?.focus({ preventScroll: true });
      setSceneMinutes(next);
    },
    onPointerMove: (event: PointerEvent<Element>): void => {
      if (!dragging) return;
      const next = minutesAt(event);
      if (next !== null && next !== minutes) setSceneMinutes(next);
    },
    onPointerUp: endDrag,
    onPointerCancel: endDrag,
  };
  const openFromMedallion = (): void => {
    if (expanded) rangeRef.current?.focus({ preventScroll: true });
    else focusRange.current = true;
    wake();
  };
  const foldBack = (): void => {
    refocus.current = true;
    fold();
  };

  const astroPicture =
    kind === 'sol' ? (
      <HudPicture images={[HUD_SPRITES.sol]} />
    ) : assets && moon ? (
      <HudPicture images={[HUD_SPRITES.lunas[moon.index - 1] ?? HUD_SPRITES.sol]} style={moonStyle(moon)} />
    ) : null;

  return (
    <div
      className='hud'
      ref={hudRef}
      role='group'
      aria-label='Controles de la escena'
      data-estado={expanded ? 'expandido' : 'plegado'}
      data-modo={mode}
      data-arrastre={dragging ? 'true' : undefined}
      data-assets={assets ? 'true' : undefined}
      data-scene-mode={timeMode.kind}
      data-scene-time={time.t.toFixed(2)}
      data-scene-phase={phase}
      data-scene-weather={weatherState}
      data-weather-mode={weatherMode.kind}
      data-live-weather={liveWeather ? `${Math.round(liveWeather.temperature)} °C · ${WEATHER_LABELS[liveWeather.state]}` : undefined}
      data-clock={clock}
      data-visitor={visitor?.text}
      style={assets ? cssVars(plateVars()) : undefined}
    >
      <button
        className='hud-medallon'
        ref={medallionRef}
        type='button'
        aria-expanded={expanded}
        aria-controls='hud-panel'
        aria-label={`Reloj de Ancud: ${formatMinutes(minutes)}, ${PHASE_TEXT[phase]}${mode === 'explorer' ? ' (Modo explorador)' : ''}. Mostrar`}
        data-astro={kind}
        onPointerEnter={(event) => {
          if (event.pointerType === 'mouse') wake();
        }}
        onClick={openFromMedallion}
        onFocus={() => {
          if (!refocus.current) openFromMedallion();
        }}
      >
        <span className='med-vidrio' aria-hidden='true' />
        <HudPicture images={HUD_SPRITES.medallon} sizes='(min-width: 901px) 102px, 64px' className='med-aro' />
        <span className='med-dentro' aria-hidden='true'>
          <span className='med-astro'>{astroPicture}</span>
          <span>{formatMinutes(minutes)}</span>
        </span>
      </button>

      <div className='hud-panel' id='hud-panel' onPointerMove={poke} onPointerDown={poke} onKeyDown={poke} onFocus={poke} onBlur={poke} onWheel={poke}>
        {/* The plate box; `.hud-lamina` is the whole plate in it (on a phone wider than the box, which shows only its arch, x 344-892). */}
        <div className='hud-plate'>
          <div className='hud-lamina' ref={plateRef}>
            <ArcSky t={time.t} weather={weatherState} />
            {assets ? (
              <HudPicture images={HUD_SPRITES.marco} sizes='(min-width: 901px) 960px, calc(min(100vw - 20px, 420px) * 2.256)' className='hud-marco' />
            ) : null}
            <ArcOverlay liveMinutes={liveMinutes} showNotch={mode === 'explorer'} drag={drag} />
            <div className='hud-astro' data-astro={kind} style={{ left: pct(rail.x, PLATE.width), top: pct(rail.y, PLATE.height) }} {...drag}>
              {astroPicture}
            </div>
            <div className='hud-centro hud-pieza' style={geo(GEO.text)}>
              <p className='hud-estado'>
                <span className='hud-marca' aria-hidden='true' />
                {mode === 'live' ? 'En vivo · Ancud' : 'Modo explorador'}
              </p>
              <p className='hud-hora'>
                <time>{formatMinutes(minutes)}</time>
              </p>
              <p className='hud-clima'>
                <WeatherIcon state={weatherState} />
                <span>{weatherText}</span>
              </p>
            </div>
          </div>
          <p className='sr-only'>Construyendo desde Ancud, Chiloé</p>

          <div className='hud-slider'>
            <label htmlFor='hud-time-range'>Hora de la escena</label>
            <input
              type='range'
              id='hud-time-range'
              ref={rangeRef}
              min={0}
              max={100}
              step={1}
              value={sceneTimeToSlider(time.t)}
              aria-valuetext={valueText}
              aria-describedby='hud-guia'
              onPointerDown={markSceneInteraction}
              onFocus={markSceneInteraction}
              onKeyDown={onRangeKey}
              onChange={(event) => {
                const next = sliderToSceneTime(event.currentTarget.valueAsNumber, time.morning);
                setTimeMode({ kind: 'manual', t: next.t, morning: next.morning, minutes: null });
              }}
            />
            <div className='ticks' aria-hidden='true'>
              <span>Día</span>
              <span>{midPhaseLabel(time.morning)}</span>
              <span>Noche</span>
            </div>
            <p className='sr-only' id='hud-guia'>
              Arrastra el sol o la luna por el arco. Flechas: 15 minutos; Re Pág y Av Pág: una hora; Inicio y Fin: medianoche.
            </p>
          </div>
        </div>

        {/* The side pieces: on desktop each on its glass of the plate (display: contents), on a phone the wood sheet under the arch. */}
        <div className='hud-hoja'>
          <div className='hud-modo hud-pieza' style={geo(GEO.leftGlass)}>
            <p className='hud-eyebrow' id='hud-modo-t'>
              Modo
            </p>
            <div className='hud-modos' role='group' aria-labelledby='hud-modo-t'>
              <button className='hud-placa hud-placa-modo' type='button' aria-pressed={mode === 'live'} onClick={goLive}>
                Tiempo real
              </button>
              <button className='hud-placa hud-placa-modo' type='button' aria-pressed={mode === 'explorer'} onClick={goExplorer}>
                Modo explorador
              </button>
            </div>
            <button className='hud-placa hud-placa-chico hud-pausa' type='button' disabled={reducedMotion} onClick={() => setPausedChoice(!pausedChoice)}>
              {/* The phone's glyph is drawn by the stylesheet, so the button's text stays its name (D-T1). */}
              <span className='hud-glifo' aria-hidden='true' data-glifo={reducedMotion ? '–' : paused ? '▶' : '❚❚'} />
              <span className='hud-txt'>{reducedMotion ? 'Movimiento reducido' : paused ? 'Reanudar' : 'Pausar'}</span>
            </button>
          </div>
          <p className='hud-coords hud-pieza' style={geo(GEO.coords)}>
            41°52′S 73°49′W · Ancud, Chiloé
          </p>

          <div className='hud-tuhora hud-pieza' style={geo(GEO.rightGlass)}>
            {mode === 'live' ? (
              <>
                {/* The spaces only show on a phone, where these run as one line (in the desktop's flex boxes they are not drawn). */}
                <p className='hud-eyebrow'>Tu hora</p>{' '}
                <p className='hud-tu-fila'>
                  <span className='hud-tu-reloj'>{visitor?.clock ?? '--:--'}</span>{' '}
                  <span className='hud-tu-local'>Local</span>
                </p>{' '}
              </>
            ) : (
              <div className='hud-chips' role='radiogroup' aria-label='Clima de la escena'>
                {WEATHER_STATES.map((state) => (
                  <label className='hud-placa hud-placa-modo hud-chip' key={state}>
                    <input type='radio' name='hud-clima' value={state} checked={state === weatherState} onChange={(event) => chooseWeather(event.currentTarget.value)} />
                    {WEATHER_LABELS[state]}
                    {liveWeather?.state === state ? (
                      <>
                        <span className='hud-vivo-tag' aria-hidden='true'>
                          ●
                        </span>
                        <span className='sr-only'>(en vivo)</span>
                      </>
                    ) : null}
                  </label>
                ))}
              </div>
            )}
            <p className='weather-note'>{weatherNote}</p>
          </div>

          <button className='hud-placa hud-placa-chico hud-plegar hud-pieza' type='button' style={geo(GEO.plegar)} aria-expanded={expanded} aria-controls='hud-panel' onClick={foldBack}>
            <span className='hud-txt'>Plegar</span> <span aria-hidden='true'>▾</span>
          </button>
        </div>
      </div>
      <p className='sr-only' role='status'>
        {announcement}
      </p>
    </div>
  );
}
