import { NEW_EVENT_BEFORE_T, Stage, type FlightSpec, type Rng } from '@/lib/hero-birds';
import { HERO_BOATS, boatGeometry, type BoatPlacement } from '@/lib/hero-boats';

/**
 * The gull that lands on the yellow launch (stage lanchas-realistas, T4; S8 «que se pase a posar un ave y luego se vaya», D9 a gull, D10 every
 * 1-2 min for 8-15 s). It flies in on the birds' canvas from off the left edge under the hero copy, glides out over the water past the launch and
 * turns back to land on the rail of the wheelhouse roof facing left, stands there drawn inside the launch (hero-boats.tsx, so it rides the swell and
 * the water's parallax), then takes off low to the left and leaves. Its flights
 * stay left of the swans' water and the HUD and under the hero copy (hero-boat-gull.test.ts). The other birds do not change (S1).
 */

export const BOAT_GULL_EVERY: readonly [number, number] = [60, 120];
export const BOAT_GULL_STAY: readonly [number, number] = [8, 15];

const yellow = HERO_BOATS[0];

/** Where its feet go on the yellow launch's sprite (800 x 382 px): on the rail along the wheelhouse roof, whose top is at rows 40-43 from x 270 to 350. */
export const PERCH_SPRITE = { x: 305, y: 41 } as const;
/** The gull's scale per picture px of the sprite: 2.2 times the launch's own, a little over a third of the roof per body. */
const GULL_PER_SPRITE = 2.2;
/** It lands and stands facing left (-1), back the way it came in. */
export const PERCH_DIR = -1;
/** The canvas that draws it standing (hero-boats.tsx), a square of this many sprite px centred on its feet. */
export const PERCH_BOX = 140;
/** The flying gull's body is this many of its units above the standing one's feet: the arrival ends and the departure starts there. */
export const BODY_ABOVE_FEET = 12;

/** Its feet on the launch, in picture px, its scale, and the side of its canvas in picture px. */
export type Perch = { x: number; y: number; s: number; box: number };

export function perchPoint(at: BoatPlacement): Perch {
  const scale = at.width / yellow.sprite.width;
  return { x: at.x + PERCH_SPRITE.x * scale, y: at.waterline - (yellow.sprite.waterline - PERCH_SPRITE.y) * scale, s: GULL_PER_SPRITE * scale, box: PERCH_BOX * scale };
}

/** The perch of the placement the screen shows, told by the left edge of the launch's box (picture px). */
export function perchFor(left: number): Perch {
  let best: BoatPlacement = yellow.placements[0];
  for (const at of yellow.placements) if (Math.abs(boatGeometry(yellow, at).left - left) < Math.abs(boatGeometry(yellow, best).left - left)) best = at;
  return perchPoint(best);
}

export function boatGullRoutes(p: Perch): { arrival: string; departure: string } {
  const x = p.x;
  const y = p.y - BODY_ABOVE_FEET * p.s;
  return {
    arrival: `M-90 ${y - 205} C150 ${y - 215} ${x + 120} ${y - 150} ${x + 150} ${y - 80} C${x + 165} ${y - 35} ${x + 60} ${y - 2} ${x} ${y}`,
    departure: `M${x} ${y} C${x - 60} ${y - 4} ${x - 120} ${y - 30} ${x - 170} ${y - 60} S-20 ${y - 110} -90 ${y - 120}`,
  };
}

export type BoatGullScheduler = { nextAt: number };

const between = (rng: Rng, [a, b]: readonly [number, number]): number => a + rng() * (b - a);

export const newBoatGullScheduler = (rng: Rng): BoatGullScheduler => ({ nextAt: between(rng, BOAT_GULL_EVERY) });

/** True when a visit starts now: its time came, the launch is on screen and it is not dusk yet (as for every bird); either way the next one is due 60-120 s later. */
export function boatGullDue(state: BoatGullScheduler, input: { clock: number; t: number; launch: boolean; rng: Rng }): boolean {
  if (input.clock < state.nextAt) return false;
  state.nextAt = input.clock + between(input.rng, BOAT_GULL_EVERY);
  return input.launch && input.t < NEW_EVENT_BEFORE_T;
}

/** One visit: glides in braking with its wings up like the gull that lands on the water, stands 8-15 s (`onPerch(true)`, then `false`), and flies off. */
export function startBoatGull(rng: Rng, p: Perch, onPerch: (on: boolean) => void): Stage {
  const stage = new Stage(rng);
  const { arrival, departure } = boatGullRoutes(p);
  const stay = between(rng, BOAT_GULL_STAY);
  const leave: FlightSpec = {
    kind: 'gaviota',
    route: departure,
    speed: 150,
    accel: 1,
    face: PERCH_DIR,
    scale: [p.s, p.s * 0.9],
    delay: 0,
    offset: [0, 0],
    fadeIn: 0.01,
    flap: { mode: 'flap', beat: 0.34 },
    hook: (bird) => {
      if (bird.t > 1.8) bird.flapper.mode = 'auto';
    },
  };
  stage.flight({
    kind: 'gaviota',
    route: arrival,
    speed: 150,
    face: 1,
    scale: [p.s, p.s],
    delay: 0,
    offset: [0, 0],
    fadeIn: 0.3,
    flap: { glide: [2, 3.4] },
    decel: (u) => 1 - 0.68 * smooth((u - 0.72) / 0.28),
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
      onPerch(true);
      stage.script([
        {
          d: stay,
          end: () => {
            onPerch(false);
            stage.flight(leave);
          },
        },
      ]);
    },
  });
  return stage;
}

function smooth(k: number): number {
  const c = Math.max(0, Math.min(1, k));
  return c * c * (3 - 2 * c);
}

/**
 * How much of the live offset of the perch (the launch's swell and the layers' parallax, measured on the page) moves the flying gull: none at first,
 * all of it at touchdown, and back to none early in the departure, so it lands exactly where the standing one is drawn and leaves from there.
 */
export function handover(leg: 'in' | 'out', u: number): number {
  return leg === 'in' ? smooth((u - 0.7) / 0.3) : 1 - smooth(u / 0.3);
}
