/**
 * Pure time helpers for the "Chiloé en vivo" hero: Ancud clock, scene time of day, moon phase and
 * the visitor's time difference. Ported from the accepted artboard (06-chiloe-en-vivo.html).
 * No DOM; everything works on `Date` and `Intl`.
 */

import { sunPosition } from './astro';

export const ANCUD = {
  name: 'Ancud',
  region: 'Chiloé',
  latitude: -41.8667, // 41°52′S
  longitude: -73.8167, // 73°49′W
  timeZone: 'America/Santiago',
} as const;

export type ClockParts = { year: number; month: number; day: number; hour: number; minute: number };

const partsFormatters = new Map<string, Intl.DateTimeFormat>();

function formatterFor(timeZone: string): Intl.DateTimeFormat {
  const cached = partsFormatters.get(timeZone);
  if (cached) return cached;
  const created = new Intl.DateTimeFormat('es-CL', {
    timeZone,
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    hourCycle: 'h23',
  });
  partsFormatters.set(timeZone, created);
  return created;
}

/** Wall-clock parts of `date` in `timeZone`. Throws RangeError for an unknown time zone. */
export function zonedClock(date: Date, timeZone: string): ClockParts {
  const parts = formatterFor(timeZone).formatToParts(date);
  const get = (type: Intl.DateTimeFormatPartTypes): number => {
    const part = parts.find((p) => p.type === type);
    return part ? Number(part.value) : 0;
  };
  return { year: get('year'), month: get('month'), day: get('day'), hour: get('hour'), minute: get('minute') };
}

export function getAncudClock(date: Date): ClockParts {
  return zonedClock(date, ANCUD.timeZone);
}

const two = (n: number): string => String(n).padStart(2, '0');

/** `HH:MM`. */
export function formatClock({ hour, minute }: Pick<ClockParts, 'hour' | 'minute'>): string {
  return `${two(hour)}:${two(minute)}`;
}

// ---------- Scene time of day ----------

export type ScenePhase = 'dia' | 'amanecer' | 'atardecer' | 'noche';

export type SceneTime = {
  /** 0 = full day, 0.5 = dawn/dusk, 1 = night (the artboard's slider value). */
  t: number;
  /** True before noon: the middle of the slider is dawn instead of dusk. */
  morning: boolean;
  phase: ScenePhase;
};

const ramp = (x: number, a: number, b: number): number => Math.min(Math.max((x - a) / (b - a), 0), 1);

/** Artboard `timeLabel`: t < 0.25 day, < 0.75 dawn or dusk, else night. */
export function scenePhase(t: number, morning: boolean): ScenePhase {
  if (t < 0.25) return 'dia';
  if (t < 0.75) return morning ? 'amanecer' : 'atardecer';
  return 'noche';
}

/**
 * Artboard `realTime`: `t` ramps over 45 minutes either side of sunrise (before noon) and sunset
 * (after noon). `hour` and the sun hours are decimal local hours in Ancud.
 */
export function sceneTime(hour: number, sunrise: number, sunset: number): SceneTime {
  const morning = hour < 12;
  const t = morning ? 1 - ramp(hour, sunrise - 0.75, sunrise + 0.75) : ramp(hour, sunset - 0.75, sunset + 0.75);
  return { t, morning, phase: scenePhase(t, morning) };
}

/**
 * Scene time from Ancud's real solar altitude: `t` ramps from 1 (night) at -6° (civil twilight) to 0 (day)
 * at +6°. Morning while the sun is in the eastern half of the sky. Not used by `sceneTime` yet.
 */
export function solarBlend(date: Date): SceneTime {
  const { altitude, azimuth } = sunPosition(date, ANCUD.latitude, ANCUD.longitude);
  const t = 1 - ramp(altitude, -6, 6);
  const morning = azimuth < 180;
  return { t, morning, phase: scenePhase(t, morning) };
}

/** Decimal local hour of an Open-Meteo timestamp such as `2026-12-20T06:15`; null if malformed. */
export function parseLocalHour(timestamp: string): number | null {
  const match = /T(\d{2}):(\d{2})/.exec(timestamp);
  if (!match) return null;
  return Number(match[1]) + Number(match[2]) / 60;
}

/** Artboard seasonal approximation of sunrise and sunset, used when no real values are available. */
export function approximateSunHours({ year, month, day }: Pick<ClockParts, 'year' | 'month' | 'day'>): {
  sunrise: number;
  sunset: number;
} {
  const dayOfYear = Math.round((Date.UTC(year, month - 1, day) - Date.UTC(year, 0, 0)) / 864e5);
  const season = Math.cos((2 * Math.PI * (dayOfYear - 355)) / 365);
  return { sunrise: 7.4 - 1.4 * season, sunset: 19.6 + 1.9 * season };
}

// ---------- Moon ----------

/** Real lunar phase: synodic months since the new moon of 2000-01-06 18:14 UTC. 0 = new, 0.5 = full. */
export function moonPhase(date: Date): number {
  const synodic = 29.530588853;
  const days = (date.getTime() - Date.UTC(2000, 0, 6, 18, 14)) / 864e5;
  return (((days / synodic) % 1) + 1) % 1;
}

// ---------- Visitor ----------

export type VisitorTime = {
  /** Last segment of the IANA name, underscores as spaces (e.g. "Los Angeles"). */
  zone: string;
  clock: string;
  /** Visitor minus Ancud, wrapped to ±12 h. */
  differenceMinutes: number;
  /** HUD line, e.g. `Tu hora (Madrid): 16:30 · +4 h respecto de Ancud`. */
  text: string;
};

function describeDifference(minutes: number): string {
  if (minutes === 0) return 'misma hora que Ancud';
  const abs = Math.abs(minutes);
  const rest = abs % 60;
  return `${minutes > 0 ? '+' : '−'}${Math.floor(abs / 60)} h${rest ? ` ${rest} min` : ''} respecto de Ancud`;
}

/** The visitor's clock and its difference from Ancud, from the visitor's time zone only. Null if the zone is invalid. */
export function visitorTime(date: Date, visitorTimeZone: string): VisitorTime | null {
  let mine: ClockParts;
  try {
    mine = zonedClock(date, visitorTimeZone);
  } catch {
    return null;
  }
  const ancud = getAncudClock(date);
  let differenceMinutes = mine.hour * 60 + mine.minute - (ancud.hour * 60 + ancud.minute);
  if (differenceMinutes > 720) differenceMinutes -= 1440;
  if (differenceMinutes < -720) differenceMinutes += 1440;
  const zone = (visitorTimeZone.split('/').pop() ?? '').replace(/_/g, ' ');
  const clock = formatClock(mine);
  return {
    zone,
    clock,
    differenceMinutes,
    text: `Tu hora${zone ? ` (${zone})` : ''}: ${clock} · ${describeDifference(differenceMinutes)}`,
  };
}
