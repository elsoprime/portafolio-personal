import type { PerfilNombre } from './recorrido-chiloe';

/**
 * The stills of the three scenes and how the canvases pick one (bandas-secciones T2c, S18–S19): the generator
 * (scripts/secciones-assets.mjs) writes every state of every trio at the widths below; each scene chooses the file by the CSS width
 * of what it paints × the device pixel ratio, within a memory cap, and scales every coordinate of its lab space by ONE factor, the
 * chosen source over the width of that space (`escalaDeFuente`) — no scene carries a factor of its own. Pure and tested.
 */

export type EscenaRecursos = 'bosque' | 'iglesia' | 'faro';
export type EstadoRecursos = 'dia' | 'atardecer' | 'noche';

/** The widths of the generated files (never enlarged: the narrowest master is 5376 px wide). */
export const ANCHOS_DE_FUENTE = [780, 1200, 1440, 1920, 2560, 2880, 3840] as const;

/**
 * The lab space of each scene, the coordinates of its masks, patches and reefs: the woodland cuts on 1914 × 822, the iglesia band on
 * 1440 × 618, the faro's sea on 620 × 349 (the coast frame it samples is the same 16:9 composition).
 */
export const ESPACIO = {
  bosque: { w: 1914, h: 822 },
  iglesia: { w: 1440, h: 618 },
  faro: { w: 620, h: 349 },
} as const satisfies Record<EscenaRecursos, { w: number; h: number }>;

/**
 * Full-frame RGBA buffers each scene holds at once at the chosen source size:
 *  - bosque: the sky (also the fixed base under the planes), the 5 masked buffers, the 5 visible planes, the 3 decoded paintings and
 *    the mask canvas that exists while a plane is cut = 15;
 *  - iglesia: the sky and the coast canvases, the 3 painting canvases (patched once) and the 3 decoded paintings = 8;
 *  - faro: the coast frame, the water canvas and the 3 decoded paintings = 5.
 */
const BUFERES: Record<EscenaRecursos, number> = { bosque: 15, iglesia: 8, faro: 5 };

const MiB = 1024 * 1024;
/**
 * Memory one scene may spend on those buffers. A phone gets 96 MiB: a scene is one of three on the page and iOS Safari refuses
 * canvases past roughly 256–384 MiB for the whole page; a desktop gets 288 MiB.
 */
export const PRESUPUESTO_BYTES: Record<PerfilNombre, number> = { desktop: 288 * MiB, mobile: 96 * MiB };

/** A source up to 5 % narrower than the need is accepted (stretched ≤ 1.05×, invisible), so a 1379 px need reads the 1440, not the 1920. */
const TOLERANCIA = 0.95;

/** Densities above this are not served finer (a phone at 3× reads the same file as at 2.5×). */
export const DPR_MAXIMO = 3;

const altoDelAncho = (escena: EscenaRecursos, ancho: number): number => Math.round(ancho / (ESPACIO[escena].w / ESPACIO[escena].h));

/** Bytes of the scene's buffers when its source is `ancho` wide. */
export function bytesDeBuferes(escena: EscenaRecursos, ancho: number): number {
  return BUFERES[escena] * ancho * altoDelAncho(escena, ancho) * 4;
}

/** The widest generated width whose buffers fit the budget of the profile. */
export function topeDeAncho(escena: EscenaRecursos, perfil: PerfilNombre): number {
  const cabe = ANCHOS_DE_FUENTE.filter((ancho) => bytesDeBuferes(escena, ancho) <= PRESUPUESTO_BYTES[perfil]);
  return cabe[cabe.length - 1] ?? ANCHOS_DE_FUENTE[0];
}

/** The widths the server still of a scene offers in its `srcset` for a profile: those that profile's scene could also load. */
export function anchosDelStill(escena: EscenaRecursos, perfil: PerfilNombre): number[] {
  const tope = topeDeAncho(escena, perfil);
  return ANCHOS_DE_FUENTE.filter((ancho) => ancho <= tope);
}

/**
 * The file a scene reads: the smallest width that covers `anchoNecesario` physical px (the CSS width of the plane it paints × the
 * density, `DPR_MAXIMO` at most), 5 % short allowed, and never past the cap of the scene on that profile.
 */
export function elegirAncho({ escena, perfil, anchoNecesario }: { escena: EscenaRecursos; perfil: PerfilNombre; anchoNecesario: number }): number {
  const disponibles = anchosDelStill(escena, perfil);
  return disponibles.find((ancho) => ancho >= anchoNecesario * TOLERANCIA) ?? disponibles[disponibles.length - 1] ?? ANCHOS_DE_FUENTE[0];
}

/** Physical px a plane of `anchoCss` needs at a density. */
export const anchoFisico = (anchoCss: number, dpr: number): number => anchoCss * Math.min(DPR_MAXIMO, Math.max(1, dpr));

/**
 * Width in css px a painting of `aspecto` (width / height) takes when it covers a box, the frame every layer of a scene shares: the
 * stills (`object-fit: cover`), the canvases (the same property, same `object-position`) and the file the scene needs.
 */
export const anchoCubierto = (caja: { w: number; h: number }, aspecto: number): number => Math.max(caja.w, caja.h * aspecto);

/** Pixels of the chosen source per unit of the scene's lab space: the one factor every mask, patch, shore and reef is scaled by. */
export const escalaDeFuente = (escena: EscenaRecursos, ancho: number): number => ancho / ESPACIO[escena].w;

/** The public URL of a still. */
export const rutaDeFuente = (escena: EscenaRecursos, estado: EstadoRecursos, ancho: number, formato: 'avif' | 'webp'): string =>
  `/secciones/${escena}-${estado}-${ancho}.${formato}`;

/**
 * The `sizes` of a scene's server still, so the browser asks for the very file its canvas will pick (same need, same 5 % tolerance):
 * on a phone the painting is wider than the viewport — the woodland plane 1.77×, the iglesia's band is 320 px tall so its painting covers it 745 px wide,
 * the faro stage is at least 640 px — and on a desktop it is the viewport (the woodland's 4.6 % bleed is inside the tolerance).
 */
export const sizesDelStill = (escena: EscenaRecursos): string => {
  const movil = { bosque: `${Math.round(1.77 * TOLERANCIA * 100)}vw`, iglesia: `max(${Math.round(745 * TOLERANCIA)}px, ${100 * TOLERANCIA}vw)`, faro: `max(${640 * TOLERANCIA}px, ${100 * TOLERANCIA}vw)` }[escena];
  return `(max-width: 900px) ${movil}, 100vw`;
};
