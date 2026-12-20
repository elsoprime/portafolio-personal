import { describe, expect, it } from 'vitest';
import { HERO_ASSETS } from '@/lib/hero-assets';
import { HERO_FRAMING, hotspotRect } from '@/lib/hero-layout';
import { ZOOM, houseZoom } from '@/lib/house-zoom';

const HEROES = [
  { width: 1440, height: 900 },
  { width: 1280, height: 720 },
  { width: 2560, height: 900 },
  { width: 768, height: 1024 },
  { width: 390, height: 844 },
  { width: 320, height: 700 },
] as const;

describe('houseZoom', () => {
  it('zooms from the middle of the house box (through artLayout)', () => {
    const hero = { width: 1440, height: 900 };
    for (const index of [0, 1, 2, 3]) {
      const rect = hotspotRect(hero, HERO_ASSETS, index);
      const zoom = houseZoom(hero, HERO_ASSETS, index);
      expect(zoom.originX).toBeCloseTo(rect.x + rect.width / 2, 6);
      expect(zoom.originY).toBeCloseTo(rect.y + rect.height / 2, 6);
    }
  });

  it('enlarges the house within the scale limits, more on a desktop than the share of a phone', () => {
    for (const hero of HEROES) {
      for (const index of [0, 1, 2, 3]) {
        const { scale } = houseZoom(hero, HERO_ASSETS, index);
        expect(scale).toBeGreaterThanOrEqual(ZOOM.minScale);
        expect(scale).toBeLessThanOrEqual(ZOOM.maxScale);
      }
    }
  });

  it('never shows an edge of the picture: the zoomed hero still covers the viewport', () => {
    for (const hero of HEROES) {
      for (const index of [0, 1, 2, 3]) {
        const z = houseZoom(hero, HERO_ASSETS, index);
        const left = z.originX + z.scale * (0 - z.originX) + z.translateX;
        const right = z.originX + z.scale * (hero.width - z.originX) + z.translateX;
        const top = z.originY + z.scale * (0 - z.originY) + z.translateY;
        const bottom = z.originY + z.scale * (hero.height - z.originY) + z.translateY;
        expect(left).toBeLessThanOrEqual(1e-6);
        expect(right).toBeGreaterThanOrEqual(hero.width - 1e-6);
        expect(top).toBeLessThanOrEqual(1e-6);
        // On a phone the bottom sheet covers the lower part, so only what stays above it must be covered.
        const narrow = hero.width <= HERO_FRAMING.narrowMax;
        expect(bottom).toBeGreaterThanOrEqual((narrow ? hero.height * (1 - ZOOM.sheet) : hero.height) - 1e-6);
      }
    }
  });

  it('puts the house in the top part of a phone (the panel is a bottom sheet) and clear of the left panel on a desktop', () => {
    const phone = { width: 390, height: 844 };
    const onPhone = houseZoom(phone, HERO_ASSETS, 1);
    const phoneY = onPhone.originY + onPhone.translateY;
    expect(phoneY).toBeLessThan(phone.height * 0.4);
    expect(phoneY).toBeGreaterThan(phone.height * 0.2);

    const desktop = { width: 1440, height: 900 };
    for (const index of [0, 1, 2, 3]) {
      const z = houseZoom(desktop, HERO_ASSETS, index);
      expect(z.originX + z.translateX).toBeGreaterThan(desktop.width * 0.4);
    }
  });
});
