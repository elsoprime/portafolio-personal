import { TAN } from './constants';
import type { Vec3 } from './math';

/** Orbit-style camera rig of the artboard: a target, a radius and two angles. */
export type CameraRig = { target: Vec3; radius: number; theta: number; phi: number };

/**
 * Overview framing. Wide screens: the four houses sit right of the hero copy. Narrow screens:
 * centred and farther. The eye is near the water looking slightly up (horizon at about 60% of the height).
 */
export function overviewCamera(aspect: number): CameraRig {
  if (aspect >= 1.1) {
    const radius = 22;
    const tilt = 0.065;
    return { target: [-1.15, 1.0 + radius * tilt, 0], radius, theta: 0, phi: -Math.atan(tilt) };
  }
  const radius = Math.max(22, 3.9 / (TAN * aspect * 0.92));
  const tilt = 0.13;
  return { target: [0, 1.0 + radius * tilt, 0], radius, theta: 0, phi: -Math.atan(tilt) };
}

export function cameraEye(c: CameraRig): Vec3 {
  return [
    c.target[0] + c.radius * Math.sin(c.theta) * Math.cos(c.phi),
    c.target[1] + c.radius * Math.sin(c.phi),
    c.target[2] + c.radius * Math.cos(c.theta) * Math.cos(c.phi),
  ];
}
