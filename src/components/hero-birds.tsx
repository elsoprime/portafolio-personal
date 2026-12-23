'use client';

import { useEffect, useRef } from 'react';
import { useReducedMotion } from '@/components/use-reduced-motion';
import { Flight, SPECIES, mulberry32, newScheduler, stepScheduler, type Pose } from '@/lib/hero-birds';
import { getHeroScene, subscribeHeroScene } from '@/lib/hero-scene-store';
import { HERO_ASSETS } from '@/lib/hero-assets';
import { loadSceneOverride } from '@/lib/load-scene-override';

/* Side-view silhouettes of the prototype (index.html), facing +x: an arm, a hand that lags behind it, a body, and a far wing behind. Same paths as the prototype's SVG, drawn on a canvas. */
type Look = { near: string; far: string; hand: string; edge: string; tip: string; ws: number; body: (ctx: CanvasRenderingContext2D) => void };

/** Path2D does not exist on the server: the shapes are built on first draw (always in the browser). */
function memo<T>(make: () => T): () => T {
  let value: T | undefined;
  return () => (value ??= make());
}
const parts = memo(() => ({
  arm: new Path2D('M2.5 1.2Q1.6 -9 -2.6 -19.2L-8.4 -18.2Q-6.4 -8.6 -5.6 1.4Z'),
  hand: new Path2D('M-2.6 -19.2Q-6.4 -30 -16 -37.5Q-12.4 -27.6 -8.4 -18.2Z'),
  tip: new Path2D('M-16 -37.5Q-10.6 -33.6 -7.6 -27.4L-9.6 -26.6Q-12 -31.6 -16 -37.5Z'),
}));

