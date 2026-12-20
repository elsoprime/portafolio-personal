import { Color, DirectionalLight, HemisphereLight, Vector3 } from 'three';
import { setSrgb } from './colors';
import type { Look } from './look';

/**
 * Sun and moon placement and the scene lights. The sun and the moon sit on the same centred vertical
 * (x = 0.06), so the cordillera's volcano is placed off to one side to keep both visible.
 */

/** Direction of the moon from the camera (read-only; copy it before changing). */
export const MOON_DIRECTION = new Vector3(0.06, 0.29, -1).normalize();

/** Direction of the sun for a look: fixed azimuth, elevation from the time of day. */
export const sunDirection = (look: Pick<Look, 'sunElev'>): Vector3 => new Vector3(0.06, look.sunElev, -1).normalize();

/** The light comes from the moon at night and never from below the horizon. */
export function lightDirection(look: Pick<Look, 'sunElev' | 'moonLight'>): Vector3 {
  if (look.moonLight) return MOON_DIRECTION.clone();
  const sun = sunDirection(look);
  return look.sunElev < 0.08 ? sun.setY(0.08).normalize() : sun;
}

export type Lights = { hemi: HemisphereLight; sun: DirectionalLight; fill: DirectionalLight };

const MOON_FILL = new Color(0.62, 0.7, 1);

export function createLights(high: boolean): Lights {
  const hemi = new HemisphereLight(0xffffff, 0x221f1a, 0.9);
  const sun = new DirectionalLight(0xffffff, 2);
  sun.castShadow = high;
  sun.shadow.mapSize.set(high ? 2048 : 1024, high ? 2048 : 1024);
  Object.assign(sun.shadow.camera, { left: -6, right: 6, top: 5, bottom: -3, near: 1, far: 90 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.02;
  const fill = new DirectionalLight(0xffeedd, 0.5);
  fill.position.set(4, 6, 20);
  return { hemi, sun, fill };
}

/** Applies the look to the lights and returns the direction the light comes from. */
export function applyLights(lights: Lights, look: Look): Vector3 {
  const dir = lightDirection(look);
  lights.sun.position.copy(dir).multiplyScalar(40);
  setSrgb(lights.sun.color, look.lightColor);
  lights.sun.intensity = look.lightInt;
  setSrgb(lights.hemi.color, look.sky[1]);
  lights.hemi.intensity = look.hemiInt;
  // At night the moon is behind the houses, so the fill light from the viewer side becomes cool moonlight.
  lights.fill.intensity = look.fillInt;
  lights.fill.color.setRGB(1, 0.93, 0.87).lerp(MOON_FILL, look.stars);
  return dir;
}
