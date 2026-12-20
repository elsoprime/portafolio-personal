import { BASE_Y, HOUSES, houseHeight, roofHeight, type HouseIndex } from './constants';
import type { Vec3 } from './math';

/**
 * Where the four house labels hang. The engine projects `labelAnchor` to the screen every frame and
 * `placeLabel` decides whether the label shows and how high its stem is (ported from the artboard's `placeLabels`).
 */

/** World point above the roof ridge, on the front face of the house. */
export function labelAnchor(index: HouseIndex): Vec3 {
  const house = HOUSES[index];
  if (!house) throw new RangeError(`no house ${index}`);
  return [house.x, BASE_Y + houseHeight(house) + roofHeight(house) + 0.15, house.z + house.d / 2];
}

export type LabelPlacement = { visible: boolean; x: number; y: number; stem: number };

/**
 * `point` is the anchor in CSS pixels inside the scene (null when behind the camera). Labels stay while
 * within 60 px of the sides and below the 40 px of the navbar. The houses stand side by side, so every
 * other label hangs higher to keep them apart.
 */
export function placeLabel(point: { x: number; y: number } | null, size: { width: number; height: number }, index: number): LabelPlacement {
  const stem = index % 2 ? 44 : 12;
  if (!point) return { visible: false, x: 0, y: 0, stem };
  const off = point.x < -60 || point.x > size.width + 60 || point.y < 40 || point.y > size.height;
  return { visible: !off, x: point.x, y: point.y, stem };
}
