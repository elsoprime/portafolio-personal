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

/** Look-around offset of the visitor (drag or arrow keys), added to the overview framing. */
export type Nudge = { theta: number; phi: number };

const NUDGE_THETA = 0.3;
const NUDGE_PHI_MIN = -0.08;
const NUDGE_PHI_MAX = 0.1;
const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));

export function clampNudge({ theta, phi }: Nudge): Nudge {
  return { theta: clamp(theta, -NUDGE_THETA, NUDGE_THETA), phi: clamp(phi, NUDGE_PHI_MIN, NUDGE_PHI_MAX) };
}

/** A drag of (`dx`, `dy`) px on a `width` x `height` stage: dragging right looks left, dragging down looks up. */
export function dragNudge(start: Nudge, dx: number, dy: number, width: number, height: number): Nudge {
  return clampNudge({ theta: start.theta - (dx / width) * 1.2, phi: start.phi + (dy / height) * 0.5 });
}

const KEY_STEPS: Record<string, readonly [number, number]> = {
  ArrowLeft: [-0.06, 0],
  ArrowRight: [0.06, 0],
  ArrowUp: [0, 0.03],
  ArrowDown: [0, -0.03],
};

/** The nudge after an arrow key, or null for any other key. */
export function keyNudge(current: Nudge, key: string): Nudge | null {
  const step = KEY_STEPS[key];
  return step ? clampNudge({ theta: current.theta + step[0], phi: current.phi + step[1] }) : null;
}

/** Overview framing looked around by `nudge`; the pitch never leaves -0.2..0.32 rad. */
export function nudgedOverview(aspect: number, nudge: Nudge): CameraRig {
  const base = overviewCamera(aspect);
  return { ...base, theta: base.theta + nudge.theta, phi: clamp(base.phi + nudge.phi, -0.2, 0.32) };
}
