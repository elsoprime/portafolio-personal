import type { SceneOverride } from './dev-params';

/**
 * Development-only `?hora` / `?clima` override (see `dev-params.ts`). The Zod parser sits behind a dynamic
 * import so production builds never load it; there this resolves to undefined.
 */
export async function loadSceneOverride(search: string): Promise<SceneOverride | undefined> {
  if (process.env.NODE_ENV !== 'development') return undefined;
  return (await import('./dev-params')).parseSceneOverride(search, true);
}
