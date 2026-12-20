import { approximateSunHours, getAncudClock, sceneTime, type SceneTime } from '@/lib/ancud-time';
import type { Weather, WeatherState } from '@/lib/weather';
import type { SceneOverride } from '@/lib/scene-override';

/** The weather the hero scene needs from the server (a plain, serialisable slice of `Weather`). */
export type SceneWeather = Pick<Weather, 'state' | 'sunrise' | 'sunset'>;

export type SceneInputs = { time: SceneTime; weather: WeatherState };

/**
 * Initial time of day and weather of the scene: the real Ancud time with the server's sunrise and
 * sunset (the seasonal approximation without them), and the server weather state (a clear sky
 * without it, never shown as real weather: a grey sky would wash the picture of a visitor whose weather is simply unknown). `override` is the development-only `?hora`/`?clima`
 * (see `scene-override.ts`). This module stays free of Zod so it can sit in the page's initial JavaScript.
 */
export function computeSceneInputs(args: { now: Date; weather: SceneWeather | null; override?: SceneOverride }): SceneInputs {
  const clock = getAncudClock(args.now);
  const { sunrise, sunset } = args.weather ?? approximateSunHours(clock);
  return {
    time: args.override?.time ?? sceneTime(clock.hour + clock.minute / 60, sunrise, sunset),
    weather: args.override?.weather ?? args.weather?.state ?? 'despejado',
  };
}
