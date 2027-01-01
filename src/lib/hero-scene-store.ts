import { sameAtmosphere, type HeroAtmosphere } from '@/lib/hero-v2-weather';
import type { WeatherState } from '@/lib/weather';

/**
 * The scene the HUD is showing (time, weather, pause), published for the parts that cannot read it from CSS: the WebGL water.
 * The HUD stays the single time source; this is a one-way notice with no React state of its own and no timer.
 * `null` until the HUD has read the clock, so nothing draws a time of day that is not the one on the page.
 */

/**
 * `minutes` is the Ancud minute of the day the visitor put the scene at (explorer mode, G-2 D6); absent in «Tiempo real», where the scene is the real clock.
 * `clockMinutes` is the minute the arc clock shows in both modes: the single visual hour of the home sections travels to it (atmosfera-store.ts).
 */
export type HeroSceneState = {
  t: number;
  weather: WeatherState;
  paused: boolean;
  minutes?: number;
  clockMinutes?: number;
  sunrise?: number;
  sunset?: number;
  /** The real atmosphere (PR 04: coverage, wind, gust); absent with `?clima=` or the manual explorer, so the scene is never a mix of real and simulated weather. */
  atmosphere?: HeroAtmosphere;
};

let current: HeroSceneState | null = null;
const listeners = new Set<() => void>();

export const getHeroScene = (): HeroSceneState | null => current;

export function publishHeroScene(next: HeroSceneState): void {
  if (
    current &&
    current.t === next.t &&
    current.weather === next.weather &&
    current.paused === next.paused &&
    current.minutes === next.minutes &&
    current.clockMinutes === next.clockMinutes &&
    current.sunrise === next.sunrise &&
    current.sunset === next.sunset &&
    sameAtmosphere(current.atmosphere, next.atmosphere)
  )
    return;
  current = next;
  for (const listener of [...listeners]) listener();
}

let interacted = false;

/** True once the visitor has touched the time slider: from then on every phase image is wanted (D15, on demand). */
export const sceneInteracted = (): boolean => interacted;

export function markSceneInteraction(): void {
  if (interacted) return;
  interacted = true;
  for (const listener of [...listeners]) listener();
}

/** Calls `listener` after every change; returns the function that stops it. */
export function subscribeHeroScene(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * The moon the moon layer is drawing, for the reflection on the WebGL water (stage B3): `x` its centre and `width` the reflection's
 * width (2.6 diameters, like `.moon-path`) in fractions of the picture width, `lit` its brightness (lit fraction × clouds × night).
 * `null` when no moon is drawn. One-way, like the scene: the moon layer publishes, the water reads.
 */
export type HeroMoonLight = { x: number; lit: number; width: number };

let moon: HeroMoonLight | null = null;
const moonListeners = new Set<() => void>();

export const getHeroMoon = (): HeroMoonLight | null => moon;

export function publishHeroMoon(next: HeroMoonLight | null): void {
  if (moon === next || (moon && next && moon.x === next.x && moon.lit === next.lit && moon.width === next.width)) return;
  moon = next;
  for (const listener of [...moonListeners]) listener();
}

/** Calls `listener` after every change of the moon; returns the function that stops it. */
export function subscribeHeroMoon(listener: () => void): () => void {
  moonListeners.add(listener);
  return () => {
    moonListeners.delete(listener);
  };
}
