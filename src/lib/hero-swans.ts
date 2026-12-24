/**
 * Engine of the hero's black-necked swans (stage A2 · Cisnes con acciones, odd/tasks/aves-a2-cisnes.md in the resources repo): pure math, no DOM,
 * no clock of its own. A port of the owner-approved prototype (odd/backlog/aves-ejemplos/cisnes.html): the big swan swims a stretch of water and
 * turns at its ends with foreshortening (never swimming backwards), the small one follows it with a delay, both rock with the swell and leave a V wake.
 * Every 15 to 35 s one of them feeds (rings on the water), stretches its wings or preens; from September to February a chick rides on the big one.
 * `hero-birds.tsx` draws them on the birds' canvas. Coordinates are the hero picture's (1921 × 819).
 */
import type { Rng } from '@/lib/hero-birds';

const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));
const lerp = (a: number, b: number, k: number): number => a + (b - a) * k;
const smooth = (k: number): number => {
  const c = clamp(k, 0, 1);
  return c * c * (3 - 2 * c);
};

type Point = readonly [number, number];
/** A neck: two Bézier controls and the head, relative to the base of the neck, and the head's angle in degrees. */
export type Neck = { c1: Point; c2: Point; h: Point; a: number };
/** Base of the neck on the body, facing +x with the waterline at y = 0. */
export const NECK_BASE: Point = [14, -8];

export type SwanAction = 'feed' | 'stretch' | 'preen';
const NECKS: Record<'swim' | SwanAction, Neck> = {
  swim: { c1: [11, -8], c2: [-5, -21], h: [7, -22], a: 0 },
  feed: { c1: [12, -4], c2: [22, -4], h: [22, 12], a: 75 },
  preen: { c1: [4, -17], c2: [-14, -16], h: [-15, -4], a: 165 },
  stretch: { c1: [6, -12], c2: [-1, -27], h: [6, -31], a: -10 },
};
const mixPoint = (p: Point, q: Point, k: number): Point => [lerp(p[0], q[0], k), lerp(p[1], q[1], k)];
const mixNeck = (p: Neck, q: Neck, k: number): Neck => ({ c1: mixPoint(p.c1, q.c1, k), c2: mixPoint(p.c2, q.c2, k), h: mixPoint(p.h, q.h, k), a: lerp(p.a, q.a, k) });

/** Seconds of each action: easing in, holding, easing out. */
export const ACTION_SECONDS: Record<SwanAction, readonly [number, number, number]> = { feed: [1, 2.4, 1.1], stretch: [0.8, 1.8, 0.9], preen: [0.9, 3, 0.9] };
/** Seconds between two actions (owner, 2026-12-24: «Cada 15 a 35 s»; the prototype's demo used 6-12 s). */
export const ACTION_GAP: readonly [number, number] = [15, 35];
/** Feeding is the most common, as in the prototype. */
const ACTIONS: readonly SwanAction[] = ['feed', 'feed', 'preen', 'stretch'];

/** The chick rides on the big swan in the austral spring and summer, September to February (owner, 2026-12-24), by the month of Ancud. */
export const isChickSeason = (month: number): boolean => month >= 9 || month <= 2;

/** The big swan's stretch of water (x) on wide screens and on phones, whose crop shows the picture from about x 623. */
export const SWAN_RANGE = { wide: [640, 880], phone: [700, 880] } as const satisfies Record<string, readonly [number, number]>;
const SPEED = 9;
const TURN_SECONDS = 1.7;

/** A ring on the water where a swan dips its head or beats its wings: it grows and fades out. */
export class SwanRipple {
  t = 0;
  rx = 3;
  ry = 0.72;
  opacity = 0.8;
  readonly width: number;

  constructor(readonly x: number, readonly y: number, readonly s: number, readonly life = 2) {
    this.width = 1.2 * s;
    this.rx = 3 * s;
    this.ry = this.rx * 0.24;
  }

  update(dt: number): boolean {
    this.t += dt;
    const k = this.t / this.life;
    if (k >= 1) return false;
    this.rx = lerp(3, 26, 1 - Math.pow(1 - k, 2)) * this.s;
    this.ry = this.rx * 0.24;
    this.opacity = 0.8 * (1 - k);
    return true;
  }
}

/**
 * What the canvas needs to draw a swan: where it is, its signed width (`sx`, foreshortened in a turn), the swell, the neck, the wings
 * (`wing` in degrees, `farWing` the far wing's opacity), the lift out of the water, the chick and the wake.
 */
export type SwanPose = {
  x: number;
  y: number;
  s: number;
  dir: number;
  sx: number;
  bob: number;
  roll: number;
  lift: number;
  neck: Neck;
  wing: number;
  farWing: number;
  chick: boolean;
  chickHead: number;
  wake: number;
  dash: number;
};

type Emit = (x: number, y: number, s: number, life?: number) => void;

