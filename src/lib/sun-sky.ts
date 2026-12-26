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
/**
 * Near the text (D3, then the owner's non-regression rule): the halo is out once its edge touches the text (its radius, 4.2 disc radii) and whole from
 * `haloMargin` away; the disc fades between the next two distances (option D2).
 */
const HALO_MARGIN = 0.12;
const HALO_RADIUS = 0.0546;
const DISC_HIDDEN = 0.02;
const DISC_SHOWN = 0.09;
/** The line a phone compresses the arc towards (globals.css: `top: calc(42% − (42% − y) × .55)`). */
const ARC_TOP = 0.42;

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));
const smooth = (a: number, b: number, x: number): number => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

/**
 * Where the copy sits in the picture depends on the layout (the picture is framed by the viewport and the text is sized by it), so the client measures
 * the real boxes (hero-sun.tsx). The server and a visitor without JavaScript do not know the viewport: they get, per element (kicker, title, headline,
 * description, hint), the union of the boxes measured on the production build from 1280 × 800 to 2560 × 1440 — conservative, it only dims more until the
 * client takes over. A test keeps it covering those measurements.
 */
export const CONSERVATIVE_TEXT: readonly TextBox[] = [
  { x0: 0.1582, y0: 0.0702, x1: 0.2902, y1: 0.1478 },
  { x0: 0.1582, y0: 0.0833, x1: 0.4884, y1: 0.2525 },
  { x0: 0.1582, y0: 0.1489, x1: 0.3924, y1: 0.3002 },
  { x0: 0.1582, y0: 0.1902, x1: 0.4909, y1: 0.3825 },
  { x0: 0.1582, y0: 0.2912, x1: 0.3365, y1: 0.5214 },
];

/** Halo ramp: full from the horizon up, linear down to nothing at −6° (no hard cut). */
export const haloRamp = (altitude: number): number => clamp((altitude - NIGHT) / (HORIZON - NIGHT), 0, 1);

/** Warmth: 1 at the horizon and below, 0 from 15° up. */
export const sunWarmth = (altitude: number): number => clamp((WARM_FROM - altitude) / WARM_FROM, 0, 1);

/** Brightness of the halo at `distance` from the text (picture widths): 0 up to its radius, 1 from `haloMargin` away. */
export const haloBrightness = (distance: number): number => smooth(HALO_RADIUS, HALO_MARGIN, distance);

/** Opacity of the disc at `distance` from the text: gone within 0.02, whole from 0.09. */
export const discBrightness = (distance: number): number => smooth(DISC_HIDDEN, DISC_SHOWN, distance);

/** Distance from a point to the nearest box (0 inside), the y axis weighted by the picture's aspect ratio. */
function textDistance(x: number, y: number, boxes: readonly TextBox[]): number {
  let nearest = Infinity;
  for (const b of boxes) nearest = Math.min(nearest, Math.hypot(x - clamp(x, b.x0, b.x1), (y - clamp(y, b.y0, b.y1)) / ASPECT));
  return nearest;
}

/**
 * The sun at `date`, or null when nothing is drawn: below −6° (night) or with a sky that lets none through (lluvia, niebla). `boxes` are the copy's text
 * boxes as drawn; `arc` is the share of its climb the sun is drawn with (0.55 on a phone, D5), so the distance to the text is the displayed one.
 */
export function sunSky(date: Date, { weather, boxes = CONSERVATIVE_TEXT, arc = 1 }: { weather: WeatherStateName; boxes?: readonly TextBox[]; arc?: number }): SunSky | null {
  const { x, y, altitude, above } = skyPoint('sun', date);
  const through = moonVisibility(weather);
  if (altitude <= NIGHT || through <= 0) return null;
  const distance = textDistance(x, ARC_TOP - (ARC_TOP - y) * arc, boxes);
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
