import type { HouseIndex } from '@/types/hero';
import type { Rgb } from './math';

export type { HouseIndex };

/** Layout, palette and path data of the "Chiloé en vivo" scene, ported from the accepted artboard. */

export const FOV_DEG = 36;
export const TAN = Math.tan(((FOV_DEG * Math.PI) / 180) / 2);
export const STOREY = 0.72;
export const BASE_Y = 0.6;

export const HOUSE_NAMES = ['Palafito_Proyectos', 'Palafito_SobreMi', 'Palafito_Galeria', 'Palafito_Contacto'] as const;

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
