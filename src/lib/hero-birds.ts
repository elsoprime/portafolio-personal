/**
 * Engine of the hero's birds (stage Aves · Vuelo del prototipo): pure math, no DOM, no clock of its own. A port of the owner-approved
 * prototype (odd/backlog/aves-ejemplos/index.html): seeded random, depth, Bézier routes, the wing stroke, a flight along a route and
 * the scheduler that decides which species appears next. `hero-birds.tsx` draws what this returns.
 * Coordinates are the hero picture's (1921 × 819, horizon at y 536).
 */

export type Rng = () => number;

/** mulberry32: a small seeded generator, so a test (or `?aves=<seed>`) replays the same schedule. */
export function mulberry32(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return (((t ^ (t >>> 14)) >>> 0) / 4294967296);
  };
}

const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));
const lerp = (a: number, b: number, k: number): number => a + (b - a) * k;
const ease = (t: number): number => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
const between = (rng: Rng, [a, b]: readonly [number, number]): number => a + rng() * (b - a);

/** Closer to the camera (lower on the picture) is bigger: 0.5 at the horizon band, 1.25 on the near water. */
export const depth = (y: number): number => lerp(0.5, 1.25, clamp((y - 540) / 280, 0, 1));

/* ---------- Routes ---------- */

export type RoutePoint = { x: number; y: number; dx: number; dy: number };
export type Route = { len: number; at: (u: number) => RoutePoint };

type P = [number, number];

const SEGMENT_STEPS = 32;

/** An SVG path (absolute M, L, C, S, Q) flattened into a polyline with its length table, sampled by `at(u)`, u in 0..1. `dx`/`dy` is the direction (a 4 px chord). */
export function makeRoute(d: string): Route {
  const tokens = d.match(/[MLCSQ]|-?\d*\.?\d+/g) ?? [];
  const pts: P[] = [];
  let i = 0;
  let cmd = '';
  let cur: P = [0, 0];
  let c2: P = [0, 0];
  const num = (): number => Number(tokens[i++]);
  const pair = (): P => [num(), num()];
  while (i < tokens.length) {
    const token = tokens[i] ?? '';
    if (/[A-Z]/.test(token)) {
      cmd = token;
      i++;
    }
    if (cmd === 'M') {
      cur = pair();
      pts.push(cur);
      cmd = 'L';
      continue;
    }
    // Every other command becomes a cubic (a, b, e): a line has its controls on the chord, a quadratic is elevated.
    let a: P;
    let b: P;
    let e: P;
    if (cmd === 'L') {
      e = pair();
      a = [lerp(cur[0], e[0], 1 / 3), lerp(cur[1], e[1], 1 / 3)];
      b = [lerp(cur[0], e[0], 2 / 3), lerp(cur[1], e[1], 2 / 3)];
    } else if (cmd === 'Q') {
      const q = pair();
      e = pair();
      a = [lerp(cur[0], q[0], 2 / 3), lerp(cur[1], q[1], 2 / 3)];
      b = [lerp(e[0], q[0], 2 / 3), lerp(e[1], q[1], 2 / 3)];
    } else if (cmd === 'S') {
      a = [2 * cur[0] - c2[0], 2 * cur[1] - c2[1]];
      b = pair();
      e = pair();
    } else {
      a = pair();
      b = pair();
      e = pair();
    }
    for (let s = 1; s <= SEGMENT_STEPS; s++) {
      const k = s / SEGMENT_STEPS;
      const m = 1 - k;
      const w = [m * m * m, 3 * m * m * k, 3 * m * k * k, k * k * k] as const;
      pts.push([w[0] * cur[0] + w[1] * a[0] + w[2] * b[0] + w[3] * e[0], w[0] * cur[1] + w[1] * a[1] + w[2] * b[1] + w[3] * e[1]]);
    }
    cur = e;
    c2 = b;
  }
  const cum: number[] = [0];
  for (let n = 1; n < pts.length; n++) {
    const p = pts[n] ?? [0, 0];
    const q = pts[n - 1] ?? [0, 0];
    cum.push((cum[n - 1] ?? 0) + Math.hypot(p[0] - q[0], p[1] - q[1]));
  }
  const len = cum[cum.length - 1] ?? 0;
  const pos = (length: number): P => {
    let lo = 0;
    let hi = cum.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if ((cum[mid] ?? 0) <= length) lo = mid;
      else hi = mid;
    }
    const p = pts[lo] ?? [0, 0];
    const q = pts[hi] ?? p;
    const span = (cum[hi] ?? 0) - (cum[lo] ?? 0);
    const k = span > 0 ? clamp((length - (cum[lo] ?? 0)) / span, 0, 1) : 0;
    return [lerp(p[0], q[0], k), lerp(p[1], q[1], k)];
  };
  return {
    len,
    at(u) {
      const length = clamp(u, 0, 1) * len;
      const a = pos(length);
      const front = pos(Math.min(len, length + 2));
      const back = pos(Math.max(0, length - 2));
      return { x: a[0], y: a[1], dx: front[0] - back[0], dy: front[1] - back[1] };
    },
  };
}