function wing(ctx: CanvasRenderingContext2D, armFill: string, handFill: string, look: { edge?: string; tip?: string }, pose: Pose): void {
  const { arm, hand, tip } = parts();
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

const LOOKS: Record<string, Look> = {
  gaviota: { near: '#f6f3ea', far: '#a9bac4', hand: '#5d7080', edge: '#4b6475', tip: '#1d3344', ws: 1.05, body: drawGull },
};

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

type Actor = { flight: Flight; look: Look; pose: Pose | null; marker: HTMLElement };
type Event = { key: string; actors: Actor[] };

/**
 * The hero's birds (stage Aves · Vuelo del prototipo): the engine (`hero-birds.ts`) schedules them and a rAF loop draws them on a canvas the size of the picture
 * (1921 x 819 units stretched to the hero as the coast SVG is). A canvas on purpose: any per-frame change in an SVG or in the `transform` of an HTML box makes the browser
 * re-layerize this heavy page (about 100 ms/s of main thread measured, 2 ms per frame); redrawing a canvas costs nothing of that. Each bird also has a hidden marker
 * (`data-species`, `data-pose`) for the e2e. With no bird in the sky there is no frame loop: a timer wakes at the scheduler's next spawn. The layer dims with `--sunlight` and `--life`.
 * The CSS rules that pause animations do not reach a JS loop, so it stops itself: scene paused, hero off screen or tab hidden (`data-offscreen`, `data-hidden`) and night
 * (`data-fx` without 'daylife'). With reduced motion there are no birds at all. `?aves=<seed>&avesx=<speed>` (dev only) fixes the random seed and speeds up the clock for the e2e.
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
    if (reduced || !box || !cv || !ctx || !hero) return;
    let disposed = false;
    let ready = false;
    let speed = 1;
    let raf = 0;
    let idle = 0;
    let last = 0;
    let clock = 0;
    let rng = mulberry32(1);
    let scheduler = newScheduler(rng);
    const events: Event[] = [];

    const fit = (): void => {
      // Sharp on dense screens, but never more than ~16 Mpx of canvas.
      const dpr = Math.max(1, Math.min(3, window.devicePixelRatio || 1, Math.sqrt(16e6 / Math.max(1, box.clientWidth * box.clientHeight))));
      cv.width = Math.max(1, Math.round(box.clientWidth * dpr));
      cv.height = Math.max(1, Math.round(box.clientHeight * dpr));
      render();
    };
    const render = (): void => {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, cv.width, cv.height);
      ctx.setTransform(cv.width / HERO_ASSETS.width, 0, 0, cv.height / HERO_ASSETS.height, 0, 0);
      for (const event of events) for (const actor of event.actors) if (actor.pose) draw(ctx, actor.look, actor.pose);
    };
    const resize = new ResizeObserver(fit);
    resize.observe(box);

    const spawn = (key: string): void => {
      const species = SPECIES[key];
      if (!species) return;
      const actors = species.spawn(rng).map((spec) => {
        const marker = document.createElement('i');
        marker.hidden = true;
        marker.dataset.species = spec.kind;
        box.appendChild(marker);
        return { flight: new Flight(spec, rng), look: LOOKS[spec.kind] ?? LOOKS.gaviota!, pose: null, marker };
      });
      events.push({ key, actors });
    };

    const step = (dt: number): void => {
      clock += dt;
      for (const event of [...events]) {
        event.actors = event.actors.filter((actor) => {
          const pose = actor.flight.update(dt);
          actor.pose = pose;
          if (pose) actor.marker.dataset.pose = `translate(${pose.x.toFixed(1)} ${pose.y.toFixed(1)})`;
          else actor.marker.remove();
          return pose !== null;
        });
        if (event.actors.length === 0) events.splice(events.indexOf(event), 1);
      }
      render();
      const t = getHeroScene()?.t ?? 1;
      // Summer-only species (a later stage) need the month of Ancud here.
      const key = stepScheduler(scheduler, { clock, t, busy: events.map((event) => event.key), summer: false, rng });
      if (key) spawn(key);
    };

    /** With no event running there are no frames: a timer wakes at the scheduler's next possible spawn (at most 250 ms away, so a scene change is noticed). */
    const sleep = (): void => {
      const from = performance.now();
      const wait = Math.min(250, Math.max(16, ((scheduler.nextAt - clock) / speed) * 1000));
      idle = window.setTimeout(() => {
        idle = 0;
        step(((performance.now() - from) / 1000) * speed);
        if (events.length > 0) {
          last = 0;
          raf = requestAnimationFrame(frame);
        } else sleep();
      }, wait);
    };

    const frame = (now: number): void => {
      raf = 0;
      if (last === 0) last = now;
      const dt = Math.min(0.05, (now - last) / 1000) * speed;
      last = now;
      step(dt);
      if (events.length > 0) raf = requestAnimationFrame(frame);
      else sleep();
    };

    const sync = (): void => {
      cancelAnimationFrame(raf);
      clearTimeout(idle);
      raf = 0;
      idle = 0;
      const scene = getHeroScene();
      const shows = (hero.dataset.fx ?? '').split(' ').includes('daylife') && hero.dataset.offscreen !== 'true' && hero.dataset.hidden !== 'true';
      if (disposed || !ready || !scene || scene.paused || !shows) return;
      last = 0;
      if (events.length > 0) raf = requestAnimationFrame(frame);
      else sleep();
    };

    void loadSceneOverride(window.location.search).then((override) => {
      if (disposed) return;
      rng = mulberry32(override?.aves?.seed ?? Math.floor(Math.random() * 2 ** 32));
      speed = override?.aves?.speed ?? 1;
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
      cancelAnimationFrame(raf);
      clearTimeout(idle);
      unsubscribe();
      watch.disconnect();
      resize.disconnect();
      for (const event of events) for (const actor of event.actors) actor.marker.remove();
    };
  }, [reduced]);

  return reduced ? null : (
    <div ref={layer} className='coast-birds' aria-hidden='true'>
      <canvas ref={canvas} />
    </div>
  );
}
