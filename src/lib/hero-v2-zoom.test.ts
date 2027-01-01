import { describe, expect, it } from 'vitest';
import { HERO_V2_ASSETS } from './hero-v2-assets';
import { heroV2Layout } from './hero-v2-layout';
import { ZOOM } from './house-zoom';
import { zoomedPoint } from './kitchen-entry';
import { HERO_V2_LIGHT, heroV2HouseRect, heroV2Zoom } from './hero-v2-zoom';

const SIZES = [[1920, 950], [1440, 900], [2560, 1080], [3440, 1440], [1024, 768], [1280, 1024]] as const;

describe('heroV2HouseRect: the D4 house box in hero pixels', () => {
  it('goes through the single V2 transform', () => {
    const layout = heroV2Layout(1920, 950);
    const box = HERO_V2_ASSETS.houses[1];
    const rect = heroV2HouseRect({ width: 1920, height: 950 }, 1);
    expect(rect.x).toBeCloseTo(box.x * layout.scale, 9);
    expect(rect.y).toBeCloseTo(layout.top + box.y * layout.scale, 9);
    expect(rect.width).toBeCloseTo(box.width * layout.scale, 9);
    expect(rect.height).toBeCloseTo(box.height * layout.scale, 9);
  });
});

describe('heroV2Zoom (D1): the zoom of the V2 hero toward a house', () => {
  for (const [width, height] of SIZES) {
    for (const house of [0, 1, 2, 3]) {
      it(`at ${width}x${height} house ${house} grows from the box centre, in range, the house lands on the right and the picture still covers the hero`, () => {
        const size = { width, height };
        const rect = heroV2HouseRect(size, house);
        const zoom = heroV2Zoom(size, house);
        expect(zoom.originX).toBeCloseTo(rect.x + rect.width / 2, 9);
        expect(zoom.originY).toBeCloseTo(rect.y + rect.height / 2, 9);
        expect(zoom.scale).toBeGreaterThanOrEqual(ZOOM.minScale);
        expect(zoom.scale).toBeLessThanOrEqual(ZOOM.maxScale);
        // Each hero edge of the scaled picture stays on or beyond the viewport edge.
        const left = zoom.originX - zoom.originX * zoom.scale + zoom.translateX;
        const top = zoom.originY - zoom.originY * zoom.scale + zoom.translateY;
        expect(left).toBeLessThanOrEqual(1e-9);
        expect(top).toBeLessThanOrEqual(1e-9);
        expect(left + width * zoom.scale).toBeGreaterThanOrEqual(width - 1e-9);
        expect(top + height * zoom.scale).toBeGreaterThanOrEqual(height - 1e-9);
        // The house centre is placed where the current zoom places it: right of centre, at the wanted height unless the edges stop it.
        const centre = zoomedPoint(zoom, rect, { x: 0.5, y: 0.5 });
        expect(centre.x).toBeGreaterThanOrEqual(width * ZOOM.desktop.minX - 1e-6);
        expect(centre.x).toBeLessThanOrEqual(Math.max(width * ZOOM.desktop.maxX, rect.x + rect.width / 2) + 1e-6);
      });
    }
  }
});

describe('HERO_V2_LIGHT (L4): the warm veil starts at the centre of the lit balcony window of the yellow house', () => {
  // Measured on the 3840 night master (noche-parcial-3840) inside the D4 box of house 1: lit glass x 0.506-0.611, y 0.365-0.523.
  const WINDOW = { x: 2283 + 0.5585 * 525, y: 1105 + 0.444 * 595 };

  for (const [width, height] of SIZES) {
    it(`at ${width}x${height} the unzoomed point is the window centre in hero pixels (within 0.5 px)`, () => {
      const layout = heroV2Layout(width, height);
      const rect = heroV2HouseRect({ width, height }, 1);
      const expected = layout.point(WINDOW.x, WINDOW.y);
      expect(Math.abs(rect.x + HERO_V2_LIGHT.x * rect.width - expected.x)).toBeLessThan(0.5);
      expect(Math.abs(rect.y + HERO_V2_LIGHT.y * rect.height - expected.y)).toBeLessThan(0.5);
    });
  }

  it('is not the old picture fraction (0.55, 0.545)', () => {
    expect(HERO_V2_LIGHT).not.toEqual({ x: 0.55, y: 0.545 });
  });
});
