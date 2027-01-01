import { HERO_V2_SCENE_ASSETS, type HeroV2Scene } from '@/lib/hero-v2-assets';
import { dominantPhase } from '@/lib/hero-phase';
import { atmosphereCoverage, type HeroAtmosphere } from '@/lib/hero-v2-weather';
import type { WeatherStateName } from '@/lib/weather-states';

export type { HeroV2Scene };

/** How covered the sky is. Without real data (PR 02 rule, D2) it is `cubierto` for the site's cloudy weather and `parcial` for every other state; with it (PR 04) the WMO code and the cloud cover decide. */
export type HeroV2Coverage = 'parcial' | 'cubierto';

const PHASE_NAME = { day: 'dia', tarde: 'atardecer', night: 'noche' } as const;

export function heroV2Coverage(weather: WeatherStateName | null | undefined, atmosphere?: HeroAtmosphere): HeroV2Coverage {
  return (atmosphere && atmosphereCoverage(atmosphere)) ?? (weather === 'nublado' ? 'cubierto' : 'parcial');
}

/**
 * The scene the new hero shows: the site's phase (`dominantPhase` of the scene time `t`, the picture that weighs most: dawn and dusk are both the
 * tarde one) times the coverage. Missing data falls back to parcial, and to day without a time. Pure: the same inputs the HUD publishes
 * (hero-scene-store.ts), which already include the `?hora=` and `?clima=` of the development override.
 */
export function heroV2Scene({ t, weather, atmosphere }: { t?: number | null; weather?: WeatherStateName | null; atmosphere?: HeroAtmosphere }): HeroV2Scene {
  const phase = dominantPhase(t ?? Number.NaN);
  return `${PHASE_NAME[phase]}-${heroV2Coverage(weather, atmosphere)}`;
}

/** The files of a scene. A scene not derived yet (the manifest lists the six, but only has the ones whose HD master was processed) shows the día parcial files. */
type HeroV2SceneEntry = (typeof HERO_V2_SCENE_ASSETS)[keyof typeof HERO_V2_SCENE_ASSETS];
export function heroV2Assets(scene: HeroV2Scene): HeroV2SceneEntry {
  const entries: Partial<Record<HeroV2Scene, HeroV2SceneEntry>> = HERO_V2_SCENE_ASSETS;
  return entries[scene] ?? HERO_V2_SCENE_ASSETS['dia-parcial'];
}