export class Swan {
  x: number;
  y: number;
  dir: number;
  readonly s: number;
  readonly phase: number;
  t = 0;
  v = 0;
  dist = 0;
  sx: number;
  /** Seconds the small swan has been swimming against its facing; after half a second it turns. */
  wrong = 0;
  private turn: { from: number; t: number } | null = null;
  private act: { kind: SwanAction; t: number; dipped: boolean; risen: boolean } | null = null;
  /** The action's shape at the last step: how far into it (0-1), the head's jitter, the wings, the lift and the tilt. */
  private look = { mix: 0, extra: [0, 0] as Point, wing: 0, farWing: 0, lift: 0, tilt: 0, neck: NECKS.swim };

  constructor(o: { x: number; y: number; dir: number; s: number; phase: number }) {
    this.x = o.x;
    this.y = o.y;
    this.dir = o.dir;
    this.s = o.s;
    this.phase = o.phase;
    this.sx = o.dir;
  }

  get turning(): boolean {
    return this.turn !== null;
  }

  /** Swimming against its facing for a moment (the small swan before it notices and turns). */
  get unsure(): boolean {
    return this.wrong > 0;
  }

  get action(): SwanAction | null {
    return this.act?.kind ?? null;
  }

  /** Seconds into the current action (0 on the step it started). */
  get actionTime(): number {
    return this.act?.t ?? 0;
  }

  startTurn(): void {
    this.turn ??= { from: this.dir, t: 0 };
  }

  /** Starts an action unless the swan is already in one. */
  start(kind: SwanAction): boolean {
    if (this.act) return false;
    this.act = { kind, t: 0, dipped: false, risen: false };
    return true;
  }

  /** Where a point of the swan (in its own units, facing +x) is on the picture. */
  private worldX(lx: number): number {
    return this.x + this.sx * this.s * lx;
  }

  step(dt: number, emit: Emit = () => {}): void {
    this.t += dt;
    this.stepAction(dt, emit);
    if (this.turn) {
      this.turn.t += dt;
      const k = clamp(this.turn.t / TURN_SECONDS, 0, 1);
      // The width goes through a narrow side view (16%) instead of an instant mirror.
      this.sx = (k < 0.5 ? this.turn.from : -this.turn.from) * Math.max(0.16, Math.abs(Math.cos(Math.PI * smooth(k))));
      if (k >= 1) {
        this.dir = -this.turn.from;
        this.turn = null;
        this.sx = this.dir;
      }
    }
    this.dist += Math.abs(this.v) * dt;
  }

  private stepAction(dt: number, emit: Emit): void {
    const a = this.act;
    if (!a) {
      this.look = { mix: 0, extra: [0, 0], wing: 0, farWing: 0, lift: 0, tilt: 0, neck: NECKS.swim };
      return;
    }
    a.t += dt;
    const [ease, hold, out] = ACTION_SECONDS[a.kind];
    const mix = a.t < ease ? smooth(a.t / ease) : a.t < ease + hold ? 1 : smooth(1 - (a.t - ease - hold) / out);
    const holding = a.t > ease && a.t < ease + hold;
    const neck = mixNeck(NECKS.swim, NECKS[a.kind], mix);
    const look = { mix, extra: [0, 0] as Point, wing: 0, farWing: 0, lift: 0, tilt: 0, neck };
    const { t } = this;
    if (a.kind === 'feed') {
      if (holding) look.extra = [Math.sin(t * 5) * 1.2, Math.sin(t * 3.3)];
      const hx = this.worldX(NECK_BASE[0] + neck.h[0]);
      // Rings where the head goes in (a big and a small one) and where it comes out.
      if (!a.dipped && mix > 0.55) {
        a.dipped = true;
        emit(hx, this.y + 1, this.s);
        emit(hx, this.y + 1, this.s * 0.6, 1.4);
      }
      if (a.dipped && !a.risen && a.t > ease + hold && mix < 0.6) {
        a.risen = true;
        emit(hx, this.y + 1, this.s * 0.8, 1.6);
      }
      look.tilt = 4 * mix;
    } else if (a.kind === 'stretch') {
      // Opens both wings, gives a couple of beats and folds them.
      look.wing = 58 * mix + (holding ? Math.sin((a.t - ease) * 13) * 14 : 0);
      look.farWing = mix;
      look.lift = -2.4 * mix;
      look.tilt = -5 * mix;
      if (holding && !a.dipped) {
        a.dipped = true;
        emit(this.x, this.y + 1, this.s * 1.1, 1.8);
      }
    } else {
      // Preens: short pecks with the head on its back.
      if (holding) look.extra = [Math.sin(t * 9) * 1.4, Math.cos(t * 7) * 0.9];
      look.tilt = 2 * mix;
      look.wing = 8 * mix;
    }
    this.look = look;
    if (a.t >= ease + hold + out) this.act = null;
  }

