import { z } from 'zod';

/**
 * The design configuration of Chiloé v2 (bandas-secciones T4a, S16 §12): both profiles of the owner's
 * `design/bandas-secciones/entrega-chiloe-v2/recorrido-chiloe.json`, copied verbatim (2026-12-28 export, no custom profiles saved,
 * per LEEME.md) and the base constants of the approved canvas (`referencia.html`) that the scene units and `atmosfera.ts` share.
 * No component carries its own numbers. `preview.hour` (19) is the lab's preview view only — never a site hour (LEEME.md).
 */

const CapaBosqueSchema = z.object({
  id: z.string(),
  depthPercent: z.number(),
  speedMultiplier: z.number(),
});

const BosqueSchema = z.object({
  depth: z.number(),
  mist: z.number(),
  angle: z.number(),
  layer: z.number(),
  auto: z.boolean(),
  paused: z.boolean(),
  layers: z.array(CapaBosqueSchema),
});

const BrumaSchema = z.object({ densityPercent: z.number(), fallSpeedMultiplier: z.number() });
const HojasSchema = z.object({ countPerBand: z.number(), pointerForceMultiplier: z.number() });

const RetratoSchema = z.object({
  effect: z.string(),
  tiltDegrees: z.number(),
  transitionMs: z.number(),
  changeHalo: z.boolean(),
  changeSectionBackground: z.boolean(),
});

const OceanoSchema = z.object({ intensityPercent: z.number(), speedMultiplier: z.number(), foamPercent: z.number() });
const FaroSchema = z.object({ nightOnly: z.boolean(), beamMultiplier: z.number() });

const VistaPreviaSchema = z.object({
  hour: z.number(),
  night: z.boolean(),
  alternatePortrait: z.boolean(),
  paused: z.boolean(),
  creditsOpen: z.boolean(),
});

export const PerfilSchema = z.object({
  woodland: BosqueSchema,
  previewWidthPx: z.number(),
  mist: BrumaSchema,
  leaves: HojasSchema,
  portrait: RetratoSchema,
  ocean: OceanoSchema,
  lighthouse: FaroSchema,
  preview: VistaPreviaSchema,
});

export const RecorridoChiloeSchema = z.object({
  schemaVersion: z.number(),
  design: z.string(),
  profiles: z.object({ desktop: PerfilSchema, mobile: PerfilSchema }),
});

export type Perfil = z.infer<typeof PerfilSchema>;
export type PerfilNombre = 'desktop' | 'mobile';

const capa = (id: string): { id: string; depthPercent: number; speedMultiplier: number } => ({ id, depthPercent: 100, speedMultiplier: 1 });

/** The five woodland layers, back to front as the lab builds them (glass is drawn last, over everything). */
const capasBosque = [capa('glass'), capa('vegetation'), capa('pudu'), capa('forest'), capa('bay')];

const retrato = {
  effect: 'Umbral de marea',
  tiltDegrees: 10,
  transitionMs: 1430,
  changeHalo: true,
  changeSectionBackground: true,
} as const;

export const RECORRIDO_CHILOE = {
  schemaVersion: 1,
  design: 'Recorrido Chiloé',
  profiles: {
    desktop: {
      woodland: { depth: 100, mist: 100, angle: 0, layer: 0, auto: true, paused: false, layers: capasBosque },
      previewWidthPx: 1440,
      mist: { densityPercent: 100, fallSpeedMultiplier: 1 },
      leaves: { countPerBand: 36, pointerForceMultiplier: 1 },
      portrait: retrato,
      ocean: { intensityPercent: 100, speedMultiplier: 1, foamPercent: 100 },
      lighthouse: { nightOnly: true, beamMultiplier: 1 },
      // The lab's preview view (hour 19): the site never reads it for its clock (LEEME.md).
      preview: { hour: 19, night: false, alternatePortrait: false, paused: false, creditsOpen: false },
    },
    mobile: {
      woodland: { depth: 100, mist: 100, angle: 0, layer: 0, auto: true, paused: false, layers: capasBosque },
      previewWidthPx: 390,
      mist: { densityPercent: 100, fallSpeedMultiplier: 1 },
      leaves: { countPerBand: 16, pointerForceMultiplier: 1 },
      portrait: retrato,
      ocean: { intensityPercent: 100, speedMultiplier: 1, foamPercent: 100 },
      lighthouse: { nightOnly: true, beamMultiplier: 1 },
      preview: { hour: 19, night: false, alternatePortrait: false, paused: false, creditsOpen: false },
    },
  },
} as const satisfies z.infer<typeof RecorridoChiloeSchema>;

/** The profile of a viewport width (the 900 px breakpoint of the stylesheet). */
export function perfilPorAncho(px: number): PerfilNombre {
  return px > 900 ? 'desktop' : 'mobile';
}

/**
 * Base constants of the approved canvas (referencia.html). Atmosphere curves and the band sky live in `atmosfera.ts`, built from
 * these numbers; the scene units (Chiloé adentro, Marea de luz, Faro de Ancud) read the rest from here.
 */
export const LIENZO = {
  /** The canvas spaces the lab works on: the woodland masks use 1914 × 822 coordinates, the iglesia band 1440 × 618, and the
   *  faro paints its coast at 1050 × 591 inside the 1440 × 810 section composition. */
  lienzo: {
    bosque: { w: 1914, h: 822 },
    iglesia: { w: 1440, h: 618 },
    faro: { costa: { w: 1050, h: 591 }, seccion: { w: 1440, h: 810 } },
  },
  /** Section colours of the canvas (`atmosphere` in referencia.html), as [r, g, b] per state. */
  colores: {
    seccion: {
      base: { dia: [243, 246, 251], atardecer: [255, 236, 218], noche: [7, 11, 24] },
      fin: { dia: [237, 244, 244], atardecer: [240, 216, 208], noche: [6, 13, 31] },
      tinte: { dia: [207, 235, 230], atardecer: [246, 192, 151], noche: [16, 45, 61] },
    },
    /** The island composition of the faro (the `island` view): its shade and its sea. */
    faro: {
      sombra: { dia: [255, 244, 229], atardecer: [255, 231, 209], noche: [7, 21, 35] },
      mar: { dia: [241, 245, 242], atardecer: [250, 227, 211], noche: [7, 21, 35] },
    },
  },
  /** The atmosphere ramps (encargo §9): night → atardecer 06–07, atardecer → day 07–09 (the dusk images reused inverted),
   *  day 09–16, day → atardecer 16–19, atardecer → night 19–21:30, night from 21:30. */
  tramos: { mediodia: 12, finNoche: 6, fronteraManana: 7, amanecer: 9, tarde: 16, ocaso: 19, tardeNocheHoras: 2.5, finCrepusculo: 21.5 },
  /** The travel of the hour: from the current visual hour, 400 ms plus 325 ms per hour of difference, 3100 ms cap, smoothstep. */
  viaje: { baseMs: 400, porHoraMs: 325, topeMs: 3100 },
  /** The lighthouse beam (`paintSettings`): off 07:00–20:00, full at 21:15 ((h−20)/1.25 → 40 % at 20:30), the morning fade
   *  (7−h)×1.5 (full until 06:20, zero at 07:00). */
  haz: { enciende: 20, plena: 21.25, amanece: 7, factorManana: 1.5 },
} as const;
