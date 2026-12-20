import { useSyncExternalStore } from 'react';
import type { SceneController } from '@/scene/controller';

/**
 * The running scene controller, shared between `HeroScene` (which creates it) and the hero UI of T11
 * (HUD: time slider, weather, quality, pause). It lives outside React props because the hero is a
 * server component that cannot pass functions to client components. Null until the scene is ready and
 * while the CSS fallback shows.
 */

let current: SceneController | null = null;
const listeners = new Set<() => void>();

export function setSceneController(controller: SceneController | null): void {
  if (current === controller) return;
  current = controller;
  for (const listener of listeners) listener();
}

const subscribe = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export function useSceneController(): SceneController | null {
  return useSyncExternalStore(
    subscribe,
    () => current,
    () => null,
  );
}