/* ---------- Wing stroke ---------- */

/** One stroke at phase p (0..1): the downstroke takes `ds` of the beat (fast), the upstroke the rest (slow). */
export function stroke(p: number, up: number, down: number, ds: number): number {
  const q = ((p % 1) + 1) % 1;
  return q < ds ? lerp(up, down, ease(q / ds)) : lerp(down, up, ease((q - ds) / (1 - ds)));
}

export type FlapOptions = Partial<Pick<Flapper, 'beat' | 'ds' | 'up' | 'down' | 'glideK' | 'glideH' | 'burst' | 'glide' | 'mode'>>;

/** Bursts of beats and glides (mode 'auto'), or a steady beat ('flap'), or held wings ('hold'). `k` scales the arm in y, `h` turns the hand (degrees), `bob` lifts the body. */
export class Flapper {
  beat = 0.4;
  ds = 0.42;
  up = 1;
  down = -0.8;
  glideK = 0.3;
  glideH = -10;
  burst: [number, number] = [3, 5];
  glide: [number, number] = [1.4, 2.8];
  mode: 'auto' | 'flap' | 'hold' = 'auto';
  state: 'flap' | 'glide' = 'flap';
  p: number;
  w = 1;
  left: number;
  gt = 0;
  k = 1;
  h = 0;
  bob = 0;
  private readonly rng: Rng;

  constructor(options: FlapOptions, rng: Rng) {
    Object.assign(this, options);
    this.rng = rng;
    this.p = rng();
    this.left = Math.round(between(rng, this.burst));
    this.update(0);
  }

  update(dt: number): void {
    if (this.mode === 'hold') this.state = 'glide';
    else if (this.mode === 'flap') this.state = 'flap';
    if (this.state === 'flap') {
      this.p += dt / this.beat;
      if (this.p >= 1) {
        this.p -= 1;
        if (this.mode === 'auto' && --this.left <= 0) {
          this.state = 'glide';
          this.gt = between(this.rng, this.glide);
        }
      }
    } else if (this.mode === 'auto') {
      this.gt -= dt;
      if (this.gt <= 0) {
        this.state = 'flap';
        this.p = 0;
        this.left = Math.round(between(this.rng, this.burst));
      }
    }
    this.w += ((this.state === 'flap' ? 1 : 0) - this.w) * Math.min(1, dt * 8);
    const k = stroke(this.p, this.up, this.down, this.ds);
    const lagged = stroke(this.p - 0.09, this.up, this.down, this.ds);
    this.k = lerp(this.glideK, k, this.w);
    this.h = lerp(this.glideH, clamp((lagged - k) * 28, -24, 14), this.w);
    this.bob = (this.k - 0.1) * 1.6;
  }
}

/* ---------- A flight along a route ---------- */

export type FlightSpec = {
  kind: string;
  route: string;
  speed: number;
  scale: readonly [number, number];
  delay: number;
  offset: readonly [number, number];
  /** Vertical drift: amplitude, angular speed, phase. */
  wobble?: readonly [number, number, number];
  fadeIn: number;
  flap: FlapOptions;
};

export type Pose = { x: number; y: number; s: number; dir: number; pitch: number; opacity: number; k: number; h: number; bob: number };

const routes = new Map<string, Route>();
const routeOf = (d: string): Route => {
  let route = routes.get(d);
  if (!route) {
    route = makeRoute(d);
    routes.set(d, route);
  }
  return route;
};

export class Flight {
  readonly kind: string;
  private readonly route: Route;
  private readonly flapper: Flapper;
  private delay: number;
  private t = 0;
  private u = 0;
  private dir: number | null = null;
  private pose: Pose = { x: 0, y: 0, s: 1, dir: 1, pitch: 0, opacity: 0, k: 1, h: 0, bob: 0 };

