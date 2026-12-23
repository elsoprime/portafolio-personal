import type { WeatherState } from '@/lib/weather';
import { blendDip, phaseOpacities, phaseWeights } from '@/lib/hero-phase';

/**
 * What the hero layers do for a weather state and a scene time. Pure: the HUD (and the server render) write the result
 * as CSS custom properties on `.hero`; the stylesheet turns them into opacity, speed and filters.
 */

export type WeatherFx = {
  /** Rain streaks (1 = downpour). */
  rain: number;
  /** Mist banks over the sea and the hills. */
  mist: number;
  /** Drift speed of clouds and mist (0..1; 1 is about three times as fast as calm). */
  wind: number;
  /** Grey cast over the render: darker and less saturated. */
  overcast: number;
  /** Soft cloud banks drifting across the sky. */
  clouds: number;
};

export const WEATHER_FX = {
  despejado: { rain: 0, mist: 0, wind: 0.15, overcast: 0, clouds: 0.25 },
  nublado: { rain: 0, mist: 0.15, wind: 0.3, overcast: 0.6, clouds: 0.9 },
  llovizna: { rain: 0.35, mist: 0.3, wind: 0.45, overcast: 0.5, clouds: 0.8 },
  lluvia: { rain: 1, mist: 0.35, wind: 0.6, overcast: 0.8, clouds: 1 },
  niebla: { rain: 0, mist: 1, wind: 0.05, overcast: 0.35, clouds: 0.5 },
  viento: { rain: 0, mist: 0, wind: 1, overcast: 0.15, clouds: 0.7 },
} as const satisfies Record<WeatherState, WeatherFx>;

export type LayerName = 'rain' | 'mist' | 'overcast' | 'clouds' | 'wind' | 'myth' | 'daylife';

/** Wind streaks only for a real wind (the other states drift their clouds and mist faster, but draw no streaks). */
const WIND_STREAKS_FROM = 0.8;

/**
 * Layers that are on (and so animated); the others stay hidden and paused, and cost nothing. Space-separated in
 * `data-fx`, for `[data-fx~=...]` selectors. 'myth' is the last quarter of the cycle (t > 0.75): the night cast, the Caleuche and the cabin lamps.
 * 'daylife' is on while the day birds are still seen (`--life` > 0): in the full night they are invisible and their animations pause.
 */
export function activeLayers({ weather, t }: { weather: WeatherState; t: number }): LayerName[] {
  const fx = WEATHER_FX[weather];
  const layers: LayerName[] = [];
  if (fx.rain > 0) layers.push('rain');
  if (fx.mist > 0) layers.push('mist');
  if (fx.overcast > 0) layers.push('overcast');
  if (fx.clouds > 0) layers.push('clouds');
  if (fx.wind >= WIND_STREAKS_FROM) layers.push('wind');
  const coast = coastVars(t);
  if (coast.myth > 0) layers.push('myth');
  if (coast.life > 0) layers.push('daylife');
  return layers;
}

const fixed = (n: number): string => n.toFixed(3).replace(/\.?0+$/, '') || '0';

/**
 * How the owner's boats and creatures (the coast layer) sit in each light: the day life (swans, gulls) fades out as the night
 * comes, the Caleuche shows only in the last part of the night, and everything on the water dims in the golden hour and at night
 * (a brightness factor: 1 at noon, 0.75 at dusk, 0.4 at night) so the daylight paintings of the boats do not glow in the dark.
 */
export function coastVars(t: number): { life: number; myth: number; sunlight: number } {
  const { tarde, night } = phaseWeights(t);
  return { life: 1 - night, myth: Math.max(0, 2 * night - 1), sunlight: 1 - 0.25 * tarde - 0.6 * night };
}

/**
 * How the Corcovado painting sits in each light (the lab's setPhase): darker at dusk and much darker at night (`--peak`), warmed in the golden
 * hour and cooled at night (`--warm` is a sepia amount, `--blue` a hue rotation in degrees). The lab's linear 'warm' and 'night' are the
 * weights of the tarde and night backgrounds here (the same numbers at 0, 0.5 and 1).
 */
export function corcovadoVars(t: number): { peak: number; warm: number; blue: number } {
  const { tarde, night } = phaseWeights(t);
  return { peak: 1 - 0.17 * tarde - 0.65 * night, warm: 0.56 * tarde + 0.7 * night, blue: 160 * night };
}

/** CSS custom properties for the hero: the stacked backgrounds' opacity, the night level, the coast layer, the Corcovado and the weather layers. */
export function heroVars({ t, weather }: { t: number; weather: WeatherState }): Record<string, string> {
  const opacity = phaseOpacities(t);
  const fx = WEATHER_FX[weather];
  const coast = coastVars(t);
  const corcovado = corcovadoVars(t);
  return {
    '--o-tarde': fixed(opacity.tarde),
    '--o-night': fixed(opacity.night),
    '--night': fixed(phaseWeights(t).night),
    '--dip': fixed(blendDip(t)),
    '--life': fixed(coast.life),
    '--myth': fixed(coast.myth),
    '--sunlight': fixed(coast.sunlight),
    '--peak': fixed(corcovado.peak),
    '--warm': fixed(corcovado.warm),
    '--blue': `${fixed(corcovado.blue)}deg`,
    '--fx-rain': fixed(fx.rain),
    '--fx-mist': fixed(fx.mist),
    '--fx-wind': fixed(fx.wind),
    '--fx-overcast': fixed(fx.overcast),
    '--fx-clouds': fixed(fx.clouds),
  };
}
