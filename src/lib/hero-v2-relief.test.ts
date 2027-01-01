import { describe, expect, it } from 'vitest';
import { HERO_V2_ASSETS, HERO_V2_SCENES } from './hero-v2-assets';
import { HERO_V2_RELIEF, reflectionZones, reliefAt, waterBand } from './hero-v2-relief';

const { summit, anchors, width, height } = HERO_V2_ASSETS;

describe('hero v2 registration of the relief, the horizon, the water and the reflections (PR 02, S1, D1: data only)', () => {
  for (const scene of HERO_V2_SCENES) {
    describe(scene, () => {
      const relief = HERO_V2_RELIEF[scene];

      it('has the Corcovado summit on the relief at (4085, 1138) +- 2 px (C6)', () => {
        expect(Math.abs(reliefAt(scene, summit.x) - summit.y)).toBeLessThanOrEqual(2);
        // and it is the highest point of the mountain: nothing within 60 columns of it is higher by more than 2 px
        for (let x = summit.x - 60; x <= summit.x + 60; x++) expect(reliefAt(scene, x)).toBeGreaterThanOrEqual(summit.y - 2);
      });

      it('has the horizon below the whole relief and above every boat anchor (C4, C6)', () => {
        const lowest = Math.max(...relief.polyline.map(([, y]) => y));
        expect(lowest).toBeLessThanOrEqual(relief.horizon);
        for (const anchor of anchors) expect(relief.horizon).toBeLessThan(anchor.y);
        expect(relief.horizon).toBeGreaterThan(HERO_V2_ASSETS.skyLimit);
      });

      it('is one polyline across the whole master, inside the painted band under the sky', () => {
        expect(relief.polyline[0]?.[0]).toBe(0);
        expect(relief.polyline[relief.polyline.length - 1]?.[0]).toBe(width - 1);
        relief.polyline.forEach(([x, y], i) => {
          expect(Number.isInteger(x) && Number.isInteger(y)).toBe(true);
          expect(y).toBeGreaterThanOrEqual(HERO_V2_ASSETS.skyLimit);
          expect(y).toBeLessThanOrEqual(relief.horizon);
          if (i > 0) expect(x).toBeGreaterThan(relief.polyline[i - 1]?.[0] ?? 0);
        });
      });

      it('has the houses on the relief: each house box top is within 80 px of the relief above its columns', () => {
        for (const box of HERO_V2_ASSETS.houses) {
          const top = Math.min(...Array.from({ length: box.width }, (_, i) => reliefAt(scene, box.x + i)));
          expect(Math.abs(top - box.y)).toBeLessThanOrEqual(80);
        }
      });

      it('has the water band from the horizon to the bottom of the master, and a reflection zone under each anchor inside it', () => {
        const band = waterBand(scene);
        expect(band).toEqual({ top: relief.horizon, bottom: height });
        const zones = reflectionZones();
        expect(zones.map((z) => z.name)).toEqual(anchors.map((a) => a.name));
        for (const [i, zone] of zones.entries()) {
          const anchor = anchors[i];
          expect(anchor).toBeDefined();
          if (!anchor) continue;
          expect(zone.y0).toBe(anchor.y);
          expect(zone.y0).toBeGreaterThan(band.top);
          expect(zone.y1).toBeLessThanOrEqual(band.bottom);
          expect(zone.y1).toBeGreaterThan(zone.y0);
          expect(zone.x0).toBeGreaterThanOrEqual(0);
          expect(zone.x1).toBeLessThanOrEqual(width);
          expect((zone.x0 + zone.x1) / 2).toBeGreaterThanOrEqual(anchor.x - 1);
        }
      });
    });
  }

  it('interpolates between vertices and clamps outside the master', () => {
    const scene = HERO_V2_SCENES[0];
    expect(scene).toBeDefined();
    if (!scene) return;
    const [[x0, y0], [x1, y1]] = [HERO_V2_RELIEF[scene].polyline[0] ?? [0, 0], HERO_V2_RELIEF[scene].polyline[1] ?? [1, 0]];
    expect(reliefAt(scene, x0)).toBe(y0);
    expect(reliefAt(scene, (x0 + x1) / 2)).toBeCloseTo((y0 + y1) / 2, 9);
    expect(reliefAt(scene, -50)).toBe(y0);
    expect(reliefAt(scene, width + 50)).toBe(HERO_V2_RELIEF[scene].polyline.at(-1)?.[1]);
  });
});
