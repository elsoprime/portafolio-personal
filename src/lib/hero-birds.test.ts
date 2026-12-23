import { describe, expect, it } from 'vitest';
import { GAP, MAX_EVENTS, NEW_EVENT_BEFORE_T, SPECIES, Flapper, Flight, depth, makeRoute, mulberry32, newScheduler, pickSpecies, stepScheduler, stroke, type Species } from '@/lib/hero-birds';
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

  it('registers only the gull crossing in this stage', () => {
    expect(Object.keys(SPECIES)).toEqual(['gaviota']);
  });
});

describe('gull crossing (prototype values)', () => {
  const rng = mulberry32(1);
  const [big, small] = SPECIES.gaviota!.spawn(rng);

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
