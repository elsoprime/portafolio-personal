import type { WeatherState } from '@/lib/weather';
import { WEATHER } from './look';

/** Time of day, weather and rain of the running scene, plus the easing that moves them (ported from the artboard). */
export type SceneState = {
  t: number;
  tGoal: number;
  morning: boolean;
  weather: WeatherState;
  rainMix: number;
  /** Animation frozen (user pause, or reduced motion). */
  paused: boolean;
  high: boolean;
};

export type SceneStateInit = { t: number; morning: boolean; weather: WeatherState; high: boolean; reducedMotion: boolean };

export function createSceneState(init: SceneStateInit): SceneState {
  return { t: init.t, tGoal: init.t, morning: init.morning, weather: init.weather, rainMix: WEATHER[init.weather].rain, paused: init.reducedMotion, high: init.high };
}

/**
 * Elapsed time (s) for easing, capped at 0.25 so it settles even at low frame rates, and the
 * animation step `dt`, capped at 0.05 for stability. Never steps backwards.
 */
export function clampFrame(now: number, last: number): { elapsed: number; dt: number } {
  const elapsed = Math.max(0, Math.min((now - last) / 1000, 0.25));
  return { elapsed, dt: Math.min(elapsed, 0.05) };
}

/** Eases the time of day and the rain towards their goals; true while either is still moving. */
export function stepState(s: SceneState, elapsed: number): boolean {
  let moving = false;
  const dT = s.tGoal - s.t;
  if (Math.abs(dT) > 0.002) {
    s.t += dT * (1 - Math.exp(-elapsed * 1.6));
    moving = true;
  } else s.t = s.tGoal;
  const goalRain = WEATHER[s.weather].rain;
  const dR = goalRain - s.rainMix;
  if (Math.abs(dR) > 0.005) {
    s.rainMix += dR * (1 - Math.exp(-elapsed * 2.5));
    moving = true;
  } else s.rainMix = goalRain;
  return moving;
}

/** Jumps to the end state (reduced motion). */
export function settle(s: SceneState): void {
  s.t = s.tGoal;
  s.rainMix = WEATHER[s.weather].rain;
}
