import { useSyncExternalStore } from 'react';
import type { HouseIndex } from '@/types/hero';

/**
 * Which house is entered, and whether its panel is open yet (the picture zooms first). A tiny external store: the hero
 * labels, the console, the navbar and the panel all read and change it without prop drilling or a context provider.
 */
export type HouseView = {
  house: HouseIndex | null;
  /** `entering`: the picture is zooming toward the house; `open`: the panel is up. */
  phase: 'entering' | 'open';
  /** Slug of the project object that is open inside the Proyectos house, or null for the list of objects. */
  project: string | null;
};

const CLOSED: HouseView = { house: null, phase: 'entering', project: null };

let view: HouseView = CLOSED;
/** The element that opened the house: focus goes back to it on exit. */
let trigger: HTMLElement | null = null;
const listeners = new Set<() => void>();

function set(next: HouseView): void {
  view = next;
  for (const listener of listeners) listener();
}

export const getHouseView = (): HouseView => view;
export const getServerHouseView = (): HouseView => CLOSED;
export function subscribeHouse(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
export const useHouseView = (): HouseView => useSyncExternalStore(subscribeHouse, getHouseView, getServerHouseView);

/** Enter a house (`project`: open that object straight away). Already inside, it moves to that house and keeps the original trigger. */
export function enterHouse(index: HouseIndex, options: { trigger?: HTMLElement | null; project?: string | null } = {}): void {
  const project = options.project ?? null;
  if (view.house !== null) {
    set({ house: index, phase: 'open', project });
    return;
  }
  trigger = options.trigger ?? null;
  set({ house: index, phase: 'entering', project });
}

export function markOpen(): void {
  if (view.house !== null && view.phase === 'entering') set({ ...view, phase: 'open' });
}

export function selectProject(slug: string | null): void {
  if (view.house !== null) set({ ...view, project: slug });
}

/** Leaves the house. Returns the element that opened it (for the focus), or null. */
export function exitHouse(): HTMLElement | null {
  const opener = trigger;
  trigger = null;
  set(CLOSED);
  return opener;
}
