import { sceneTime, type SceneTime } from '@/lib/ancud-time';

/**
 * Pure helpers of the arc clock (stage hud-reloj-arco, T2; lámina 03): where things sit on the owner's plate, the rail of the sun and
 * the moon (00:00 at the left foot, 12:00 at the top, 24:00 at the right foot) and how its minutes relate to the scene time of the
 * «Hora de la escena» slider (0 day … 0.5 dawn or dusk … 1 night, `sliderToSceneTime`).
 */

/** The clean plate (marco-1236; the 2472 file is the same at ×2). Every coordinate below is in its pixels. */
export const PLATE = { width: 1236, height: 473 } as const;

/**
 * Measured on the plate (lámina 03, GEO): `window` the transparent arch window (a semicircle with straight feet down to `foot`; the sky
 * behind it bleeds 3 px under the wooden rim), `band` the carved gauge band of its inner rim, `rail` the centre of the sun or the moon,
 * `porthole` the gold frame of the centre glass, `text` the live text box, `ribbon` the empty ribbon (top and bottom edges at its ends and
 * its centre), the side glasses, the sea strip under the left one (`coords`) and the plank under the right one (`plegar`).
 */
export const GEO = {
  window: { cx: 617.5, cy: 355, r: 250, foot: 384, bleed: 3 },
  band: { rIn: 250, rOut: 268 },
  rail: { r: 244 },
  porthole: { cx: 617.5, cy: 358, r: 188 },
  text: { x: 492, y: 254, w: 252, h: 138 },
  ribbon: { x0: 470, x1: 766, top: 410, topPeak: 396, bottom: 447, bottomPeak: 431 },
  leftGlass: { x: 65, y: 187, w: 260, h: 193 },
  rightGlass: { x: 910, y: 266, w: 260, h: 112 },
  coords: { x: 100, y: 396, w: 190, h: 24 },
  plegar: { x: 986, y: 391, w: 110, h: 41 },
} as const;

export type SunHours = { sunrise: number; sunset: number };

const DAY = 1440;
/** The last minute the rail reaches (a step before 24:00, so the day does not wrap to 00:00). */
const LAST = 1435;
const KEY_STEP = 15;
const DRAG_STEP = 5;
/** `sceneTime` blends over 45 minutes either side of sunrise and sunset. */
const BLEND_H = 0.75;

const clamp = (n: number, low: number, high: number): number => Math.min(high, Math.max(low, n));

/** Angle on the rail: π at 00:00 (left), π/2 at 12:00 (top), 0 at 24:00 (right). */
const angle = (minutes: number): number => Math.PI * (1 - minutes / DAY);

/** The centre of the sun or the moon at `minutes`, in plate pixels. */
export function railPoint(minutes: number): { x: number; y: number } {
  const a = angle(minutes);
  return { x: GEO.window.cx + GEO.rail.r * Math.cos(a), y: GEO.window.cy - GEO.rail.r * Math.sin(a) };
}

/** A point on the band, at `minutes`, `out` px outside the middle of the carved band (the hour pips and the real-time notch). */
export function bandPoint(minutes: number, out = 0): { x: number; y: number; deg: number } {
  const a = angle(minutes);
  const r = (GEO.band.rIn + GEO.band.rOut) / 2 + out;
  return { x: GEO.window.cx + r * Math.cos(a), y: GEO.window.cy - r * Math.sin(a), deg: 90 - (a * 180) / Math.PI };
}

/** The minutes of the rail under a plate point (a drag), in 5-minute steps; below the feet of the arch, the nearest end of the day. */
export function minutesAtPoint(x: number, y: number): number {
  const dx = x - GEO.window.cx;
  const dy = GEO.window.cy - y;
  const a = dy < 0 ? (dx < 0 ? Math.PI : 0) : Math.atan2(dy, dx);
  return clamp(Math.round(((1 - a / Math.PI) * DAY) / DRAG_STEP) * DRAG_STEP, 0, LAST);
}

/** The scene time at a minute of the day, with the same sun hours the live clock uses. */
export function minutesToSceneTime(minutes: number, sun: SunHours): SceneTime {
  return sceneTime(minutes / 60, sun.sunrise, sun.sunset);
}

/**
 * Where a slider time sits on the arc: inside the dawn blend before noon, the dusk blend after (the inverse of `sceneTime` there;
 * t 0 and 1 are its edges).
 */
export function sceneTimeToMinutes(t: number, morning: boolean, sun: SunHours): number {
  const u = clamp(t, 0, 1);
  const hour = morning ? sun.sunrise - BLEND_H + (1 - u) * 2 * BLEND_H : sun.sunset - BLEND_H + u * 2 * BLEND_H;
  return clamp(Math.round(hour * 60), 0, LAST);
}

/** The keyboard on «Hora de la escena» (lámina 03): arrows 15 minutes, Page Up / Down an hour, Home and End the ends of the day. */
export function keyMinutes(minutes: number, key: string): number | undefined {
  const next: Record<string, number> = {
    ArrowLeft: minutes - KEY_STEP,
    ArrowDown: minutes - KEY_STEP,
    ArrowRight: minutes + KEY_STEP,
    ArrowUp: minutes + KEY_STEP,
    PageDown: minutes - 60,
    PageUp: minutes + 60,
    Home: 0,
    End: LAST,
  };
  const value = next[key];
  return value === undefined ? undefined : clamp(value, 0, LAST);
}

const two = (n: number): string => String(n).padStart(2, '0');

export function formatMinutes(minutes: number): string {
  return `${two(Math.floor(minutes / 60))}:${two(minutes % 60)}`;
}

/** The moon in the night of the scene (`scenePhase` noche, t ≥ 0.75), the sun the rest of the time. */
export function astroKind(t: number): 'sol' | 'luna' {
  return t >= 0.75 ? 'luna' : 'sol';
}

/** «Tiempo real» while both the time and the weather follow Ancud; anything chosen by hand is «Modo explorador». */
export function hudMode(time: 'live' | 'manual', weather: 'live' | 'manual'): 'live' | 'explorer' {
  return time === 'live' && weather === 'live' ? 'live' : 'explorer';
}
