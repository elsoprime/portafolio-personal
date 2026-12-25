'use client';

import { useEffect, useRef } from 'react';
import { useReducedMotion } from '@/components/use-reduced-motion';
import { getAncudClock } from '@/lib/ancud-time';
import { SPECIES, isAustralSummer, mulberry32, newScheduler, startEvent, stepScheduler, type Floater, type Pose, type Stage } from '@/lib/hero-birds';
import { BODY_ABOVE_FEET, PERCH_DIR, boatGullDue, handover, newBoatGullScheduler, perchFor, startBoatGull, type Perch } from '@/lib/hero-boat-gull';
import { getHeroScene, subscribeHeroScene } from '@/lib/hero-scene-store';
import { HERO_ASSETS } from '@/lib/hero-assets';
import { NECK_BASE, SWAN_RANGE, SwanPair, isChickSeason, type SwanPose } from '@/lib/hero-swans';
import { loadSceneOverride } from '@/lib/load-scene-override';

/* Side-view silhouettes of the prototype (index.html), facing +x: an arm, a hand that lags behind it, a body, and a far wing behind. Same paths as the prototype's SVG, drawn on a canvas. */
type Look = { near: string; far: string; hand: string; edge?: string; tip?: string; bar?: string; ws: number; body: (ctx: CanvasRenderingContext2D) => void };

/** Path2D does not exist on the server: the shapes are built on first draw (always in the browser). */
function memo<T>(make: () => T): () => T {
  let value: T | undefined;
  return () => (value ??= make());
}
const parts = memo(() => ({
  arm: new Path2D('M2.5 1.2Q1.6 -9 -2.6 -19.2L-8.4 -18.2Q-6.4 -8.6 -5.6 1.4Z'),
  hand: new Path2D('M-2.6 -19.2Q-6.4 -30 -16 -37.5Q-12.4 -27.6 -8.4 -18.2Z'),
  tip: new Path2D('M-16 -37.5Q-10.6 -33.6 -7.6 -27.4L-9.6 -26.6Q-12 -31.6 -16 -37.5Z'),
  bar: new Path2D('M-.6 -6Q-2 -9 -3.4 -12L-5.2 -11.6Q-4 -8.6 -2.8 -5.6Z'),
}));

function wing(ctx: CanvasRenderingContext2D, armFill: string, handFill: string, look: { edge?: string; tip?: string; bar?: string }, pose: Pose): void {
  const { arm, hand, tip, bar } = parts();
  ctx.save();
  ctx.scale(1, pose.k);
  ctx.lineWidth = 0.7;
  ctx.lineJoin = 'round';
  ctx.fillStyle = armFill;
  ctx.fill(arm);
  if (look.edge) {
    ctx.strokeStyle = look.edge;
    ctx.stroke(arm);
  }
  if (look.bar) {
    ctx.fillStyle = look.bar;
    ctx.fill(bar);
  }
  ctx.translate(-5.5, -18.7);
  ctx.rotate((pose.h * Math.PI) / 180);
  ctx.translate(5.5, 18.7);
  ctx.fillStyle = handFill;
  ctx.fill(hand);
  if (look.edge) ctx.stroke(hand);
  if (look.tip) {
    ctx.fillStyle = look.tip;
    ctx.fill(tip);
  }
  ctx.restore();
}

const gull = memo(() => ({
  foot: new Path2D('M-15 2.4L-19 1.6L-18.4 3.6Z'),
  body: new Path2D('M-15 2.4Q-6 -1.2 4 -.6Q9 -.7 12 1Q14 2 16 2.6L12.6 3.6Q7 5.2 -2 4.8Q-10 4.2 -15 2.4Z'),
  beak: new Path2D('M15.6 2.2L20.6 2.9L15.7 3.7Z'),
}));

function drawGull(ctx: CanvasRenderingContext2D): void {
  const parts = gull();
  ctx.fillStyle = '#fbf9f2';
  ctx.strokeStyle = '#4b6475';
  ctx.lineWidth = 0.5;
  ctx.fill(parts.foot);
  ctx.stroke(parts.foot);
  ctx.lineWidth = 0.6;
  ctx.fill(parts.body);
  ctx.stroke(parts.body);
  ctx.fillStyle = '#e3b53c';
  ctx.fill(parts.beak);
  for (const [cx, cy, color] of [[19, 3.2, '#d24a2c'], [13.2, 1.6, '#1d3344']] as const) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(cx, cy, 0.55, 0, Math.PI * 2);
    ctx.fill();
  }
}

