import { BufferGeometry, Fog, Material, Texture, Vector3 } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { WEATHER_STATES, type WeatherState } from '@/lib/weather';
import { HOUSE_NAMES, ISLANDS } from './constants';
import { WEATHER, computeLook } from './look';
import { collectDisposables } from './dispose';
import { countTriangles, findNonFinite } from './stats';
import { buildWorld, type World } from './world';

// Triangle budget: the artboard's own counts (about 74k high, 32k low) plus about 10%.
const HIGH_BUDGET = 80000;
const LOW_BUDGET = 36000;

const textures = () => ({ glow: new Texture(), mist: new Texture(), water: new Texture() });
const build = (high: boolean): World => buildWorld({ high, textures: textures(), moonPhase: 0.4 });
const lookFor = (weather: WeatherState, t = 0, rainMix = WEATHER[weather].rain) => computeLook({ t, morning: false, weather, rainMix });

let high: World;
let low: World;
beforeAll(() => {
  high = build(true);
  low = build(false);
});

describe('buildWorld in Node (no WebGL context)', () => {
  it.each([
    ['high', () => high],
    ['low', () => low],
  ])('has no NaN in any matrix or vertex (%s)', (_name, get) => {
    const world = get();
    world.applyLook(lookFor('despejado', 1));
    world.update({ dt: 0.016, time: 12, skyTime: 12, rainTime: 3, animate: true });
    expect(findNonFinite(world.scene)).toEqual([]);
  });

  it('stays inside the triangle budget (high and low are reported by this test)', () => {
    const h = countTriangles(build(true).scene);
    const l = countTriangles(build(false).scene);
    console.info(`[scene] triangles: high=${h} low=${l}`);
    expect(l).toBeLessThan(h);
    expect(h).toBeLessThan(HIGH_BUDGET);
    expect(l).toBeLessThan(LOW_BUDGET);
    expect(l).toBeGreaterThan(20000);
  });

  it('has the four houses with Door, Glass, Smoke and doorway, and the shared deck', () => {
    for (const name of HOUSE_NAMES) {
      const house = high.scene.getObjectByName(name);
      expect(house, name).toBeDefined();
      for (const node of ['Door', 'Doorway', 'Glass', 'Smoke', 'Lamp']) expect(house?.getObjectByName(node), `${name}/${node}`).toBeDefined();
    }
    expect(high.scene.getObjectByName('Muelle_Deck')).toBeDefined();
    expect(high.scene.getObjectByName('Isla_Near_L')).toBeDefined();
    expect(high.scene.getObjectByName('Cordillera_Front')).toBeDefined();
  });

  it('puts the cordillera behind every far island and the volcano off the centre', () => {
    const farRear = Math.min(...ISLANDS.filter((i) => i.far).map((i) => i.cz - i.rz));
    const box = new Vector3();
    for (const m of [high.cordillera.near, high.cordillera.back, high.cordillera.volcano]) {
      m.geometry.computeBoundingBox();
      box.copy(m.geometry.boundingBox?.max ?? new Vector3()).add(m.position);
      expect(box.z).toBeLessThan(farRear);
    }
    expect(Math.abs(high.cordillera.volcano.position.x)).toBeGreaterThan(30);
  });

  it('uses the shared moon phase, not a copy', () => {
    expect(high.sky.uniforms.uMoonPhase.value).toBe(0.4);
  });

  it('is repeatable', () => {
    expect(countTriangles(build(false).scene)).toBe(countTriangles(build(false).scene));
  });
});

