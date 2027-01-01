import { describe, expect, it } from 'vitest';
import { HERO_V2_ASSETS } from './hero-v2-assets';
import { heroV2Layout } from './hero-v2-layout';
import { ZOOM } from './house-zoom';
import { zoomedPoint } from './kitchen-entry';
import { heroV2HouseRect, heroV2Zoom } from './hero-v2-zoom';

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
