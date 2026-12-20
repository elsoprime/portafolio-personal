import { PlaneGeometry, Vector3, type Color, type Texture } from 'three';
import { Water } from 'three/addons/objects/Water.js';
import { setSrgb } from './colors';
import type { Look } from './look';
import { colorUniform, numberUniform, vector3Uniform, type NumberUniform } from './uniforms';

/**
 * The sea: the three.js Water addon (planar reflection, ripples, sun glint). The artboard also passed a
 * `size` option, which the addon ignores (its `size` uniform stays 1), so it is left out here.
 */

export type WaterHandle = {
  mesh: Water;
  sunDirection: Vector3;
  sunColor: Color;
  waterColor: Color;
  time: NumberUniform;
  distortion: NumberUniform;
  /** Distortion with no wind. */
  baseDistortion: number;
};

export function createWater(normals: Texture, high: boolean): WaterHandle {
  const mesh = new Water(new PlaneGeometry(600, 600), {
    textureWidth: high ? 1024 : 384,
    textureHeight: high ? 1024 : 384,
    waterNormals: normals,
    sunDirection: new Vector3(0.06, 0.1, -1).normalize(),
    sunColor: 0xffffff,
    waterColor: 0x0f3540,
    distortionScale: high ? 2.2 : 1.4,
    fog: true,
  });
  mesh.rotation.x = -Math.PI / 2;
  const distortion = numberUniform(mesh.material, 'distortionScale');
  return {
    mesh,
    sunDirection: vector3Uniform(mesh.material, 'sunDirection'),
    sunColor: colorUniform(mesh.material, 'sunColor'),
    waterColor: colorUniform(mesh.material, 'waterColor'),
    time: numberUniform(mesh.material, 'time'),
    distortion,
    baseDistortion: distortion.value,
  };
}

/** `lightDir` is the direction the sun or moon light comes from (see `applyLights`). */
export function applyWater(water: WaterHandle, look: Look, lightDir: Vector3): void {
  water.distortion.value = water.baseDistortion * (1 + look.wind * 1.6);
  water.sunDirection.copy(lightDir).normalize();
  setSrgb(water.sunColor, look.lightColor).multiplyScalar(Math.min(1, look.lightInt * 0.5));
  setSrgb(water.waterColor, look.sea);
}
