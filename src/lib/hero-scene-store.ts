import type { WeatherState } from '@/lib/weather';

/**
 * The scene the HUD is showing (time, weather, pause), published for the parts that cannot read it from CSS: the WebGL water.
 * The HUD stays the single time source; this is a one-way notice with no React state of its own and no timer.
 * `null` until the HUD has read the clock, so nothing draws a time of day that is not the one on the page.
 */

export type HeroSceneState = { t: number; weather: WeatherState; paused: boolean };

let current: HeroSceneState | null = null;
const listeners = new Set<() => void>();

export const getHeroScene = (): HeroSceneState | null => current;

export function publishHeroScene(next: HeroSceneState): void {
  if (current && current.t === next.t && current.weather === next.weather && current.paused === next.paused) return;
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
