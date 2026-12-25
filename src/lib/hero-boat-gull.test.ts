import { describe, expect, it } from 'vitest';
import { GAP, GULL_WATER, MAX_EVENTS, NEW_EVENT_BEFORE_T, SPECIES, Stage, YECO_WATER, makeRoute, mulberry32 } from '@/lib/hero-birds';
import {
  BOAT_GULL_EVERY,
  BOAT_GULL_STAY,
  BODY_ABOVE_FEET,
  PERCH_DIR,
  PERCH_SPRITE,
  boatGullDue,
  boatGullRoutes,
  handover,
  newBoatGullScheduler,
  perchFor,
  perchPoint,
  startBoatGull,
  type Perch,
} from '@/lib/hero-boat-gull';
import { HERO_BOATS, boatGeometry } from '@/lib/hero-boats';

// Stage lanchas-realistas, T4 (odd/tasks/lanchas-realistas.md, S8, D9-D10): a gull lands on the yellow launch every 1-2 min, stays 8-15 s and leaves.

const yellow = HERO_BOATS[0];

/** Runs one visit at 30 fps; the clock when it perched, when it took off, and when the visit ended. */
function visit(seed: number, perch: Perch) {
  const times: { on?: number; off?: number; end?: number } = {};
  let clock = 0;
  const stage = startBoatGull(mulberry32(seed), perch, (on) => {
    if (on) times.on = clock;
    else times.off = clock;
  });
  while (clock < 120) {
    clock += 1 / 30;
    if (!stage.update(1 / 30)) {
      times.end = clock;
      break;
    }
  }
  return times;
}

describe('boat gull schedule (D10)', () => {
  it('comes every 60 to 120 s, the same for a seed and another for another seed', () => {
    expect(BOAT_GULL_EVERY).toEqual([60, 120]);
    const starts = (seed: number) => {
      const rng = mulberry32(seed);
      const state = newBoatGullScheduler(rng);
      const out: number[] = [];
      for (let clock = 0; clock < 3000; clock += 0.1) if (boatGullDue(state, { clock, t: 0, launch: true, rng })) out.push(clock);
      return out;
    };
    const run = starts(3);
    expect(run).toEqual(starts(3));
    expect(run).not.toEqual(starts(4));
    expect(run[0]).toBeGreaterThanOrEqual(60);
    expect(run[0]).toBeLessThanOrEqual(120.1);
    const gaps = run.slice(1).map((at, i) => at - run[i]!);
    expect(gaps.length).toBeGreaterThan(20);
    expect(Math.min(...gaps)).toBeGreaterThanOrEqual(60 - 0.1);
    expect(Math.max(...gaps)).toBeLessThanOrEqual(120 + 0.1);
  });

  it('does not come when the launch is hidden or from the dusk on (t >= 0.5, like every bird), and keeps counting', () => {
    const rng = mulberry32(5);
    const state = newBoatGullScheduler(rng);
    const due = state.nextAt;
    expect(boatGullDue(state, { clock: due - 1, t: 0, launch: true, rng })).toBe(false);
    expect(state.nextAt).toBe(due);
    expect(boatGullDue(state, { clock: due, t: 0, launch: false, rng })).toBe(false);
    expect(state.nextAt - due).toBeGreaterThanOrEqual(60);
    expect(boatGullDue(state, { clock: state.nextAt, t: NEW_EVENT_BEFORE_T, launch: true, rng })).toBe(false);
    expect(boatGullDue(state, { clock: state.nextAt, t: 0.49, launch: true, rng })).toBe(true);
  });

  it('stays 8 to 15 s on the launch, seeded, then flies off and the visit ends', () => {
    expect(BOAT_GULL_STAY).toEqual([8, 15]);
    const perch = perchPoint(yellow.placements[0]);
    const stays: number[] = [];
    for (let seed = 1; seed <= 30; seed++) {
      const { on, off, end } = visit(seed, perch);
      expect(on, `seed ${seed} perched`).toBeGreaterThan(1);
      expect(off).toBeGreaterThan(on!);
      expect(end, `seed ${seed} left`).toBeGreaterThan(off! + 1);
      stays.push(off! - on!);
    }
    expect(Math.min(...stays)).toBeGreaterThanOrEqual(8 - 0.05);
    expect(Math.max(...stays)).toBeLessThanOrEqual(15 + 0.05);
    expect(Math.max(...stays) - Math.min(...stays)).toBeGreaterThan(3);
    expect(visit(7, perch)).toEqual(visit(7, perch));
  });
});

