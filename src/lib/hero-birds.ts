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
const smooth = (k: number): number => {
  const c = clamp(k, 0, 1);
  return c * c * (3 - 2 * c);
};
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
  /** Starts slow and reaches `speed` after this many seconds (18 % at first). */
  accel?: number;
  /** Multiplies the speed along the route (u in 0..1). */
  decel?: (u: number) => number;
  /** Direction it faces at first (-1 or 1); it turns to the route's heading from there. */
  face?: number;
  /** Called every frame after the bird moved: lets a species change its wing beat, splash or ripple. */
  hook?: (flight: Flight, dt: number, stage: Stage) => void;
  /** Called once when the bird reaches the end of its route. */
  onEnd?: (stage: Stage) => void;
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

let nextId = 0;

export class Flight {
  readonly id = ++nextId;
  readonly kind: string;
  readonly flapper: Flapper;
  /** Seconds flown and the fraction of the route done. */
  t = 0;
  u = 0;
  /** Facing (-1..1, eases between the two sides while it turns) and the last pose drawn. */
  dir: number | null;
  pose: Pose = { x: 0, y: 0, s: 1, dir: 1, pitch: 0, opacity: 0, k: 1, h: 0, bob: 0 };
  private readonly route: Route;
  private delay: number;

  constructor(readonly spec: FlightSpec, rng: Rng, private readonly stage?: Stage) {
    this.kind = spec.kind;
    this.route = routeOf(spec.route);
    this.flapper = new Flapper(spec.flap, rng);
    this.delay = spec.delay;
    this.dir = spec.face ?? null;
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
    let speed = spec.speed;
    if (spec.accel) speed *= lerp(0.18, 1, smooth(this.t / spec.accel));
    if (spec.decel) speed *= spec.decel(this.u);
    this.u += (speed * dt) / this.route.len;
    if (this.stage) spec.hook?.(this, dt, this.stage);
    if (this.u >= 1) {
      if (this.stage) spec.onEnd?.(this.stage);
      return null;
    }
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

/* ---------- Water: floaters, ripples, drops, scripts ---------- */

/** A bird afloat: `(x, y)` is its waterline anchor and `s` its scale; `dx`, `dy`, `r` move it (bobbing, diving) and `vis` fades the reflection and the waterline in. */
export class Floater {
  readonly id = ++nextId;
  dx = 0;
  dy = 0;
  r = 0;
  vis = 0;
  opacity = 1;

  constructor(readonly kind: string, public x: number, public y: number, public s: number, readonly dir: number) {}

  pose(dx: number, dy: number, r: number, vis: number): void {
    this.dx = dx;
    this.dy = dy;
    this.r = r;
    this.vis = vis;
  }
}

/** An expanding ring of the water (an ellipse, 22 % as tall as wide), fading as it grows. */
export class Ripple {
  t = 0;
  rx = 4;
  ry = 0.9;
  opacity = 0.75;
  readonly width: number;

  constructor(readonly x: number, readonly y: number, readonly s: number, readonly life = 1.8) {
    this.width = 1.5 * s;
  }

  update(dt: number): boolean {
    this.t += dt;
    const k = this.t / this.life;
    if (k >= 1) return false;
    this.rx = lerp(4, 32, 1 - Math.pow(1 - k, 2)) * this.s;
    this.ry = this.rx * 0.22;
    this.opacity = 0.75 * (1 - k);
    return true;
  }
}

/** A drop thrown by a splash: it flies up and falls back to the water. */
export class Drop {
  t = 0;
  opacity = 1;
  readonly r: number;
  private readonly vx: number;
  private vy: number;
  private readonly y0: number;

  constructor(public x: number, public y: number, private readonly s: number, dir: number, rng: Rng) {
    this.r = 1.3 * s;
    this.y0 = y;
    this.vx = -dir * between(rng, [20, 60]) * s;
    this.vy = -between(rng, [40, 90]) * s;
  }

  update(dt: number): boolean {
    this.t += dt;
    this.vy += 320 * this.s * dt;
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    if (this.y > this.y0 + 2 || this.t > 0.9) return false;
    this.opacity = 1 - this.t / 0.9;
    return true;
  }
}

/** One step of a script: lasts `d` seconds; `f(k, t, dt)` runs every frame with k in 0..1 (and once with 1 at the end). */
export type Phase = { d: number; start?: () => void; f?: (k: number, t: number, dt: number) => void; end?: () => void };

export class Script {
  private i = 0;
  private t = 0;

  constructor(private readonly phases: readonly Phase[], readonly floater?: Floater) {
    this.phases[0]?.start?.();
  }

  update(dt: number): boolean {
    let phase = this.phases[this.i];
    this.t += dt;
    while (phase && this.t >= phase.d) {
      phase.f?.(1, phase.d, dt);
      phase.end?.();
      this.t -= phase.d;
      this.i++;
      phase = this.phases[this.i];
      phase?.start?.();
    }
    if (!phase) return false;
    phase.f?.(this.t / phase.d, this.t, dt);
    return true;
  }
}

/** Everything one appearance puts on screen: flights, scripted floaters, and the ripples and drops they make. It ends when no flight or script is left. */
export class Stage {
  readonly flights: Flight[] = [];
  readonly floaters: Floater[] = [];
  ripples: Ripple[] = [];
  drops: Drop[] = [];
  private scripts: Script[] = [];

  constructor(readonly rng: Rng) {}

  flight(spec: FlightSpec): Flight {
    const flight = new Flight(spec, this.rng, this);
    this.flights.push(flight);
    return flight;
  }

  script(phases: readonly Phase[], floater?: Floater): void {
    this.scripts.push(new Script(phases, floater));
    if (floater) this.floaters.push(floater);
  }

  ripple(x: number, y: number, s: number, life?: number): void {
    this.ripples.push(new Ripple(x, y, s, life));
  }

  splash(x: number, y: number, s: number, dir: number, n = 3): void {
    for (let i = 0; i < n; i++) this.drops.push(new Drop(x + between(this.rng, [-3, 3]) * s, y, s, dir, this.rng));
  }

  update(dt: number): boolean {
    for (const flight of [...this.flights]) if (!flight.update(dt)) this.flights.splice(this.flights.indexOf(flight), 1);
    for (const script of [...this.scripts]) {
      if (script.update(dt)) continue;
      this.scripts.splice(this.scripts.indexOf(script), 1);
      if (script.floater) this.floaters.splice(this.floaters.indexOf(script.floater), 1);
    }
    this.ripples = this.ripples.filter((ripple) => ripple.update(dt));
    this.drops = this.drops.filter((drop) => drop.update(dt));
    return this.flights.length + this.scripts.length > 0;
  }
}

/* ---------- Species and scheduler ---------- */

/** What one appearance of a species puts on stage: the flights it returns, plus scripts it adds itself. \`summer\`: only December to February. */
export type Species = { weight: number; summer?: true; spawn: (rng: Rng, stage: Stage) => FlightSpec[] };

/** A new appearance: the species' stage with its flights already on it. */
export function startEvent(species: Species, rng: Rng): Stage {
  const stage = new Stage(rng);
  for (const spec of species.spawn(rng, stage)) stage.flight(spec);
  return stage;
}

/** Austral summer, by the month of Ancud (1-12): December to February (owner, D4). */
export const isAustralSummer = (month: number): boolean => month === 12 || month <= 2;

/**
 * Water points, in picture units. The prototype drew them for the whole picture (yeco at x 318/404, the landing at x 1796) but the hero crops it: it shows x 371-1674 at 1440 x 900,
 * 504-1589 at 1024 x 768 and 623-1534 on phones. These are open water inside x 640-1500, below the piles and the launches (y > 665) and, at the three sizes, clear of the
 * controls (the HUD covers x 706-1339 below y 725 at 1440, 780-1312 below y 702 at 1024; on phones it is under the picture) and of the swans (x 600-900, y 690-730).
 */
export const YECO_WATER = { a: { x: 1440, y: 745 }, b: { x: 1385, y: 733 } } as const;
export const GULL_WATER = { x: 1440, y: 790 } as const;

const GULL_ROUTE = 'M2010 262 C1700 188 1450 292 1150 230 S560 168 -90 250';
const GULL_FLAP: FlapOptions = { beat: 0.4, burst: [2, 4], glide: [1.5, 3], glideK: 0.3, glideH: -12 };

const spawnGulls = (): FlightSpec[] => [
  { kind: 'gaviota', route: GULL_ROUTE, speed: 125, scale: [0.82, 0.86], delay: 0, offset: [0, 0], fadeIn: 0.3, flap: GULL_FLAP },
  { kind: 'gaviota', route: GULL_ROUTE, speed: 125, scale: [0.56, 0.6], delay: 1.3, offset: [0, 30], wobble: [4, 0.9, 1], fadeIn: 0.3, flap: GULL_FLAP },
];

/** Yeco: surfaces, floats, dives with a hop, reappears, floats, then runs on the water (splashing) and takes off to the sky. */
function spawnYeco(_rng: Rng, stage: Stage): FlightSpec[] {
  const { a, b } = YECO_WATER;
  const fl = new Floater('yeco', a.x, a.y, depth(a.y), 1);
  let rippled = false;
  const takeoff = (): void => {
    let splashIn = 0;
    let rippleIn = 0;
    stage.flight({
      kind: 'yeco',
      route: `M${b.x} ${b.y - 3} L${b.x + 104} ${b.y - 8} C${b.x + 163} ${b.y - 12} ${b.x + 219} ${b.y - 51} ${b.x + 235} ${b.y - 125} C${b.x + 255} ${b.y - 213} ${b.x + 245} ${b.y - 303} ${b.x + 185} ${b.y - 363} C${b.x + 85} ${b.y - 443} ${b.x - 145} ${b.y - 543} ${b.x - 335} ${b.y - 613} L${b.x - 415} ${b.y - 803}`,
      speed: 190,
      accel: 1.6,
      face: 1,
      scale: [fl.s * 0.95, 0.36],
      delay: 0,
      offset: [0, 0],
      fadeIn: 0.3,
      flap: { beat: 0.17, mode: 'flap', down: -0.85 },
      hook: (bird, dt) => {
        if (bird.t > 1.8) bird.flapper.beat = 0.26;
        if (bird.t < 1.5 && bird.t > 0.05) {
          const { x, y, s } = bird.pose;
          const dir = (bird.dir ?? 1) > 0 ? 1 : -1;
          splashIn -= dt;
          if (splashIn <= 0) {
            splashIn = 0.07;
            stage.splash(x - dir * 7 * s, y + 5 * s, s, dir, 2);
          }
          rippleIn -= dt;
          if (rippleIn <= 0) {
            rippleIn = 0.24;
            stage.ripple(x, y + 5 * s, s * 0.55, 1.1);
          }
        }
      },
    });
  };
  stage.script(
    [
      { d: 1, start: () => stage.ripple(a.x, a.y, fl.s), f: (k) => { const e = smooth(k); fl.pose(0, lerp(24, 0, e), lerp(-14, 0, e), e); } },
      { d: 3.4, f: (_k, t) => fl.pose(Math.sin(t * 0.7) * 2.4, Math.sin(t * 2.2) * 0.7, Math.sin(t * 1.6) * 2.2, 1) },
      {
        d: 1.15,
        start: () => { rippled = false; },
        f: (k) => {
          const hop = k < 0.32 ? -Math.sin((k / 0.32) * Math.PI) * 5 : 0;
          const dk = smooth((k - 0.22) / 0.78);
          fl.pose(dk * 16, hop + dk * 36, dk * 62, 1 - dk);
          if (k > 0.5 && !rippled) {
            rippled = true;
            stage.ripple(a.x + 14 * fl.s, a.y, fl.s);
            stage.splash(a.x + 14 * fl.s, a.y, fl.s, 1, 2);
          }
        },
      },
      { d: 2.4, start: () => { fl.opacity = 0; }, end: () => { fl.x = b.x; fl.y = b.y; fl.s = depth(b.y); } },
      { d: 0.9, start: () => { fl.opacity = 1; stage.ripple(b.x, b.y, fl.s); }, f: (k) => { const e = smooth(k); fl.pose(0, lerp(26, 0, e), lerp(-18, 0, e), e); } },
      { d: 2.3, f: (_k, t) => fl.pose(Math.sin(t * 0.8) * 1.6, Math.sin(t * 2.4) * 0.7, Math.sin(t * 1.9) * 2, 1) },
      { d: 0.35, start: takeoff, f: (k) => { fl.opacity = 1 - k; } },
    ],
    fl,
  );
  return [];
}

/** Gull that lands: glides down, brakes with its wings up, lands with a splash and rings, floats about 5 s and flies off. */
function spawnLanding(_rng: Rng, stage: Stage): FlightSpec[] {
  const L = GULL_WATER;
  const sL = depth(L.y);
  const out = (): void => {
    let splashIn = 0;
    stage.flight({
      kind: 'gaviota',
      route: `M${L.x} ${L.y - 4} C${L.x + 120} ${L.y - 4} ${L.x + 300} ${L.y - 26} ${L.x + 350} ${L.y - 86} C${L.x + 400} ${L.y - 166} ${L.x + 350} ${L.y - 266} ${L.x + 240} ${L.y - 366} C1500 300 1000 185 -90 140`,
      speed: 150,
      accel: 1,
      face: -1,
      scale: [sL * 0.92, 0.52],
      delay: 0,
      offset: [0, 0],
      fadeIn: 0.3,
      flap: { mode: 'flap', beat: 0.34 },
      hook: (bird, dt) => {
        if (bird.t > 1.8) bird.flapper.mode = 'auto';
        if (bird.t < 0.7 && bird.t > 0.05) {
          splashIn -= dt;
          if (splashIn <= 0) {
            splashIn = 0.1;
            stage.splash(bird.pose.x, bird.pose.y + 5 * bird.pose.s, bird.pose.s, 1, 2);
          }
        }
      },
    });
  };
  const floatThen = (): void => {
    const fl = new Floater('gaviota', L.x, L.y, sL * 0.95, -1);
    stage.script(
      [
        { d: 0.5, f: (k) => { const e = smooth(k); fl.pose(0, lerp(-6, 0, e), lerp(-8, 0, e), e); } },
        { d: 4.6, f: (_k, t) => fl.pose(Math.sin(t * 0.6) * 1.5, Math.sin(t * 2) * 0.8, Math.sin(t * 1.4) * 2.5, 1) },
        { d: 0.3, start: out, f: (k) => { fl.opacity = 1 - k; } },
      ],
      fl,
    );
  };
  return [
    {
      kind: 'gaviota',
      route: `M2010 150 C1960 330 1900 560 1830 690 Q1800 760 1720 780 L${L.x} ${L.y}`,
      speed: 150,
      face: -1,
      scale: [0.5, sL * 0.92],
      delay: 0,
      offset: [0, 0],
      fadeIn: 0.3,
      flap: { glide: [2, 3.4] },
      decel: (u) => lerp(1, 0.32, smooth((u - 0.72) / 0.28)),
      hook: (bird) => {
        const f = bird.flapper;
        if (bird.u > 0.76 && bird.u <= 0.9) {
          f.mode = 'hold';
          f.glideK = 0.95;
          f.glideH = 8;
        } else if (bird.u > 0.9) {
          f.mode = 'flap';
          f.up = 1;
          f.down = 0.25;
          f.beat = 0.45;
        }
      },
      onEnd: () => {
        stage.ripple(L.x, L.y, sL);
        stage.ripple(L.x - 6, L.y, sL * 0.7, 1.3);
        stage.splash(L.x, L.y, sL, -1, 4);
        floatThen();
      },
    },
  ];
}

/** Five imperial cormorants in a line, skimming the water from right to left with a steady beat. The prototype's route runs at y 752, behind the controls at 1440: it is lifted to y 672. */
function spawnImperial(rng: Rng): FlightSpec[] {
  const route = 'M2010 672 C1600 662 1300 692 1000 678 C700 666 400 688 -90 672';
  return Array.from({ length: 5 }, (_, i) => ({
    kind: 'imperial',
    route,
    speed: 165,
    scale: [0.58, 0.6] as const,
    delay: i * 0.55 + between(rng, [0, 0.15]),
    offset: [0, between(rng, [-6, 6])] as const,
    wobble: [2, 1.3, i] as const,
    fadeIn: 0.3,
    flap: { beat: between(rng, [0.23, 0.27]), mode: 'flap', down: -0.85 } satisfies FlapOptions,
  }));
}

/**
 * Nine whimbrels in a V (one leader, four ranks of two), high across the sky. The prototype's route crossed the hero copy on the left;
 * the owner chose (2026-12-23) to keep them in the free sky: they come in over the top, above the copy, and cross the Corcovado to the right edge.
 */
function spawnWhimbrels(rng: Rng): FlightSpec[] {
  const route = 'M820 -70 C1100 70 1500 150 2060 110';
  const ranks = [[0, 0], [1, -1], [1, 1], [2, -1], [2, 1], [3, -1], [3, 1], [4, -1], [4, 1]] as const;
  return ranks.map(([rank, side]) => ({
    kind: 'zarapito',
    route,
    speed: 115,
    scale: [0.36, 0.36] as const,
    delay: rank * 0.36 + between(rng, [0, 0.08]),
    offset: [0, side * rank * 11] as const,
    wobble: [1.6, 0.7, rank * 2 + side] as const,
    fadeIn: 0.3,
    flap: { beat: between(rng, [0.28, 0.32]), mode: 'flap' } satisfies FlapOptions,
  }));
}

export const SPECIES: Record<string, Species> = {
  gaviota: { weight: 3, spawn: spawnGulls },
  yeco: { weight: 2.2, spawn: spawnYeco },
  posarse: { weight: 1.5, spawn: spawnLanding },
  imperial: { weight: 1.5, spawn: spawnImperial },
  zarapitos: { weight: 1, summer: true, spawn: spawnWhimbrels },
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
