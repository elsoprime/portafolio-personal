import { describe, expect, it } from 'vitest';
import { GAP, GULL_WATER, MAX_EVENTS, NEW_EVENT_BEFORE_T, SPECIES, YECO_WATER, Flapper, Flight, Stage, depth, isAustralSummer, makeRoute, mulberry32, newScheduler, pickSpecies, startEvent, stepScheduler, stroke, type Species } from '@/lib/hero-birds';
import { getAncudClock } from '@/lib/ancud-time';
import { parseSceneOverride } from '@/lib/scene-override';

// Values below are the owner-approved prototype's (odd/backlog/aves-ejemplos/index.html).
const table: Record<string, Species> = {
  uno: { weight: 3, spawn: () => [] },
  dos: { weight: 2, spawn: () => [] },
  verano: { weight: 1, summer: true, spawn: () => [] },
};

/** Runs the scheduler for `seconds` with events that last `life` seconds; returns every start, with the gap the scheduler chose after it. */
function simulate(seed: number, seconds: number, life: number, t = 0, summer = false) {
  const rng = mulberry32(seed);
  const state = newScheduler(rng);
  const live: { key: string; until: number }[] = [];
  const starts: { at: number; key: string; gap: number; busy: number }[] = [];
  for (let clock = 0; clock < seconds; clock += 0.1) {
    for (let i = live.length - 1; i >= 0; i--) if (live[i]!.until <= clock) live.splice(i, 1);
    const before = state.nextAt;
    const key = stepScheduler(state, { clock, t, busy: live.map((e) => e.key), summer, rng, table });
    if (state.nextAt !== before) {
      if (key) {
        live.push({ key, until: clock + life });
        starts.push({ at: clock, key, gap: state.nextAt - clock, busy: live.length });
      } else starts.push({ at: clock, key: '', gap: state.nextAt - clock, busy: live.length });
    }
  }
  return starts;
}

describe('seeded random', () => {
  it('gives the same sequence for the same seed and another one for another seed', () => {
    const run = (seed: number) => Array.from({ length: 5 }, mulberry32(seed));
    expect(run(7)).toEqual(run(7));
    expect(run(7)).not.toEqual(run(8));
    expect(run(7).every((n) => n >= 0 && n < 1)).toBe(true);
  });
});

describe('scheduler', () => {
  it('gives the same schedule for the same seed', () => {
    expect(simulate(11, 300, 12)).toEqual(simulate(11, 300, 12));
    expect(simulate(11, 300, 12)).not.toEqual(simulate(12, 300, 12));
  });

  it('waits 8 to 20 s between appearances', () => {
    const gaps = simulate(3, 2000, 5).map((s) => s.gap);
    expect(gaps.length).toBeGreaterThan(50);
    expect(Math.min(...gaps)).toBeGreaterThanOrEqual(GAP[0]);
    expect(Math.max(...gaps)).toBeLessThanOrEqual(GAP[1]);
    expect(GAP).toEqual([8, 20]);
  });

  it('never has more than 2 events at once nor two of the same species', () => {
    const starts = simulate(5, 2000, 40);
    expect(starts.some((s) => s.key)).toBe(true);
    expect(Math.max(...starts.map((s) => s.busy))).toBeLessThanOrEqual(MAX_EVENTS);
    expect(MAX_EVENTS).toBe(2);
    const rng = mulberry32(1);
    for (let i = 0; i < 50; i++) expect(pickSpecies(rng, ['uno'], false, table)).toBe('dos');
    expect(pickSpecies(rng, ['uno', 'dos'], false, table)).toBeNull();
  });

  it('starts nothing from t = 0.5 on, and keeps counting gaps', () => {
    expect(NEW_EVENT_BEFORE_T).toBe(0.5);
    expect(simulate(5, 300, 10, 0.5).filter((s) => s.key)).toEqual([]);
    expect(simulate(5, 300, 10, 0.49).filter((s) => s.key).length).toBeGreaterThan(0);
  });

  it('offers the summer species only in summer', () => {
    const rng = mulberry32(2);
    const picks = (summer: boolean) => new Set(Array.from({ length: 300 }, () => pickSpecies(rng, [], summer, table)));
    expect(picks(false).has('verano')).toBe(false);
    expect(picks(true).has('verano')).toBe(true);
  });

  it('registers the five species with the prototype weights, zarapitos only in summer', () => {
    expect(Object.entries(SPECIES).map(([key, species]) => [key, species.weight, species.summer ?? false])).toEqual([
      ['gaviota', 3, false],
      ['yeco', 2.2, false],
      ['posarse', 1.5, false],
      ['imperial', 1.5, false],
      ['zarapitos', 1, true],
    ]);
  });

  it('offers every species of the table, never two of one kind at once', () => {
    const rng = mulberry32(9);
    const seen = new Set<string>();
    for (let i = 0; i < 400; i++) seen.add(pickSpecies(rng, [], true) ?? '');
    expect([...seen].sort()).toEqual(['gaviota', 'imperial', 'posarse', 'yeco', 'zarapitos']);
    for (let i = 0; i < 100; i++) expect(pickSpecies(rng, ['gaviota', 'yeco'], true)).not.toMatch(/^(gaviota|yeco)$/);
  });
});

