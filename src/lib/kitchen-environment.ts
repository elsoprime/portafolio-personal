import { solarBlend } from './ancud-time';
import { moonIllumination } from './astro';
import { skyPoint } from './sky-projection';
import type { WeatherStateName } from './weather-states';

const clamp = (x: number): number => Math.max(0, Math.min(1, x));

export function kitchenEnvironment(date: Date, weather: WeatherStateName, phaseOverride?: number) {
  const sun = skyPoint('sun', date);
  const moon = skyPoint('moon', date);
  const phase = phaseOverride ?? moonIllumination(date).phase;
  const light = 1 - solarBlend(date).t;
  const rain = weather === 'lluvia' || weather === 'llovizna';
  const cloud = rain || weather === 'nublado' || weather === 'niebla';
  const lunar = clamp(moon.altitude / 30) * (1 - Math.cos(phase * 2 * Math.PI)) / 2;
  const ambient = light * (rain ? 0.5 : cloud ? 0.69 : 1) + (1 - light) * (0.095 + (cloud ? 0 : lunar * 0.12));
  return { sun, moon, phase, light, ambient, dark: sun.altitude <= -6, rain, cloud };
}

export type KitchenEnvironment = ReturnType<typeof kitchenEnvironment>;
