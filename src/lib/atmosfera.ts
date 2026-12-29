import { LIENZO } from './recorrido-chiloe';

/**
 * The atmosphere of the approved Chiloé v2 canvas (bandas-secciones T4a; design/bandas-secciones/entrega-chiloe-v2/referencia.html:
 * `phase`, `atmosphere`, `landscapeMix`, the band sky and `paintSettings`), as pure functions: one visual hour drives every scene,
 * the section backgrounds and the beam (S16 §9, owner's L9: «Una sola hora para todo, como el lienzo»). The numbers come from
 * `recorrido-chiloe.ts`; no component carries its own. Dawn reuses the dusk ramp inverted — there is no fourth painting.
 * Pure: the Server Components paint the first frame with `escena(hora)`, the client controller (`atmosfera-store.ts`) republishes
 * it as the visual hour travels, and the unit tests pin every breakpoint of the owner's matrix (encargo §15).
 */

export type Estado = 'dia' | 'atardecer' | 'noche';
export type Tono = 'light' | 'dark';

/** The canvas smoothstep (referencia.html `phase`'s `ease`), clamped to [0, 1]. */
export function E(x: number): number {
  const u = Math.min(1, Math.max(0, Number.isFinite(x) ? x : 0));
  return u * u * (3 - 2 * u);
}

const mod24 = (h: number): number => ((h % 24) + 24) % 24;

/** Atmospheric level of a decimal hour, 0 = day, 1 = atardecer, 2 = night (referencia.html `phase`): continuous, and continuous
 *  across midnight, so reversing the direction of the clock never flashes. */
export function fase(h: number): number {
  const t = LIENZO.tramos;
  const m = mod24(h);
  if (m < t.mediodia) {
    // Night → atardecer over 06–07, atardecer → day over 07–09 (the dusk ramp reused inverted).
    return E((t.amanecer - m) / (t.amanecer - t.fronteraManana)) + E((t.fronteraManana - m) / (t.fronteraManana - t.finNoche));
  }
  return E((m - t.tarde) / (t.ocaso - t.tarde)) + E((m - t.ocaso) / t.tardeNocheHoras);
}

/** Which two paintings of a trio the scenes draw and at what weight (referencia.html `landscapeMix`): draw `trio[base]` opaque,
 *  then `trio[base + 1]` at `alpha` (0 = it is not drawn). The trio order is day, atardecer, night (LEEME.md). */
export type MezclaTrio = { base: 0 | 1; alpha: number };

export function mezclaTrio(h: number): MezclaTrio {
  const m = fase(h);
  const base = m >= 1 ? 1 : 0;
  return { base, alpha: Math.min(1, Math.max(0, m - base)) };
}

type RGB = [number, number, number];
type TripleEstados = {
  readonly dia: readonly [number, number, number];
  readonly atardecer: readonly [number, number, number];
  readonly noche: readonly [number, number, number];
};

const rgb = (c: RGB): string => `rgb(${c[0]}, ${c[1]}, ${c[2]})`;
/** `p` of `a` over `b`, rounded to channels, like the lab mixes its colour triples. */
const mezcla = (a: readonly [number, number, number], b: readonly [number, number, number], p: number): RGB => [
  Math.round(a[0] + (b[0] - a[0]) * p),
  Math.round(a[1] + (b[1] - a[1]) * p),
  Math.round(a[2] + (b[2] - a[2]) * p),
];

export type ColoresSeccion = { base: string; fin: string; tinte: string };
export type TriplesSeccion = { base: RGB; fin: RGB; tinte: RGB };

/** A colour triple (day, atardecer, night) at a level of the atmosphere: a straight mix of the two states the level lies between. */
const entreEstados = (triple: TripleEstados, level: number): RGB => {
  const a = level < 1 ? triple.dia : triple.atardecer;
  const b = level < 1 ? triple.atardecer : triple.noche;
  return mezcla(a, b, level < 1 ? level : level - 1);
};

/** The section colours of the canvas (referencia.html `atmosphere`) as channels: --base/--end are the section gradient, --tint the
 *  wash the scene units blend with. Each is a straight mix of the day, atardecer and night triples through the level of the hour. */
export function triplesSeccion(h: number): TriplesSeccion {
  const level = fase(h);
  const c = LIENZO.colores.seccion;
  return { base: entreEstados(c.base, level), fin: entreEstados(c.fin, level), tinte: entreEstados(c.tinte, level) };
}

export function coloresSeccion(h: number): ColoresSeccion {
  const t = triplesSeccion(h);
  return { base: rgb(t.base), fin: rgb(t.fin), tinte: rgb(t.tinte) };
}

