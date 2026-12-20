import { BackSide, Color, Texture, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { computeLook } from './look';
import { applyLights, createLights, MOON_DIRECTION, sunDirection } from './sun-moon';
import { applySky, createSky } from './sky';
import { applyWater, createWater } from './water';

const day = computeLook({ t: 0, morning: false, weather: 'despejado', rainMix: 0 });
const dusk = computeLook({ t: 0.5, morning: false, weather: 'despejado', rainMix: 0 });
const night = computeLook({ t: 1, morning: false, weather: 'despejado', rainMix: 0 });

describe('sky', () => {
  it('is a back-face dome around the camera that draws first and ignores fog and depth', () => {
    const sky = createSky({ moonPhase: 0.25 });
    expect(sky.mesh.material).toBe(sky.material);
    expect(sky.material.side).toBe(BackSide);
    expect(sky.material.depthWrite).toBe(false);
    expect(sky.material.fog).toBe(false);
    expect(sky.mesh.renderOrder).toBe(-1);
    expect(sky.mesh.frustumCulled).toBe(false);
    expect(sky.uniforms.uMoonPhase.value).toBe(0.25);
    expect(sky.envScene.children).toHaveLength(1);
  });

  it('shows the sun by day and the moon and stars at night', () => {
    const sky = createSky({ moonPhase: 0.5 });
    applySky(sky, day);
    expect([sky.uniforms.uSunAmt.value, sky.uniforms.uMoonAmt.value, sky.uniforms.uStars.value]).toEqual([1, 0, 0]);
    applySky(sky, night);
    expect([sky.uniforms.uSunAmt.value, sky.uniforms.uMoonAmt.value, sky.uniforms.uStars.value]).toEqual([0, 1, 1]);
    expect(sky.uniforms.uSunDir.value.y).toBeLessThan(0);
    expect(sky.uniforms.uTop.value.getHex()).not.toBe(new Color().getHex());
  });

  it('keeps the sun and the moon on the same centred vertical, as in the artboard', () => {
    expect(MOON_DIRECTION.x).toBeCloseTo(0.06 / Math.hypot(0.06, 0.29, 1), 10);
    expect(sunDirection(day).x).toBeCloseTo(0.06 / Math.hypot(0.06, 0.3, 1), 10);
  });
});

describe('lights', () => {
  it('casts shadows only in high quality and follows the look', () => {
    expect(createLights(true).sun.castShadow).toBe(true);
    const low = createLights(false);
    expect(low.sun.castShadow).toBe(false);
    const dir = applyLights(low, day);
    expect(low.sun.intensity).toBeCloseTo(day.lightInt, 10);
    expect(low.sun.position.clone().normalize().distanceTo(dir)).toBeLessThan(1e-9);
    expect(low.hemi.intensity).toBeCloseTo(day.hemiInt, 10);
  });

  it('lights the scene from the moon at night and never from below the horizon at dusk', () => {
    const lights = createLights(true);
    expect(applyLights(lights, night).distanceTo(MOON_DIRECTION)).toBeLessThan(1e-9);
    const duskDir = applyLights(lights, dusk);
    expect(duskDir.y).toBeGreaterThan(0);
    expect(duskDir.y / Math.hypot(duskDir.x, duskDir.z)).toBeCloseTo(0.08, 1);
  });
});

describe('water', () => {
  it('reflects the sky with the three.js Water addon and gets rougher with the wind', () => {
    const water = createWater(new Texture(), true);
    expect(water.mesh.rotation.x).toBeCloseTo(-Math.PI / 2, 10);
    const calm = water.distortion.value;
    applyWater(water, computeLook({ t: 0, morning: false, weather: 'viento', rainMix: 0 }), new Vector3(0, 1, 0));
    expect(water.distortion.value).toBeCloseTo(calm * 2.6, 10);
    applyWater(water, day, new Vector3(0, 1, 0));
    expect(water.distortion.value).toBeCloseTo(calm * (1 + 0.15 * 1.6), 10);
  });

  it('tints the sea and the sun glint from the look', () => {
    const water = createWater(new Texture(), false);
    const dir = new Vector3(0.3, 0.6, -1).normalize();
    applyWater(water, night, dir);
    expect(water.sunDirection.distanceTo(dir)).toBeLessThan(1e-9);
    expect(water.waterColor.b).toBeGreaterThan(water.waterColor.r);
    applyWater(water, day, dir);
    expect(water.waterColor.g).toBeGreaterThan(0.05);
  });
});
