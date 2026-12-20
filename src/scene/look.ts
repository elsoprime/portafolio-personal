import type { WeatherState } from '@/lib/weather';
import { lerpRgb, smoothstep, tri, triRgb, type Rgb } from './math';

/**
 * The look of the scene for a time of day and a weather state. Pure functions: the engine applies
 * the result to the renderer, the poster applies the CSS variables to the hero.
 * Palettes come from the artboard ("Atardecer Palafitos", "Amanecer Muelle Dalcahue").
 */

const hex = (h: string): Rgb => {
  const channel = (i: number): number => parseInt(h.slice(i, i + 2), 16) / 255;
  return [channel(1), channel(3), channel(5)];
};

type Stops = readonly [Rgb, Rgb, Rgb, Rgb];
const stops = (list: readonly [string, string, string, string]): Stops => [hex(list[0]), hex(list[1]), hex(list[2]), hex(list[3])];

const SKY = {
  day: stops(['#3f8fd2', '#7fbfe8', '#c9e5f2', '#e3f0f3']),
  dusk: stops(['#139fb3', '#6fc4bd', '#f1c766', '#ef9645']),
  dawn: stops(['#d98c7a', '#e9a690', '#f0bda8', '#c79bb0']),
  night: stops(['#03050c', '#08102a', '#121b3a', '#1c2747']),
  rain: stops(['#3d4550', '#59626d', '#7c858f', '#8e969e']),
} as const;

export type WeatherFx = { cloud: number; rain: number; mist: number; wind: number };

/** The six weather states: cloud cover, rain target (0..1), mist and wind strength. */
export const WEATHER = {
  despejado: { cloud: 0.05, rain: 0, mist: 0, wind: 0.15 },
  nublado: { cloud: 0.95, rain: 0, mist: 0.15, wind: 0.3 },
  llovizna: { cloud: 0.8, rain: 0.35, mist: 0.25, wind: 0.45 },
  lluvia: { cloud: 1, rain: 1, mist: 0.35, wind: 0.6 },
  niebla: { cloud: 0.55, rain: 0, mist: 1, wind: 0.05 },
  viento: { cloud: 0.5, rain: 0, mist: 0, wind: 1 },
} as const satisfies Record<WeatherState, WeatherFx>;

export type LookInput = {
  /** 0 = full day, 0.5 = dawn or dusk, 1 = night (the artboard slider value). */
  t: number;
  /** Before noon the middle of the slider is dawn instead of dusk. */
  morning: boolean;
  weather: WeatherState;
  /** Current rain amount 0..1; eases towards `WEATHER[weather].rain`. */
  rainMix: number;
};

export type Look = {
  sky: readonly [Rgb, Rgb, Rgb, Rgb];
  cloud: Rgb;
  cloudAmt: number;
  fogNear: number;
  fogFar: number;
  wind: number;
  fog: Rgb;
  sunElev: number;
  sunColor: Rgb;
  sunAmt: number;
  moonAmt: number;
  stars: number;
  moonLight: boolean;
  lightColor: Rgb;
  lightInt: number;
  hemiInt: number;
  fillInt: number;
  sea: Rgb;
  exposure: number;
  glow: number;
  smoke: number;
  rainColor: Rgb;
  rainAlpha: number;
  mist: number;
  canopy: Rgb;
};

function skyStops({ t, morning, rainMix }: LookInput): { sky: Stops; night: number } {
  const night = smoothstep(0.55, 0.95, t);
  const mid = morning ? SKY.dawn : SKY.dusk;
  const at = (i: 0 | 1 | 2 | 3): Rgb =>
    lerpRgb(triRgb(t, SKY.day[i], mid[i], SKY.night[i]), lerpRgb(SKY.rain[i], SKY.night[i], night), rainMix * 0.6);
  return { sky: [at(0), at(1), at(2), at(3)], night };
}

const cloudColor = ({ t, morning, rainMix }: LookInput): Rgb =>
  lerpRgb(triRgb(t, [1, 1, 1], morning ? [0.95, 0.8, 0.76] : [0.45, 0.43, 0.52], [0.12, 0.14, 0.24]), [0.55, 0.58, 0.62], rainMix * 0.7);

