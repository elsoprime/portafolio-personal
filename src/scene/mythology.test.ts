import { Object3D, Texture } from 'three';
import { describe, expect, it } from 'vitest';
import { computeLook } from './look';
import { createMythology, fadeWindow, schedule } from './mythology';
import { seededRandom } from './noise';
import { countTriangles, findNonFinite } from './stats';

const make = () => createMythology({ rnd: seededRandom(31), glow: new Texture(), random: seededRandom(77) });
const day = computeLook({ t: 0, morning: false, weather: 'despejado', rainMix: 0 });
const night = computeLook({ t: 1, morning: false, weather: 'despejado', rainMix: 0 });

const everyFigure = (m: ReturnType<typeof make>): Object3D[] => [m.caleuche, m.pincoya, m.trauco, ...m.flyers.map((f) => f.mesh), ...m.rings];

describe('mythology schedule helpers', () => {
  it('schedule returns the position inside the shown window, 2 when hidden', () => {
    expect(schedule(0, 100, 0, 0.5)).toBe(0);
    expect(schedule(25, 100, 0, 0.5)).toBe(0.5);
    expect(schedule(60, 100, 0, 0.5)).toBe(2);
    expect(schedule(10, 100, 95, 0.5)).toBeCloseTo(0.1, 10);
  });

  it('fadeWindow fades in, holds and fades out', () => {
    expect(fadeWindow(0, 0.2, 0.2)).toBe(0);
    expect(fadeWindow(0.1, 0.2, 0.2)).toBeCloseTo(0.5, 10);
    expect(fadeWindow(0.5, 0.2, 0.2)).toBe(1);
    expect(fadeWindow(1, 0.2, 0.2)).toBe(0);
  });
});

describe('mythology (S8)', () => {
  it('has the brujo, Voladora, Caleuche, Pincoya, Trauco and wisps, and no Imbunche', () => {
    const m = make();
    expect(m.flyers.map((f) => f.kind)).toEqual(['brujo', 'voladora', 'brujo']);
    expect(m.wisps).toHaveLength(9);
    const names: string[] = [];
    m.group.traverse((o) => names.push(o.name));
    expect(names).toEqual(expect.arrayContaining(['Caleuche', 'Pincoya', 'Trauco']));
    expect(names.join(' ')).not.toMatch(/imbunche/i);
  });

  it('keeps every figure hidden by day, at any time of the schedule', () => {
    const m = make();
    m.applyLook(day);
    for (let time = 0; time < 400; time += 0.5) {
      m.update(0.016, time, true);
      for (const o of everyFigure(m)) expect(o.visible).toBe(false);
      expect(m.shootingStar.material.opacity).toBe(0);
    }
    expect(m.silhouetteMat.opacity).toBe(0);
    expect(m.wispMat.opacity).toBe(0);
  });

  it('shows every figure at some point of the night', () => {
    const m = make();
    m.applyLook(night);
    expect(m.silhouetteMat.opacity).toBe(1);
    expect(m.wispMat.opacity).toBeCloseTo(0.9, 10);
    const seen = new Set<Object3D>();
    for (let time = 0; time < 400; time += 0.5) {
      m.update(0.016, time, true);
      const shown = [m.caleuche, m.pincoya, m.trauco, ...m.flyers.map((f) => f.mesh)].filter((o) => o.visible);
      shown.forEach((o) => seen.add(o));
    }
    for (const o of [m.caleuche, m.pincoya, m.trauco, ...m.flyers.map((f) => f.mesh)]) expect(seen.has(o)).toBe(true);
  });

  it('follows the stated schedules: Caleuche about 65% of every 110 s, Trauco 22% of 40 s', () => {
    const m = make();
    m.applyLook(night);
    let calShown = 0;
    let traShown = 0;
    const steps = 1100;
    for (let i = 0; i < steps; i++) {
      m.update(0.016, i * 0.1, true);
      if (m.caleuche.visible) calShown++;
      if (m.trauco.visible) traShown++;
    }
    expect(calShown / steps).toBeGreaterThan(0.45);
    expect(calShown / steps).toBeLessThan(0.66);
    expect(traShown / steps).toBeGreaterThan(0.12);
    expect(traShown / steps).toBeLessThan(0.23);
  });

  it('puts the Pincoya on a near island and the Trauco on the left one, standing above the water', () => {
    const m = make();
    expect(m.pincoya.position.x).toBeGreaterThan(0);
    expect(m.trauco.position.x).toBeLessThan(0);
    expect(m.pincoya.position.y).toBeGreaterThanOrEqual(-0.15);
    expect(m.trauco.position.z).toBeLessThan(-30);
  });

  it('crosses the sky with the flyers and draws shooting stars at night', () => {
    const m = make();
    m.applyLook(night);
    let sawShoot = false;
    for (let time = 0; time < 120; time += 0.1) {
      m.update(0.1, time, true);
      if (m.shootingStar.material.opacity > 0) sawShoot = true;
    }
    expect(sawShoot).toBe(true);
    let crossings = 0;
    for (let time = 0; time < 120; time += 0.25) {
      m.update(0.25, time, true);
      for (const f of m.flyers) {
        if (!f.mesh.visible) continue;
        crossings++;
        expect(Math.abs(f.mesh.position.x)).toBeLessThanOrEqual(70);
        expect(Math.abs(f.mesh.position.y - f.y)).toBeLessThanOrEqual(0.6 + 1e-9);
        expect(f.mesh.position.z).toBe(f.z);
      }
    }
    expect(crossings).toBeGreaterThan(100);  });

  it('builds with finite numbers and a small triangle budget', () => {
    const m = make();
    m.applyLook(night);
    for (let time = 0; time < 200; time += 1.3) m.update(0.05, time, true);
    expect(findNonFinite(m.group)).toEqual([]);
    m.group.traverse((o) => (o.visible = true));
    expect(countTriangles(m.group)).toBeLessThan(2000);
  });

  it('freezes the shooting star when the animation is paused', () => {
    const m = make();
    m.applyLook(night);
    for (let time = 0; time < 30; time += 0.5) m.update(0.5, time, false);
    expect(m.shootingStar.material.opacity).toBe(0);
  });
});
