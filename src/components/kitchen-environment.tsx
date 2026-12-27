'use client';

import { useEffect, useId, useState } from 'react';
import { approximateSunHours, getAncudClock } from '@/lib/ancud-time';
import { sceneTimeToMinutes } from '@/lib/hud-clock';
import { kitchenEnvironment, type KitchenEnvironment } from '@/lib/kitchen-environment';
import { loadSceneOverride } from '@/lib/load-scene-override';
import type { SceneOverride } from '@/lib/scene-override';
import { ancudInstant } from '@/lib/sun-sky';
import type { Weather } from '@/lib/weather';
import { fetchLiveWeather } from '@/lib/weather-live';

/** No server prop is required; keep the initial frame unchanged until the clock and weather are available. */
export function useKitchenEnvironment(): KitchenEnvironment | null {
  const [state, setState] = useState<{ now: Date; weather: Weather | null; override?: SceneOverride } | null>(null);
  useEffect(() => {
    let cancelled = false;
    const abort = new AbortController();
    let weather: Weather | null = null;
    let override: SceneOverride | undefined;
    let ready = false;
    const tick = (): void => { if (!cancelled && ready) setState({ now: new Date(), weather, override }); };
    const refresh = async (): Promise<void> => {
      const next = await fetchLiveWeather(undefined, abort.signal);
      if (next) weather = next;
      ready = true;
      tick();
    };
    void (async () => {
      override = await loadSceneOverride(window.location.search);
      await refresh();
    })();
    const clock = window.setInterval(tick, 60_000);
    const forecast = window.setInterval(() => { if (!document.hidden) void refresh(); }, 15 * 60_000);
    return () => { cancelled = true; abort.abort(); window.clearInterval(clock); window.clearInterval(forecast); };
  }, []);
  if (!state) return null;
  const sun = state.weather ?? approximateSunHours(getAncudClock(state.now));
  const time = state.override?.time;
  const date = time ? ancudInstant(state.now, sceneTimeToMinutes(time.t, time.morning, sun)) : state.now;
  return kitchenEnvironment(date, state.override?.weather ?? state.weather?.state ?? 'despejado', state.override?.moon);
}

const GLASS = 'M401 66H456V184H367Q390 135 401 66 M469 66H604V184H469Z M616 67H675Q684 135 710 184H616Z M361 196H456V320H347L334 227Z M469 196H604V320H469Z M616 197H716L741 232L722 320H616Z';
const HORIZON = 'M330 60H750V214L730 218L702 232L667 244L640 223L600 205L575 222L540 237L493 246L450 235L393 245L335 225Z';
const LIGHTS = [[700, 279, 11, 11], [621, 282, 6, 6], [637, 282, 5, 6], [590, 280, 3, 3], [598, 280, 3, 3], [380, 286, 2, 2], [416, 284, 3, 2]] as const;

/** Overlays the existing window only; no image, canvas, or change to the room's transform. */
export function KitchenWindow({ environment: env }: { environment: KitchenEnvironment }) {
  const id = useId();
  const twilight = Math.max(0, 1 - Math.abs(env.sun.altitude) / 10);
  const moonPath = (() => {
    const sign = env.phase < 0.5 ? -1 : 1;
    const edge = Array.from({ length: 33 }, (_, i) => i - 16);
    const coords = (j: number, factor: number): string => `${sign * factor * Math.sqrt(256 - j * j) / 2},${j / 2}`;
    return `M${edge.map((j) => coords(j, 1)).join(' L')} L${edge.reverse().map((j) => coords(j, Math.cos(env.phase * 2 * Math.PI))).join(' L')} Z`;
  })();
  const body = (point: KitchenEnvironment['sun'], moon: boolean) => {
    if (point.hidden || point.altitude <= 0) return null;
    const x = 337 + point.x * 400, y = 68 + point.y * 165;
    return <g transform={`translate(${x} ${y})`}><circle r={moon ? 34 : 70} fill={`url(#${id}-${moon ? 'moon' : 'sun'})`} />{moon ? <path d={moonPath} fill='#eaf6ff' /> : <circle r='10' fill='#fffbdc' />}</g>;
  };
  return (
    <svg aria-hidden='true' viewBox='0 0 1120 630' preserveAspectRatio='none' style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none' }}>
      <defs>
        <clipPath id={`${id}-glass`}><path d={GLASS} /></clipPath>
        <clipPath id={`${id}-horizon`}><path d={HORIZON} /></clipPath>
        <linearGradient id={`${id}-sky`} x1='0' y1='0' x2='0' y2='1'><stop stopColor='#02091f' /><stop offset='1' stopColor='#244168' /></linearGradient>
        <radialGradient id={`${id}-sun`}><stop stopColor='#fff2bd' stopOpacity='.8' /><stop offset='1' stopColor='#fff2bd' stopOpacity='0' /></radialGradient>
        <radialGradient id={`${id}-moon`}><stop stopColor='#d6ecff' stopOpacity='.42' /><stop offset='1' stopColor='#d6ecff' stopOpacity='0' /></radialGradient>
        <radialGradient id={`${id}-lamp`}><stop stopColor='#ffab44' stopOpacity='.63' /><stop offset='1' stopColor='#ffab44' stopOpacity='0' /></radialGradient>
      </defs>
      <g clipPath={`url(#${id}-glass)`}>
        <rect x='330' y='60' width='420' height='270' fill='#04132c' opacity={0.87 * (1 - env.light)} />
        <g clipPath={`url(#${id}-horizon)`}>
          <rect x='330' y='60' width='420' height='200' fill={`url(#${id}-sky)`} opacity={1 - env.light} />
          <rect x='330' y='60' width='420' height='200' fill='#ff9a53' opacity={twilight * 0.62} />
          {!env.cloud && <>{body(env.sun, false)}{body(env.moon, true)}</>}
        </g>
        {env.cloud && <rect x='330' y='60' width='420' height='270' fill={env.rain ? '#445362' : '#8c949d'} opacity={env.rain ? 0.56 : 0.45} />}
        <g opacity={1 - env.light}>{LIGHTS.map(([x, y, w, h]) => <g key={`${x}-${y}`}><circle cx={x} cy={y} r={w * 2.4} fill={`url(#${id}-lamp)`} /><rect x={x - w / 2} y={y - h / 2} width={w} height={h} fill='#ffd895' /></g>)}</g>
        {env.rain && <path d={Array.from({ length: 260 }, (_, i) => { const x = 332 + (i * 173.4) % 412, y = 60 + (i * i * 1.7) % 265; return `M${x} ${y}l${-1 - i % 3} ${3 + i % 7}`; }).join(' ')} fill='none' stroke='#e6f5ff' strokeOpacity='.41' strokeWidth='.6' />}
      </g>
    </svg>
  );
}
