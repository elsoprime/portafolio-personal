import { approximateSunHours, getAncudClock, solarBlend } from './ancud-time';
import { moonIllumination } from './astro';
import type { HeroSceneState } from './hero-scene-store';
import { sceneTimeToMinutes } from './hud-clock';
import { moonAtApex } from './moon-sky';
import type { SceneOverride } from './scene-override';
import { skyPoint } from './sky-projection';
import { ancudInstant } from './sun-sky';
import type { Weather } from './weather';
import type { WeatherStateName } from './weather-states';

const clamp = (x: number): number => Math.max(0, Math.min(1, x));

export function kitchenEnvironment(date: Date, weather: WeatherStateName, phaseOverride?: number, moonDate = date, paused = false) {
  const sun = skyPoint('sun', date);
  const moon = skyPoint('moon', moonDate);
  const phase = phaseOverride ?? moonIllumination(moonDate).phase;
  const moonApex = phaseOverride === undefined ? null : moonAtApex(phaseOverride);
  const light = 1 - solarBlend(date).t;
  const rain = weather === 'lluvia' || weather === 'llovizna';
  const cloud = rain || weather === 'nublado' || weather === 'niebla';
  const lunar = clamp(moon.altitude / 30) * (1 - Math.cos(phase * 2 * Math.PI)) / 2;
  const ambient = light * (rain ? 0.5 : cloud ? 0.69 : 1) + (1 - light) * (0.095 + (cloud ? 0 : lunar * 0.12));
  return { sun, moon, moonApex, phase, light, ambient, dark: sun.altitude <= -6, rain, cloud, weather, paused };
}

/** Resolve the handoff without guessing whether the Hero's weather was manual. */
export function resolveKitchenEnvironment(now: Date, weather: Weather | null, override: SceneOverride | undefined, scene: HeroSceneState | null) {
  const sunHours = scene?.sunrise !== undefined && scene.sunset !== undefined
    ? { sunrise: scene.sunrise, sunset: scene.sunset }
    : weather ?? approximateSunHours(getAncudClock(now));
  const minutes = override?.time
    ? sceneTimeToMinutes(override.time.t, override.time.morning, sunHours)
    : scene?.minutes;
  const date = minutes === undefined ? now : ancudInstant(now, minutes);
  return kitchenEnvironment(date, override?.weather ?? scene?.weather ?? weather?.state ?? 'despejado', override?.moon, now, scene?.paused ?? false);
}

export type KitchenEnvironment = ReturnType<typeof kitchenEnvironment>;