describe('gull crossing (prototype values)', () => {
  const rng = mulberry32(1);
  const [big, small] = SPECIES.gaviota!.spawn(rng, new Stage(rng));

  it('flies two gulls on the prototype route', () => {
    const route = makeRoute(big!.route);
    expect(route.at(0)).toMatchObject({ x: 2010, y: 262 });
    expect(route.at(1).x).toBeCloseTo(-90, 0);
    expect(route.at(1).y).toBeCloseTo(250, 0);
    expect(route.len).toBeGreaterThan(2100);
    expect(route.at(0.5).dx).toBeLessThan(0);
    expect(small!.route).toBe(big!.route);
  });

  it('has the prototype speed, scale, delay and offset', () => {
    expect(big).toMatchObject({ kind: 'gaviota', speed: 125, scale: [0.82, 0.86], delay: 0 });
    expect(small).toMatchObject({ speed: 125, scale: [0.56, 0.6], delay: 1.3, offset: [0, 30] });
  });

  it('beats like the prototype gull: 0.4 s, bursts of 2-4, glides of 1.5-3 s, downstroke 42 % of the beat', () => {
    const flap = new Flapper(big!.flap, rng);
    expect(flap).toMatchObject({ beat: 0.4, ds: 0.42, up: 1, down: -0.8, glideK: 0.3, glideH: -12, burst: [2, 4], glide: [1.5, 3] });
    expect(stroke(0, 1, -0.8, 0.42)).toBe(1);
    expect(stroke(0.42, 1, -0.8, 0.42)).toBeCloseTo(-0.8);
    expect(stroke(1, 1, -0.8, 0.42)).toBeCloseTo(1);
    // Downstroke (0 -> 0.42) is shorter than the upstroke (0.42 -> 1): halfway down the wing is already past the middle.
    expect(stroke(0.21, 1, -0.8, 0.42)).toBeCloseTo(0.1);
  });

  it('alternates bursts and glides', () => {
    const flap = new Flapper(big!.flap, mulberry32(4));
    const states: string[] = [];
    for (let i = 0; i < 4000; i++) {
      flap.update(0.01);
      if (states[states.length - 1] !== flap.state) states.push(flap.state);
    }
    expect(states.slice(0, 4)).toContain('glide');
    expect(new Set(states)).toEqual(new Set(['flap', 'glide']));
  });

  it('crosses right to left, grows with the scale and ends after route length / speed', () => {
    const flight = new Flight(big!, mulberry32(1));
    const route = makeRoute(big!.route);
    const first = flight.update(0.016)!;
    expect(first.dir).toBe(-1);
    expect(first.x).toBeGreaterThan(1900);
    expect(first.opacity).toBeLessThan(1);
    let seconds = 0.016;
    let last = first;
    for (;;) {
      const pose = flight.update(0.016);
      if (!pose) break;
      last = pose;
      seconds += 0.016;
    }
    expect(seconds).toBeCloseTo(route.len / 125, 0);
    expect(last.s).toBeCloseTo(0.86, 1);
    expect(last.x).toBeLessThan(0);
  });

  it('keeps the second gull hidden until its delay has passed', () => {
    const flight = new Flight(small!, mulberry32(1));
    expect(flight.update(1)).toMatchObject({ opacity: 0 });
    expect(flight.update(0.2)).toMatchObject({ opacity: 0 });
    expect(flight.update(0.2)).toMatchObject({ opacity: 0 });
    expect(flight.update(0.016)!.opacity).toBeGreaterThan(0);
  });
});

