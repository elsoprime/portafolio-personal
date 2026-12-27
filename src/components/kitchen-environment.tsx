'use client';

import { useEffect, useId, useState } from 'react';
import { getHeroScene, type HeroSceneState } from '@/lib/hero-scene-store';
import { resolveKitchenEnvironment, type KitchenEnvironment } from '@/lib/kitchen-environment';
import { loadSceneOverride } from '@/lib/load-scene-override';
import type { SceneOverride } from '@/lib/scene-override';
import type { Weather } from '@/lib/weather';
import { fetchLiveWeather } from '@/lib/weather-live';

/** No server prop is required; inherit the Hero snapshot when arriving by client navigation. */
export function useKitchenEnvironment(): KitchenEnvironment | null {
  const [state, setState] = useState<{ now: Date; weather: Weather | null; override?: SceneOverride; scene: HeroSceneState | null } | null>(null);
  useEffect(() => {
    let cancelled = false;
    const abort = new AbortController();
    let weather: Weather | null = null;
    let override: SceneOverride | undefined;
    const scene = getHeroScene();
    let ready = false;
    const tick = (): void => { if (!cancelled && ready) setState({ now: new Date(), weather, override, scene }); };
    const refresh = async (): Promise<void> => {
      const next = await fetchLiveWeather(undefined, abort.signal);
      if (next) weather = next;
      tick();
    };
    void (async () => {
      override = await loadSceneOverride(window.location.search);
      if (cancelled) return;
      ready = true;
      tick();
      await refresh();
    })();
    const clock = window.setInterval(tick, 60_000);
    const forecast = window.setInterval(() => { if (!document.hidden) void refresh(); }, 15 * 60_000);
    return () => { cancelled = true; abort.abort(); window.clearInterval(clock); window.clearInterval(forecast); };
  }, []);
  if (!state) return null;
  return resolveKitchenEnvironment(state.now, state.weather, state.override, state.scene);
}

const GLASS = 'M401 66H456V184H367Q390 135 401 66 M469 66H604V184H469Z M616 67H675Q684 135 710 184H616Z M361 196H456V320H347L334 227Z M469 196H604V320H469Z M616 197H716L741 232L722 320H616Z';
const HORIZON = 'M330 60H750V214L730 218L702 232L667 244L640 223L600 205L575 222L540 237L493 246L450 235L393 245L335 225Z';
// Centres and inner glass dimensions measured on ventana-vista in wall coordinates.
const LIGHTS = [
  [701.7, 280, 10, 16], [624, 283.4, 4.5, 5.7], [639, 283.4, 5.6, 6],
  [589.3, 281, 2.6, 3.4], [596.6, 281, 2.7, 3.4],
  [377.2, 286.2, 1.6, 1.8], [415.5, 283.4, 1.8, 2.1],
] as const;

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
    const apex = moon ? env.moonApex : null;
    if (!apex && (point.hidden || point.altitude <= 0)) return null;
    const position = apex ?? point;
    const x = 337 + position.x * 400, y = 68 + position.y * 165;
    return <g transform={`translate(${x} ${y})`}><circle r={moon ? 34 : 70} fill={`url(#${id}-${moon ? 'moon' : 'sun'})`} />{moon ? <path d={moonPath} fill='#eaf6ff' /> : <circle r='10' fill='#fffbdc' />}</g>;
  };
  return (
    <svg className='kitchen-sky' aria-hidden='true' viewBox='0 0 1120 630' preserveAspectRatio='none' style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none' }}>
      <defs>
        <clipPath id={`${id}-glass`}><path d={GLASS} /></clipPath>
        <clipPath id={`${id}-horizon`}><path d={HORIZON} /></clipPath>
        <linearGradient id={`${id}-sky`} x1='0' y1='0' x2='0' y2='1'><stop stopColor='#02091f' /><stop offset='1' stopColor='#244168' /></linearGradient>
        <radialGradient id={`${id}-sun`}><stop stopColor='#fff2bd' stopOpacity='.8' /><stop offset='1' stopColor='#fff2bd' stopOpacity='0' /></radialGradient>
        <radialGradient id={`${id}-moon`}><stop stopColor='#d6ecff' stopOpacity='.42' /><stop offset='1' stopColor='#d6ecff' stopOpacity='0' /></radialGradient>
        <radialGradient id={`${id}-lamp`}><stop stopColor='#ffab44' stopOpacity='.63' /><stop offset='1' stopColor='#ffab44' stopOpacity='0' /></radialGradient>
      </defs>
      <g>
        <rect x='330' y='60' width='420' height='270' fill='#04132c' opacity={0.87 * (1 - env.light)} />
        <g clipPath={`url(#${id}-horizon)`}>
          <rect x='330' y='60' width='420' height='200' fill={`url(#${id}-sky)`} opacity={1 - env.light} />
          <rect x='330' y='60' width='420' height='200' fill='#ff9a53' opacity={twilight * 0.62} />
          {!env.cloud && <>{body(env.sun, false)}{body(env.moon, true)}</>}
        </g>
        {env.cloud && <rect x='330' y='60' width='420' height='270' fill={env.rain ? '#445362' : '#8c949d'} opacity={env.rain ? 0.56 : 0.45} />}
      </g>
      <g clipPath={`url(#${id}-glass)`}>
        <g opacity={1 - env.light}>
          {LIGHTS.map(([x, y, w, h]) => (
            <g key={x} transform={`translate(${x} ${y})`}>
              <ellipse rx={w * 1.9} ry={h * 1.55} fill={`url(#${id}-lamp)`} />
              <rect x={-w / 2} y={-h / 2} width={w} height={h} fill='#ffd895' />
              {w > 4 && <path d={`M0 ${-h / 2}v${h} M${-w / 2} 0h${w}`} stroke='#66432c' strokeWidth={w / 10} />}
            </g>
          ))}
        </g>
        {env.rain && <path d={Array.from({ length: 260 }, (_, i) => { const x = 332 + ((i * 1734) % 4120) / 10, y = 60 + ((i * i * 17) % 2650) / 10; return `M${x} ${y}l${-1 - i % 3} ${3 + i % 7}`; }).join(' ')} fill='none' stroke='#e6f5ff' strokeOpacity='.41' strokeWidth='.6' />}
      </g>
    </svg>
  );
}
