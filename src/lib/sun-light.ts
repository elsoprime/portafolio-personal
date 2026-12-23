import { ANCUD } from './ancud-time';
import { sunPosition } from './astro';
import { phaseWeights } from './hero-phase';

/**
 * Stage C (odd/tasks/c-brillo-sol.md): with «Hora real» the picture and the water are a little darker while the sun is low and full
 * while it is high, by the real height of the sun in Ancud (so the June noon is a little dimmer than the December one). Only brightness,
 * at most 15 %: the opacity of a dark veil over the picture and the water (`.sun-dim` in globals.css, `--sun-dim` on the hero).
 */

/** The darkest the veil gets, with the sun on the horizon. */
export const SUN_DIM_MAX = 0.15;
/** From this altitude (degrees) up the picture is at full light. */
const FULL_LIGHT_FROM = 35;

/**
 * Darkness of the veil (0..0.15) for a sun `altitude` in degrees and the scene time `t`: linear from 0.15 at the horizon (and below) to 0 at
 * 35°, times the weight of the day picture (`phaseWeights(t).day`), so the tarde and the night, darker pictures already, are not dimmed twice.
 * An unknown (NaN) altitude gives 0 (full light).
 */
export function sunDim(altitude: number, t: number): number {
  if (Number.isNaN(altitude)) return 0;
  const low = Math.min(Math.max((FULL_LIGHT_FROM - altitude) / FULL_LIGHT_FROM, 0), 1);
  return SUN_DIM_MAX * low * phaseWeights(t).day;
}

/** The `--sun-dim` value for the instant `now` in Ancud and the scene time `t`: the same string on the server and in the HUD. */
export function sunDimVar(now: Date, t: number): string {
  const { altitude } = sunPosition(now, ANCUD.latitude, ANCUD.longitude);
  return sunDim(altitude, t).toFixed(3).replace(/\.?0+$/, '') || '0';
}