export function computeLook(input: LookInput): Look {
  const { t, morning: m, rainMix: r } = input;
  const w = WEATHER[input.weather];
  const { sky, night } = skyStops(input);
  return {
    sky,
    cloud: cloudColor(input),
    cloudAmt: 0.15 + w.cloud * 0.75 + r * 0.15,
    fogNear: 30 - w.mist * 22,
    fogFar: 190 - w.mist * 130,
    wind: w.wind,
    fog: lerpRgb(lerpRgb(sky[2], sky[3], 0.4), [0.5, 0.54, 0.58], r * 0.4 * (1 - night)),
    sunElev: tri(t, 0.3, 0.12, -0.25),
    sunColor: triRgb(t, [1, 0.96, 0.86], m ? [1, 0.72, 0.6] : [1, 0.72, 0.42], [1, 0.6, 0.4]),
    sunAmt: (1 - smoothstep(0.55, 0.72, t)) * (1 - r * 0.8),
    moonAmt: smoothstep(0.7, 0.95, t) * (1 - r * 0.7),
    stars: night * (1 - r),
    moonLight: t > 0.75,
    lightColor: triRgb(t, [1, 0.95, 0.86], m ? [1, 0.74, 0.64] : [1, 0.7, 0.45], [0.6, 0.68, 0.95]),
    lightInt: tri(t, 2.6, 1.9, 0.35) * (1 - r * 0.6),
    hemiInt: tri(t, 1.0, 0.7, 0.42) * (1 - r * 0.2) + r * 0.12,
    fillInt: tri(t, 0.45, 0.5, 0.75),
    sea: triRgb(t, [0.16, 0.4, 0.52], m ? [0.2, 0.34, 0.5] : [0.13, 0.35, 0.42], [0.03, 0.06, 0.1]),
    exposure: tri(t, 0.95, 1.05, 1.15),
    glow: Math.max(smoothstep(0.5, 0.85, t), r * 0.35),
    smoke: 0.12 + 0.18 * Math.max(night, r, t > 0.3 && t < 0.7 ? 0.6 : 0),
    rainColor: lerpRgb([0.82, 0.86, 0.94], [0.6, 0.66, 0.8], night),
    rainAlpha: 0.32,
    mist: tri(t, 0.35, m ? 0.75 : 0.55, 0.5) + r * 0.3 + w.mist * 1.2,
    canopy: lerpRgb(triRgb(t, [0.17, 0.31, 0.21], m ? [0.2, 0.2, 0.2] : [0.14, 0.21, 0.16], [0.03, 0.05, 0.08]), sky[2], 0.2),
  };
}

const css = (c: Rgb): string => `rgb(${c.map((v) => Math.round(v * 255)).join(' ')})`;

/** CSS variables of the static poster (shown before three.js loads and when WebGL is unavailable). */
export function computePosterVars(input: LookInput): Record<`--${string}`, string> {
  const { t, morning: m, rainMix: r } = input;
  const { sky, night } = skyStops(input);
  return {
    '--sky1': css(sky[0]),
    '--sky2': css(sky[1]),
    '--sky3': css(sky[2]),
    '--sky4': css(sky[3]),
    '--night': night.toFixed(3),
    '--sun-y': `${tri(t, 16, 60, 74).toFixed(1)}%`,
    '--sun-size': `${tri(t, 70, 120, 120).toFixed(0)}px`,
    '--sun-o': ((1 - smoothstep(0.55, 0.72, t)) * (1 - r * 0.7)).toFixed(3),
    '--sun-core': css(triRgb(t, hex('#fff7df'), hex(m ? '#ffc2a0' : '#ffd27a'), hex('#ffd27a'))),
    '--moon-o': (smoothstep(0.7, 0.95, t) * (1 - r * 0.6)).toFixed(3),
    '--cloud': css(cloudColor(input)),
    '--cloud-o': (tri(t, 0.55, 0.6, 0.4) + r * 0.3).toFixed(2),
  };
}
