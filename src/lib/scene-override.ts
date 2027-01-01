import { z } from 'zod';
import type { SceneTime } from '@/lib/ancud-time';
import { parseMoonPhase } from '@/lib/full-moon';
import { WeatherStateSchema, type WeatherState } from '@/lib/weather';

const BIRD_KEYS = ['gaviota', 'yeco', 'posarse', 'imperial', 'zarapitos'] as const;

/**
 * Development-only way to force the scene's time of day and weather (`?hora=noche&clima=lluvia`),
 * used by the e2e screenshots, and the birds' random seed and speed (`?aves=<seed>&avesx=<speed>`, plus `&avesk=<species>` to offer only that one).
 * `?minuto=<-720..720>` shifts the V2 sky's sun and moon that many minutes from the instant `hora` (or the real clock) gives (`?hora=amanecer&minuto=30`: 30 minutes after sunrise).
 * `?hud=abierto` starts the arc clock open and never folds it (the e2e specs use it; `plegado` starts it folded, as in production), and the
 * `?hero=v2` picks the new desktop hero (Cielo Vivo V2, hero-v2.tsx; phones keep the current one), and the
 * clock reads the moon phase `?luna` forces on the moon layer (`parseMoonPhase`). Parsed with Zod; production builds ignore it.
 */

const TIMES = {
  dia: { t: 0, morning: false, phase: 'dia' },
  amanecer: { t: 0.5, morning: true, phase: 'amanecer' },
  atardecer: { t: 0.5, morning: false, phase: 'atardecer' },
  noche: { t: 1, morning: false, phase: 'noche' },
} as const satisfies Record<string, SceneTime>;

const normalized = z.string().transform((s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase());

const OverrideSchema = z.object({
  hora: normalized.pipe(z.enum(['dia', 'amanecer', 'atardecer', 'noche'])).optional().catch(undefined),
  minuto: z.string().trim().regex(/^[+-]?\d+$/).transform(Number).pipe(z.number().int().min(-720).max(720)).optional().catch(undefined),
  clima: normalized.pipe(WeatherStateSchema).optional().catch(undefined),
  aves: z.coerce.number().int().min(0).optional().catch(undefined),
  avesx: z.coerce.number().min(1).max(30).optional().catch(1),
  avesk: z.enum(BIRD_KEYS).optional().catch(undefined),
  hud: normalized.pipe(z.enum(['abierto', 'plegado'])).optional().catch(undefined),
  hero: normalized.pipe(z.literal('v2')).optional().catch(undefined),
});

export type SceneOverride = {
  time?: SceneTime;
  weather?: WeatherState;
  aves?: { seed: number; speed: number; only?: (typeof BIRD_KEYS)[number] };
  hud?: 'abierto' | 'plegado';
  hero?: 'v2';
  moon?: number;
  /** `?minuto`: minutes to shift the V2 sky's instant from the one `hora` (or the real clock) gives. */
  minute?: number;
};

export function parseSceneOverride(search: string, isDevelopment: boolean): SceneOverride {
  if (!isDevelopment) return {};
  const parsed = OverrideSchema.safeParse(Object.fromEntries(new URLSearchParams(search)));
  if (!parsed.success) return {};
  const override: SceneOverride = {};
  if (parsed.data.hora) override.time = { ...TIMES[parsed.data.hora] };
  if (parsed.data.minuto !== undefined) override.minute = parsed.data.minuto;
  if (parsed.data.clima) override.weather = parsed.data.clima;
  if (parsed.data.aves !== undefined) override.aves = { seed: parsed.data.aves, speed: parsed.data.avesx ?? 1, ...(parsed.data.avesk ? { only: parsed.data.avesk } : {}) };
  if (parsed.data.hud) override.hud = parsed.data.hud;
  if (parsed.data.hero) override.hero = parsed.data.hero;
  const moon = parseMoonPhase(search, true);
  if (moon !== undefined) override.moon = moon;
  return override;
}
