import { existsSync, statSync } from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { HERO_ASSETS, HERO_PLACEHOLDERS } from '@/lib/hero-assets';
import { HERO_PHASES } from '@/types/hero';

const PUBLIC_HERO = path.join(process.cwd(), 'public', 'hero', 'marea');

describe('hero manifest', () => {
  it('is the 1921 x 819 MAREA background', () => {
    expect(HERO_ASSETS).toMatchObject({ width: 1921, height: 819 });
    expect([...HERO_ASSETS.widths]).toEqual([960, 1921]);
  });

  it('lists four houses inside the background, left to right without overlapping', () => {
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

  it('measures the horizon (where the sea starts) in the lower half of the background, above the end of the houses', () => {
    const bottom = Math.max(...HERO_ASSETS.houses.map((house) => house.y + house.height));
    expect(HERO_ASSETS.horizon).toBeGreaterThan(HERO_ASSETS.height * 0.55);
    expect(HERO_ASSETS.horizon).toBeLessThan(HERO_ASSETS.height * 0.75);
    expect(HERO_ASSETS.horizon).toBeLessThan(bottom);
  });

  it('keeps each house box on its own house: the cuts sit where the neighbour\'s annex ends (the red shed to x 999, the yellow porch roof to 1179, the green side shed from 1331)', () => {
    const [red, yellow, cyan, green] = HERO_ASSETS.houses;
    expect(red.x + red.width).toBeGreaterThanOrEqual(995);
    expect(yellow.x + yellow.width).toBeGreaterThanOrEqual(1176);
    expect(cyan.x + cyan.width).toBeLessThanOrEqual(green.x);
    expect(green.x).toBeLessThanOrEqual(1331);
  });

  it('has every file it promises: each time of day in each width and format, and the boats', () => {
    for (const phase of HERO_PHASES) {
      for (const width of HERO_ASSETS.widths) {
        for (const format of HERO_ASSETS.formats) {
          expect(existsSync(path.join(PUBLIC_HERO, `${phase}-${width}.${format}`)), `${phase}-${width}.${format}`).toBe(true);
        }
      }
    }
    for (const boat of ['lancha-0', 'lancha-1', 'caleuche']) expect(existsSync(path.join(PUBLIC_HERO, `${boat}.avif`)), boat).toBe(true);
  });

  it('has the lab sprites (S17): the Corcovado, the islets and the five night figures, each in AVIF and in the lab WebP as the fallback', () => {
    for (const name of ['corcovado', 'islotes', 'brujo', 'voladora', 'pincoya', 'trauco', 'invunche']) {
      for (const format of ['avif', 'webp']) expect(existsSync(path.join(PUBLIC_HERO, `${name}.${format}`)), `${name}.${format}`).toBe(true);
    }
  });

  it('has the full moon of the moon layer (B2): 256 px square, in AVIF and WebP, each under 30 KB', async () => {
    for (const format of ['avif', 'webp']) {
      const file = path.join(PUBLIC_HERO, `luna.${format}`);
      expect(existsSync(file), `luna.${format}`).toBe(true);
      const meta = await sharp(file).metadata();
      expect([meta.width, meta.height], `luna.${format}`).toEqual([256, 256]);
      expect(statSync(file).size, `luna.${format} bytes`).toBeLessThan(30 * 1024);
    }
  });

  it('inlines a tiny blurred-first-paint placeholder for every time of day (D22): a WebP data URL under 1 KB, at the aspect of the render', async () => {
    for (const phase of HERO_PHASES) {
      const url = HERO_PLACEHOLDERS[phase];
      expect(url, phase).toMatch(/^data:image\/webp;base64,[A-Za-z0-9+/]+={0,2}$/);
      expect(url.length, `${phase} data URL length`).toBeLessThan(1024);
      const meta = await sharp(Buffer.from(url.slice(url.indexOf(',') + 1), 'base64')).metadata();
      expect(meta.format, phase).toBe('webp');
      expect(meta.width, `${phase} width`).toBeLessThanOrEqual(32);
      expect((meta.width ?? 0) / (meta.height ?? 1), `${phase} aspect`).toBeCloseTo(HERO_ASSETS.width / HERO_ASSETS.height, 0);
    }
  });

  it('gives a sky colour for every time of day, never wider than the render', () => {
    for (const phase of HERO_PHASES) expect(HERO_ASSETS.skyTop[phase]).toMatch(/^#[0-9a-f]{6}$/);
    expect(Math.max(...HERO_ASSETS.widths)).toBeLessThanOrEqual(HERO_ASSETS.width);
  });
});
