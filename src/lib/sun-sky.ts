/**
 * The sun drawn on the hero (G-2 B, odd/tasks/g2-cielo-sol.md): how the disc and the halo look at an instant, with the values the owner approved
 * in the preview (hero-lab/cielo/valores.json). Where it is comes from `skyPoint` (G-1); here: whether it is drawn (altitude above −6°), the
 * halo's ramp to that limit, the warm colour by altitude (S3), the attenuation near the copy (S8, D3) and the clouds (D7, the moon's table).
 * Pure: no DOM, no network, no clock. x, y and the text boxes are fractions of the 1921×819 picture, as in `sky-projection.ts`.
 */

import { ANCUD, zonedClock } from './ancud-time';
import { moonVisibility } from './moon-sky';
import { skyPoint } from './sky-projection';
import type { WeatherStateName } from './weather-states';

export type SunSky = {
  x: number;
  y: number;
  /** 0 (neutral, high) to 1 (the colour at the horizon). */
  warmth: number;
  /** Factor of the halo: its ramp from the horizon to −6°, its dimming near the text and the clouds. */
  halo: number;
  /** Factor of the disc: 0 below the horizon, fading out next to the text, times the clouds. */
  disc: number;
};

/** A box of text in picture fractions. */
export type TextBox = { x0: number; y0: number; x1: number; y1: number };

const ASPECT = 1921 / 819;
/** Altitude of the horizon h0 (the half-arc of `sky-projection.ts`) and the one below which nothing is drawn, degrees. */
const HORIZON = -0.833;
const NIGHT = -6;
/** Altitude from which the colour is neutral, degrees (`warm` 1). */
const WARM_FROM = 15;
/** The halo near the text: `haloMargin` and `haloMin`; the disc fades between these distances (D3 option D2). */
const HALO_MARGIN = 0.12;
const HALO_MIN = 0.12;
const DISC_HIDDEN = 0.02;
const DISC_SHOWN = 0.09;

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));
const smooth = (a: number, b: number, x: number): number => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

/** The hero's copy as the preview measured it at 1920 × 1080 (houses at 61 % of the hero): kicker, name, headline, description and hint. */
const REFERENCE_PICTURE = { width: 1080 * ASPECT, left: 1920 * 0.61 - 0.608 * 1080 * ASPECT };
const box = (left: number, top: number, width: number, height: number): TextBox => ({
  x0: (left - REFERENCE_PICTURE.left) / REFERENCE_PICTURE.width,
  y0: top / 1080,
  x1: (left + width - REFERENCE_PICTURE.left) / REFERENCE_PICTURE.width,
  y1: (top + height) / 1080,
});
export const REFERENCE_TEXT: readonly TextBox[] = [box(40, 96, 150, 21), box(40, 131, 620, 72), box(40, 213, 430, 41), box(40, 268, 455, 86), box(40, 458, 260, 15)];

/** Halo ramp: full from the horizon up, linear down to nothing at −6° (no hard cut). */
export const haloRamp = (altitude: number): number => clamp((altitude - NIGHT) / (HORIZON - NIGHT), 0, 1);

/** Warmth: 1 at the horizon and below, 0 from 15° up. */
export const sunWarmth = (altitude: number): number => clamp((WARM_FROM - altitude) / WARM_FROM, 0, 1);

/** Brightness of the halo at `distance` from the text (picture widths): `haloMin` over it, 1 from `haloMargin` away. */
export const haloBrightness = (distance: number): number => HALO_MIN + (1 - HALO_MIN) * smooth(0, 1, distance / HALO_MARGIN);

/** Opacity of the disc at `distance` from the text: gone within 0.02, whole from 0.09. */
export const discBrightness = (distance: number): number => smooth(DISC_HIDDEN, DISC_SHOWN, distance);

/** Distance from a point to the nearest box (0 inside), the y axis weighted by the picture's aspect ratio. */
function textDistance(x: number, y: number, boxes: readonly TextBox[]): number {
  let nearest = Infinity;
  for (const b of boxes) nearest = Math.min(nearest, Math.hypot(x - clamp(x, b.x0, b.x1), (y - clamp(y, b.y0, b.y1)) / ASPECT));
  return nearest;
}

/** The sun at `date`, or null when nothing is drawn: below −6° (night) or with a sky that lets none through (lluvia, niebla). */
export function sunSky(date: Date, { weather, boxes = REFERENCE_TEXT }: { weather: WeatherStateName; boxes?: readonly TextBox[] }): SunSky | null {
  const { x, y, altitude, above } = skyPoint('sun', date);
  const through = moonVisibility(weather);
  if (altitude <= NIGHT || through <= 0) return null;
  const distance = textDistance(x, y, boxes);
  return {
    x,
    y,
    warmth: sunWarmth(altitude),
    halo: haloRamp(altitude) * haloBrightness(distance) * through,
    disc: above ? discBrightness(distance) * through : 0,
  };
}

const MINUTE = 6e4;
/** Offset of Ancud from UTC at `ms` (the wall clock read as UTC, less `ms`). */
function offsetAt(ms: number): number {
  const c = zonedClock(new Date(ms), ANCUD.timeZone);
  return Date.UTC(c.year, c.month - 1, c.day, c.hour, c.minute) - Math.floor(ms / MINUTE) * MINUTE;
}

/** The instant at which the Ancud wall clock reads `minutes` of the day on the Ancud date of `now` (the explorer mode of the HUD, D6). */
export function ancudInstant(now: Date, minutes: number): Date {
  const { year, month, day } = zonedClock(now, ANCUD.timeZone);
  const wall = Date.UTC(year, month - 1, day) + Math.round(minutes) * MINUTE;
  return new Date(wall - offsetAt(wall - offsetAt(wall)));
}
