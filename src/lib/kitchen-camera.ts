/**
 * The camera of the first-person kitchen (M7, port of the owner-approved prototype `cocina-pala.html`): a fixed point of
 * view that only looks around. Yaw and pitch are in degrees; the room is a CSS 3D box drawn around the camera. Pure
 * geometry, so the limits, the four walls and the glide between them are unit-tested; the component only writes the
 * numbers into a CSS transform.
 */

export type Camera = { yaw: number; pitch: number };
export type KitchenZone = 'left' | 'center' | 'right' | 'exit';

/** Looks straight at the window (the front wall). */
export const CAMERA_START: Camera = { yaw: 0, pitch: 0 };
/** Yaw that faces each wall: the left wall (tallas), the window (front), the right wall (telar) and the exit wall (puerta). The yaw goes all the way round. */
export const VIEW_AT: Record<KitchenZone, number> = { left: -90, center: 0, right: 90, exit: 180 };
export const PITCH_MIN = -8;
export const PITCH_MAX = 9;
/** Half of the horizontal field of view, degrees. */
const HALF_VIEW = 38;

const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));

/** The yaw in (-180, 180]: the exit wall is 180 whichever way the visitor came to it. */
export function normalizeYaw(yaw: number): number {
  const wrapped = ((((yaw + 180) % 360) + 360) % 360) - 180;
  return wrapped === -180 ? 180 : wrapped;
}

/** The yaw goes all the way round (the room is a box with four walls); only the pitch has limits. */
export function clampCamera(camera: Camera): Camera {
  return { yaw: normalizeYaw(camera.yaw), pitch: clamp(camera.pitch, PITCH_MIN, PITCH_MAX) };
}

/** The camera after turning by the given degrees (yaw, pitch). */
export function turnCamera(camera: Camera, yaw: number, pitch: number): Camera {
  return clampCamera({ yaw: camera.yaw + yaw, pitch: camera.pitch + pitch });
}

/** Which of the four walls the camera is closest to: the buttons offer destinations by zone. */
export function zoneOf(yaw: number): KitchenZone {
  const at = normalizeYaw(yaw);
  if (at > 135 || at < -135) return 'exit';
  if (at > 45) return 'right';
  if (at < -45 && at >= -135) return 'left';
  return 'center';
}

/** The words of a room: what each wall shows (the caption), the corners between them and the turn button that goes to each wall. */
export type CameraLabels = { readonly direction: Readonly<Record<KitchenZone, string>>; readonly corner: string; readonly turn: Readonly<Record<KitchenZone, string>> };

export const KITCHEN_LABELS: CameraLabels = {
  direction: { center: 'Frente · ventana', left: 'Pared izquierda · tallas', right: 'Pared derecha · telar', exit: 'Salida · puerta' },
  corner: 'Esquina',
  turn: { left: 'Ver las tallas', center: 'Volver a la ventana', right: 'Ver el telar', exit: 'Ver la puerta' },
};

/** Which zone faces each wall of the box: reaching something on a wall with the keyboard brings the view to it. */
export const ZONE_OF_WALL: Readonly<Record<'frente' | 'izquierda' | 'derecha' | 'salida', KitchenZone>> = { frente: 'center', izquierda: 'left', derecha: 'right', salida: 'exit' };

/** Where the visitor is looking, in words (the small caption over the room). */
export function directionLabel(yaw: number, labels: CameraLabels = KITCHEN_LABELS): string {
  const at = normalizeYaw(yaw);
  const wall = (center: number): boolean => Math.abs(normalizeYaw(at - center)) < 32;
  for (const zone of ['center', 'left', 'right', 'exit'] as const) if (wall(VIEW_AT[zone])) return labels.direction[zone];
  return labels.corner;
}

/** The text of the turn button that goes to this view. */
export function zoneLabel(zone: KitchenZone, labels: CameraLabels = KITCHEN_LABELS): string {
  return labels.turn[zone];
}

/** The destinations of the left and the right turn button (turning left lowers the yaw): the room is a ring, so both always exist. */
export function destinationsFor(zone: KitchenZone): [KitchenZone, KitchenZone] {
  switch (zone) {
    case 'center':
      return ['left', 'right'];
    case 'right':
      return ['center', 'exit'];
    case 'exit':
      return ['right', 'left'];
    case 'left':
      return ['exit', 'center'];
  }
}

/** The shortest signed turn (degrees) from a yaw to a view, going round the back when that is shorter. */
export function turnDistance(yaw: number, to: KitchenZone): number {
  const delta = normalizeYaw(VIEW_AT[to] - yaw);
  return delta === 180 && VIEW_AT[to] !== 180 ? -180 : delta;
}

/** Milliseconds of a glide over `distance` degrees: 8.5 ms per degree between 340 and 830; instant with reduced motion. */
export function glideDuration(distance: number, reducedMotion: boolean): number {
  return reducedMotion ? 0 : clamp(Math.abs(distance) * 8.5, 340, 830);
}

/** The camera at `progress` (0…1) of a glide from `from` to a view: smoothstep on the yaw, the head levelling out. */
export function glideCamera(from: Camera, to: KitchenZone, progress: number): Camera {
  const t = clamp(progress, 0, 1);
  const eased = t * t * (3 - 2 * t);
  return { yaw: t === 1 ? VIEW_AT[to] : normalizeYaw(from.yaw + turnDistance(from.yaw, to) * eased), pitch: from.pitch * (1 - eased) };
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