  constructor(private readonly spec: FlightSpec, rng: Rng) {
    this.kind = spec.kind;
    this.route = routeOf(spec.route);
    this.flapper = new Flapper(spec.flap, rng);
    this.delay = spec.delay;
  }

  /** Advances `dt` seconds; the pose to draw (opacity 0 while its delay runs), or null once it has left the route. */
  update(dt: number): Pose | null {
    const { spec, flapper } = this;
    if (this.delay > 0) {
      this.delay -= dt;
      return this.pose;
    }
    this.t += dt;
    flapper.update(dt);
    this.u += (spec.speed * dt) / this.route.len;
    if (this.u >= 1) return null;
    const point = this.route.at(this.u);
    const heading = Math.abs(point.dx) < 0.05 ? Math.sign(this.dir ?? 1) : Math.sign(point.dx);
    const dir = (this.dir ?? heading) + (heading - (this.dir ?? heading)) * Math.min(1, dt * 3.2);
    this.dir = dir;
    const pitch = clamp(Math.atan2(point.dy, Math.abs(point.dx) + 0.001) * 57.3 * 0.5, -22, 22) * (dir < 0 ? -1 : 1);
    const wobble = spec.wobble ? Math.sin(this.t * spec.wobble[1] + spec.wobble[2]) * spec.wobble[0] : 0;
    this.pose = {
      x: point.x + spec.offset[0],
      y: point.y + spec.offset[1] + wobble,
      s: lerp(spec.scale[0], spec.scale[1], this.u),
      dir,
      pitch,
      opacity: Math.min(1, this.t / spec.fadeIn),
      k: flapper.k,
      h: flapper.h,
      bob: flapper.bob,
    };
    return this.pose;
  }
}

/* ---------- Species and scheduler ---------- */

/** What one appearance of a species flies. A later stage adds yeco, the landing gull, the cormorants and the whimbrels as more entries (`summer`: only December to February). */
export type Species = { weight: number; summer?: true; spawn: (rng: Rng) => FlightSpec[] };

const GULL_ROUTE = 'M2010 262 C1700 188 1450 292 1150 230 S560 168 -90 250';
const GULL_FLAP: FlapOptions = { beat: 0.4, burst: [2, 4], glide: [1.5, 3], glideK: 0.3, glideH: -12 };

const spawnGulls = (): FlightSpec[] => [
  { kind: 'gaviota', route: GULL_ROUTE, speed: 125, scale: [0.82, 0.86], delay: 0, offset: [0, 0], fadeIn: 0.3, flap: GULL_FLAP },
  { kind: 'gaviota', route: GULL_ROUTE, speed: 125, scale: [0.56, 0.6], delay: 1.3, offset: [0, 30], wobble: [4, 0.9, 1], fadeIn: 0.3, flap: GULL_FLAP },
];

export const SPECIES: Record<string, Species> = {
  gaviota: { weight: 3, spawn: spawnGulls },
};

/** Seconds between appearances (owner, D1), events at once, and the scene time from which no new event starts (the «Atardecer» of the HUD, D2). */
export const GAP: readonly [number, number] = [8, 20];
export const MAX_EVENTS = 2;
export const NEW_EVENT_BEFORE_T = 0.5;

/** A species chosen by weight among the ones not on screen (and in season), or null when none is left. */
export function pickSpecies(rng: Rng, busy: readonly string[], summer: boolean, table: Record<string, Species> = SPECIES): string | null {
  const options = Object.entries(table).filter(([key, species]) => !busy.includes(key) && (!species.summer || summer));
  let r = rng() * options.reduce((sum, [, species]) => sum + species.weight, 0);
  for (const [key, species] of options) {
    r -= species.weight;
    if (r <= 0) return key;
  }
  return null;
}

export type Scheduler = { nextAt: number };

export const newScheduler = (rng: Rng): Scheduler => ({ nextAt: between(rng, GAP) });

/** One tick of the scheduler: when its time comes it picks the species to start (null if the scene is too late, two events run or none is free) and draws the next gap. */
export function stepScheduler(state: Scheduler, input: { clock: number; t: number; busy: readonly string[]; summer: boolean; rng: Rng; table?: Record<string, Species> }): string | null {
  if (input.clock < state.nextAt) return null;
  const key = input.t < NEW_EVENT_BEFORE_T && input.busy.length < MAX_EVENTS ? pickSpecies(input.rng, input.busy, input.summer, input.table) : null;
  state.nextAt = input.clock + between(input.rng, GAP);
  return key;
}
