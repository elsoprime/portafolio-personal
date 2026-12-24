import { describe, expect, it } from 'vitest';
import { ACTION_GAP, ACTION_SECONDS, SWAN_RANGE, SwanPair, isChickSeason, type SwanAction } from '@/lib/hero-swans';
import { mulberry32 } from '@/lib/hero-birds';

/** Runs the pair for `seconds` in steps of 1/60 s and hands every step to `each`. */
function run(pair: SwanPair, seconds: number, each?: (pair: SwanPair) => void): void {
  for (let i = 0; i < seconds * 60; i++) {
    pair.step(1 / 60);
    each?.(pair);
  }
}

describe('swans (stage A2, T1: the pair of cisnes.html)', () => {
  it('replays the same swim with the same seed', () => {
    const a = new SwanPair(mulberry32(7));
    const b = new SwanPair(mulberry32(7));
    run(a, 40);
    run(b, 40);
    expect(a.poses()).toEqual(b.poses());
  });

  it('starts as the prototype: the big swan leads at x 760, y 690, the small one behind it at 712, 707', () => {
    const [lead, foll] = new SwanPair(mulberry32(1)).poses();
    expect(lead).toMatchObject({ x: 760, y: 690, s: 0.9, dir: 1 });
    expect(foll).toMatchObject({ x: 712, y: 707, s: 0.74, dir: 1 });
  });

  it('the big swan swims at 9 units/s and turns at the ends of its stretch (x 640-880), never leaving it by more than its turn', () => {
    const pair = new SwanPair(mulberry32(3));
    const before = pair.lead.x;
    pair.step(1);
    expect(pair.lead.x - before).toBeCloseTo(9, 5);
    let min = Infinity;
    let max = -Infinity;
    run(pair, 200, (p) => {
      min = Math.min(min, p.lead.x);
      max = Math.max(max, p.lead.x);
    });
    // A turn takes 1.7 s at 15% of the speed: about 2.3 units past the end.
    expect(min).toBeGreaterThan(SWAN_RANGE.wide[0] - 3);
    expect(max).toBeLessThan(SWAN_RANGE.wide[1] + 3);
    expect(min).toBeLessThan(SWAN_RANGE.wide[0] + 1);
    expect(max).toBeGreaterThan(SWAN_RANGE.wide[1] - 1);
  });

  it('on phones the stretch is x 700-880, inside the visible picture with the small swan behind', () => {
    const pair = new SwanPair(mulberry32(3), SWAN_RANGE.phone);
    let min = Infinity;
    run(pair, 200, (p) => {
      for (const pose of p.poses()) min = Math.min(min, pose.x - 23 * pose.s);
    });
    // The phone crop shows the picture from about x 623.
    expect(min).toBeGreaterThan(630);
  });

  it('turns with foreshortening, not a mirror: the width shrinks to 16% and grows back on the other side in 1.7 s', () => {
    const pair = new SwanPair(mulberry32(5));
    while (!pair.lead.turning) pair.step(1 / 60);
    const widths: number[] = [];
    let time = 0;
    while (pair.lead.turning) {
      pair.step(1 / 60);
      time += 1 / 60;
      widths.push(pair.poses()[0]!.sx);
    }
    expect(time).toBeCloseTo(1.7, 1);
    expect(Math.min(...widths.map(Math.abs))).toBeGreaterThanOrEqual(0.16 - 1e-9);
    expect(Math.min(...widths.map(Math.abs))).toBeLessThan(0.2);
    expect(Math.sign(widths[0]!)).toBe(-Math.sign(widths[widths.length - 1]!));
  });

  it('the head always points where the swan swims (no swimming backwards, H1)', () => {
    const pair = new SwanPair(mulberry32(11));
    let last = pair.poses();
    let wasTurning = [false, false];
    let checked = 0;
    run(pair, 240, (p) => {
      const now = p.poses();
      const swans = [p.lead, p.foll];
      for (const i of [0, 1]) {
        const swan = swans[i]!;
        const moved = now[i]!.x - last[i]!.x;
        // The small swan gets half a second to notice and starts its own turn; the step a turn ends in still drifts the old way.
        if (!swan.turning && !wasTurning[i] && !swan.unsure && Math.abs(moved) > 0.01) {
          expect(Math.sign(moved), `swan ${i} at x ${now[i]!.x.toFixed(1)}`).toBe(now[i]!.dir);
          checked++;
        }
      }
      last = now;
      wasTurning = swans.map((swan) => swan.turning);
    });
    expect(checked).toBeGreaterThan(10_000);
  });

  it('the small swan follows the big one with a delay: 46 units behind plus its lag (about 66 while swimming) and 16 lower', () => {
    const pair = new SwanPair(mulberry32(2));
    run(pair, 6);
    const [lead, foll] = pair.poses();
    expect(lead!.x - foll!.x).toBeGreaterThan(56);
    expect(lead!.x - foll!.x).toBeLessThan(70);
    expect(foll!.y - lead!.y).toBeGreaterThan(12);
    expect(foll!.y - lead!.y).toBeLessThan(20);
  });

  it('rocks with the swell and leaves a V wake while swimming, fainter in a turn', () => {
    const pair = new SwanPair(mulberry32(4));
    const bobs = new Set<string>();
    run(pair, 6, (p) => bobs.add(p.poses()[0]!.bob.toFixed(2)));
    expect(bobs.size).toBeGreaterThan(20);
    const swimming = pair.poses()[0]!.wake;
    expect(swimming).toBeCloseTo(0.6, 2);
    while (!pair.lead.turning) pair.step(1 / 60);
    pair.step(0.5);
    expect(pair.poses()[0]!.wake).toBeLessThan(0.2);
  });

  it('a pair that never stepped is the still frame for reduced motion: same pose every time', () => {
    expect(new SwanPair(mulberry32(9)).poses()).toEqual(new SwanPair(mulberry32(9)).poses());
  });

  it('a swan never drifts against its facing for long: under 1.8 s and 4 units (small) and 1.3 units (big)', () => {
    const pair = new SwanPair(mulberry32(11));
    let ft = 0, fd = 0, ld = 0, maxT = 0, maxD = 0, maxL = 0;
    for (let i = 0; i < 600 * 60; i++) {
      const [b0, f0] = pair.poses();
      pair.step(1 / 60);
      const [b1, f1] = pair.poses();
      const mf = f1.x - f0.x;
      const mb = b1.x - b0.x;
      if (Math.abs(mf) > 1e-6 && Math.sign(mf) !== Math.sign(f1.sx)) {
        ft += 1 / 60;
        fd += Math.abs(mf);
      } else {
        ft = 0;
        fd = 0;
      }
      if (Math.abs(mb) > 1e-6 && Math.sign(mb) !== Math.sign(b1.sx)) ld += Math.abs(mb);
      else ld = 0;
      maxT = Math.max(maxT, ft);
      maxD = Math.max(maxD, fd);
      maxL = Math.max(maxL, ld);
    }
    // With actions a busy small swan follows slower, so the same drift (about 3.3 units) lasts a little longer (1.65 s measured).
    expect(maxT).toBeLessThan(1.8);
    expect(maxD).toBeLessThan(4);
    expect(maxL).toBeLessThan(1.3);
  });

  it('a step of no time changes nothing', () => {
    const pair = new SwanPair(mulberry32(3));
    const before = JSON.stringify(pair.poses());
    pair.step(0);
    pair.step(-1);
    expect(JSON.stringify(pair.poses())).toBe(before);
  });
});

