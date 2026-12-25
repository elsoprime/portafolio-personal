import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { HERO_ASSETS } from '@/lib/hero-assets';
import { GULL_WATER, YECO_WATER, mulberry32 } from '@/lib/hero-birds';
import { BOAT_MARGIN, HERO_BOATS, boatGeometry, boatRect, type BoatPlacement, type HeroBoat } from '@/lib/hero-boats';
import { artLayout, type Rect, type Size } from '@/lib/hero-layout';
import { SWAN_RANGE, SwanPair, type SwanPose } from '@/lib/hero-swans';

type Zone = { name: string; x0: number; x1: number; y0: number; y1: number };
type Point = readonly [number, number];

/**
 * Everything a swan paints, in its own units (facing +x, waterline at y = 0), from the paths of hero-birds.tsx (`swanParts`, `drawChick`,
 * `drawSwanBody`, `drawSwan`): the body, the wing (turned about its root (8, -10) as it stretches, the far one 1.12 times as far and 6° more),
 * the chick on the back, the neck's control points and the head with its beak (within 10 of the neck's end), and the V wake.
 */
const SWAN_BODY: readonly Point[] = [[-28, -14], [-28, 2], [21, -14], [21, 2]];
const SWAN_WING: readonly Point[] = [[-18, -6], [-6, -13], [11, -9], [4, -4], [-6, -3], [-14, -2]];
const SWAN_CHICK: readonly Point[] = [[-11.2, -15], [-0.8, -9], [-2, -20], [2, -20]];
const SWAN_WAKE: readonly Point[] = [[-19, 1.2], [-78, 6], [-72, -1.6]];
const NECK_BASE: Point = [14, -8];
const turn = ([x, y]: Point, deg: number, [cx, cy]: Point = [0, 0]): Point => {
  const r = (deg * Math.PI) / 180;
  return [cx + (x - cx) * Math.cos(r) - (y - cy) * Math.sin(r), cy + (x - cx) * Math.sin(r) + (y - cy) * Math.cos(r)];
};

/** The points of one swan's pose on the picture: the swan, its reflection (mirrored, 0.55 tall) and its wake. */
function swanPoints(pose: SwanPose): Point[] {
  const own: Point[] = [...SWAN_BODY];
  const { c1, c2, h } = pose.neck;
  for (const [dx, dy] of [[0, 0] as const, c1, c2, h]) own.push([NECK_BASE[0] + dx, NECK_BASE[1] + dy]);
  for (const [dx, dy] of [[-10, -10], [10, 10], [-10, 10], [10, -10]] as const) own.push([NECK_BASE[0] + h[0] + dx, NECK_BASE[1] + h[1] + dy]);
  for (const p of SWAN_WING) {
    own.push(turn(p, pose.wing, [8, -10]));
    if (pose.farWing > 0) own.push(turn([p[0] + 3, p[1] - 1], pose.wing * 1.12 + pose.farWing * 6, [11, -11]));
  }
  if (pose.chick) own.push(...SWAN_CHICK);
  const y0 = pose.y + pose.bob * pose.s;
  const out: Point[] = [];
  for (const p of own) {
    const [lx, ly] = turn([p[0], p[1] + pose.lift], pose.roll);
    out.push([pose.x + pose.sx * pose.s * lx, y0 + pose.s * ly]);
    if (ly < 0) out.push([pose.x + pose.sx * pose.s * lx, y0 - 0.55 * pose.s * ly]);
  }
  if (pose.wake > 0) for (const [lx, ly] of SWAN_WAKE) out.push([pose.x + pose.sx * pose.s * lx, y0 + pose.s * ly]);
  return out;
}

/**
 * The water the swans use (L16: «que los cisnes puedan estar tranquilos»): both swans, the chick, their reflections, wakes and rings, followed
 * through 10 minutes of swimming, turning and feeding, stretching and preening, with 6 seeds, on wide screens and on phones. It reaches further
 * left (x 560, the small swan's wake as it follows 46 behind) than the zone first written for them (x 600-930, y 665-735), so the zone is both.
 */
