/**
 * Shared sun and moon projection for the hero sky (G-1): where a body is drawn on the 1921×819 hero picture at a given instant.
 * One map for both bodies: the x column comes from the hour angle (rise always at x 0.865 behind the volcano, set always at x 0.205 under
 * the kicker, noon at 0.535), the height from the real altitude with a floor at the horizon line. Pure: the caller passes the instant.
 * Coordinates are fractions of the picture, as in `moon-sky.ts`. Formulas follow the accepted preview (D2 map, G18 altitude map).
 */

import { ANCUD } from './ancud-time';
import { moonPosition, sunPosition } from './astro';
import { RELIEF } from './sky-relief';

export type SkyPlace = { latitude: number; longitude: number };
export type SkyPoint = {
  /** Altitude ≥ −0.833° (the same h0 as the half-arc), for sun and moon; matches x in [0.205, 0.865]. */
  above: boolean;
  /** Altitude in degrees, floored at −18°. */
  altitude: number;
  x: number;
  y: number;
  /** The centre is behind the relief (`y > reliefY(x)`). */
  hidden: boolean;
};

const RAD = Math.PI / 180;
const ASPECT = 1921 / 819;
/** Altitude of the horizon h0 for the half-arc and for `above`, degrees. */
const H0_DEG = -0.833;
/** Lowest altitude projected: only the lit side of a night moon needs a sun below the horizon. */
const MIN_ALTITUDE = -18;
const NOON_X = 0.535;
/** Half-width of the rise-to-set run: rise at NOON_X + SPAN, set at NOON_X − SPAN. */
const SPAN = 0.33;
/** `u` of a body below the horizon is limited to ±1.25. */
const MAX_U = 1.25;
/** Painted sun's top (December noon): 271/1638 of the image height. */
const TOP_Y = 271 / 1638;
/** Highest altitude of the sun in the year (December noon at Ancud), degrees. */
const ALT_MAX = 71.57;
/** Solved so that June noon (24.7°) lands at y 0.30; checked by the noon test. */
const TAU = 28.476;

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

/** Height line of altitude 0 at column `x`: 0.52 for x ≥ 0.90 to 0.54 for x ≤ 0.17, linear. Below the relief, so bodies rise behind it. */
export function horizonY(x: number): number {
  return 0.52 + 0.02 * clamp((0.9 - x) / 0.73, 0, 1);
}

/** Measured skyline (first non-sky row as a fraction of the height) at column `x`, linear between the stored columns. */
export function reliefY(x: number): number {
  const position = clamp(x, 0, 1) * (RELIEF.length - 1);
  const i = Math.floor(position);
  const a = RELIEF[i] ?? 0;
  const b = RELIEF[Math.min(i + 1, RELIEF.length - 1)] ?? a;
  return a + (b - a) * (position - i);
}

/**
 * The skyline as a CSS `clip-path` polygon in picture percentages (G-2 D4): the top corners, then `reliefY` at 481 columns from the right edge to
 * the left. What is inside is the sky, so a layer clipped by it is hidden behind the hills. The stylesheet carries this text for `.sun`
 * (a test keeps both equal): regenerate it when `sky-relief.ts` changes.
 */
export function reliefClipPath(): string {
  const points = ['0% 0%', '100% 0%'];
  for (let i = 0; i <= 480; i++) {
    const x = 1 - i / 480;
    points.push(`${(x * 100).toFixed(2)}% ${(reliefY(x) * 100).toFixed(2)}%`);
  }
  return `polygon(${points.join(',')})`;
}

/** Normalised height 0 at the horizon, 1 at the sun's highest altitude; it passes 1 for the moon's higher passes. */
const lift = (altitude: number): number => (1 - Math.exp(-altitude / TAU)) / (1 - Math.exp(-ALT_MAX / TAU));

/** Hour angle over the half-arc (−1 rising, 0 culminating, +1 setting) from altitude and azimuth in degrees. */
function normalisedHourAngle(altitude: number, azimuth: number, latitude: number): number {
  const a = altitude * RAD;
  const z = azimuth * RAD;
  const p = latitude * RAD;
  const sinDec = Math.sin(p) * Math.sin(a) + Math.cos(p) * Math.cos(a) * Math.cos(z);
  const cosDec = Math.sqrt(1 - sinDec * sinDec);
  const hour = Math.atan2((-Math.sin(z) * Math.cos(a)) / cosDec, (Math.sin(a) - Math.sin(p) * sinDec) / (Math.cos(p) * cosDec));
  const cosH0 = (Math.sin(H0_DEG * RAD) - Math.sin(p) * sinDec) / (Math.cos(p) * cosDec);
  const halfArc = Math.acos(clamp(cosH0, -1, 1));
  return clamp(hour / halfArc, -MAX_U, MAX_U);
}

/** The map, without a clock: altitude and azimuth (degrees, from the north through the east) to picture fractions. */
export function projectSky(altitude: number, azimuth: number, place: SkyPlace = ANCUD): { x: number; y: number } {
  const alt = Math.max(altitude, MIN_ALTITUDE);
  const x = NOON_X - SPAN * normalisedHourAngle(alt, azimuth, place.latitude);
  const horizon = horizonY(x);
  return { x, y: horizon - (horizon - TOP_Y) * lift(alt) };
}

/** Where `body` is drawn at `date`. */
export function skyPoint(body: 'sun' | 'moon', date: Date, place: SkyPlace = ANCUD): SkyPoint {
  const { altitude, azimuth } = body === 'sun' ? sunPosition(date, place.latitude, place.longitude) : moonPosition(date, place.latitude, place.longitude);
  const { x, y } = projectSky(altitude, azimuth, place);
  return { above: altitude >= H0_DEG, altitude: Math.max(altitude, MIN_ALTITUDE), x, y, hidden: y > reliefY(x) };
}

/**
 * Angle towards the drawn sun in degrees counter-clockwise from "up", in [0, 360): 90 is left, 270 right (the convention of
 * `limbRotationDeg` in `moon-sky.ts`). The x axis is weighted by the picture's aspect ratio.
 */
export function litSideDeg(from: { x: number; y: number }, sun: { x: number; y: number }): number {
  const angle = Math.atan2(-(sun.x - from.x) * ASPECT, -(sun.y - from.y)) / RAD;
  return ((angle % 360) + 360) % 360;
}
