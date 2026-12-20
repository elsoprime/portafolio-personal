import { existsSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { HERO_ASSETS } from '@/lib/hero-assets';
import { HERO_PHASES } from '@/types/hero';

const PUBLIC_HERO = path.join(process.cwd(), 'public', 'hero');

describe('hero manifest', () => {
  it('lists four houses inside the render, left to right without overlapping', () => {
    const { houses, width, height } = HERO_ASSETS;
    expect(houses).toHaveLength(4);
    let previousEnd = 0;
    for (const house of houses) {
      expect(house.width).toBeGreaterThan(40);
      expect(house.height).toBeGreaterThan(40);
      expect(house.x).toBeGreaterThanOrEqual(previousEnd);
      expect(house.x + house.width).toBeLessThanOrEqual(width);
      expect(house.y).toBeGreaterThanOrEqual(0);
      expect(house.y + house.height).toBeLessThanOrEqual(height);
      previousEnd = house.x + house.width;
    }
  });

  it('measures the horizon (where the sea starts) inside the render, under the cordillera peak and above the houses', () => {
    const top = Math.min(...HERO_ASSETS.houses.map((house) => house.y));
    expect(HERO_ASSETS.horizon).toBeGreaterThan(HERO_ASSETS.height * 0.3);
    expect(HERO_ASSETS.horizon).toBeLessThan(top);
  });

  it('has every file it promises: plate and front per time of day, windows at night, in each width and format', () => {
    const names = [...HERO_PHASES.flatMap((phase) => [`plate-${phase}`, `front-${phase}`]), 'windows-night'];
    for (const name of names) {
      for (const width of HERO_ASSETS.widths) {
        for (const format of HERO_ASSETS.formats) {
          expect(existsSync(path.join(PUBLIC_HERO, `${name}-${width}.${format}`)), `${name}-${width}.${format}`).toBe(true);
        }
      }
    }
  });

  it('gives a sky colour for every time of day, never wider than the render', () => {
    for (const phase of HERO_PHASES) expect(HERO_ASSETS.skyTop[phase]).toMatch(/^#[0-9a-f]{6}$/);
    expect(Math.max(...HERO_ASSETS.widths)).toBeLessThanOrEqual(HERO_ASSETS.width);
  });
});
