import type { HeroV2Scene } from './hero-v2-assets';
import type { WeatherStateName } from './weather-states';

/**
 * Cielo Vivo V2, PR 05, the night of the partial-night scene (N2 with the lunar attenuation of N4), as pure functions: how much Milky Way, how much twinkle and when. Nothing here draws.
 * The formulas are the approved ones of hero-lab/cielo-v2/RELEVO-B.md («Noches de escritorio»), written from the altitude and the lit fraction of the SAME instant (`V2NightSky` of hero-v2-sky.ts), never from the
 * name of a phase. The orientation of the band is artistic, not an ephemeris: a full moon under the horizon takes nothing from it.
 */

/** The Milky Way's opacity with no moon in a full night (4.1 %, N2). */
export const NIGHT_MAX = 0.041;
/** How much the moon takes from the band: A = 1 is a full moon at the zenith. */
const MOON_BAND_EXPONENT = 1.65;
/** How much of the twinkle a full moon at the zenith takes away. */
const MOON_TWINKLE = 0.72;
/** The twinkle is redrawn this often, in hertz (the lab's 15). */
export const TWINKLE_HZ = 15;

const RAD = Math.PI / 180;
const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));
const smooth = (a: number, b: number, x: number): number => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

/** D2: how dark the sky is for the band, 0 with the sun at -6 degrees or higher and 1 at -18 or lower, smooth between (the lab only had a manual control). */
export const solarDarkness = (sunAltitude: number): number => smooth(-6, -18, sunAltitude);

/** A = lit fraction x max(0, sin altitude): 0 without a moon, and with the moon at or under the horizon even when full. */
export const lunarContribution = (fraction: number, altitude: number): number => clamp(fraction, 0, 1) * Math.max(0, Math.sin(altitude * RAD));

export type NightSky = { sunAltitude: number; moonFraction: number; moonAltitude: number };

/** `opacity`: the band's, 0.041 x darkness x (1 - A)^1.65. `twinkle`: the factor of the stars' base amplitude, darkness x (1 - 0.72 A). Both are 0 in daylight and go to 0 continuously through the twilight. */
export function nightLevels({ sunAltitude, moonFraction, moonAltitude }: NightSky): { opacity: number; twinkle: number } {
  const darkness = solarDarkness(sunAltitude);
  const a = lunarContribution(moonFraction, moonAltitude);
  return { opacity: NIGHT_MAX * darkness * (1 - a) ** MOON_BAND_EXPONENT, twinkle: darkness * (1 - MOON_TWINKLE * a) };
}

/** S1, C3: only the partial night with a clear, windy or cloudy sky (the scene is partial, so a cloudy HUD weather is one of open sky) and no electricity; rain, drizzle, fog and storms get nothing. */
export function nightEligible({ scene, weather, electrical }: { scene: HeroV2Scene; weather: WeatherStateName; electrical: boolean }): boolean {
  return scene === 'noche-parcial' && !electrical && (weather === 'despejado' || weather === 'viento' || weather === 'nublado');
}

/** The frame of the twinkle at `seconds`: the twinkle changes only when this does. */
export const twinkleStep = (seconds: number): number => Math.floor(seconds * TWINKLE_HZ);

/**
 * The cycle of the star painted at (x, y), from the lab: a period of 3 to 9 seconds, its own phase, and a swing of 5 % to 15 % of the star's contrast over its surroundings. Everything follows from the
 * position (integer master pixels), so no two stars beat together and a reload gives the same sky.
 */
export function starCycle(x: number, y: number): { period: number; phase: number; amplitude: number } {
  return { period: 3 + ((x * 17 + y) % 601) / 100, phase: (((x * 71 + y * 13) % 997) / 997) * 2 * Math.PI, amplitude: 0.05 + (0.1 * ((x + y) % 37)) / 36 };
}

/**
 * The light added to the star at (x, y) at `seconds`, as a share of its contrast: between 0 and its amplitude times `level` (the twinkle factor of `nightLevels`). The lab's two sines (the second 1.29 times faster, with a tripled
 * phase) take the star from its painted brightness, the minimum, up; the image is never darkened or filtered, only light is added.
 */
export function starLight(x: number, y: number, seconds: number, level: number): number {
  const { period, phase, amplitude } = starCycle(x, y);
  const time = (2 * Math.PI * seconds) / period;
  const wave = 0.77 * Math.sin(time + phase) + 0.23 * Math.sin(time * 1.29 + phase * 3);
  return amplitude * level * (0.5 + 0.5 * wave);
}

/** The most opaque the light on a star gets, and the least room above the star's own level the lab divides by (some stars of the V2 master are saturated, and their glow is what shows). */
const GLOW_MAX = 0.68;
const GLOW_FLOOR = 32;

/**
 * The opacity of the cold-white light drawn over a star to take it `light` (a share of its contrast `v - bg`, from `starLight`) above its painted level `v`, as the lab's twinkle does (profundo.js): the gain in levels over the room
 * left up to white. 0 with no light, never above 0.68.
 */
export const starGlow = (light: number, v: number, bg: number): number => (light <= 0 ? 0 : Math.min(GLOW_MAX, (light * (v - bg)) / Math.max(255 - v, GLOW_FLOOR)));
