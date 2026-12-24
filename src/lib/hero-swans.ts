/**
 * Engine of the hero's black-necked swans (stage A2 · Cisnes con acciones, odd/tasks/aves-a2-cisnes.md in the resources repo): pure math, no DOM,
 * no clock of its own. A port of the owner-approved prototype (odd/backlog/aves-ejemplos/cisnes.html): the big swan swims a stretch of water and
 * turns at its ends with foreshortening (never swimming backwards), the small one follows it with a delay, both rock with the swell and leave a V wake.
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
const SWIM: Neck = { c1: [11, -8], c2: [-5, -21], h: [7, -22], a: 0 };

/** The big swan's stretch of water (x) on wide screens and on phones, whose crop shows the picture from about x 623. */
export const SWAN_RANGE = { wide: [640, 880], phone: [700, 880] } as const satisfies Record<string, readonly [number, number]>;
const SPEED = 9;
const TURN_SECONDS = 1.7;

/** What the canvas needs to draw a swan: where it is, its signed width (`sx`, foreshortened in a turn), the swell, the neck and the wake. */
export type SwanPose = { x: number; y: number; s: number; dir: number; sx: number; bob: number; roll: number; neck: Neck; wake: number; dash: number };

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

  startTurn(): void {
    this.turn ??= { from: this.dir, t: 0 };
  }

  step(dt: number): void {
    this.t += dt;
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

  pose(): SwanPose {
    const { t, phase: p } = this;
    const bob = Math.sin(t * 1.25 + p) * 0.9;
    const roll = Math.sin(t * 0.8 + p) * 1.3;
    // A slight nod of the head while swimming.
    const nod: Point = [Math.sin(t * 2.3 + p) * 0.7, Math.sin(t * 2.3 + p + 1) * 0.5];
    const neck: Neck = { c1: SWIM.c1, c2: [SWIM.c2[0] + nod[0] * 0.5, SWIM.c2[1] + nod[1] * 0.5], h: [SWIM.h[0] + nod[0], SWIM.h[1] + nod[1]], a: SWIM.a };
    const wake = clamp(Math.abs(this.v) / SPEED, 0, 1) * 0.6 * (this.turn ? 0.4 : 1);
    return { x: this.x, y: this.y, s: this.s, dir: this.dir, sx: this.sx, bob, roll, neck, wake, dash: this.dist * 1.6 };
  }
}

/** The pair: the big swan leads along its stretch, the small one follows it about 46 units behind and 16 lower. */
export class SwanPair {
  readonly lead: Swan;
  readonly foll: Swan;
  range: readonly [number, number];

  constructor(rng: Rng, range: readonly [number, number] = SWAN_RANGE.wide) {
    this.range = range;
    this.lead = new Swan({ x: 760, y: 690, dir: 1, s: 0.9, phase: rng() * 6 });
    this.foll = new Swan({ x: 712, y: 707, dir: 1, s: 0.74, phase: rng() * 6 });
  }

  step(dt: number): void {
    if (dt <= 0) return;
    const { lead, foll } = this;
    const v = SPEED * (lead.turning ? 0.15 : 1) * lead.dir;
    lead.x += v * dt;
    lead.v = v;
    const [from, to] = this.range;
    if (!lead.turning && ((lead.dir > 0 && lead.x >= to) || (lead.dir < 0 && lead.x <= from))) lead.startTurn();
    lead.y = 690 + Math.sin(lead.x / 60) * 3;

    const k = Math.min(1, dt * 0.45);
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

    lead.step(dt);
    foll.step(dt);
  }

  poses(): [SwanPose, SwanPose] {
    return [this.lead.pose(), this.foll.pose()];
  }
}