describe('depth', () => {
  it('is 0.5 at the horizon and 1.25 at the near water', () => {
    expect(depth(540)).toBe(0.5);
    expect(depth(820)).toBe(1.25);
    expect(depth(680)).toBeCloseTo(0.875);
  });
});

describe('test hooks', () => {
  it('reads ?aves=<seed> and ?avesx=<speed> only in development', () => {
    expect(parseSceneOverride('?aves=42&avesx=8', true).aves).toEqual({ seed: 42, speed: 8 });
    expect(parseSceneOverride('?aves=42', true).aves).toEqual({ seed: 42, speed: 1 });
    expect(parseSceneOverride('?aves=42&avesx=8', false)).toEqual({});
    expect(parseSceneOverride('?aves=hola', true).aves).toBeUndefined();
    expect(parseSceneOverride('?hora=dia', true).aves).toBeUndefined();
  });
});

describe('austral summer by the month of Ancud (D4)', () => {
  const summerAt = (iso: string): boolean => isAustralSummer(getAncudClock(new Date(iso)).month);

  it('is December, January and February only', () => {
    expect([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].filter(isAustralSummer)).toEqual([1, 2, 12]);
  });

  it('reads the month where Ancud is, not UTC', () => {
    expect(summerAt('2026-12-15T12:00:00Z')).toBe(true);
    expect(summerAt('2026-07-15T12:00:00Z')).toBe(false);
    // 22:00 of 28 February in Ancud is already 1 March in UTC; 22:00 of 30 November is 1 December in UTC.
    expect(summerAt('2026-03-01T01:00:00Z')).toBe(true);
    expect(summerAt('2026-12-01T01:00:00Z')).toBe(false);
  });
});

/** Steps a stage in 16 ms frames; `each` sees it after every frame. Returns the seconds it lived (capped). */
function run(stage: Stage, each: (t: number) => void = () => undefined, cap = 120): number {
  let t = 0;
  while (t < cap) {
    t += 0.016;
    const alive = stage.update(0.016);
    each(t);
    if (!alive) break;
  }
  return t;
}

describe('yeco (prototype values)', () => {
  it('floats, dives, reappears and runs off: the script lasts 11.5 s and the take-off starts in its last 0.35 s', () => {
    const stage = startEvent(SPECIES.yeco!, mulberry32(3));
    expect(stage.floaters).toHaveLength(1);
    expect(stage.flights).toHaveLength(0);
    let takeoffAt = 0;
    const lived = run(stage, (t) => {
      if (!takeoffAt && stage.flights.length > 0) takeoffAt = t;
    });
    expect(takeoffAt).toBeGreaterThan(11.1);
    expect(takeoffAt).toBeLessThan(11.2);
    expect(lived).toBeGreaterThan(takeoffAt + 3);
    expect(lived).toBeLessThan(120);
  });

  it('takes off with a 0.17 s beat that settles to 0.26 s, with the prototype speed, ramp and scale', () => {
    const stage = startEvent(SPECIES.yeco!, mulberry32(3));
    run(stage, () => undefined, 11.3);
    const flight = stage.flights[0]!;
    expect(flight.kind).toBe('yeco');
    expect(flight.spec).toMatchObject({ speed: 190, accel: 1.6, fadeIn: 0.3, flap: { beat: 0.17, mode: 'flap', down: -0.85 } });
    expect(flight.spec.scale[0]).toBeCloseTo(depth(YECO_WATER.b.y) * 0.95);
    expect(flight.spec.scale[1]).toBe(0.36);
    expect(flight.flapper.beat).toBe(0.17);
    let beat = 0;
    run(stage, () => {
      if (flight.t > 1.9 && !beat) beat = flight.flapper.beat;
    }, 3);
    expect(beat).toBe(0.26);
  });

  it('starts slow, at 18 % of its speed, while it runs on the water', () => {
    const stage = startEvent(SPECIES.yeco!, mulberry32(3));
    run(stage, () => undefined, 11.2);
    const flight = stage.flights[0]!;
    run(stage, () => undefined, 0.1);
    expect(flight.t).toBeGreaterThan(0.05);
    expect(flight.u * makeRoute(flight.spec.route).len).toBeLessThan(190 * 0.25 * flight.t);
  });

  it('splashes and ripples while it runs and when it dives', () => {
    const stage = startEvent(SPECIES.yeco!, mulberry32(3));
    let ripples = 0;
    let drops = 0;
    run(stage, () => {
      ripples = Math.max(ripples, stage.ripples.length);
      drops = Math.max(drops, stage.drops.length);
    });
    expect(ripples).toBeGreaterThanOrEqual(2);
    expect(drops).toBeGreaterThanOrEqual(2);
  });
});

