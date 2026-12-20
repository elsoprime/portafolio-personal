import { HOUSE_TAGS, resolveTarget } from '@/lib/house-tags';
import type { HouseIndex } from '@/scene/constants';

/**
 * What choosing a house does (a label, or a click on the house in the scene). Until the houses can be
 * entered (T12) it goes to the matching page section, like a navbar link; T12 replaces this function.
 */
export function activateHouse(index: HouseIndex): void {
  const id = resolveTarget(HOUSE_TAGS[index].targets, (candidate) => document.getElementById(candidate) !== null);
  // Setting the hash scrolls (smooth, or instant with reduced motion: see globals.css) and moves the keyboard focus point there.
  if (id) window.location.hash = id;
}