describe('look and weather application', () => {
  it('shows mythology only at night', () => {
    const world = build(false);
    world.applyLook(lookFor('despejado', 0));
    for (let t = 0; t < 300; t += 1) world.update({ dt: 0.1, time: t, skyTime: t, rainTime: 0, animate: true });
    const figures = [world.mythology.caleuche, world.mythology.pincoya, world.mythology.trauco, ...world.mythology.flyers.map((f) => f.mesh)];
    expect(figures.some((f) => f.visible)).toBe(false);
    expect(world.mythology.wispMat.opacity).toBe(0);
    world.applyLook(lookFor('despejado', 1));
    let seen = 0;
    for (let t = 0; t < 300; t += 1) {
      world.update({ dt: 0.1, time: t, skyTime: t, rainTime: 0, animate: true });
      seen += figures.filter((f) => f.visible).length;
    }
    expect(seen).toBeGreaterThan(100);
    expect(world.mythology.wispMat.opacity).toBeGreaterThan(0.8);
  });

  it.each(WEATHER_STATES)('state %s sets fog, rain, mist, wind and gulls from the table', (state) => {
    const world = build(false);
    const look = lookFor(state);
    world.applyLook(look);
    world.setRain(WEATHER[state].rain);
    world.update({ dt: 0.016, time: 1, skyTime: 1, rainTime: 1, animate: true });
    const fog = world.scene.fog;
    expect(fog).toBeInstanceOf(Fog);
    if (!(fog instanceof Fog)) return;
    expect(fog.far).toBeCloseTo(190 - WEATHER[state].mist * 130, 10);
    expect(fog.near).toBeCloseTo(30 - WEATHER[state].mist * 22, 10);
    expect(world.weather.rain.points.visible).toBe(WEATHER[state].rain > 0.01);
    expect(world.sky.uniforms.uCloudAmt.value).toBeCloseTo(look.cloudAmt, 10);
    expect(world.water.distortion.value).toBeCloseTo(world.water.baseDistortion * (1 + WEATHER[state].wind * 1.6), 10);
    expect(world.life.gulls.every((g) => g.mesh.visible)).toBe(WEATHER[state].rain < 0.5);
  });

  it('niebla is the foggiest and viento the windiest', () => {
    const far = (s: WeatherState): number => {
      const w = build(false);
      w.applyLook(lookFor(s));
      return w.scene.fog instanceof Fog ? w.scene.fog.far : Infinity;
    };
    const distortion = (s: WeatherState): number => {
      const w = build(false);
      w.applyLook(lookFor(s));
      return w.water.distortion.value;
    };
    expect(Math.min(...WEATHER_STATES.map(far))).toBe(far('niebla'));
    expect(Math.max(...WEATHER_STATES.map(distortion))).toBe(distortion('viento'));
  });

  it('lights windows, lamps and halos at night and not by day', () => {
    const world = build(false);
    world.applyLook(lookFor('despejado', 0));
    expect(world.palafitos.houses.every((h) => h.glassMat.emissiveIntensity === 0)).toBe(true);
    expect(world.palafitos.lampMat.emissiveIntensity).toBe(0);
    world.applyLook(lookFor('despejado', 1));
    expect(world.palafitos.houses.every((h) => h.glassMat.emissiveIntensity === 1.25)).toBe(true);
    expect(world.palafitos.lampMat.emissiveIntensity).toBe(3);
    expect(world.palafitos.haloMat.opacity).toBeCloseTo(0.22, 10);
    expect(world.palafitos.lampHaloMat.opacity).toBeCloseTo(0.45, 10);
    expect(world.life.gulls.every((g) => !g.mesh.visible)).toBe(true);
  });

  it('highlights the focused or hovered house only', () => {
    const world = build(false);
    world.applyLook(lookFor('despejado', 0));
    world.setHighlight(-1, 2);
    const glass = world.palafitos.houses.map((h) => h.glassMat.emissiveIntensity);
    expect(glass).toEqual([0, 0, 1.6, 0]);
    expect(world.palafitos.houses.map((h) => h.wallMat.emissive.r > 0)).toEqual([false, false, true, false]);
    world.setHighlight(-1, -10);
    expect(world.palafitos.houses.every((h) => h.glassMat.emissiveIntensity === 0)).toBe(true);
  });

  it('lights from the sun by day and from the moon at night, dimmer and bluer', () => {
    const world = build(false);
    world.applyLook(lookFor('despejado', 0));
    const day = { intensity: world.lights.sun.intensity, blue: world.lights.sun.color.b - world.lights.sun.color.r };
    world.applyLook(lookFor('despejado', 1));
    expect(world.lights.sun.intensity).toBeLessThan(day.intensity / 4);
    expect(world.lights.sun.color.b - world.lights.sun.color.r).toBeGreaterThan(day.blue);
  });
});

describe('dispose', () => {
  it('frees every geometry, material and texture of the world', () => {
    const world = build(true);
    const fired = new Set<unknown>();
    const track = (o: BufferGeometry | Material | Texture): void => {
      o.addEventListener('dispose', () => fired.add(o));
    };
    const all = collectDisposables(world.scene, world.sky.envScene);
    expect(all.size).toBeGreaterThan(100);
    for (const o of all) track(o);
    world.dispose();
    const missed = [...all].filter((o) => !fired.has(o));
    expect(missed.map((o) => o.type)).toEqual([]);
    expect(fired.has(world.sky.geometry)).toBe(true);
    expect(fired.has(world.palafitos.houses[0]?.glassMat)).toBe(true);
    expect(fired.has(world.cordillera.material)).toBe(true);
    expect(fired.has(world.weather.rain.material)).toBe(true);
    expect(fired.has(world.forest.meshes[0]?.geometry)).toBe(true);
  });

  it('can be called twice', () => {
    const world = build(false);
    world.dispose();
    expect(() => world.dispose()).not.toThrow();
  });
});
