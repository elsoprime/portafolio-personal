import { describe, expect, it } from 'vitest';
import { SILHOUETTES } from '@/lib/myth-paths';
import { BASE_Y, HOUSES, HOUSE_NAMES, ISLANDS, STOREY, VILLAGE, houseHeight, roofHeight } from './constants';

describe('scene constants', () => {
  it('has the four houses in section order with the node names of the Blender brief (§3.1)', () => {
    expect(HOUSE_NAMES).toEqual(['Palafito_Proyectos', 'Palafito_SobreMi', 'Palafito_Galeria', 'Palafito_Contacto']);
    expect(HOUSES.map((h) => h.section)).toEqual([0, 1, 2, 3]);
    expect(VILLAGE).toHaveLength(4);
  });

  it('lines the houses up left to right on one deck, two storeys high', () => {
    const xs = HOUSES.map((h) => h.x);
    expect([...xs].sort((a, b) => a - b)).toEqual(xs);
    for (const h of HOUSES) {
      expect(houseHeight(h)).toBeCloseTo(2 * STOREY, 10);
      expect(roofHeight(h)).toBeCloseTo(h.w * 0.42, 10);
    }
    expect(BASE_Y).toBe(0.6);
  });

  it('frames the bay with near islands left and right and two far ridges behind', () => {
    expect(ISLANDS).toHaveLength(6);
    expect(ISLANDS.filter((i) => i.far).length).toBe(2);
    expect(ISLANDS.filter((i) => !i.far).map((i) => Math.sign(i.cx))).toEqual([-1, -1, 1, 1]);
  });

  it('keeps the five mythology silhouettes and no Imbunche (S8)', () => {
    expect(Object.keys(SILHOUETTES).sort()).toEqual(['brujo', 'caleuche', 'pincoya', 'trauco', 'voladora']);
    expect(Object.keys(SILHOUETTES).join(' ')).not.toMatch(/imbunche/i);
  });
});