describe('gull that lands (prototype values)', () => {
  it('glides down, lands with a splash and two ripples, floats about 5 s and leaves', () => {
    const stage = startEvent(SPECIES.posarse!, mulberry32(5));
    expect(stage.flights).toHaveLength(1);
    expect(stage.flights[0]!.spec).toMatchObject({ speed: 150, flap: { glide: [2, 3.4] } });
    let landedAt = 0;
    let leftAt = 0;
    let outbound = 0;
    let ripples = 0;
    let drops = 0;
    run(stage, (t) => {
      if (!landedAt && stage.floaters.length > 0) {
        landedAt = t;
        ripples = stage.ripples.length;
        drops = stage.drops.length;
      }
      if (landedAt && !leftAt && stage.floaters.length === 0) {
        leftAt = t;
        outbound = stage.flights.length;
      }
    });
    expect(landedAt).toBeGreaterThan(5);
    expect(ripples).toBe(2);
    expect(drops).toBe(4);
    expect(leftAt - landedAt).toBeGreaterThan(5.3);
    expect(leftAt - landedAt).toBeLessThan(5.6);
    expect(outbound).toBe(1);
  });

  it('brakes on the final approach (down to 32 % of its speed) with its wings held up, then flaps hard', () => {
    const stage = startEvent(SPECIES.posarse!, mulberry32(5));
    const flight = stage.flights[0]!;
    expect(flight.spec.decel?.(0.5)).toBe(1);
    expect(flight.spec.decel?.(1)).toBeCloseTo(0.32);
    let held = false;
    let flare = false;
    run(
      stage,
      () => {
        if (flight.u > 0.78 && flight.u < 0.88 && flight.flapper.mode === 'hold' && flight.flapper.glideK === 0.95) held = true;
        if (flight.u > 0.92 && flight.flapper.mode === 'flap' && flight.flapper.beat === 0.45) flare = true;
      },
      40,
    );
    expect(held).toBe(true);
    expect(flare).toBe(true);
  });
});

describe('imperial cormorants (prototype values)', () => {
  const specs = SPECIES.imperial!.spawn(mulberry32(2), new Stage(mulberry32(2)));

  it('are five in a line on one route, 165 px/s, scale 0.58-0.6, spaced 0.55 s', () => {
    expect(specs).toHaveLength(5);
    expect(new Set(specs.map((s) => s.route)).size).toBe(1);
    specs.forEach((spec, i) => {
      expect(spec).toMatchObject({ kind: 'imperial', speed: 165, scale: [0.58, 0.6] });
      expect(spec.delay).toBeGreaterThanOrEqual(i * 0.55);
      expect(spec.delay).toBeLessThanOrEqual(i * 0.55 + 0.15);
      expect(Math.abs(spec.offset[1])).toBeLessThanOrEqual(6);
    });
  });

  it('beat continuously between 0.23 and 0.27 s, never glide', () => {
    for (const spec of specs) {
      expect(spec.flap).toMatchObject({ mode: 'flap', down: -0.85 });
      expect(spec.flap.beat).toBeGreaterThanOrEqual(0.23);
      expect(spec.flap.beat).toBeLessThanOrEqual(0.27);
    }
  });

  it('skim the water below the piles and above the controls, right to left', () => {
    const line = makeRoute(specs[0]!.route);
    expect(line.at(0).x).toBeGreaterThan(1990);
    expect(line.at(1).x).toBeLessThan(-80);
    for (let u = 0; u <= 1; u += 0.05) {
      expect(line.at(u).y).toBeGreaterThan(640);
      expect(line.at(u).y).toBeLessThan(700);
    }
  });
});