/** The colours a band fades into at its two edges (`--encima` above, `--debajo` below), from the single-hour section colours so the band meets
 *  what lies beside it at any hour: after a section it starts on that section's end colour and it ends on the base colour of the next one.
 *  The faro is the exception: the Contacto section laid over it has no background of its own, so what lies above its top edge is what
 *  precedes Contacto: banda2, which already ended on the base colour, or Trayectoria (when it has experiences), a section that ends on the
 *  end colour. `tras` says which one is there. */
export type Tras = 'banda' | 'seccion';
export function bordesBanda(id: string, colores: ColoresSeccion, tras: Tras = 'seccion'): { encima: string; debajo: string } {
  return { encima: id === 'faro' && tras === 'banda' ? colores.base : colores.fin, debajo: colores.base };
}

/** The state the stills show (S17: `data-estado`, the dominant one). */
export function estadoDeFase(level: number): Estado {
  return level < 0.5 ? 'dia' : level < 1.5 ? 'atardecer' : 'noche';
}

// ---------- The inks of the sections (WCAG AA over the painted gradient) ----------


export type Tinta = { texto: string; fuerte: string; suave: string; acento: string; primario: string };

/** The design tokens of the two palettes (globals.css); the tints of each hour start from these. */
const TINTAS = {
  light: { texto: '#0f172a', fuerte: '#020617', suave: '#475569', acento: '#0a7a61', primario: '#5b44d9' },
  dark: { texto: '#e2e8f0', fuerte: '#f8fafc', suave: '#7f8da0', acento: '#06d6a0', primario: '#a78bfa' },
} as const satisfies Record<Tono, Tinta>;

const canal = (v: number): number => {
  const c = v / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};
