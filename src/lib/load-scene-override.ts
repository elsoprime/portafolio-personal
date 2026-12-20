import type { SceneOverride } from '@/lib/scene-override';

/**
 * Development-only `?hora` / `?clima` override (see `scene-override.ts`). The Zod parser sits behind a dynamic
 * import so production builds never load it; there this resolves to undefined.
 */
export async function loadSceneOverride(search: string): Promise<SceneOverride | undefined> {
  if (process.env.NODE_ENV !== 'development') return undefined;
  return (await import('./scene-override')).parseSceneOverride(search, true);
}
