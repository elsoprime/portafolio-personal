import type { Rgb } from './math';

/** Layout, palette and path data of the "Chiloé en vivo" scene, ported from the accepted artboard. */

export const FOV_DEG = 36;
export const TAN = Math.tan(((FOV_DEG * Math.PI) / 180) / 2);
export const STOREY = 0.72;
export const BASE_Y = 0.6;

export const HOUSE_NAMES = ['Palafito_Proyectos', 'Palafito_SobreMi', 'Palafito_Galeria', 'Palafito_Contacto'] as const;
export type HouseIndex = 0 | 1 | 2 | 3;

export type VillageHouse = {
  x: number;
  z: number;
  w: number;
  d: number;
  floors: number;
  color: Rgb;
  roof: Rgb;
  balcony?: true;
  section: HouseIndex;
};

/** The four interactive houses, side by side on one deck (colours from the "Atardecer Palafitos" photo). */
export const VILLAGE = [
  { x: -2.58, z: 0.0, w: 1.6, d: 1.7, floors: 2, color: [0.66, 0.17, 0.15], roof: [0.4, 0.31, 0.26], section: 0 },
  { x: -0.86, z: 0.06, w: 1.55, d: 1.7, floors: 2, color: [0.84, 0.6, 0.19], roof: [0.44, 0.33, 0.26], balcony: true, section: 1 },
  { x: 0.86, z: 0.0, w: 1.55, d: 1.7, floors: 2, color: [0.15, 0.46, 0.53], roof: [0.4, 0.3, 0.25], balcony: true, section: 2 },
  { x: 2.58, z: 0.05, w: 1.6, d: 1.7, floors: 2, color: [0.32, 0.5, 0.3], roof: [0.37, 0.33, 0.3], section: 3 },
] as const satisfies readonly VillageHouse[];

export const HOUSES: readonly VillageHouse[] = [...VILLAGE].sort((a, b) => a.section - b.section);

export const houseHeight = (h: Pick<VillageHouse, 'floors'>): number => h.floors * STOREY;
export const roofHeight = (h: Pick<VillageHouse, 'w'>): number => h.w * 0.42;

export type Island = { cx: number; cz: number; rx: number; rz: number; h: number; far?: true };

/** Forested islands framing the open bay: near pairs left and right, a far ridge behind. */
const ISLAND_DATA = [
  { cx: -40, cz: -42, rx: 30, rz: 8, h: 3.0 },
  { cx: -58, cz: -62, rx: 34, rz: 10, h: 4.2 },
  { cx: 40, cz: -44, rx: 30, rz: 8, h: 2.8 },
  { cx: 60, cz: -64, rx: 36, rz: 10, h: 4.4 },
  { cx: -20, cz: -120, rx: 70, rz: 12, h: 7, far: true },
  { cx: 60, cz: -125, rx: 60, rz: 12, h: 8, far: true },
] as const satisfies readonly Island[];

export const ISLANDS: readonly Island[] = ISLAND_DATA;

export const SILHOUETTE_NAMES = ['brujo', 'voladora', 'caleuche', 'pincoya', 'trauco'] as const;
export type SilhouetteName = (typeof SILHOUETTE_NAMES)[number];

/** Silhouettes drawn for the site (no third-party art, no Imbunche). Absolute M/L/C/Z path data. */
export const SILHOUETTES = {
  // Brujo chilote in flight, viewbox 100 x 40: head forward, arm stretched, poncho and macuñ flaring back in tatters.
  brujo:
    'M96 15 C99 17 99 21 96 23 C94 24 91 23 90 21 L84 22 L98 27 L97 29 L82 26 C76 30 66 34 52 36 L40 37 L30 33 L18 35 L4 32 L16 29 L6 24 L22 24 C34 21 48 17 62 16 C70 15 78 17 84 18 L90 18 C90 16 93 14 96 15 Z',
  // Voladora: the brujo's messenger turned sea bird, long wings and trailing tail.
  voladora:
    'M50 22 C46 16 38 10 26 6 C16 3 8 4 0 6 C10 8 18 11 24 15 C28 18 34 21 40 23 C34 24 28 26 24 29 C32 28 40 27 46 27 C48 30 50 33 51 36 C52 33 54 30 56 27 C62 27 70 28 78 29 C74 26 68 24 62 23 C68 21 74 18 78 15 C84 11 92 8 100 6 C92 4 84 3 74 6 C62 10 54 16 50 22 Z',
  // Caleuche, viewbox 100 x 46: ghost ship with a raised stern, three masts, tattered sails and a long bowsprit.
  caleuche:
    'M4 33 L4 26 L14 26 L14 33 L92 33 L100 27 L97 35 C91 42 80 46 66 46 L28 46 C16 46 8 41 4 33 Z M29 33 L29 5 L31.5 5 L31.5 33 Z M49 33 L49 1 L51.5 1 L51.5 33 Z M69 33 L69 8 L71.5 8 L71.5 33 Z M32 7 L46 8 L47 14 L45 16 L47 22 L44 25 L46 31 L32 30 Z M52 3 L66 5 L67 11 L65 13 L67 20 L64 22 L66 31 L52 30 Z M72 10 L84 12 L85 18 L83 20 L85 28 L82 30 L72 29 Z M33 1 L40 3 L33 5 Z',
  // Pincoya, viewbox 60 x 60: sea maiden seated on a rock, long hair falling down her back to the water.
  pincoya:
    'M0 60 L4 52 C10 46 20 44 30 45 C40 45 48 48 52 54 L58 60 Z M25 12 C25 7 33 7 33 12 C33 16 31 19 29 19 C27 19 25 16 25 12 Z M25 10 C19 12 16 22 17 32 C17 38 15 43 11 48 C16 47 21 46 24 43 C22 36 24 27 27 19 Z M27 19 L33 19 C34 25 36 31 36 38 C41 40 45 42 48 46 L44 48 L36 46 L26 47 C23 46 22 43 23 40 C24 32 25 25 27 19 Z M23 46 C32 48 41 46 47 49 C48 51 46 52 43 52 L26 52 Z',
  // Trauco, viewbox 30 x 50: small forest dweller with a conical quilineja hat and a short staff.
  trauco:
    'M14 0 L20 14 L24 16 L6 16 L10 14 Z M10 17 L20 17 L21 21 L9 21 Z M9 21 L21 21 L24 38 L22 50 L17 50 L15 41 L13 50 L8 50 L6 38 Z M25 12 L27 12 L27 50 L25 50 Z M22 11 L30 9 L30 15 L25 16 Z',
} as const satisfies Record<SilhouetteName, string>;
