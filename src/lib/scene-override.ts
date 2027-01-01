import { z } from 'zod';
import type { SceneTime } from '@/lib/ancud-time';
import { parseMoonPhase } from '@/lib/full-moon';
import type { ForcedAtmosphere } from '@/lib/hero-v2-weather';
import { WeatherStateSchema, type WeatherState } from '@/lib/weather';

const BIRD_KEYS = ['gaviota', 'yeco', 'posarse', 'imperial', 'zarapitos'] as const;

/**
 * Development-only way to force the scene's time of day and weather (`?hora=noche&clima=lluvia`),
 * used by the e2e screenshots, and the birds' random seed and speed (`?aves=<seed>&avesx=<speed>`, plus `&avesk=<species>` to offer only that one).
 * `?minuto=<-720..720>` shifts the V2 sky's sun and moon that many minutes from the instant `hora` (or the real clock) gives (`?hora=amanecer&minuto=30`: 30 minutes after sunrise).
 * `?hud=abierto` starts the arc clock open and never folds it (the e2e specs use it; `plegado` starts it folded, as in production), and the
 * `?hero=v2` picks the new desktop hero (Cielo Vivo V2, hero-v2.tsx; phones keep the current one), and the
 * clock reads the moon phase `?luna` forces on the moon layer (`parseMoonPhase`). Parsed with Zod; production builds ignore it.
 * `?alturaluna=<-90..90>` sets the moon's altitude for the V2 night layer (PR 05, D3; it moves only the value the night layer reads, not the drawn moon).
 * `?viento=<km/h>&racha=<km/h>&direccion=<0..360>&nubes=<0..100>&electrica=1` set a synthetic atmosphere (PR 04) to test the V2 hero without waiting for the real weather.
 */

const TIMES = {
  dia: { t: 0, morning: false, phase: 'dia' },
  amanecer: { t: 0.5, morning: true, phase: 'amanecer' },
  atardecer: { t: 0.5, morning: false, phase: 'atardecer' },
  noche: { t: 1, morning: false, phase: 'noche' },
} as const satisfies Record<string, SceneTime>;

/** A non-negative decimal within `max`; anything else is dropped on its own. */
const bounded = (max: number) => z.string().trim().regex(/^\d+(\.\d+)?$/).transform(Number).pipe(z.number().min(0).max(max)).optional().catch(undefined);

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
  alturaluna: z.string().trim().regex(/^-?\d+(\.\d+)?$/).transform(Number).pipe(z.number().min(-90).max(90)).optional().catch(undefined),
  viento: bounded(300),
  racha: bounded(300),
  direccion: bounded(360),
  nubes: bounded(100),
  electrica: normalized.pipe(z.enum(['1', 'si', 'true'])).optional().catch(undefined),
});

export type SceneOverride = {
  time?: SceneTime;
  weather?: WeatherState;
  aves?: { seed: number; speed: number; only?: (typeof BIRD_KEYS)[number] };
  hud?: 'abierto' | 'plegado';
  hero?: 'v2';
  moon?: number;
  /** `?alturaluna`: the moon's altitude in degrees for the V2 night layer (PR 05, D3). */
  moonAltitude?: number;
  /** `?minuto`: minutes to shift the V2 sky's instant from the one `hora` (or the real clock) gives. */
  minute?: number;
  /** `?viento ?racha ?direccion ?nubes ?electrica`: a synthetic atmosphere for the V2 hero (PR 04, D3). */
  atmosphere?: ForcedAtmosphere;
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
  const atmosphere: ForcedAtmosphere = {
    ...(parsed.data.viento === undefined ? {} : { windSpeed: parsed.data.viento }),
    ...(parsed.data.racha === undefined ? {} : { windGust: parsed.data.racha }),
    ...(parsed.data.direccion === undefined ? {} : { windDirection: parsed.data.direccion }),
    ...(parsed.data.nubes === undefined ? {} : { cloudCover: parsed.data.nubes }),
    ...(parsed.data.electrica ? { electrical: true } : {}),
  };
  if (Object.keys(atmosphere).length > 0) override.atmosphere = atmosphere;
  const moon = parseMoonPhase(search, true);
  if (moon !== undefined) override.moon = moon;
  if (parsed.data.alturaluna !== undefined) override.moonAltitude = parsed.data.alturaluna;
  return override;
}
