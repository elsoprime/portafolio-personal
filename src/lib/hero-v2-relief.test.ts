import { describe, expect, it } from 'vitest';
import { HERO_V2_ASSETS, HERO_V2_SCENES } from './hero-v2-assets';
import { HERO_V2_RELIEF, PILE_WATERLINE, PILE_SPAN, pileWaterline, reflectionZones, reliefAt, waterBand } from './hero-v2-relief';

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

  describe('the waterline of the piles under the four main palafitos (PR 02c, L3 (c): the deck, the railings and the piles above the water must not move)', () => {
    // Measured on each master: the deck's underside ends by y 1760 (beams) and the piles meet the water at 1861-1919 (the stairs' foot is the lowest).
    const DECK_BOTTOM = 1760;
    for (const scene of HERO_V2_SCENES) {
      describe(scene, () => {
        const band = waterBand(scene);
        const columns = Array.from({ length: (PILE_SPAN.x1 - PILE_SPAN.x0) / 10 + 1 }, (_, i) => PILE_SPAN.x0 + i * 10);

        it('lies under the deck and inside the water band, on every column of the houses', () => {
          for (const x of columns) {
            const y = pileWaterline(scene, x);
            expect(y, `x ${x}`).toBeGreaterThan(DECK_BOTTOM);
            expect(y, `x ${x}`).toBeLessThan(band.bottom);
          }
        });

        it('lies above the reflection zones that start under the piles and never leaves the zones entirely above it', () => {
          for (const x of columns) {
            const y = pileWaterline(scene, x);
            for (const zone of reflectionZones()) {
              if (x < zone.x0 || x > zone.x1) continue;
              expect(y, `${zone.name} at x ${x}`).toBeLessThan(zone.y1);
              // the velero's box (anchor row 1785) overlaps the first pile: there the gate of the shader (nothing moves above the line) takes precedence; the boat's own zone is clear
              if (zone.name === 'ancud') expect(y).toBeLessThan(zone.y0);
            }
          }
        });

        it('has the water start at the horizon outside the houses, with a short ramp on the span edges', () => {
          expect(pileWaterline(scene, 0)).toBe(band.top);
          expect(pileWaterline(scene, PILE_SPAN.x0 - 10)).toBe(band.top);
          expect(pileWaterline(scene, PILE_SPAN.x1 + 10)).toBe(band.top);
          expect(pileWaterline(scene, HERO_V2_ASSETS.width)).toBe(band.top);
          expect(pileWaterline(scene, PILE_SPAN.x0)).toBeGreaterThan(1850);
          expect(pileWaterline(scene, PILE_SPAN.x1)).toBeGreaterThan(1850);
        });

        it('follows the measured piles: the first pile (x 1750) at 1879, a middle one (x 2060) at 1889 and the foot of the stairs (x 3515) at 1913, each within 8 px', () => {
          expect(Math.abs(pileWaterline(scene, 1750) - 1879)).toBeLessThanOrEqual(8);
          expect(Math.abs(pileWaterline(scene, 2060) - 1889)).toBeLessThanOrEqual(8);
          expect(Math.abs(pileWaterline(scene, 3515) - 1913)).toBeLessThanOrEqual(8);
        });
      });
    }

    it('is a polyline of whole pixels over the span, ordered by x, one per scene', () => {
      for (const scene of HERO_V2_SCENES) {
        const line = PILE_WATERLINE[scene];
        expect(line[0]?.[0]).toBe(PILE_SPAN.x0 - 10);
        expect(line[line.length - 1]?.[0]).toBe(PILE_SPAN.x1 + 10);
        line.forEach(([x, y], i) => {
          expect(Number.isInteger(x) && Number.isInteger(y)).toBe(true);
          if (i > 0) expect(x).toBeGreaterThan(line[i - 1]?.[0] ?? 0);
        });
      }
    });

    it('interpolates linearly between vertices', () => {
      const scene = HERO_V2_SCENES[0];
      if (!scene) return;
      const [a, b] = [PILE_WATERLINE[scene][1], PILE_WATERLINE[scene][2]];
      if (!a || !b) return;
      expect(pileWaterline(scene, (a[0] + b[0]) / 2)).toBeCloseTo((a[1] + b[1]) / 2, 9);
    });
  });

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