const SWAN_REACH: Zone = (() => {
  const z = { name: 'swans', x0: 600, x1: 930, y0: 665, y1: 735 };
  for (const range of [SWAN_RANGE.wide, SWAN_RANGE.phone]) {
    for (let seed = 1; seed <= 6; seed++) {
      const pair = new SwanPair(mulberry32(seed * 7919), range);
      pair.chick = true;
      for (let i = 0; i < 30 * 60 * 10; i++) {
        pair.step(1 / 30);
        const points = pair.poses().flatMap(swanPoints);
        for (const r of pair.ripples) points.push([r.x - r.rx, r.y - r.ry], [r.x + r.rx, r.y + r.ry]);
        for (const [x, y] of points) Object.assign(z, { x0: Math.min(z.x0, x), x1: Math.max(z.x1, x), y0: Math.min(z.y0, y), y1: Math.max(z.y1, y) });
      }
    }
  }
  return z;
})();

/**
 * The swans are in the front layer and the boats in the back one; the pointer moves them apart by up to 5 px across and 3.5 px up and down
 * (globals.css .layer-back, .layer-front), up to 6 and 4.5 picture px on the smallest hero that shows the yellow launch (700 px tall).
 */
const SWAN_PARALLAX = { x: 6, y: 4.5 };

/**
 * Where no boat may go (odd/tasks/lanchas-realistas.md, «Zonas», zone 5), in 1921 x 819 picture px. The routes behind them are not exported as
 * numbers, so the zones are written here and checked against the constants that are; the swans' is followed through their swim (SWAN_REACH).
 */
const FORBIDDEN: readonly Zone[] = [
  // The landing gull comes down by (1830, 690) and (1720, 780) to GULL_WATER (hero-birds.ts:576); the yeco floats at YECO_WATER and takes off by (1489, 725).
  { name: 'gull and yeco', x0: 1380, x1: 1920, y0: 690, y1: 800 },
  { ...SWAN_REACH, x0: SWAN_REACH.x0 - SWAN_PARALLAX.x, x1: SWAN_REACH.x1 + SWAN_PARALLAX.x, y0: SWAN_REACH.y0 - SWAN_PARALLAX.y, y1: SWAN_REACH.y1 + SWAN_PARALLAX.y },
  // The HUD at 1440 x 900 (hero-birds.ts:454).
  { name: 'HUD', x0: 706, x1: 1339, y0: 725, y1: 819 },
  // The stilt houses' reflections (to the green house's piles, x 1537) and the moon's column at night (to x 1602: moon-sky.ts:32, globals.css .moon-path).
  { name: 'reflections', x0: 800, x1: 1540, y0: 610, y1: 819 },
  { name: 'moon', x0: 1540, x1: 1602, y0: 610, y1: 819 },
];
/** The zones a boat may enter: ANCUD sits right of the green house, and the moon's column may pass behind it (odd/tasks, «Dónde va el bote de popa»). */
const ALLOWED: Readonly<Partial<Record<HeroBoat['name'], readonly string[]>>> = { 'lancha-ancud': ['moon'] };

const intersects = (r: Rect, z: Zone): boolean => r.x < z.x1 && r.x + r.width > z.x0 && r.y < z.y1 && r.y + r.height > z.y0;
const boat = (name: HeroBoat['name']): HeroBoat => {
  const found = HERO_BOATS.find((b) => b.name === name);
  if (!found) throw new Error(`no boat ${name}`);
  return found;
};
const first = (b: HeroBoat): BoatPlacement => {
  const [at] = b.placements;
  if (!at) throw new Error(`${b.name} has no placement`);
  return at;
};

/** Margins of the screen test: the layers are 6 px wider than the picture box on every side (globals.css .layer) and the back one moves up to 3 px (parallax). */
const LAYER_INSET = 6;
const PARALLAX = 3;

/** True when the whole boat (hull and reflection) in placement `at` is on screen in a hero of size `hero`, wherever the parallax puts it. */
function fullyInView(b: HeroBoat, at: BoatPlacement, hero: Size): boolean {
  const art = artLayout(hero, HERO_ASSETS);
  const scale = (art.width + 2 * LAYER_INSET) / HERO_ASSETS.width;
  const rect = boatRect(b, at);
  const left = art.x - LAYER_INSET + rect.x * scale;
  const right = art.x - LAYER_INSET + (rect.x + rect.width) * scale;
  return left - PARALLAX >= 0 && right + PARALLAX <= hero.width;
}

