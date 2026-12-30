import { describe, expect, it } from 'vitest';
import { heroV2Layout } from './hero-v2-layout';

const MASTER = { width: 4637, height: 2608 };
const SKY_LIMIT = 1099;

describe('heroV2Layout: one transform for the master', () => {
  it('fits the master exactly at 16:9 (no band, nothing cropped)', () => {
    const layout = heroV2Layout(1920, (1920 * MASTER.height) / MASTER.width);
    expect(layout.scale).toBeCloseTo(1920 / 4637, 12);
    expect(layout.top).toBeCloseTo(0, 9);
    expect(layout.skyBand).toBe(0);
    expect(layout.point(0, 0)).toEqual({ x: 0, y: layout.top });
    expect(layout.point(4637, 2608).x).toBeCloseTo(1920, 9);
    expect(layout.point(4637, 2608).y).toBeCloseTo(layout.height, 9);
  });

  it('anchors the picture to the bottom edge at full width', () => {
    for (const [w, h] of [[1920, 950], [1440, 900], [2560, 1080], [3440, 1440], [1024, 768], [1280, 1024]] as const) {
      const layout = heroV2Layout(w, h);
      expect(layout.scale).toBeCloseTo(w / MASTER.width, 12);
      expect(layout.point(MASTER.width, MASTER.height).y).toBeCloseTo(h, 9);
      expect(layout.point(MASTER.width, 0).x).toBeCloseTo(w, 9);
      expect(layout.top).toBeCloseTo(h - MASTER.height * layout.scale, 9);
    }
  });

  it('crops only sky on screens wider than 16:9', () => {
    const wide = heroV2Layout(1920, 950);
    expect(wide.top).toBeCloseTo(950 - (2608 * 1920) / 4637, 9);
    expect(wide.top).toBeLessThan(0);
    expect(wide.skyBand).toBe(0);
    expect(wide.point(0, SKY_LIMIT).y).toBeGreaterThan(0);
    for (const [w, h] of [[1440, 900], [2560, 1080], [3440, 1440]] as const) expect(heroV2Layout(w, h).point(0, SKY_LIMIT).y).toBeGreaterThanOrEqual(0);
  });

  it('adds a sky band above the picture on 4:3 and 5:4', () => {
    const four3 = heroV2Layout(1024, 768);
    expect(four3.skyBand).toBeCloseTo(768 - (2608 * 1024) / 4637, 9);
    expect(four3.skyBand).toBeGreaterThan(0);
    expect(four3.top).toBe(four3.skyBand);
    expect(heroV2Layout(1280, 1024).skyBand).toBeGreaterThan(0);
  });

  it('keeps y = 1099 in view up to 4637 / (2608 - 1099) = 3.07 : 1', () => {
    for (const w of [1024, 1440, 1920, 2560, 3440, 5120]) {
      const edge = heroV2Layout(w, w / (MASTER.width / (MASTER.height - SKY_LIMIT)));
      expect(edge.point(0, SKY_LIMIT).y).toBeCloseTo(0, 9);
      expect(heroV2Layout(w, w / 3.07).point(0, SKY_LIMIT).y).toBeGreaterThanOrEqual(0);
      expect(heroV2Layout(w, w / 3.2).point(0, SKY_LIMIT).y).toBeLessThan(0);
    }
  });
});