const cormorant = memo(() => ({
  tail: new Path2D('M-15 2.4L-23 1.4L-22 3.8Z'),
  body: new Path2D('M-15 2.4Q-7 -.8 3 -.4Q8 -.5 11 -1.8Q14 -3.2 17.4 -3.2L19.6 -3.1L24 -2.2L19.6 -1.6Q16.4 -1.4 14 .4Q9 3.8 0 4.6Q-9 4.4 -15 2.4Z'),
  yecoBeak: new Path2D('M16.6 -1.9Q18 -.6 19 -1.6Z'),
  belly: new Path2D('M-8 3.8Q2 4.6 10 1.6Q13 -.2 15.6 -1.6Q14.6 1 11.6 2.8Q3 6 -8 3.8Z'),
}));

function drawCormorant(ctx: CanvasRenderingContext2D, fill: string): void {
  const { tail, body } = cormorant();
  ctx.fillStyle = fill;
  ctx.fill(tail);
  ctx.fill(body);
}

function drawYeco(ctx: CanvasRenderingContext2D): void {
  drawCormorant(ctx, '#14222b');
  ctx.fillStyle = '#c9a24a';
  ctx.fill(cormorant().yecoBeak);
  dot(ctx, 17.6, -2.6, 0.45, '#6fb2c4');
}

function drawImperial(ctx: CanvasRenderingContext2D): void {
  drawCormorant(ctx, '#1a2731');
  ctx.fillStyle = '#f2f0e8';
  ctx.fill(cormorant().belly);
}

const whimbrel = memo(() => ({
  body: new Path2D('M-11 2Q-4 -.6 5 -.2Q9 0 11 1.2L12 2.2Q6 4 -3 3.8Q-8 3.4 -11 2Z'),
  beak: new Path2D('M11.6 1.6Q17 2.2 21.4 5.4'),
  leg: new Path2D('M-10.6 2.8L-16 3.6'),
}));

function drawWhimbrel(ctx: CanvasRenderingContext2D): void {
  const { body, beak, leg } = whimbrel();
  ctx.fillStyle = '#263e4a';
  ctx.fill(body);
  ctx.strokeStyle = '#263e4a';
  ctx.lineCap = 'round';
  ctx.lineWidth = 1.2;
  ctx.stroke(beak);
  ctx.lineCap = 'butt';
  ctx.lineWidth = 1;
  ctx.stroke(leg);
}

function dot(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, color: string): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
}

const LOOKS: Record<string, Look> = {
  gaviota: { near: '#f6f3ea', far: '#a9bac4', hand: '#5d7080', edge: '#4b6475', tip: '#1d3344', ws: 1.05, body: drawGull },
  yeco: { near: '#22343e', far: '#0f1b22', hand: '#1c2c35', ws: 0.86, body: drawYeco },
  imperial: { near: '#1d2c35', far: '#0e171d', hand: '#17242c', bar: '#eeeee6', ws: 0.84, body: drawImperial },
  zarapito: { near: '#2b4553', far: '#1b2e37', hand: '#22384a', ws: 0.92, body: drawWhimbrel },
};

/* Birds afloat (waterline at y = 0, facing +x) and the rings and drops of the water, as the prototype draws them. */
const floats = memo(() => ({
  yecoTail: new Path2D('M-18 -1.5L-25 -4.6L-17 -4Z'),
  yecoBody: new Path2D('M-18 0Q-16 -7.6 -3 -8.4Q6 -8.6 10 -4L11 0Z'),
  yecoSheen: new Path2D('M-12 -6.4Q-3 -9 6 -6.8'),
  yecoNeck: new Path2D('M6.6 -6Q10.6 -13 8.6 -19.4Q7.4 -24.6 11.2 -27'),
  yecoBill: new Path2D('M12.4 -28.6L21.4 -31.2L20.6 -29.6L12.8 -25.8Z'),
  yecoHook: new Path2D('M12.2 -26Q15.4 -25.4 17.2 -27.6L13 -27Z'),
  gullTail: new Path2D('M-17 -3L-22 -6.4L-16 -5.6Z'),
  gullBody: new Path2D('M-17 0Q-15 -8.6 -1 -9.4Q8 -9.6 12 -5L13 0Z'),
  gullWing: new Path2D('M-17.6 -3.6Q-8 -11 7 -8.4Q0 -5.4 -15 -2Z'),
  gullStripe: new Path2D('M-14.4 -3Q-9 -4.4 -4 -4.8'),
  gullNeck: new Path2D('M8.4 -9Q10.6 -6 12.4 -5.4L13 -8.6Z'),
  gullBill: new Path2D('M16.4 -11.4L22.6 -10.6L16.6 -9.6Z'),
  waterline: new Path2D('M-20 .7Q-2 1.8 16 .7'),
  /** Everything above the waterline (y < .8), so a bird that sinks is cut there. */
  above: (() => {
    const clip = new Path2D();
    clip.rect(-90, -90, 180, 90.8);
    return clip;
  })(),
}));

