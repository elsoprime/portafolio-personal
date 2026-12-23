'use client';

import { useEffect, useRef } from 'react';
import { useReducedMotion } from '@/components/use-reduced-motion';
import { Flight, SPECIES, mulberry32, newScheduler, stepScheduler, type Pose } from '@/lib/hero-birds';
import { getHeroScene, subscribeHeroScene } from '@/lib/hero-scene-store';
import { loadSceneOverride } from '@/lib/load-scene-override';

const NS = 'http://www.w3.org/2000/svg';

function el(tag: string, attrs: Record<string, string | number> | null, parent: Element): SVGElement {
  const node = document.createElementNS(NS, tag);
  for (const [name, value] of Object.entries(attrs ?? {})) node.setAttribute(name, String(value));
  parent.appendChild(node);
  return node;
}

/* Side-view silhouettes of the prototype (index.html), facing +x: an arm, a hand that lags behind it, a body, and a far wing behind. */
type Look = { near: string; far: string; hand: string; edge: string; tip: string; ws: number; body: (g: Element) => void };

function wing(parent: Element, armFill: string, handFill: string, look: { edge?: string; tip?: string }, transform: string): { arm: SVGElement; hand: SVGElement } {
  const w = el('g', { transform }, parent);
  const arm = el('g', {}, w);
  const edge = { stroke: look.edge ?? 'none', 'stroke-width': 0.7, 'stroke-linejoin': 'round' };
  el('path', { d: 'M2.5 1.2Q1.6 -9 -2.6 -19.2L-8.4 -18.2Q-6.4 -8.6 -5.6 1.4Z', fill: armFill, ...edge }, arm);
  const hand = el('g', {}, arm);
  el('path', { d: 'M-2.6 -19.2Q-6.4 -30 -16 -37.5Q-12.4 -27.6 -8.4 -18.2Z', fill: handFill, ...edge }, hand);
  if (look.tip) el('path', { d: 'M-16 -37.5Q-10.6 -33.6 -7.6 -27.4L-9.6 -26.6Q-12 -31.6 -16 -37.5Z', fill: look.tip }, hand);
  return { arm, hand };
}

function drawGull(g: Element): void {
  el('path', { d: 'M-15 2.4L-19 1.6L-18.4 3.6Z', fill: '#fbf9f2', stroke: '#4b6475', 'stroke-width': 0.5 }, g);
  el('path', { d: 'M-15 2.4Q-6 -1.2 4 -.6Q9 -.7 12 1Q14 2 16 2.6L12.6 3.6Q7 5.2 -2 4.8Q-10 4.2 -15 2.4Z', fill: '#fbf9f2', stroke: '#4b6475', 'stroke-width': 0.6 }, g);
  el('path', { d: 'M15.6 2.2L20.6 2.9L15.7 3.7Z', fill: '#e3b53c' }, g);
  el('circle', { cx: 19, cy: 3.2, r: 0.55, fill: '#d24a2c' }, g);
  el('circle', { cx: 13.2, cy: 1.6, r: 0.55, fill: '#1d3344' }, g);
}

const LOOKS: Record<string, Look> = {
  gaviota: { near: '#f6f3ea', far: '#a9bac4', hand: '#5d7080', edge: '#4b6475', tip: '#1d3344', ws: 1.05, body: drawGull },
};

type Rig = { body: SVGElement; near: ReturnType<typeof wing>; far: ReturnType<typeof wing> };

function buildBird(parent: Element, look: Look): Rig {
  const body = el('g', {}, parent);
  const far = wing(body, look.far, look.far, {}, `translate(2.5 -.6) scale(${look.ws * 0.86})`);
  look.body(body);
  const near = wing(body, look.near, look.hand, look, `scale(${look.ws})`);
  return { body, near, far };
}

function draw(g: SVGElement, rig: Rig, pose: Pose): void {
  g.setAttribute('transform', `translate(${pose.x.toFixed(1)} ${pose.y.toFixed(1)}) rotate(${pose.pitch.toFixed(1)}) scale(${(pose.s * pose.dir).toFixed(3)} ${pose.s.toFixed(3)})`);
  g.setAttribute('opacity', pose.opacity.toFixed(2));
  const arm = `scale(1 ${pose.k.toFixed(3)})`;
  const hand = `rotate(${pose.h.toFixed(1)} -5.5 -18.7)`;
  for (const side of [rig.near, rig.far]) {
    side.arm.setAttribute('transform', arm);
    side.hand.setAttribute('transform', hand);
  }
  rig.body.setAttribute('transform', `translate(0 ${pose.bob.toFixed(2)})`);
}

type Actor = { flight: Flight; rig: Rig; g: SVGElement };
type Event = { key: string; actors: Actor[] };

/**
 * The hero's birds (stage Aves · Vuelo del prototipo): a rAF loop that moves only the `transform` and `opacity` of the SVG birds the engine
 * (`hero-birds.ts`) schedules, in the coast layer so they dim with `--sunlight`. The CSS rules that pause animations do not reach a JS loop,
 * so it stops itself: scene paused, hero off screen or tab hidden (`data-offscreen`, `data-hidden`) and night (`data-fx` without 'daylife').
 * With reduced motion there are no birds at all. `?aves=<seed>&avesx=<speed>` (dev only) fixes the random seed and speeds up the clock for the e2e.
 */
export function HeroBirds() {
  const reduced = useReducedMotion();
  const layer = useRef<SVGGElement>(null);

  useEffect(() => {
    const root = layer.current;
    const hero = root?.closest<HTMLElement>('.hero');
    if (reduced || !root || !hero) return;
    let disposed = false;
    let ready = false;
    let speed = 1;
    let raf = 0;
    let last = 0;
    let clock = 0;
    let rng = mulberry32(1);
    let scheduler = newScheduler(rng);
    const events: Event[] = [];

    const spawn = (key: string): void => {
      const species = SPECIES[key];
      if (!species) return;
      const actors = species.spawn(rng).map((spec) => {
        const g = el('g', { 'data-species': spec.kind, opacity: 0 }, root);
        return { flight: new Flight(spec, rng), rig: buildBird(g, LOOKS[spec.kind] ?? LOOKS.gaviota!), g };
      });
      events.push({ key, actors });
    };

    const step = (dt: number): void => {
      clock += dt;
      for (const event of [...events]) {
        event.actors = event.actors.filter((actor) => {
          const pose = actor.flight.update(dt);
          if (pose) draw(actor.g, actor.rig, pose);
          else actor.g.remove();
          return pose !== null;
        });
        if (event.actors.length === 0) events.splice(events.indexOf(event), 1);
      }
      const t = getHeroScene()?.t ?? 1;
      // Summer-only species (a later stage) need the month of Ancud here.
      const key = stepScheduler(scheduler, { clock, t, busy: events.map((event) => event.key), summer: false, rng });
      if (key) spawn(key);
    };

    const frame = (now: number): void => {
      raf = requestAnimationFrame(frame);
      if (last === 0) {
        last = now;
        return;
      }
      const dt = Math.min(0.05, (now - last) / 1000) * speed;
      last = now;
      step(dt);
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
      unsubscribe();
      watch.disconnect();
      root.replaceChildren();
    };
  }, [reduced]);

  return reduced ? null : <g ref={layer} />;
}