  pose(chick = false): SwanPose {
    const { t, phase: p, look } = this;
    const bob = Math.sin(t * 1.25 + p) * 0.9;
    const roll = Math.sin(t * 0.8 + p) * 1.3 + look.tilt;
    // A slight nod of the head while swimming, gone while busy with an action.
    const swimK = 1 - look.mix;
    const nod: Point = [Math.sin(t * 2.3 + p) * 0.7 * swimK, Math.sin(t * 2.3 + p + 1) * 0.5 * swimK];
    const n = look.neck;
    const neck: Neck = {
      c1: n.c1,
      c2: [n.c2[0] + nod[0] * 0.5, n.c2[1] + nod[1] * 0.5],
      h: [n.h[0] + look.extra[0] + nod[0], n.h[1] + look.extra[1] + nod[1]],
      a: n.a,
    };
    const wake = clamp(Math.abs(this.v) / SPEED, 0, 1) * 0.6 * (this.turn ? 0.4 : 1);
    const chickHead = Math.sin(t * 1.7 + p) * 8 - look.wing * 0.2;
    return { x: this.x, y: this.y, s: this.s, dir: this.dir, sx: this.sx, bob, roll, lift: look.lift, neck, wing: look.wing, farWing: look.farWing, chick, chickHead, wake, dash: this.dist * 1.6 };
  }
}

/**
 * The pair: the big swan leads along its stretch, the small one follows it about 46 units behind and 16 lower. Every 15-35 s one swan that is
 * neither busy nor turning starts an action; a busy swan slows the pair. The rings they make live here, and `chick` puts the chick on the big one.
 */
export class SwanPair {
  readonly lead: Swan;
  readonly foll: Swan;
  range: readonly [number, number];
  chick = false;
  ripples: SwanRipple[] = [];
  /** Rings made in the last step. */
  newRipples = 0;
  private clock = 0;
  private nextAt: number;
  private readonly emit: Emit = (x, y, s, life) => {
    this.ripples.push(new SwanRipple(x, y, s, life));
    this.newRipples++;
  };

  constructor(private readonly rng: Rng, range: readonly [number, number] = SWAN_RANGE.wide) {
    this.range = range;
    this.lead = new Swan({ x: 760, y: 690, dir: 1, s: 0.9, phase: rng() * 6 });
    this.foll = new Swan({ x: 712, y: 707, dir: 1, s: 0.74, phase: rng() * 6 });
    this.nextAt = this.gap();
  }

  private gap(): number {
    return ACTION_GAP[0] + this.rng() * (ACTION_GAP[1] - ACTION_GAP[0]);
  }

  /** Starts an action on swan 0 (big) or 1 (small) now; false if it is already in one. */
  start(index: 0 | 1, kind: SwanAction): boolean {
    return (index === 0 ? this.lead : this.foll).start(kind);
  }

  step(dt: number): void {
    if (dt <= 0) return;
    const { lead, foll } = this;
    this.newRipples = 0;
    this.clock += dt;
    const v = SPEED * (lead.action ? 0.25 : 1) * (lead.turning ? 0.15 : 1) * lead.dir;
    lead.x += v * dt;
    lead.v = v;
    const [from, to] = this.range;
    if (!lead.turning && ((lead.dir > 0 && lead.x >= to) || (lead.dir < 0 && lead.x <= from))) lead.startTurn();
    lead.y = 690 + Math.sin(lead.x / 60) * 3;

    const k = Math.min(1, dt * (foll.action ? 0.15 : 0.45));
    const nx = lerp(foll.x, lead.x - lead.dir * 46, k);
    foll.v = (nx - foll.x) / dt;
    foll.x = nx;
    foll.y = lerp(foll.y, lead.y + 16, k);
    // 0.3 and not the prototype's 1.2: above it the small swan drifted slowly backwards for a moment before turning.
    if (!foll.turning && Math.abs(foll.v) > 0.3 && Math.sign(foll.v) !== foll.dir) {
      foll.wrong += dt;
      if (foll.wrong > 0.5) {
        foll.startTurn();
        foll.wrong = 0;
      }
    } else foll.wrong = 0;

    lead.step(dt, this.emit);
    foll.step(dt, this.emit);
    this.ripples = this.ripples.filter((ripple) => ripple.update(dt));

    if (this.clock >= this.nextAt) {
      const free = [lead, foll].filter((swan) => !swan.action && !swan.turning);
      if (free.length > 0) {
        const swan = free[Math.floor(this.rng() * free.length)]!;
        swan.start(ACTIONS[Math.floor(this.rng() * ACTIONS.length)]!);
      }
      this.nextAt = this.clock + this.gap();
    }
  }

  poses(): [SwanPose, SwanPose] {
    return [this.lead.pose(this.chick), this.foll.pose(false)];
  }
}
