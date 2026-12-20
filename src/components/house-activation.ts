import { enterHouse } from '@/components/house-store';
import type { HouseIndex } from '@/types/hero';

/** What choosing a house does (its label, or a click on the house in the scene): the picture zooms in and the house panel opens (S5). `opener` gets the focus back on exit. */
export function activateHouse(index: HouseIndex, opener?: HTMLElement | null): void {
  enterHouse(index, { trigger: opener ?? null });
}
