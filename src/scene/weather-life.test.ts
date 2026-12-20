import { Object3D, Sprite, Texture, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { WEATHER_STATES } from '@/lib/weather';
import { createLife } from './life';
import { WEATHER, computeLook } from './look';
import { seededRandom } from './noise';
import { countTriangles, findNonFinite } from './stats';
import { createWeatherFx, skyTimeStep } from './weather-fx';

const look = (weather: (typeof WEATHER_STATES)[number], t = 0) => {
  const rainMix = WEATHER[weather].rain;
  return { look: computeLook({ t, morning: false, weather, rainMix }), rainMix };
};

describe('weather fx', () => {
  it('has 1400 drops in a line list, hidden until it rains', () => {
    const fx = createWeatherFx(seededRandom(5), new Texture());
    expect(fx.rain.points.geometry.getAttribute('position').count).toBe(2800);
    expect(fx.rain.points.visible).toBe(false);
    expect(fx.mist.planes).toHaveLength(3);
  });

  it.each(WEATHER_STATES)('state %s shows rain and mist as the table says', (state) => {
    const fx = createWeatherFx(seededRandom(5), new Texture());
    const { look: l, rainMix } = look(state);
    fx.applyLook(l);
    fx.setRain(rainMix);
    fx.tick(10, 4);
    expect(fx.rain.points.visible).toBe(WEATHER[state].rain > 0.01);
    expect(fx.rain.uniforms.uAlpha.value).toBeCloseTo(l.rainAlpha * rainMix, 10);
    for (const p of fx.mist.planes) expect(p.mesh.material.opacity).toBeCloseTo(l.mist * p.base, 10);
    expect(fx.rain.uniforms.uTime.value).toBe(4);
  });

  it('fog is the foggiest state and rain the wettest', () => {
    const opacity = (state: (typeof WEATHER_STATES)[number]): number => {
      const fx = createWeatherFx(seededRandom(5), new Texture());
      fx.applyLook(look(state).look);
      fx.tick(0, 0);
      return fx.mist.planes.reduce((n, p) => n + p.mesh.material.opacity, 0);
    };
    const all = WEATHER_STATES.map((s) => [s, opacity(s)] as const).sort((a, b) => b[1] - a[1]);
    expect(all[0]?.[0]).toBe('niebla');
    const alpha = (state: (typeof WEATHER_STATES)[number]): number => {
      const fx = createWeatherFx(seededRandom(5), new Texture());
      fx.applyLook(look(state).look);
      fx.setRain(WEATHER[state].rain);
      return fx.rain.uniforms.uAlpha.value;
    };
    expect(alpha('lluvia')).toBeGreaterThan(alpha('llovizna'));
    expect(alpha('despejado')).toBe(0);
  });

  it('draws fewer drops in low quality', () => {
    const fx = createWeatherFx(seededRandom(5), new Texture());
    fx.setQuality(false);
    expect(fx.rain.points.geometry.drawRange.count).toBe(1000);
    fx.setQuality(true);
    expect(fx.rain.points.geometry.drawRange.count).toBe(2800);
  });

  it('moves the clouds faster with the wind', () => {
    expect(skyTimeStep(1, 0)).toBe(0.5);
    expect(skyTimeStep(1, 1)).toBe(3);
    expect(skyTimeStep(0.5, 1)).toBe(1.5);
  });
});

describe('life: boats, smoke and gulls', () => {
  const makeLife = () => {
    const rowboat = new Object3D();
    const emitters = [new Object3D(), new Object3D()];
    emitters.forEach((e, i) => e.position.set(i, 3, 0));
    return { rowboat, life: createLife({ rnd: seededRandom(9), glow: new Texture(), rowboat, emitters }) };
  };

  it('has five gulls and five smoke puffs per chimney', () => {
    const { life } = makeLife();
    expect(life.gulls).toHaveLength(5);
    expect(life.smoke).toHaveLength(10);
    expect(life.group.children.filter((c) => c instanceof Sprite)).toHaveLength(10);
  });

  it('rocks the rowboat and keeps it near its mooring', () => {
    const { rowboat, life } = makeLife();
    life.update(3, 0.3, 0.2);
    expect(Math.abs(rowboat.position.y)).toBeLessThanOrEqual(0.04 + 1e-9);
    expect(Math.abs(rowboat.rotation.z)).toBeLessThanOrEqual(0.035 + 1e-9);
  });

  it('lets the smoke rise from the chimney and lean with the wind', () => {
    const { life } = makeLife();
    life.update(0, 0, 0.3);
    const calm = life.smoke.map((p) => p.sprite.position.clone());
    life.update(0, 1, 0.3);
    const windy = life.smoke.map((p) => p.sprite.position.clone());
    const first = life.smoke[0];
    expect(first?.sprite.material.opacity).toBeGreaterThanOrEqual(0);
    expect(first?.sprite.material.opacity).toBeLessThanOrEqual(0.3);
    const lean = (a: Vector3[]) => a.reduce((n, v) => n + v.x, 0);
    expect(lean(windy)).toBeGreaterThan(lean(calm));
    expect(life.smoke.every((p) => p.sprite.position.y >= 3 - 1e-9)).toBe(true);
  });

  it('shows the gulls only by day without rain', () => {
    const { life } = makeLife();
    life.setDaylight(true);
    expect(life.gulls.every((g) => g.mesh.visible)).toBe(true);
    life.setDaylight(false);
    expect(life.gulls.every((g) => !g.mesh.visible)).toBe(true);
  });

  it('flies the gulls in circles above the water with finite transforms', () => {
    const { life } = makeLife();
    for (let t = 0; t < 60; t += 1.7) life.update(t, 0.4, 0.2);
    expect(findNonFinite(life.group)).toEqual([]);
    for (const g of life.gulls) expect(g.mesh.position.y).toBeGreaterThan(4);
    expect(countTriangles(life.group)).toBe(5 * 2);
  });
});