describe('whimbrels (prototype values)', () => {
  const specs = SPECIES.zarapitos!.spawn(mulberry32(2), new Stage(mulberry32(2)));

  it('are nine in a V, high, slow and small', () => {
    expect(specs).toHaveLength(9);
    const rank = [0, 1, 1, 2, 2, 3, 3, 4, 4];
    specs.forEach((spec, i) => {
      expect(spec).toMatchObject({ kind: 'zarapito', speed: 115, scale: [0.36, 0.36] });
      expect(spec.delay).toBeGreaterThanOrEqual(rank[i]! * 0.36);
      expect(spec.delay).toBeLessThanOrEqual(rank[i]! * 0.36 + 0.08);
      expect(Math.abs(spec.offset[1])).toBe(rank[i]! * 11);
      expect(spec.flap.beat).toBeGreaterThanOrEqual(0.28);
      expect(spec.flap.beat).toBeLessThanOrEqual(0.32);
      expect(spec.flap.mode).toBe('flap');
    });
    expect(specs.map((s) => Math.sign(s.offset[1]))).toEqual([0, -1, 1, -1, 1, -1, 1, -1, 1]);
    const line = makeRoute(specs[0]!.route);
    // Owner (2026-12-23): in over the top of the frame, right of the copy, and out by the right edge.
    expect(line.at(0).y).toBeLessThan(-50);
    expect(line.at(0).x).toBeGreaterThan(700);
    expect(line.at(1).x).toBeGreaterThan(2000);
    for (let u = 0; u <= 1; u += 0.05) expect(line.at(u).y).toBeLessThan(200);
  });
});

describe('water birds stay in the open water of the visible hero (D3)', () => {
  // The hero shows picture x 371-1674 at 1440 x 900, 504-1589 at 1024 x 768 and 623-1534 at 390 x 844.
  const inside = (x: number, y: number, margin: number): boolean => x - margin >= 640 && x + margin <= 1500 && y > 560;

  it('has the water points in x 640-1500, below the launches and the piles', () => {
    for (const p of [YECO_WATER.a, YECO_WATER.b, GULL_WATER]) {
      expect(p.x).toBeGreaterThanOrEqual(640);
      expect(p.x).toBeLessThanOrEqual(1500);
      expect(p.y).toBeGreaterThan(700);
    }
  });

  for (const key of ['yeco', 'posarse']) {
    it(`keeps every floating ${key}, its landing ripples and its dive ripples inside it`, () => {
      for (const seed of [1, 2, 3]) {
        const stage = startEvent(SPECIES[key]!, mulberry32(seed));
        let floated = 0;
        let rippled = 0;
        run(stage, () => {
          for (const f of stage.floaters) {
            if (f.opacity <= 0) continue;
            floated++;
            expect(inside(f.x + f.dx, f.y + f.dy, 28 * f.s), `${key} floater at ${f.x},${f.y}`).toBe(true);
          }
          for (const r of stage.ripples) {
            // Ripples of the take-off run follow the bird along the water; the first two frames of each one mark where it was born.
            if (r.t > 0.05) continue;
            rippled++;
            if (stage.flights.length === 0) expect(inside(r.x, r.y, 32 * r.s), `${key} ripple at ${r.x},${r.y}`).toBe(true);
          }
        });
        expect(floated).toBeGreaterThan(100);
        expect(rippled).toBeGreaterThan(0);
      }
    });
  }
});

describe('test hook for one species', () => {
  it('reads ?avesk=<species> next to ?aves in development, and ignores an unknown one', () => {
    expect(parseSceneOverride('?aves=1&avesk=yeco', true).aves).toEqual({ seed: 1, speed: 1, only: 'yeco' });
    expect(parseSceneOverride('?aves=1&avesx=3&avesk=zarapitos', true).aves).toEqual({ seed: 1, speed: 3, only: 'zarapitos' });
    expect(parseSceneOverride('?aves=1&avesk=pato', true).aves).toEqual({ seed: 1, speed: 1 });
    expect(parseSceneOverride('?aves=1&avesk=yeco', false)).toEqual({});
  });
});
