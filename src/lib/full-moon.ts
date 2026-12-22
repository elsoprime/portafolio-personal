import { z } from 'zod';
import { moonIllumination } from '@/lib/astro';

/**
 * Full moon for the night cast (C6): the Voladora crosses the moon disc only on these nights.
 * 0.97 of the disc lit is one window per lunation of 2.8-3.7 days (2-4 nights in Ancud) over 2026-2027, around every
 * USNO full moon (checked in full-moon.test.ts): the nights a visitor would call «luna llena». At 0.99 it shrinks to 1-2 nights,
 * at 0.95 it grows to 3-5.
 */
export const FULL_MOON_FRACTION = 0.97;

export const isFullMoon = (date: Date): boolean => moonIllumination(date).fraction >= FULL_MOON_FRACTION;

/** Lit fraction of a phase (0 new, 0.5 full, as `moonIllumination().phase`), ignoring the Moon's latitude. */
const phaseFraction = (phase: number): number => (1 - Math.cos(2 * Math.PI * phase)) / 2;

const LunaSchema = z
  .string()
  .transform((s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase())
  .pipe(z.union([z.literal('llena').transform(() => 0.5), z.string().regex(/^(0(\.\d+)?|1(\.0+)?)$/).transform(Number)]));

/**
 * Development-only `?luna=llena` (or a phase, `?luna=0.3`) to see the full-moon crossing on demand, like `?hora` / `?clima`.
 * Parsed with Zod; undefined without a valid value and outside development.
 */
export function parseMoonOverride(search: string, isDevelopment: boolean): { full: boolean } | undefined {
  if (!isDevelopment) return undefined;
  const value = new URLSearchParams(search).get('luna');
  const parsed = LunaSchema.safeParse(value ?? undefined);
  if (!parsed.success) return undefined;
  return { full: phaseFraction(parsed.data) >= FULL_MOON_FRACTION };
}
