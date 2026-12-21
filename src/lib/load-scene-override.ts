import type { SceneOverride } from '@/lib/scene-override';

/**
 * Development-only `?hora` / `?clima` override (see `scene-override.ts`). The Zod parser sits behind a dynamic
 * import so production builds never load it; there this resolves to undefined.
 */
export function loadSceneOverride(search: string): Promise<SceneOverride | undefined> {
  if (process.env.NODE_ENV !== 'development') return Promise.resolve(undefined);
  let pending = loads.get(search);
  if (!pending) {
    pending = import('./scene-override').then((module) => module.parseSceneOverride(search, true));
    loads.set(search, pending);
  }
  return pending;
}

/** One import per query string, so the HUD can start it when its module loads (before hydration) and read it later. */
const loads = new Map<string, Promise<SceneOverride | undefined>>();