describe('swans (stage A2, T2: the actions and the chick of cisnes.html)', () => {
  /** Every action start: [time, swan (0 big, 1 small), kind]. */
  function starts(pair: SwanPair, seconds: number): [number, number, SwanAction][] {
    const out: [number, number, SwanAction][] = [];
    let time = 0;
    run(pair, seconds, (p) => {
      time += 1 / 60;
      [p.lead, p.foll].forEach((swan, i) => {
        if (swan.action && swan.actionTime === 0) out.push([time, i, swan.action]);
      });
    });
    return out;
  }

  it('an action every 15 to 35 s (owner, 2026-12-24), on either swan, never two at once on one swan', () => {
    expect(ACTION_GAP).toEqual([15, 35]);
    const list = starts(new SwanPair(mulberry32(7)), 900);
    expect(list[0]![0]).toBeGreaterThanOrEqual(15);
    expect(list[0]![0]).toBeLessThanOrEqual(35.1);
    for (let i = 1; i < list.length; i++) expect(list[i]![0] - list[i - 1]![0]).toBeGreaterThanOrEqual(15 - 1e-6);
    // 900 s at one every 15-35 s (a due time with both swans busy or turning waits for the next one).
    expect(list.length).toBeGreaterThanOrEqual(900 / 70);
    expect(list.length).toBeLessThanOrEqual(900 / 15);
    expect(new Set(list.map(([, i]) => i))).toEqual(new Set([0, 1]));
    expect(new Set(list.map(([, , kind]) => kind))).toEqual(new Set(['feed', 'stretch', 'preen']));
  });

  it('replays the same actions with the same seed', () => {
    expect(starts(new SwanPair(mulberry32(5)), 300)).toEqual(starts(new SwanPair(mulberry32(5)), 300));
  });

  it('each action eases in, holds and eases out, then the swan swims again (feed 4.5 s, stretch 3.5 s, preen 4.8 s)', () => {
    expect(ACTION_SECONDS).toEqual({ feed: [1, 2.4, 1.1], stretch: [0.8, 1.8, 0.9], preen: [0.9, 3, 0.9] });
    for (const kind of ['feed', 'stretch', 'preen'] as const) {
      const pair = new SwanPair(mulberry32(1));
      expect(pair.start(0, kind)).toBe(true);
      expect(pair.start(0, 'feed'), 'one action at a time').toBe(false);
      const total = ACTION_SECONDS[kind].reduce((a, b) => a + b, 0);
      run(pair, total - 0.1);
      expect(pair.lead.action).toBe(kind);
      run(pair, 0.2);
      expect(pair.lead.action).toBeNull();
    }
  });

  it('feeding dips the head under the water and makes rings as it goes in and comes out', () => {
    const pair = new SwanPair(mulberry32(1));
    pair.start(0, 'feed');
    let deepest = -Infinity;
    let rings = 0;
    run(pair, 4.6, (p) => {
      const neck = p.poses()[0]!.neck;
      deepest = Math.max(deepest, -8 + neck.h[1]);
      rings += p.newRipples;
    });
    // The head (relative to the waterline) goes below it.
    expect(deepest).toBeGreaterThan(0);
    expect(rings).toBe(3);
  });

  it('stretching lifts the swan and opens both wings, with a ring', () => {
    const pair = new SwanPair(mulberry32(1));
    pair.start(0, 'stretch');
    let wing = 0;
    let far = 0;
    let lift = 0;
    let rings = 0;
    run(pair, 3.6, (p) => {
      const pose = p.poses()[0]!;
      wing = Math.max(wing, pose.wing);
      far = Math.max(far, pose.farWing);
      lift = Math.min(lift, pose.lift);
      rings += p.newRipples;
    });
    expect(wing).toBeGreaterThan(50);
    expect(far).toBeCloseTo(1, 1);
    expect(lift).toBeLessThan(-2);
    expect(rings).toBe(1);
  });

  it('preening takes the head back over the body', () => {
    const pair = new SwanPair(mulberry32(1));
    pair.start(1, 'preen');
    let back = Infinity;
    run(pair, 4.9, (p) => {
      back = Math.min(back, 14 + p.poses()[1]!.neck.h[0]);
    });
    expect(back).toBeLessThan(0);
  });

  it('a swan busy with an action slows the pair: the big one swims at a quarter of its speed', () => {
    const pair = new SwanPair(mulberry32(1));
    pair.start(0, 'feed');
    const before = pair.lead.x;
    pair.step(1);
    expect(Math.abs(pair.lead.x - before)).toBeCloseTo(9 * 0.25, 5);
  });

  it('rings grow and fade out', () => {
    const pair = new SwanPair(mulberry32(1));
    pair.start(0, 'feed');
    run(pair, 2);
    expect(pair.ripples.length).toBeGreaterThan(0);
    const ring = pair.ripples[0]!;
    const rx = ring.rx;
    run(pair, 0.3);
    expect(ring.rx).toBeGreaterThan(rx);
    run(pair, 10);
    expect(pair.ripples).toEqual([]);
  });

  it('the chick rides on the big swan only, from September to February (owner, 2026-12-24)', () => {
    expect([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].filter(isChickSeason)).toEqual([1, 2, 9, 10, 11, 12]);
    const pair = new SwanPair(mulberry32(1));
    expect(pair.poses().map((pose) => pose.chick)).toEqual([false, false]);
    pair.chick = true;
    expect(pair.poses().map((pose) => pose.chick)).toEqual([true, false]);
  });
});
