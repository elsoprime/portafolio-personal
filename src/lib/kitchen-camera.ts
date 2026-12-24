/**
 * The camera of the first-person kitchen (M7, port of the owner-approved prototype `cocina-pala.html`): a fixed point of
 * view that only looks around. Yaw and pitch are in degrees; the room is a CSS 3D box drawn around the camera. Pure
 * geometry, so the limits, the three views and the glide between them are unit-tested; the component only writes the
 * numbers into a CSS transform.
 */

export type Camera = { yaw: number; pitch: number };
export type KitchenZone = 'left' | 'center' | 'right';

/** Looks at the window: the plate straight ahead, a little to the left, as in the prototype. */
export const CAMERA_START: Camera = { yaw: -3, pitch: 0 };
/** Yaw that frames each view: the left wall (tallas), the window and the right wall (door). */
export const VIEW_AT: Record<KitchenZone, number> = { left: -86, center: -3, right: 87 };
export const YAW_LIMIT = 105;
export const PITCH_MIN = -8;
export const PITCH_MAX = 9;
/** Half of the horizontal field of view, degrees. */
const HALF_VIEW = 38;

const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));

export function clampCamera(camera: Camera): Camera {
  return { yaw: clamp(camera.yaw, -YAW_LIMIT, YAW_LIMIT), pitch: clamp(camera.pitch, PITCH_MIN, PITCH_MAX) };
}

/** The camera after turning by the given degrees (yaw, pitch), kept within the limits. */
export function turnCamera(camera: Camera, yaw: number, pitch: number): Camera {
  return clampCamera({ yaw: camera.yaw + yaw, pitch: camera.pitch + pitch });
}

/** Which of the three views the camera is closest to: the buttons offer destinations by zone. */
export function zoneOf(yaw: number): KitchenZone {
  return yaw < -47 ? 'left' : yaw > 47 ? 'right' : 'center';
}

/** Where the visitor is looking, in words (the small caption over the room). */
export function directionLabel(yaw: number): string {
  if (yaw < -70) return 'Pared izquierda · tallas';
  if (yaw < -32) return 'Esquina · fogón';
  if (yaw > 70) return 'Pared derecha · puerta';
  if (yaw > 32) return 'Esquina · alacena';
  return 'Frente · ventana';
}

/** The text of the turn button that goes to this view. */
export function zoneLabel(zone: KitchenZone): string {
  return zone === 'left' ? 'Ver las tallas' : zone === 'center' ? 'Volver a la ventana' : 'Ver puerta';
}

/** The destinations of the left and the right turn button: null hides the button (there is nothing further that way). */
export function destinationsFor(zone: KitchenZone): [KitchenZone | null, KitchenZone | null] {
  return zone === 'left' ? [null, 'center'] : zone === 'right' ? ['center', null] : ['left', 'right'];
}

/** Milliseconds of a glide over `distance` degrees: 8.5 ms per degree between 340 and 830; instant with reduced motion. */
export function glideDuration(distance: number, reducedMotion: boolean): number {
  return reducedMotion ? 0 : clamp(Math.abs(distance) * 8.5, 340, 830);
}

/** The camera at `progress` (0…1) of a glide from `from` to a view: smoothstep on the yaw, the head levelling out. */
export function glideCamera(from: Camera, to: KitchenZone, progress: number): Camera {
  const t = clamp(progress, 0, 1);
  const eased = t * t * (3 - 2 * t);
  return { yaw: from.yaw + (VIEW_AT[to] - from.yaw) * eased, pitch: from.pitch * (1 - eased) };
}

/** Degrees of turn of an arrow key (yaw, pitch), or null for any other key. */
export function keyTurn(key: string): [number, number] | null {
  switch (key) {
    case 'ArrowLeft':
      return [-4, 0];
    case 'ArrowRight':
      return [4, 0];
    case 'ArrowUp':
      return [0, 2];
    case 'ArrowDown':
      return [0, -2];
    default:
      return null;
  }
}

/** Degrees of turn (yaw, pitch) of a drag of `dx`, `dy` pixels: 100° per room width, the width kept between 360 and 900 px. */
export function dragTurn(dx: number, dy: number, roomWidth: number): [number, number] {
  const rate = 100 / clamp(roomWidth, 360, 900);
  return [dx * rate, dy * rate * 0.6];
}

/** The focal length (px) that frames the room: the 76° horizontal view in a wide room, the full height in a tall one. */
export function focalLength(width: number, height: number): number {
  return Math.max(width / (2 * Math.tan((HALF_VIEW * Math.PI) / 180)), height / 1.08);
}
