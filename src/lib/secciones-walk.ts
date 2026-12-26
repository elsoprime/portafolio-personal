import { sceneTime } from './ancud-time';
import { easeBlend } from './hero-phase';

/**
 * The walk of the home page through the hours (odd/tasks/fix-puerta-retrato.md L18, L25; lámina 05/06 v3): the top of the page is the scene
 * hour (the Hero's and the arc clock's, also in Modo explorador) and the footer 12 h later. Each rendered segment (the sections and the
 * footer) paints the colours of its stretch of hours with the light or the dark tone of its middle hour, so the tone changes only between
 * segments. Two bands sit in fixed gaps (after Stack and after Proyectos), each at the hour of its gap: the day or the night version of its
 * painting crossfaded like the Hero's pictures, and the sun on its arc by day (the moon or the stars by night come from band-sky.ts); a band
 * with an anchor (banda2, L30) keeps its sun and its moon fixed on that point of its painting instead.
 * Pure: the Server Component paints the first frame with it and the client updater repaints on a new minute or a move of the explorer.
 */

export type SunHours = { sunrise: number; sunset: number };
export type WalkTone = 'light' | 'dark';
/** `h0`/`h1`: scene hours at the top and the bottom of the segment (may pass 24). `from`/`to`: its colours there, `#rrggbb`. */
export type WalkSegment = { id: string; tone: WalkTone; from: string; to: string; h0: number; h1: number };
export type BandId = 'banda1' | 'banda2';
/** A point of the sky of a band, in fractions of the band (x from the left, y from the top). */
export type SkyPoint = { x: number; y: number };
/**
 * `hour`: the scene hour at the band's gap. `night`: weight of the night version (0 day … 1 night), `version` which ones are drawn.
 * `above`/`below`: the colours of the segments it fades into. `sun`: where the sun is, by day (null at night). `anchor`: the fixed point of
 * the painting (fractions of the painting, not of the band) where the sun by day and the moon by night rest, or null for the arc.
 */
export type WalkBand = {
  id: BandId;
  after: string;
  hour: number;
  night: number;
  version: 'dia' | 'noche' | 'mezcla';
  above: string;
  below: string;
  sun: SkyPoint | null;
  anchor: SkyPoint | null;
};
export type WalkLayout = { segments: WalkSegment[]; bands: WalkBand[] };

/**
 * The two bands (L25): the owner's palafitos after Stack, a Chiloé wooden church after Proyectos. Fixed places: the hour never adds or removes
 * one. The church's sun and moon rest on the horizon of its bay (L30): the open water between the left islands and the far hills, measured on
 * design/secciones-chiloe/banda2-dia.jpg and banda2-noche.jpg (2880 x 1235, same horizon): x 547 px, y 383 px, the top of the far hills just
 * above the water line (395 px).
 */
export const WALK_BANDS: ReadonlyArray<{ id: BandId; after: string; anchor?: SkyPoint }> = [
  { id: 'banda1', after: 'stack' },
  { id: 'banda2', after: 'proyectos', anchor: { x: 0.19, y: 0.31 } },
];

/** Hours from the top of the page to the bottom of the footer. */
const SPAN = 12;
/** Share of the 12 h of each segment (the artboard's 0 · .22 · .46 · .66 · .86 · .95 · 1), normalised over the rendered ones. */
const WEIGHT: Record<string, number> = { 'sobre-mi': 22, stack: 24, proyectos: 20, trayectoria: 20, contacto: 9, pie: 5 };
const DEFAULT_WEIGHT = 10;
/** The arc of the sun and the moon over a band: from its left to its right, on the horizon of the paintings and up to the apex. */
const ARC = { x0: 0.14, x1: 0.86, horizon: 0.56, apex: 0.2 } as const;

const mod24 = (h: number): number => ((h % 24) + 24) % 24;
const rgb = (hex: string): number[] => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const toHex = (channels: number[]): string => `#${channels.map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')).join('')}`;
/** `p` of `a` over `b`, like color-mix(in srgb, a p, b). */
function mix(a: string, b: string, p: number): string {
  const B = rgb(b);
  return toHex(rgb(a).map((v, i) => v * p + (B[i] ?? 0) * (1 - p)));
}