function drawYecoFloat(ctx: CanvasRenderingContext2D): void {
  const f = floats();
  ctx.fillStyle = '#14222b';
  ctx.fill(f.yecoTail);
  ctx.fill(f.yecoBody);
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#3b5664';
  ctx.lineWidth = 1;
  ctx.stroke(f.yecoSheen);
  ctx.strokeStyle = '#14222b';
  ctx.lineWidth = 4.4;
  ctx.stroke(f.yecoNeck);
  ctx.lineCap = 'butt';
  ctx.fillStyle = '#33424a';
  ctx.fill(f.yecoBill);
  ctx.fillStyle = '#c9a24a';
  ctx.fill(f.yecoHook);
  dot(ctx, 11.6, -27.8, 0.7, '#6fb2c4');
}

function drawGullFloat(ctx: CanvasRenderingContext2D): void {
  const f = floats();
  ctx.fillStyle = '#1d2a32';
  ctx.fill(f.gullTail);
  ctx.fillStyle = '#fbf9f2';
  ctx.strokeStyle = '#4b6475';
  ctx.lineWidth = 0.6;
  ctx.fill(f.gullBody);
  ctx.stroke(f.gullBody);
  ctx.fillStyle = '#1f2f3a';
  ctx.fill(f.gullWing);
  ctx.strokeStyle = '#fbf9f2';
  ctx.lineWidth = 0.8;
  ctx.stroke(f.gullStripe);
  ctx.fillStyle = '#fbf9f2';
  ctx.fill(f.gullNeck);
  ctx.strokeStyle = '#4b6475';
  ctx.lineWidth = 0.6;
  ctx.beginPath();
  ctx.arc(12, -11.2, 4.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#e3b53c';
  ctx.fill(f.gullBill);
  dot(ctx, 21, -10.4, 0.6, '#d24a2c');
  dot(ctx, 13.4, -12.2, 0.7, '#1d3344');
}

const FLOAT_DRAWS: Record<string, (ctx: CanvasRenderingContext2D) => void> = { yeco: drawYecoFloat, gaviota: drawGullFloat };

/** The gull standing on the yellow launch (hero-boat-gull.ts): the floating gull on two short legs, its feet at (0, 0), facing +x (flipped to PERCH_DIR). */
function drawGullStanding(ctx: CanvasRenderingContext2D): void {
  ctx.strokeStyle = '#e3b53c';
  ctx.lineWidth = 1.1;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-4, -4.2);
  ctx.lineTo(-4.6, 0);
  ctx.moveTo(0, -4.2);
  ctx.lineTo(0.4, 0);
  ctx.stroke();
  ctx.lineCap = 'butt';
  ctx.translate(0, -4);
  drawGullFloat(ctx);
}

/** A floater: its reflection (flipped, half height, clipped at the waterline), the waterline glint, and the bird cut at the waterline so it can sink. */
function drawFloat(ctx: CanvasRenderingContext2D, fl: Floater): void {
  const paint = FLOAT_DRAWS[fl.kind];
  if (!paint || fl.opacity <= 0) return;
  ctx.save();
  ctx.globalAlpha = fl.opacity;
  ctx.translate(fl.x, fl.y);
  ctx.scale(fl.dir * fl.s, fl.s);
  const { above } = floats();
  if (fl.vis > 0) {
    ctx.save();
    ctx.globalAlpha = fl.opacity * 0.26 * fl.vis;
    ctx.scale(1, -0.5);
    ctx.clip(above);
    ctx.translate(fl.dx, fl.dy);
    ctx.rotate((fl.r * Math.PI) / 180);
    paint(ctx);
    ctx.restore();
    ctx.save();
    ctx.globalAlpha = fl.opacity * 0.7 * fl.vis;
    ctx.strokeStyle = '#eef8fb';
    ctx.lineWidth = 1.2;
    ctx.stroke(floats().waterline);
    ctx.restore();
  }
  ctx.clip(above);
  ctx.translate(fl.dx, fl.dy);
  ctx.rotate((fl.r * Math.PI) / 180);
  paint(ctx);
  ctx.restore();
}