describe('hero boats (lanchas-realistas, T1, T3, T5)', () => {
  it('has the yellow launch in front on the left (D1), ANCUD beside the green house (T3) and the sailboat in the channel, not the green launch (T5, L40)', () => {
    expect(HERO_BOATS.map((b) => b.name)).toEqual(['lancha-amarilla', 'lancha-ancud', 'velero']);
    const sail = first(boat('velero'));
    // The whole sprite (the bowsprit included) on the channel's open water (zone 1: x 460-790), on C's waterline.
    expect(sail.x).toBeGreaterThanOrEqual(460);
    expect(sail.x + sail.width).toBeLessThanOrEqual(790);
    expect(sail.waterline).toBe(545);
    // Smaller on short desktops (L47 review: the sails met the buttons and the hint at 1024 x 768 and 1366 x 768): same waterline, same centre.
    const placements = boat('velero').placements;
    expect(placements).toHaveLength(2);
    const short = placements[1]!;
    expect(short.maxHeight).toBe(899);
    expect(short.waterline).toBe(sail.waterline);
    expect(short.width).toBeLessThan(sail.width);
    expect(short.x + short.width * 0.446).toBeCloseTo(sail.x + sail.width * 0.446, 0);
  });

  it('places ANCUD right of the green house, in front of the second group (x 1550-1680, waterline 670-685), above the birds\' water, sized from the scene (L45)', () => {
    const ancud = boat('lancha-ancud');
    expect(ancud.placements).toHaveLength(1);
    const at = first(ancud);
    const rect = boatRect(ancud, at);
    expect(rect.x).toBeGreaterThanOrEqual(1550);
    expect(rect.x + rect.width).toBeLessThanOrEqual(1680);
    expect(at.waterline).toBeGreaterThanOrEqual(670);
    expect(at.waterline).toBeLessThanOrEqual(685);
    // Reflection included, it ends above the birds' water (y 690 from x 1380).
    expect(rect.y + rect.height).toBeLessThan(690);
    // 27.9 px/m at its waterline (hero-boats.ts) made a 2.7 m beam 84 px wide; the owner asked for it a bit bigger (L47): about 1.2 times.
    expect(at.width / 84).toBeGreaterThanOrEqual(1.15);
    expect(at.width / 84).toBeLessThanOrEqual(1.25);
    const beam = (at.width * 562) / 634 / 27.9;
    expect(beam).toBeGreaterThan(3);
    expect(beam).toBeLessThan(3.4);
  });

  it('brings the yellow launch closer and bigger (L16, «muy pequeña»): 1.6-1.8 times its first 200 px at its biggest, each placement bigger and lower than the one before', () => {
    const placements = boat('lancha-amarilla').placements;
    const biggest = placements[placements.length - 1]!;
    expect(biggest.width / 200).toBeGreaterThanOrEqual(1.6);
    expect(biggest.width / 200).toBeLessThanOrEqual(1.8);
    for (let i = 1; i < placements.length; i++) {
      expect(placements[i]!.minAspect).toBeGreaterThan(placements[i - 1]!.minAspect);
      expect(placements[i]!.width).toBeGreaterThan(placements[i - 1]!.width);
      expect(placements[i]!.waterline).toBeGreaterThan(placements[i - 1]!.waterline);
    }
    for (const at of placements) expect(at.width, `${at.width}`).toBeGreaterThan(200);
  });

  it('follows the swans through their swim: they reach the zone first written for them and further left, never past the open water of the boats', () => {
    expect(SWAN_REACH.x0).toBeLessThan(600);
    expect(SWAN_REACH.x0).toBeGreaterThan(540);
    expect(SWAN_REACH.y1).toBeLessThanOrEqual(740);
  });

  it('keeps the bird constants inside the zones the test guards', () => {
    const [birds, swans] = FORBIDDEN;
    for (const p of [GULL_WATER, YECO_WATER.a, YECO_WATER.b]) expect(p.x >= birds!.x0 && p.x <= birds!.x1 && p.y >= birds!.y0 && p.y <= birds!.y1, `${p.x},${p.y}`).toBe(true);
    for (const x of [...SWAN_RANGE.wide, ...SWAN_RANGE.phone]) expect(x >= swans!.x0 && x <= swans!.x1, `swan x ${x}`).toBe(true);
  });

  for (const b of HERO_BOATS) {
    for (const at of b.placements) {
      it(`keeps ${b.name} at x ${at.x} (hull and reflection) out of every bird, HUD and moon zone`, () => {
        const rect = boatRect(b, at);
        for (const zone of FORBIDDEN) if (!ALLOWED[b.name]?.includes(zone.name)) expect(intersects(rect, zone), `${b.name} in ${zone.name}`).toBe(false);
      });
    }
  }

  it('sits each sprite level: its waterline row lands on the boat\'s waterline, the bottom of its box (L11, «inclinada»)', () => {
    for (const b of HERO_BOATS) {
      for (const at of b.placements) {
        const g = boatGeometry(b, at);
        expect(g.top + g.height, b.name).toBeCloseTo(at.waterline, 6);
        const spriteTop = at.waterline + (g.image.below - g.image.height) * g.height;
        expect(spriteTop + (b.sprite.waterline / b.sprite.height) * g.image.height * g.height, b.name).toBeCloseTo(at.waterline, 6);
        expect(g.image.width * g.width, b.name).toBeCloseTo(at.width, 6);
        expect(g.image.below, `${b.name} goes on under the waterline`).toBeGreaterThan(0);
        // The sprite's place in its box does not depend on the size, so every placement shares one set of --img-* (hero-boats.tsx).
        const base = boatGeometry(b, first(b)).image;
        for (const key of ['left', 'width', 'height', 'below'] as const) expect(g.image[key], `${b.name} image.${key}`).toBeCloseTo(base[key], 9);
      }
    }
  });

  it('swells like the brief: the near boat heaves 3-4 px and pitches 1.2°, the far one about half, ANCUD gentler than the near one, on periods that never sync (L11, «muy estática»)', () => {
    const yellow = boat('lancha-amarilla').swell;
    const sail = boat('velero').swell;
    const ancud = boat('lancha-ancud').swell;
    expect(yellow.heave).toBeGreaterThanOrEqual(3);
    expect(yellow.heave).toBeLessThanOrEqual(4);
    expect(sail.heave).toBeGreaterThanOrEqual(1.5);
    expect(sail.heave).toBeLessThanOrEqual(2);
    expect(yellow.pitch).toBe(1.2);
    expect(sail.pitch).toBe(0.6);
    expect(ancud.heave).toBeLessThan(yellow.heave);
    expect(ancud.pitch).toBeLessThan(yellow.pitch);
    // No two equal and none a whole multiple of another: in tenths of a second no two share a factor.
    const tenths = [yellow.period, sail.period, ancud.period].map((p) => Math.round(p * 10));
    const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));
    for (let i = 0; i < tenths.length; i++) for (let j = i + 1; j < tenths.length; j++) expect(gcd(tenths[i]!, tenths[j]!), `${tenths[i]} and ${tenths[j]}`).toBe(1);
  });

  it('keeps the swell inside the box that clips the hull: the heave and the pitch never lift the mast or swing the ends out of it', () => {
    for (const b of HERO_BOATS) {
      for (const at of b.placements) {
        const hull = (b.sprite.waterline * at.width) / b.sprite.width;
        const tilt = Math.sin((b.swell.pitch * Math.PI) / 180);
        expect(BOAT_MARGIN.top * hull, b.name).toBeGreaterThan(b.swell.heave + (at.width / 2) * tilt);
        expect(BOAT_MARGIN.side * at.width, b.name).toBeGreaterThan(hull * tilt);
      }
    }
  });

  it('shows the sailboat whole on every screen: phones, 1440 x 900, 1920 x 1080 and 1920 x 950, and in its short-desktop size at 1024 x 768 and 1366 x 768 (D4, L40)', () => {
    const [tall, short] = boat('velero').placements;
    for (const hero of [{ width: 390, height: 844 }, { width: 360, height: 780 }, { width: 1440, height: 900 }, { width: 1920, height: 1080 }, { width: 1920, height: 950 }]) {
      expect(fullyInView(boat('velero'), tall!, hero), `${hero.width} x ${hero.height}`).toBe(true);
    }
    for (const hero of [{ width: 1024, height: 768 }, { width: 1366, height: 768 }, { width: 1280, height: 720 }]) {
      expect(hero.height).toBeLessThanOrEqual(short!.maxHeight!);
      expect(fullyInView(boat('velero'), short!, hero), `${hero.width} x ${hero.height}`).toBe(true);
    }
  });

  it('shows ANCUD only from its aspect, where it is whole at any height (1440 x 900, 1920 x 1080); 1024 x 768 and phones would cut it', () => {
    const ancud = boat('lancha-ancud');
    const at = first(ancud);
    for (const height of [700, 900, 1080, 1440, 2160]) expect(fullyInView(ancud, at, { width: Math.ceil(height * at.minAspect), height }), `height ${height}`).toBe(true);
    expect(fullyInView(ancud, at, { width: Math.floor(900 * (at.minAspect - 0.03)), height: 900 }), 'just under its aspect').toBe(false);
    for (const hero of [{ width: 1440, height: 900 }, { width: 1920, height: 1080 }, { width: 1920, height: 950 }]) expect(fullyInView(ancud, at, hero), `${hero.width} x ${hero.height}`).toBe(true);
    expect(fullyInView(ancud, at, { width: 1024, height: 768 })).toBe(false);
    expect(1024 / 768).toBeLessThan(at.minAspect);
    // Phones (<= 900 px wide) have a hero at least 700 px tall (HERO_FRAMING.minHeroHeight): their aspect stays under it.
    expect(900 / 700).toBeLessThan(at.minAspect);
  });

  it('shows each placement of the yellow launch only from its aspect, where it is whole at any height; narrower it would be cut, and phones never reach it', () => {
    const yellow = boat('lancha-amarilla');
    for (const at of yellow.placements) {
      for (const height of [700, 900, 1080, 1440, 2160]) {
        expect(fullyInView(yellow, at, { width: Math.ceil(height * at.minAspect), height }), `${at.width} px at aspect ${at.minAspect} and height ${height}`).toBe(true);
      }
      expect(fullyInView(yellow, at, { width: Math.floor(900 * (at.minAspect - 0.03)), height: 900 }), `${at.width} px just under its aspect`).toBe(false);
    }
    // 1920 x 1080 shows the first; 1440 x 900 and 1024 x 768 would cut it (hidden there).
    expect(fullyInView(yellow, first(yellow), { width: 1920, height: 1080 })).toBe(true);
    expect(fullyInView(yellow, first(yellow), { width: 1440, height: 900 })).toBe(false);
    expect(fullyInView(yellow, first(yellow), { width: 1024, height: 768 })).toBe(false);
    // Phones (<= 900 px): the hero is at least 760 px tall there (globals.css), so its aspect stays under the first threshold.
    expect(900 / 760).toBeLessThan(first(yellow).minAspect);
  });

  it('uses the same thresholds in the stylesheet container queries', () => {
    const css = readFileSync(path.join(process.cwd(), 'src', 'app', 'globals.css'), 'utf8');
    for (const name of ['lancha-amarilla', 'lancha-ancud'] as const) {
      const queries = [...css.matchAll(new RegExp(`@container \\(min-aspect-ratio: (\\d+) ?\\/ ?(\\d+)\\) \\{\\s*\\.lancha\\[data-boat='${name}'\\]`, 'g'))].map((m) => Number(m[1]) / Number(m[2]));
      const expected = boat(name).placements.map((at) => at.minAspect);
      expect(queries, name).toHaveLength(expected.length);
      queries.forEach((ratio, i) => expect(ratio, `${name} query ${i}`).toBeCloseTo(expected[i]!, 4));
    }
    // The sailboat's short-desktop placement: by container height, on desktop widths only.
    const [, short] = boat('velero').placements;
    expect(css).toMatch(new RegExp(`@container \\(min-width: 901px\\) and \\(max-height: ${short!.maxHeight}px\\) \\{\\s*\\.lancha\\[data-boat='velero'\\] \\{ left: var\\(--x-1\\)`));
  });

  it('clips ANCUD\'s reflection in the stylesheet at its share (hero-boats.tsx sets --refl-clip)', () => {
    const css = readFileSync(path.join(process.cwd(), 'src', 'app', 'globals.css'), 'utf8');
    expect(css).toMatch(/\.lancha-reflejo \{[^}]*clip-path: inset\(var\(--refl-clip, 0\) 0 0 0\)/);
    expect(boat('lancha-ancud').reflection).toBeLessThan(0.43);
  });
});
