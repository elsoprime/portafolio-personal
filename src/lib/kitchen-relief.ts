/**
 * The simulated 3D relief of a talla in its ficha (S2): CSS perspective + rotateX/rotateY that follow the pointer, and a
 * separate shadow layer that moves its own way. Pure geometry here; the component only writes the numbers into CSS variables.
 * No full spin: the tilt never exceeds `maxTilt` degrees.
 */
export const RELIEF = { maxTilt: 14, shadowReach: 18, shadowRest: 10, shadowLift: 8 } as const;

export type Relief = {
  /** Degrees. */
  rotateX: number;
  rotateY: number;
  /** Shadow layer offset, px. */
  shadowX: number;
  shadowY: number;
};

export const REST_RELIEF: Relief = { rotateX: 0, rotateY: 0, shadowX: 0, shadowY: RELIEF.shadowRest };

const clamp = (value: number): number => Math.max(-1, Math.min(value, 1));

/** Relief for a pointer at `point` (px, relative to the figure box): the figure turns toward it, the shadow slides the opposite way. */
export function reliefFromPointer(point: { x: number; y: number }, box: { width: number; height: number }): Relief {
  if (box.width <= 0 || box.height <= 0) return REST_RELIEF;
  const nx = clamp((point.x / box.width) * 2 - 1);
  const ny = clamp((point.y / box.height) * 2 - 1);
  return {
    rotateX: -ny * RELIEF.maxTilt,
    rotateY: nx * RELIEF.maxTilt,
    shadowX: -nx * RELIEF.shadowReach,
    shadowY: RELIEF.shadowRest - ny * RELIEF.shadowLift,
  };
}

/** Short tilts for a tap or a key press (no pointer to follow). */
export const TAP_POSES: readonly Relief[] = [
  { rotateX: 4, rotateY: -12, shadowX: 15, shadowY: 8 },
  { rotateX: -6, rotateY: 11, shadowX: -14, shadowY: 14 },
  { rotateX: 10, rotateY: 4, shadowX: -5, shadowY: 3 },
];

/** The pose after `index` (pass -1 for the first). */
export function nextTapPose(index: number): { index: number; relief: Relief } {
  const next = (index + 1) % TAP_POSES.length;
  return { index: next, relief: TAP_POSES[next] ?? REST_RELIEF };
}