function drawWater(ctx: CanvasRenderingContext2D, stage: Stage): void {
  ctx.strokeStyle = '#eef8fb';
  for (const ripple of stage.ripples) {
    ctx.globalAlpha = ripple.opacity;
    ctx.lineWidth = ripple.width;
    ctx.beginPath();
    ctx.ellipse(ripple.x, ripple.y, ripple.rx, ripple.ry, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.fillStyle = '#f2fbff';
  for (const drop of stage.drops) {
    ctx.globalAlpha = drop.opacity;
    ctx.beginPath();
    ctx.arc(drop.x, drop.y, drop.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

/* The black-necked swans of cisnes.html, in pieces (body, wing, neck, head) so each one moves; facing +x, waterline at y = 0. */
const swanParts = memo(() => ({
  body: new Path2D('M-23 -3Q-26 -10 -28 -12L-17 -9Q-5 -14 9 -12Q20 -10 21 -2Q21 0 19 1L-20 1Q-23 0 -23 -3Z'),
  wing: new Path2D('M-18 -6Q-6 -13 11 -9Q4 -4 -6 -3Q-14 -2 -18 -6Z'),
  waterline: new Path2D('M-22 .9Q0 2.3 21 .9'),
  wakeNear: new Path2D('M-19 1.2L-78 6'),
  wakeFar: new Path2D('M-19 .6L-72 -1.6'),
  stripe: new Path2D('M-1 -1.5Q-3 -.9 -4.2 .6'),
  beak: new Path2D('M2.2 -1.1L9.2 .3L2.4 1.5Z'),
  chickNeck: new Path2D('M-2 2.4Q-1.6 0 0 0'),
  chickBeak: new Path2D('M1.8 -.8L3.8 -.1L1.8 .4Z'),
}));

/** Turns the context by `deg` degrees around the wing's root (8, -10), as the prototype's `rotate(a 8 -10)`. */
function aroundWingRoot(ctx: CanvasRenderingContext2D, deg: number): void {
  ctx.translate(8, -10);
  ctx.rotate((deg * Math.PI) / 180);
  ctx.translate(-8, 10);
}

/** The chick on the big swan's back (September to February), its head looking around. */
function drawChick(ctx: CanvasRenderingContext2D, head: number): void {
  const p = swanParts();
  ctx.save();
  ctx.translate(-6, -12);
  ctx.beginPath();
  ctx.ellipse(0, 0, 5.2, 2.8, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#dfe3e3';
  ctx.fill();
  ctx.strokeStyle = '#aab6bb';
  ctx.lineWidth = 0.4;
  ctx.stroke();
  ctx.translate(4, -3);
  ctx.rotate((head * Math.PI) / 180);
  ctx.strokeStyle = '#7f8b91';
  ctx.lineWidth = 1.5;
  ctx.stroke(p.chickNeck);
  dot(ctx, 0.4, -0.4, 1.6, '#7f8b91');
  ctx.fillStyle = '#3a4247';
  ctx.fill(p.chickBeak);
  ctx.restore();
}

function drawSwanBody(ctx: CanvasRenderingContext2D, pose: SwanPose): void {
  const p = swanParts();
  const [bx, by] = NECK_BASE;
  const { c1, c2, h, a } = pose.neck;
  ctx.save();
  ctx.translate(0, pose.lift);
  ctx.rotate((pose.roll * Math.PI) / 180);
  if (pose.farWing > 0) {
    // The far wing only shows while the swan stretches.
    ctx.save();
    ctx.globalAlpha *= pose.farWing;
    ctx.translate(3, -1);
    aroundWingRoot(ctx, pose.wing * 1.12 + pose.farWing * 6);
    ctx.fillStyle = '#93a7b3';
    ctx.fill(p.wing);
    ctx.restore();
  }
  ctx.lineWidth = 0.5;
  ctx.fillStyle = '#fff7e3';
  ctx.strokeStyle = '#c9d6dc';
  ctx.fill(p.body);
  ctx.stroke(p.body);
  if (pose.chick) drawChick(ctx, pose.chickHead);
  ctx.save();
  aroundWingRoot(ctx, pose.wing);
  ctx.lineWidth = 0.5;
  ctx.fillStyle = '#adbfca';
  ctx.strokeStyle = '#8fa3ae';
  ctx.fill(p.wing);
  ctx.stroke(p.wing);
  ctx.restore();
  ctx.beginPath();
  ctx.moveTo(bx, by);
  ctx.bezierCurveTo(bx + c1[0], by + c1[1], bx + c2[0], by + c2[1], bx + h[0], by + h[1]);
  ctx.strokeStyle = '#0d202a';
  ctx.lineWidth = 3.6;
  ctx.lineCap = 'round';
  ctx.stroke();
  ctx.lineCap = 'butt';
  ctx.translate(bx + h[0], by + h[1]);
  ctx.rotate((a * Math.PI) / 180);
  ctx.fillStyle = '#0d202a';
  ctx.beginPath();
  ctx.ellipse(0, 0, 3.3, 2.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#f4f1e8';
  ctx.lineWidth = 0.7;
  ctx.stroke(p.stripe);
  ctx.fillStyle = '#e74e26';
  ctx.fill(p.beak);
  dot(ctx, 3.1, -1.5, 1.05, '#e74e26');
  ctx.restore();
}

/** A swan as the prototype layers it: the V wake (dashes that run with the distance swum), the reflection, the waterline glint and the swan cut at the waterline. */
function drawSwan(ctx: CanvasRenderingContext2D, pose: SwanPose): void {
  const p = swanParts();
  const { above } = floats();
  ctx.save();
  ctx.translate(pose.x, pose.y + pose.bob * pose.s);
  ctx.scale(pose.sx * pose.s, pose.s);
  if (pose.wake > 0) {
    ctx.save();
    ctx.globalAlpha = pose.wake;
    ctx.setLineDash([7, 5]);
    ctx.lineDashOffset = pose.dash;
    ctx.strokeStyle = '#d8eef3';
    ctx.lineWidth = 1.1;
    ctx.stroke(p.wakeNear);
    ctx.lineWidth = 0.9;
    ctx.stroke(p.wakeFar);
    ctx.restore();
  }
  ctx.save();
  ctx.globalAlpha = 0.26;
  ctx.scale(1, -0.55);
  ctx.clip(above);
  drawSwanBody(ctx, pose);
  ctx.restore();
  ctx.save();
  ctx.globalAlpha = 0.65;
  ctx.strokeStyle = '#eef8fb';
  ctx.lineWidth = 1.1;
  ctx.stroke(p.waterline);
  ctx.restore();
  ctx.clip(above);
  drawSwanBody(ctx, pose);
  ctx.restore();
}

/** One bird: far wing, body, near wing, with the pose of the moment, in picture units (the context carries the picture-to-pixel scale). */
function draw(ctx: CanvasRenderingContext2D, look: Look, pose: Pose): void {
  ctx.save();
  ctx.globalAlpha = pose.opacity;
  ctx.translate(pose.x, pose.y);
  ctx.rotate((pose.pitch * Math.PI) / 180);
  ctx.scale(pose.s * pose.dir, pose.s);
  ctx.translate(0, pose.bob);
  ctx.save();
  ctx.translate(2.5, -0.6);
  ctx.scale(look.ws * 0.86, look.ws * 0.86);
  wing(ctx, look.far, look.far, {}, pose);
  ctx.restore();
  look.body(ctx);
  ctx.scale(look.ws, look.ws);
  wing(ctx, look.near, look.hand, look, pose);
  ctx.restore();
}

type Event = { key: string; stage: Stage };

/**
 * The hero's birds (stage Aves · Vuelo del prototipo): the engine (`hero-birds.ts`) schedules them and a rAF loop draws them on a canvas the size of the picture
 * (1921 x 819 units stretched to the hero as the coast SVG is). A canvas on purpose: any per-frame change in an SVG or in the `transform` of an HTML box makes the browser
 * re-layerize this heavy page (about 100 ms/s of main thread measured, 2 ms per frame); redrawing a canvas costs nothing of that. Each bird also has a hidden marker
 * (`data-species`, `data-event`, `data-pose`, and `data-state="float"` for a bird afloat) for the e2e. The pair of swans (`hero-swans.ts`, stage A2) is always on the water by day,
 * so the loop runs while the day life is seen; each swan has its own marker (`data-swan`, `data-pose`, `data-dir`, `data-turn`, `data-act`, `data-chick`). The layer dims with `--sunlight` and `--life`.
 * The CSS rules that pause animations do not reach a JS loop, so it stops itself: scene paused, hero off screen or tab hidden (`data-offscreen`, `data-hidden`) and night
 * (`data-fx` without 'daylife'). With reduced motion no bird flies and the swans are one still frame. `?aves=<seed>&avesx=<speed>&avesk=<species>` (dev only) fixes the random seed, speeds up the clock and offers one species only, for the e2e.
 * The gull that lands on the yellow launch (hero-boat-gull.ts, T4) has its own schedule and generator, so it does not shift the other birds': it flies here and,
 * standing, is drawn on the launch's own canvas (hero-boats.tsx, `data-gull="perched"` on the launch); its marker is `data-boat-gull` (in, perched, out).
 */
export function HeroBirds() {
  const reduced = useReducedMotion();
  const layer = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const box = layer.current;
    const cv = canvas.current;
    const ctx = cv?.getContext('2d');
    const hero = box?.closest<HTMLElement>('.hero');
    if (!box || !cv || !ctx || !hero) return;
    let disposed = false;
    let ready = false;
    let speed = 1;
    let raf = 0;
    let last = 0;
    let clock = 0;
    let rng = mulberry32(1);
    let scheduler = newScheduler(rng);
    let only: string | undefined;
    const events: Event[] = [];
    const markers = new Map<number, HTMLElement>();
    // Phones crop the picture from about x 623: the big swan's stretch starts further right there (same breakpoint as the hero's phone layout).
    const phone = window.matchMedia('(max-width: 900px)');
    const range = (): readonly [number, number] => (phone.matches ? SWAN_RANGE.phone : SWAN_RANGE.wide);
    // The chick rides on the big swan from September to February, by the month of Ancud (read once: a visit does not span a season change).
    const chick = isChickSeason(getAncudClock(new Date()).month);
    let pair = new SwanPair(mulberry32(1), range());
    pair.chick = chick;
    // The gull of the yellow launch: the launch (hidden on narrow heroes) and the canvas it stands on.
    const launch = hero.querySelector<HTMLElement>(".lancha[data-boat='lancha-amarilla']");
    const perchCanvas = launch?.querySelector<HTMLCanvasElement>('canvas.lancha-gaviota') ?? null;
    let gullRng = mulberry32(1);
    let gullScheduler = newBoatGullScheduler(gullRng);
    let gull: { stage: Stage; perch: Perch; leg: 'in' | 'perched' | 'out'; marker: HTMLElement } | null = null;
    const swanMarkers = (['grande', 'chico'] as const).map((name) => {
      const marker = document.createElement('i');
      marker.hidden = true;
      marker.dataset.swan = name;
      box.appendChild(marker);
      return marker;
    });
    const markSwans = (): void => {
      const swans = [pair.lead, pair.foll];
      pair.poses().forEach((pose, i) => {
        const marker = swanMarkers[i]!;
        marker.dataset.pose = `translate(${pose.x.toFixed(1)} ${pose.y.toFixed(1)})`;
        marker.dataset.dir = String(pose.dir);
        marker.dataset.turn = String(swans[i]!.turning);
        marker.dataset.act = swans[i]!.action ?? '';
        marker.dataset.chick = String(pose.chick);
      });
    };

    const fit = (): void => {
      // Sharp on dense screens, but never more than ~16 Mpx of canvas.
      const dpr = Math.max(1, Math.min(3, window.devicePixelRatio || 1, Math.sqrt(16e6 / Math.max(1, box.clientWidth * box.clientHeight))));
      cv.width = Math.max(1, Math.round(box.clientWidth * dpr));
      cv.height = Math.max(1, Math.round(box.clientHeight * dpr));
      pair.range = range();
      if (gull) {
        // A visit ends if the launch was hidden or moved to another placement; standing, the gull is redrawn at the new size.
        const perch = shownPerch();
        if (!perch || perch.x !== gull.perch.x) endGull();
        else if (gull.leg === 'perched') paintPerched();
      }
      render();
    };
    /** The perch on the launch the screen shows, or null when it is hidden (narrow heroes and phones, globals.css). */
    const shownPerch = (): Perch | null => {
      const parent = launch?.offsetParent;
      if (!launch || !perchCanvas || !(parent instanceof HTMLElement) || parent.clientWidth === 0 || getComputedStyle(launch).display === 'none') return null;
      return perchFor((launch.offsetLeft / parent.clientWidth) * HERO_ASSETS.width);
    };
    /** Where the standing gull's feet are now, in picture px of this canvas: the centre of its canvas, with the swell and the parallax between the layers. */
    const liveFeet = (perch: Perch): { x: number; y: number } => {
      const r = perchCanvas?.getBoundingClientRect();
      const b = box.getBoundingClientRect();
      if (!r || r.width === 0 || b.width === 0) return perch;
      return { x: ((r.left + r.width / 2 - b.left) / b.width) * HERO_ASSETS.width, y: ((r.top + r.height / 2 - b.top) / b.height) * HERO_ASSETS.height };
    };
    const paintPerched = (): void => {
      const pctx = perchCanvas?.getContext('2d');
      if (!gull || !perchCanvas || !pctx) return;
      const dpr = Math.max(1, Math.min(3, window.devicePixelRatio || 1));
      perchCanvas.width = Math.max(1, Math.round(perchCanvas.clientWidth * dpr));
      perchCanvas.height = Math.max(1, Math.round(perchCanvas.clientHeight * dpr));
      const k = (perchCanvas.width / gull.perch.box) * gull.perch.s;
      pctx.setTransform(k * PERCH_DIR, 0, 0, k, perchCanvas.width / 2, perchCanvas.height / 2);
      drawGullStanding(pctx);
    };
    /** The marker of the standing gull: the point of its body where the flights hand over (feet, raised as the flying gull's body). */
    const markPerched = (): void => {
      if (!gull) return;
      const feet = liveFeet(gull.perch);
      gull.marker.dataset.pose = `translate(${feet.x.toFixed(1)} ${(feet.y - BODY_ABOVE_FEET * gull.perch.s).toFixed(1)})`;
    };
    const startGull = (perch: Perch): void => {
      const marker = document.createElement('i');
      marker.hidden = true;
      box.appendChild(marker);
      gull = {
        perch,
        leg: 'in',
        marker,
        stage: startBoatGull(gullRng, perch, (on) => {
          if (!gull || !launch) return;
          gull.leg = on ? 'perched' : 'out';
          if (on) {
            launch.dataset.gull = 'perched';
            paintPerched();
          } else delete launch.dataset.gull;
          markPerched();
        }),
      };
    };
    const endGull = (): void => {
      gull?.marker.remove();
      gull = null;
      if (launch) delete launch.dataset.gull;
    };
    const render = (): void => {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, cv.width, cv.height);
      ctx.setTransform(cv.width / HERO_ASSETS.width, 0, 0, cv.height / HERO_ASSETS.height, 0, 0);
      for (const { stage } of events) drawWater(ctx, stage);
      ctx.strokeStyle = '#eef8fb';
      for (const ring of pair.ripples) {
        ctx.globalAlpha = ring.opacity;
        ctx.lineWidth = ring.width;
        ctx.beginPath();
        ctx.ellipse(ring.x, ring.y, ring.rx, ring.ry, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      for (const pose of pair.poses()) drawSwan(ctx, pose);
      for (const { stage } of events) {
        for (const fl of stage.floaters) drawFloat(ctx, fl);
        for (const flight of stage.flights) {
          const look = LOOKS[flight.kind];
          if (look && flight.pose.opacity > 0) draw(ctx, look, flight.pose);
        }
      }
      const gullLook = LOOKS.gaviota;
      if (gull && gullLook) for (const flight of gull.stage.flights) if (flight.pose.opacity > 0) draw(ctx, gullLook, flight.pose);
    };
    const resize = new ResizeObserver(fit);
    resize.observe(box);
    markSwans();
    // Reduced motion: no bird flies, the swans stay as one still frame (drawn on every resize).
    if (reduced)
      return () => {
        endGull();
        resize.disconnect();
        for (const marker of swanMarkers) marker.remove();
      };

    const spawn = (key: string): void => {
      const species = SPECIES[key];
      if (species) events.push({ key, stage: startEvent(species, rng) });
    };

    /** Keeps one hidden marker per bird on screen (flying or afloat) and drops those that left. */
    const mark = (): void => {
      const seen = new Set<number>();
      const touch = (id: number, kind: string, key: string, x: number, y: number, shown: boolean, float: boolean): void => {
        seen.add(id);
        let marker = markers.get(id);
        if (!marker) {
          marker = document.createElement('i');
          marker.hidden = true;
          marker.dataset.species = kind;
          marker.dataset.event = key;
          if (float) marker.dataset.state = 'float';
          box.appendChild(marker);
          markers.set(id, marker);
        }
        if (shown) marker.dataset.pose = `translate(${x.toFixed(1)} ${y.toFixed(1)})`;
        else delete marker.dataset.pose;
      };
      for (const { key, stage } of events) {
        for (const fl of stage.floaters) touch(fl.id, fl.kind, key, fl.x + fl.dx, fl.y + fl.dy, fl.opacity > 0, true);
        for (const flight of stage.flights) touch(flight.id, flight.kind, key, flight.pose.x, flight.pose.y, flight.pose.opacity > 0, false);
      }
      for (const [id, marker] of markers) {
        if (seen.has(id)) continue;
        marker.remove();
        markers.delete(id);
      }
    };

    const step = (dt: number): void => {
      clock += dt;
      for (const event of [...events]) if (!event.stage.update(dt)) events.splice(events.indexOf(event), 1);
      if (gull && !gull.stage.update(dt)) endGull();
      if (gull) {
        // Flying near the launch it follows the perch where the standing gull is really drawn (handover in hero-boat-gull.ts).
        const { perch, leg, marker } = gull;
        for (const flight of gull.stage.flights) {
          const w = handover(leg === 'in' ? 'in' : 'out', flight.u);
          if (w > 0) {
            const feet = liveFeet(perch);
            flight.pose.x += (feet.x - perch.x) * w;
            flight.pose.y += (feet.y - perch.y) * w;
          }
          if (flight.pose.opacity > 0) marker.dataset.pose = `translate(${flight.pose.x.toFixed(1)} ${flight.pose.y.toFixed(1)})`;
        }
        marker.dataset.boatGull = leg;
      }
      pair.step(dt);
      mark();
      markSwans();
      render();
      const t = getHeroScene()?.t ?? 1;
      // The season is read from Ancud's calendar only when a new appearance is due, not every frame.
      const due = clock >= scheduler.nextAt;
      const summer = due && isAustralSummer(getAncudClock(new Date()).month);
      const forced = only ? SPECIES[only] : undefined;
      const table = only && forced ? { [only]: forced } : SPECIES;
      const key = stepScheduler(scheduler, { clock, t, busy: events.map((event) => event.key), summer, rng, table });
      if (key) spawn(key);
      // The launch is looked up only when a visit is due.
      if (clock >= gullScheduler.nextAt) {
        const perch = gull ? null : shownPerch();
        if (boatGullDue(gullScheduler, { clock, t, launch: perch !== null, rng: gullRng }) && perch) startGull(perch);
      }
    };

    const frame = (now: number): void => {
      raf = 0;
      if (last === 0) last = now;
      const dt = Math.min(0.05, (now - last) / 1000) * speed;
      last = now;
      step(dt);
      raf = requestAnimationFrame(frame);
    };

    const sync = (): void => {
      cancelAnimationFrame(raf);
      raf = 0;
      const scene = getHeroScene();
      const shows = (hero.dataset.fx ?? '').split(' ').includes('daylife') && hero.dataset.offscreen !== 'true' && hero.dataset.hidden !== 'true';
      if (disposed || !ready || !scene || scene.paused || !shows) return;
      last = 0;
      raf = requestAnimationFrame(frame);
    };

    void loadSceneOverride(window.location.search).then((override) => {
      if (disposed) return;
      const seed = override?.aves?.seed ?? Math.floor(Math.random() * 2 ** 32);
      rng = mulberry32(seed);
      // Their own generator, so the swans do not shift the schedule of the birds that a seed replays.
      pair = new SwanPair(mulberry32((seed ^ 0x51a7) >>> 0), range());
      pair.chick = chick;
      gullRng = mulberry32((seed ^ 0xb0a7) >>> 0);
      gullScheduler = newBoatGullScheduler(gullRng);
      speed = override?.aves?.speed ?? 1;
      only = override?.aves?.only;
      scheduler = newScheduler(rng);
      ready = true;
      sync();
    });
    const unsubscribe = subscribeHeroScene(sync);
    const watch = new MutationObserver(sync);
    watch.observe(hero, { attributes: true, attributeFilter: ['data-fx', 'data-offscreen', 'data-hidden'] });
    sync();
    return () => {
      disposed = true;
      endGull();
      cancelAnimationFrame(raf);
      unsubscribe();
      watch.disconnect();
      resize.disconnect();
      for (const marker of markers.values()) marker.remove();
      for (const marker of swanMarkers) marker.remove();
    };
  }, [reduced]);

  return (
    <div ref={layer} className='coast-birds' aria-hidden='true'>
      <canvas ref={canvas} />
    </div>
  );
}
