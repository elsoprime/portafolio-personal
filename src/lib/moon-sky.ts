/**
 * The real moon on the hero sky (stage B1, odd/tasks/b-luna-real.md): where it sits on the artistic arc from its rise
 * to its set over Ancud, its lit fraction and the on-screen side of its lit limb, plus how much of it the weather lets
 * through. Pure: no DOM, no network, no clock (the caller passes the instant). x, y and diameter are fractions of the
 * 1921×819 hero picture that every layer shares.
 */

import { moonIllumination, moonPosition, moonTimes } from './astro';
import { ANCUD } from './ancud-time';
import type { WeatherStateName } from './weather-states';

export type MoonSky = {
  /** Between its last rise and the set that follows it. */
  above: boolean;
  /** 0 at the rise, 1 at the set; 1 while below the horizon (it has set and waits for the next rise). */
  progress: number;
  x: number;
  y: number;
  /** Disc diameter as a fraction of the picture width, the same as the painted moon (S3). */
  diameter: number;
  fraction: number;
  waxing: boolean;
  /**
   * Direction of the lit limb's midpoint on screen, in degrees counterclockwise from "up", in [0, 360): 90 is the
   * left, 270 the right (sin > 0 means the left half, the stage-A rule). A CSS `rotate()` turns clockwise, so it
   * takes the negative.
   */
  limbRotationDeg: number;
};

/** Arc from the technical decisions of the stage: x 0.50 → 0.80, on the horizon at y 0.42, apex y 0.14. */
const ARC = { x0: 0.5, x1: 0.8, horizonY: 0.42, apexY: 0.14 } as const;
const DIAMETER = 0.026;
const DAY = 864e5;

/**
 * Last moon rise at or before `date`. `moonTimes` only looks 24 h ahead of its start; a lunar day lasts about 24 h 50 min,
 * so a 24 h window holds at most one rise and two consecutive windows always hold one at Ancud's latitude.
 */
function lastRise(date: Date, latitude: number, longitude: number): Date | null {
  for (let days = 1; days <= 2; days++) {
    const { rise } = moonTimes(new Date(date.getTime() - days * DAY), latitude, longitude);
    if (rise && rise.getTime() <= date.getTime()) return rise;
  }
  return null;
}

export function moonSky(date: Date, place: { latitude: number; longitude: number } = ANCUD): MoonSky {
  const { latitude, longitude } = place;
  const rise = lastRise(date, latitude, longitude);
  // The moon stays up for at most ~17 h here, so the set after the rise is within moonTimes' 24 h window.
  const set = rise ? moonTimes(rise, latitude, longitude).set : null;
  const above = rise !== null && set !== null && date.getTime() < set.getTime();
  const progress =
    rise && set && above ? (date.getTime() - rise.getTime()) / (set.getTime() - rise.getTime()) : 1;
  const { fraction, waxing, brightLimbAngle } = moonIllumination(date);
  const { parallacticAngle } = moonPosition(date, latitude, longitude);
  return {
    above,
    progress,
    x: ARC.x0 + (ARC.x1 - ARC.x0) * progress,
    // A half sine in progress: zero slope at the apex and the real moon's altitude is close to a sine of the time
    // between rise and set, so the disc climbs fast off the horizon and lingers high, as it does in the sky.
    y: ARC.horizonY - (ARC.horizonY - ARC.apexY) * Math.sin(Math.PI * progress),
    diameter: DIAMETER,
    fraction,
    waxing,
    // χ is measured from celestial north through east and q is the zenith's angle measured the same way, so χ − q
    // is the limb's angle from the observer's "up", counterclockwise (east is left of north when facing the sky).
    limbRotationDeg: (((brightLimbAngle - parallacticAngle) % 360) + 360) % 360,
  };
}

/** Lit fraction of a phase (0 new, 0.5 full, as `moonIllumination().phase`), ignoring the Moon's latitude. */
export const phaseFraction = (phase: number): number => (1 - Math.cos(2 * Math.PI * phase)) / 2;

/**
 * The moon forced at the apex of the arc with a given phase, for the development override `?luna` (B2): waxing before full, its lit limb
 * on the left as seen from Ancud (90), waning after it, on the right (270).
 */
export function moonAtApex(phase: number): MoonSky {
  const waxing = phase < 0.5;
  return {
    above: true,
    progress: 0.5,
    x: (ARC.x0 + ARC.x1) / 2,
    y: ARC.apexY,
    diameter: DIAMETER,
    fraction: phaseFraction(phase),
    waxing,
    limbRotationDeg: waxing ? 90 : 270,
  };
}

/** How much of the moon each weather state lets through (stage spec cloud table, adjustable by the owner). */
const VISIBILITY = {
  despejado: 1,
  viento: 1,
  nublado: 0.4,
  llovizna: 0.25,
  lluvia: 0,
  niebla: 0,
} as const satisfies Record<WeatherStateName, number>;

export function moonVisibility(weather: WeatherStateName): number {
  return VISIBILITY[weather];
}