/** Stops of the walk, each a mix of design/system.md tokens (the v2 page stops plus the morning ones of v3). */
const C = {
  dawnL: mix('#c0392b', '#f3f6fb', 0.05), // roof red 5 % over the light --bg: pale pink morning
  d1: mix('#55a2f0', '#f3f6fb', 0.06), // skyTop.day over the light --bg
  d0: '#f3f6fb', // light --bg
  t0: mix('#fff1c2', '#f3f6fb', 0.5), // foam of the afternoon
  t1: mix('#ffdfa2', '#f3f6fb', 0.3), // --light / madera.gold
  n0: mix('#773d2b', '#070b18', 0.3), // seaBottom.tarde into blend-dip
  n1: '#070b18', // blend-dip
  n2: '#060d1f', // skyTop.night
  n3: '#0a0a0f', // dark --bg
  pre: mix('#6d749b', '#070b18', 0.16), // skyTop.tarde into blend-dip: the blue before dawn
} as const;

function interp(keys: Array<[number, string]>, x: number): string {
  const first = keys[0];
  if (!first || x <= first[0]) return first?.[1] ?? C.n3;
  for (let i = 1; i < keys.length; i++) {
    const a = keys[i - 1];
    const b = keys[i];
    if (a && b && x <= b[0]) return mix(b[1], a[1], (x - a[0]) / (b[0] - a[0]));
  }
  return keys[keys.length - 1]?.[1] ?? C.n3;
}

/** The light sky by hours since sunrise; an hour of the night clamps to the nearer end of the day. */
function lightColor(hour: number, { sunrise: R, sunset: S }: SunHours): string {
  let h = mod24(hour);
  if (h < R || h > S) h = mod24(h - S) < mod24(R - h) ? S : R;
  return interp([[R, C.dawnL], [R + 2, C.d1], [(R + S) / 2, C.d0], [S - 3, C.t0], [S - 0.75, C.t1]], h);
}

/** The dark sky by hours since sunset; an hour of the day clamps to the nearer end of the night. */
function darkColor(hour: number, { sunrise: R, sunset: S }: SunHours): string {
  const night = mod24(R - S);
  let x = mod24(hour - S);
  if (x > night) x = x - night < 24 - x ? night : 0;
  const midnight = mod24(24 - S);
  const keys: Array<[number, string]> = [[0.75, C.n0], [2, C.n1], [midnight, C.n2], [midnight + 3, C.n3], [night - 1.5, C.n2], [night - 0.5, C.pre]];
  keys.sort((a, b) => a[0] - b[0]);
  return interp(keys, x);
}

/** A point of the arc at `progress` (0 rising on the left, 0.5 the apex, 1 setting on the right). */
export function skyArc(progress: number): SkyPoint {
  const p = Math.min(1, Math.max(0, progress));
  return { x: ARC.x0 + (ARC.x1 - ARC.x0) * p, y: ARC.horizon - (ARC.horizon - ARC.apex) * Math.sin(Math.PI * p) };
}

/** Scene time (0 day … 1 night) at a decimal hour, any day. */
const nightOf = (hour: number, sun: SunHours): number => sceneTime(mod24(hour), sun.sunrise, sun.sunset).t;

/** The page at scene hour `hour` (decimal, Ancud) for the rendered segments `ids`, top to bottom (the footer last). */
export function walkLayout(hour: number, sun: SunHours, ids: readonly string[]): WalkLayout {
  const weights = ids.map((id) => WEIGHT[id] ?? DEFAULT_WEIGHT);
  const total = weights.reduce((sum, w) => sum + w, 0) || 1;
  let acc = 0;
  const segments = ids.map((id, i): WalkSegment => {
    const h0 = hour + (SPAN * acc) / total;
    acc += weights[i] ?? DEFAULT_WEIGHT;
    const h1 = hour + (SPAN * acc) / total;
    const light = nightOf((h0 + h1) / 2, sun) < 0.5;
    const color = light ? lightColor : darkColor;
    return { id, tone: light ? 'light' : 'dark', from: color(h0, sun), to: color(h1, sun), h0, h1 };
  });

  const bands = WALK_BANDS.flatMap(({ id, after, anchor }): WalkBand[] => {
    const index = segments.findIndex((segment) => segment.id === after);
    const above = segments[index];
    if (!above) return [];
    const night = easeBlend(nightOf(above.h1, sun));
    const day = (mod24(above.h1) - sun.sunrise) / (sun.sunset - sun.sunrise);
    return [
      {
        id,
        after,
        hour: above.h1,
        night,
        version: night <= 0 ? 'dia' : night >= 1 ? 'noche' : 'mezcla',
        above: above.to,
        below: segments[index + 1]?.from ?? above.to,
        sun: night < 0.5 ? (anchor ?? skyArc(day)) : null,
        anchor: anchor ?? null,
      },
    ];
  });
  return { segments, bands };
}