const luminancia = (c: RGB): number => 0.2126 * canal(c[0]) + 0.7152 * canal(c[1]) + 0.0722 * canal(c[2]);
const hex = (c: RGB): string => `#${c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
const parseHex = (value: string): RGB => [1, 3, 5].map((i) => parseInt(value.slice(i, i + 2), 16)) as RGB;

/** The AA margin the inks aim at (the WCAG AA requirement is 4.5; 4.6 keeps slack for the channel rounding). */
const MARGEN_AA = 4.6;
/** The wider margin against the faro's veil, which lets the painting show through. */
const MARGEN_VELO = 5;
/** Below this luminance of the painted gradient only near-black inks still reach AA (contrast of #000 on it is (L+0.05)/0.05). */
const UMBRAL_TINTA = 0.175;

/** The ink blended toward black (or white) until it just clears the AA margin on the given background luminance. */
function ajustarTinta(value: string, limite: number, aclarar: boolean): string {
  const ink = parseHex(value);
  const objetivo: RGB = aclarar ? [255, 255, 255] : [0, 0, 0];
  const pasa = (c: RGB): boolean => (aclarar ? luminancia(c) >= limite : luminancia(c) <= limite);
  if (pasa(ink)) return value;
  if (!pasa(objetivo)) return hex(objetivo); // not even the extreme reaches the limit: it is the best there is
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 40; i += 1) {
    const m = (lo + hi) / 2;
    if (pasa(mezcla(ink, objetivo, m))) hi = m;
    else lo = m;
  }
  return hex(mezcla(ink, objetivo, hi));
}

/** The tone of the sections (S17: `data-tone`): the light palette while the painted gradient is light enough for its dark inks,
 *  the dark one below it. It follows the paint itself, not the clock, so the warm dusk stays light and AA holds everywhere. */
export function tono(h: number): Tono {
  return luminancia(triplesSeccion(h).fin) >= UMBRAL_TINTA ? 'light' : 'dark';
}

/** The five inks of the sections at an hour (AA-checked against the painted gradient; the unit tests sweep the whole matrix):
 *  at 12:00 and 21:30 they are the design tokens, untouched; the transition hours darken (or brighten) only what needs it. */
export function tinta(h: number): Tinta {
  const tonoDeLaHora = tono(h);
  const triples = triplesSeccion(h);
  // The copy of Contacto lies over the faro painting, behind the lantern's veil (`--faro-sombra`), not over the section gradient: the
  // veil is a backdrop of the page too. The painting shows through it (≈ 11 %, up to ~6 levels lighter or darker than the veil's own
  // colour): where the ink is light (dark tone) that is what takes contrast away, so the veil is held to a wider margin than the gradient.
  const sombra = luminancia(entreEstados(LIENZO.colores.faro.sombra, fase(h))) + 0.05;
  const limite =
    tonoDeLaHora === 'light'
      ? Math.min(luminancia(triples.fin) + 0.05, sombra) / MARGEN_AA - 0.05
      : Math.max(MARGEN_AA * (luminancia(triples.base) + 0.05), MARGEN_VELO * sombra) - 0.05;
  const base = TINTAS[tonoDeLaHora];
  return {
    texto: ajustarTinta(base.texto, limite, tonoDeLaHora === 'dark'),
    fuerte: ajustarTinta(base.fuerte, limite, tonoDeLaHora === 'dark'),
    suave: ajustarTinta(base.suave, limite, tonoDeLaHora === 'dark'),
    acento: ajustarTinta(base.acento, limite, tonoDeLaHora === 'dark'),
    primario: ajustarTinta(base.primario, limite, tonoDeLaHora === 'dark'),
  };
}

// ---------- The live sky of the band scenes (referencia.html, the band painter; coordinates of the 1440 x 618 canvas) ----------

export type Astro = { x: number; y: number; alfa: number } | null;
export type Astros = { sol: Astro; luna: Astro };

/** The band index of the sky: 0 = banda1 (bosque, the tall arc), 1 = banda2 (iglesia, whose sun rests near the horizon of its bay). */
export type BandaCielo = 0 | 1;

/** The arc of each band's sun, the moon's flat path, and the windows they fade in and out (alpha 0 at 07:00 and 20:00). */
const CIELO = {
  sol: [
    { x0: 754, ancho: 146, y0: 340, caida: 224 },
    { x0: 420, ancho: 210, y0: 159, caida: 61 },
  ],
  luna: [
    { x0: 856, ancho: 90 },
    { x0: 420, ancho: 210 },
  ],
  lunaY: { y0: 127, caida: 26, onda: 2.3 },
  caminoSolHoras: 13,
  caminoLunaHoras: 4,
  caminoLunaAmanecer: 0.9,
} as const;

/** The sun and moon of a band at an hour, with their alphas (the lab's live sky; the iglesia scene unit draws them, T4b). */
export function astros(h: number, banda: BandaCielo): Astros {
  const m = mod24(h);
  const solArco = CIELO.sol[banda];
  const caminoSol = Math.min(1, Math.max(0, (m - LIENZO.haz.amanece) / CIELO.caminoSolHoras));
  const alfaSol = Math.min(1, Math.max(0, Math.min(LIENZO.haz.enciende - m, m - LIENZO.haz.amanece)));
  const sol: Astro =
    alfaSol <= 0
      ? null
      : {
          x: solArco.x0 + solArco.ancho * caminoSol,
          y: solArco.y0 - solArco.caida * Math.sin(Math.PI * caminoSol),
          alfa: alfaSol,
        };

  const lunaArco = CIELO.luna[banda];
  const caminoLuna = m < LIENZO.haz.amanece ? CIELO.caminoLunaAmanecer : (m - LIENZO.haz.enciende) / CIELO.caminoLunaHoras;
  const alfaLuna = Math.min(1, Math.max(0, Math.max(m - LIENZO.haz.enciende, LIENZO.haz.amanece - m)));
  const luna: Astro =
    alfaLuna <= 0
      ? null
      : {
          x: lunaArco.x0 + lunaArco.ancho * caminoLuna,
          y: CIELO.lunaY.y0 - CIELO.lunaY.caida * Math.sin(caminoLuna * CIELO.lunaY.onda),
          alfa: alfaLuna,
        };
  return { sol, luna };
}

/** The lighthouse beam (referencia.html `paintSettings`): off 07:00–20:00, the evening ramp (h−20)/1.25 (≈40 % at 20:30, full at
 *  21:15), the morning fade (7−h)×1.5 (full until 06:20, zero at 07:00). */
export function haz(h: number): number {
  const m = mod24(h);
  const { enciende, amanece, plena, factorManana } = LIENZO.haz;
  if (m >= amanece && m < enciende) return 0;
  return Math.min(1, Math.max(0, (m - enciende) / (plena - enciende), (amanece - m) * factorManana));
}

/** The duration of a travel of the visual hour (referencia.html `travel`): 400 ms plus 325 ms per hour of difference, capped at
 *  +3100 ms; the difference takes the clock's short way, so midnight is 1 h away from 23:00, not 23. */
export function duracionRecorrido(desde: number, hasta: number): number {
  const delta = (((hasta - desde + 36) % 24) + 24) % 24 - 12;
  return LIENZO.viaje.baseMs + Math.min(LIENZO.viaje.topeMs, Math.abs(delta) * LIENZO.viaje.porHoraMs);
}

export type Escena = {
  hora: number;
  fase: number;
  estado: Estado;
  tono: Tono;
  colores: ColoresSeccion;
  tinta: Tinta;
  mezcla: MezclaTrio;
  haz: number;
};

/** Everything the page paints from one visual hour: the bundle the server renders with and the controller publishes. */
export function escena(hora: number): Escena {
  const level = fase(hora);
  return {
    hora,
    fase: level,
    estado: estadoDeFase(level),
    tono: tono(hora),
    colores: coloresSeccion(hora),
    tinta: tinta(hora),
    mezcla: mezclaTrio(hora),
    haz: haz(hora),
  };
}
