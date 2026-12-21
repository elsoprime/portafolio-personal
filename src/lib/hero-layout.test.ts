import { describe, expect, it } from 'vitest';
import { HERO_ASSETS } from '@/lib/hero-assets';
import { HERO_FRAMING, artLayout, hotspotPercent, hotspotRect, houseCluster } from '@/lib/hero-layout';

const VIEWPORTS = [
  { name: 'desktop 1440x900', width: 1440, height: 900 },
  { name: 'laptop 1280x720', width: 1280, height: 720 },
  { name: 'ultrawide 2560x900', width: 2560, height: 900 },
  { name: 'tablet 768x1024', width: 768, height: 1024 },
  { name: 'phone 390x844', width: 390, height: 844 },
  { name: 'small phone 320x700', width: 320, height: 700 },
] as const;

describe('artLayout', () => {
  it('is plain cover with the houses at the focus point on a desktop', () => {
    const art = artLayout({ width: 1440, height: 900 }, HERO_ASSETS);
    expect(art.height).toBeCloseTo(900, 6);
    expect(art.width).toBeCloseTo((900 * HERO_ASSETS.width) / HERO_ASSETS.height, 6);
    expect(art.y).toBeCloseTo(0, 6);
    const middleOfHouses = art.x + houseCluster(HERO_ASSETS).center * art.width;
    expect(middleOfHouses / 1440).toBeCloseTo(HERO_FRAMING.focusX, 6);
  });

  it('crops the top more than the bottom when the picture is taller than the hero', () => {
    const art = artLayout({ width: 2560, height: 900 }, HERO_ASSETS);
    expect(art.width).toBeCloseTo(2560, 6);
    expect(art.y).toBeCloseTo((900 - art.height) * HERO_FRAMING.cropTop, 6);
    expect(art.y).toBeLessThan(0);
  });

  it('fits the four houses on a phone: picture smaller than cover (about 208 % of the width, the lab frame is 212 %), above the HUD, at the lab anchor', () => {
    const hero = { width: 390, height: 760 };
    const art = artLayout(hero, HERO_ASSETS);
    expect(art.width).toBeLessThan(hero.height * (HERO_ASSETS.width / HERO_ASSETS.height));
    expect(art.width / hero.width).toBeCloseTo(2.08, 1);
    expect(art.y + art.height).toBeCloseTo(hero.height - HERO_FRAMING.insetNarrow, 6);
    for (let i = 0; i < 4; i++) {
      const rect = hotspotRect(hero, HERO_ASSETS, i);
      expect(rect.x).toBeGreaterThanOrEqual(0);
      expect(rect.x + rect.width).toBeLessThanOrEqual(hero.width);
    }
    const first = hotspotRect(hero, HERO_ASSETS, 0);
    const last = hotspotRect(hero, HERO_ASSETS, 3);
    expect((first.x + last.x + last.width) / 2 / hero.width).toBeCloseTo(HERO_FRAMING.focusXNarrow, 2);
  });

  it.each(VIEWPORTS)('never leaves a gap at the sides, only the intended one at the bottom ($name) and keeps every house in frame', ({ width, height }) => {
    const hero = { width, height };
    const art = artLayout(hero, HERO_ASSETS);
    expect(art.x).toBeLessThanOrEqual(1e-9);
    expect(art.x + art.width).toBeGreaterThanOrEqual(width - 1e-9);
    // On narrow screens the picture stops short of the bottom on purpose (the HUD sits there, over the sea-fill).
    const bottomGap = width <= HERO_FRAMING.narrowMax ? HERO_FRAMING.insetNarrow : 0;
    expect(art.y + art.height).toBeGreaterThanOrEqual(height - bottomGap - 1e-9);
    for (let i = 0; i < 4; i++) {
      const rect = hotspotRect(hero, HERO_ASSETS, i);
      expect(rect.x, `house ${i} left`).toBeGreaterThanOrEqual(-1);
      expect(rect.x + rect.width, `house ${i} right`).toBeLessThanOrEqual(width + 1);
    }
  });
});

describe('hotspots', () => {
  it('gives percentages of the picture box', () => {
    const percent = hotspotPercent({ x: 800, y: 340, width: 160, height: 170 }, { width: 1600, height: 680 });
    expect(percent).toEqual({ left: 50, top: 50, width: 10, height: 25 });
  });

  it('keeps the four houses in order, one after another, whatever the viewport', () => {
    for (const { width, height } of VIEWPORTS) {
      const rects = [0, 1, 2, 3].map((i) => hotspotRect({ width, height }, HERO_ASSETS, i));
      for (let i = 1; i < rects.length; i++) expect(rects[i]!.x).toBeGreaterThanOrEqual(rects[i - 1]!.x + rects[i - 1]!.width - 1e-6);
    }
  });

  it('rejects a house that does not exist', () => {
    expect(() => hotspotRect({ width: 1440, height: 900 }, HERO_ASSETS, 4)).toThrow(RangeError);
  });
});