describe('boat gull perch (on the yellow launch, in every placement)', () => {
  it('stands on the rail of the wheelhouse roof (sprite px: top of the rail at rows 40-43 for x 270-350)', () => {
    expect(PERCH_SPRITE.x).toBeGreaterThanOrEqual(270);
    expect(PERCH_SPRITE.x).toBeLessThanOrEqual(350);
    expect(PERCH_SPRITE.y).toBeGreaterThanOrEqual(40);
    expect(PERCH_SPRITE.y).toBeLessThanOrEqual(43);
  });

  for (const at of yellow.placements) {
    it(`maps the perch onto the sprite at x ${at.x}, inside the box that clips the hull, the whole gull too`, () => {
      const p = perchPoint(at);
      const scale = at.width / yellow.sprite.width;
      expect(p.x).toBeCloseTo(at.x + PERCH_SPRITE.x * scale, 6);
      expect(p.y).toBeCloseTo(at.waterline - (yellow.sprite.waterline - PERCH_SPRITE.y) * scale, 6);
      const g = boatGeometry(yellow, at);
      expect(p.x).toBeGreaterThan(g.left);
      expect(p.x).toBeLessThan(g.left + g.width);
      // The standing gull reaches 21 units above its feet (head); with the swell it must stay under the top of the box.
      expect(p.y - 21 * p.s - yellow.swell.heave).toBeGreaterThan(g.top);
      // A gull about a fifth of the wheelhouse roof's length per body (45 units): readable, not a giant.
      expect((45 * p.s) / (260 * scale)).toBeGreaterThan(0.2);
      expect((45 * p.s) / (260 * scale)).toBeLessThan(0.45);
      expect(perchFor(g.left)).toEqual(p);
    });
  }
});

describe('boat gull flights', () => {
  // Swans' water (hero-boats.test.ts SWAN_REACH, x from 560) with the 6 x 4.5 px of parallax between the layers, and the HUD at 1440 x 900.
  const SWANS = { x0: 554, x1: 936, y0: 660, y1: 740 };
  const HUD = { x0: 706, x1: 1339, y0: 725, y1: 819 };
  const inside = (x: number, y: number, z: typeof SWANS) => x >= z.x0 && x <= z.x1 && y >= z.y0 && y <= z.y1;

  for (const at of yellow.placements) {
    it(`flies in from off the left edge to the perch at x ${at.x} and off again, clear of the swans, the HUD and the hero copy`, () => {
      const p = perchPoint(at);
      const { arrival, departure } = boatGullRoutes(p);
      const a = makeRoute(arrival);
      const d = makeRoute(departure);
      const body = { x: p.x, y: p.y - BODY_ABOVE_FEET * p.s };
      expect(a.at(0).x).toBeLessThan(-60);
      expect(a.at(1).x).toBeCloseTo(body.x, 6);
      expect(a.at(1).y).toBeCloseTo(body.y, 6);
      expect(d.at(0).x).toBeCloseTo(body.x, 6);
      expect(d.at(0).y).toBeCloseTo(body.y, 6);
      expect(d.at(1).x).toBeLessThan(-60);
      // It comes out over the water past the launch, so it is seen coming in, and lands and leaves facing the way it stands.
      expect(Math.max(...Array.from({ length: 101 }, (_, i) => a.at(i / 100).x))).toBeGreaterThan(p.x + 100);
      expect(Math.sign(a.at(0.999).dx)).toBe(PERCH_DIR);
      expect(Math.sign(d.at(0.001).dx)).toBe(PERCH_DIR);
      for (const route of [a, d]) {
        for (let u = 0; u <= 1; u += 0.005) {
          const { x, y } = route.at(u);
          expect(inside(x, y, SWANS), `${x},${y} swans`).toBe(false);
          expect(inside(x, y, HUD), `${x},${y} HUD`).toBe(false);
          // Under the hero copy, which ends at y ~350 at 1920 x 1080 (its last line, «Haz clic en una casa del muelle»).
          expect(y, `${x},${y} under the copy`).toBeGreaterThan(420);
        }
      }
    });
  }

  it('hands over at the perch: the live offset fades in over the end of the arrival and out over the start of the departure', () => {
    expect(handover('in', 0)).toBe(0);
    expect(handover('in', 0.6)).toBe(0);
    expect(handover('in', 1)).toBe(1);
    expect(handover('out', 0)).toBe(1);
    expect(handover('out', 0.4)).toBe(0);
    expect(handover('out', 1)).toBe(0);
  });
});

describe('existing birds unchanged (S1)', () => {
  it('keeps the schedule constants and the water points', () => {
    expect([GAP, MAX_EVENTS, NEW_EVENT_BEFORE_T]).toEqual([[8, 20], 2, 0.5]);
    expect(GULL_WATER).toEqual({ x: 1440, y: 790 });
    expect(YECO_WATER).toEqual({ a: { x: 1440, y: 745 }, b: { x: 1385, y: 733 } });
    expect(Object.keys(SPECIES)).toEqual(['gaviota', 'yeco', 'posarse', 'imperial', 'zarapitos']);
  });

  it('keeps every species route', () => {
    const routes = Object.fromEntries(
      Object.entries(SPECIES).map(([key, species]) => {
        const rng = mulberry32(1);
        return [key, [...new Set(species.spawn(rng, new Stage(rng)).map((spec) => spec.route))]];
      }),
    );
    expect(routes).toEqual({
      gaviota: ['M2010 262 C1700 188 1450 292 1150 230 S560 168 -90 250'],
      yeco: [],
      posarse: ['M2010 150 C1960 330 1900 560 1830 690 Q1800 760 1720 780 L1440 790'],
      imperial: ['M2010 672 C1600 662 1300 692 1000 678 C700 666 400 688 -90 672'],
      zarapitos: ['M820 -70 C1100 70 1500 150 2060 110'],
    });
  });
});
