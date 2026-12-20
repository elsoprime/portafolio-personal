import type { SceneTime } from '@/lib/ancud-time';
import type { WeatherState } from '@/lib/weather';
import type { SceneQuality } from './quality';

/**
 * What the rest of the app (HeroScene now, the HUD in T11) may do with the running scene.
 * Type-only module: importing it never pulls three.js into a bundle.
 */
export type SceneController = {
  /** Scene time of day (see `sceneTime` in `src/lib/ancud-time.ts`); eases unless `immediate`. */
  setTime(time: Pick<SceneTime, 't' | 'morning'>, options?: { immediate?: boolean }): void;
  setWeather(weather: WeatherState): void;
  setQuality(quality: SceneQuality): void;
  /** Freezes the animation (clouds, water, rain, gulls); time of day and weather still ease. No-op with reduced motion. */
  pause(): void;
  resume(): void;
  /** False while the hero is off-screen: the render loop stops until it is true again. */
  setVisible(visible: boolean): void;
  readonly paused: boolean;
  readonly quality: SceneQuality;
  /** Frees every GPU resource, listener and the WebGL context. Safe to call twice. */
  dispose(): void;
};
