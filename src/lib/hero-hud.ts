import { scenePhase, type ScenePhase, type SceneTime } from './ancud-time';

/** Pure helpers of the hero HUD: the "Hora de la escena" slider, its phase names and the hero tone. */

/** Artboard `timeLabel`, capitalised for the slider's `aria-valuetext` and ticks. */
const PHASE_LABELS = { dia: 'Día', amanecer: 'Amanecer', atardecer: 'Atardecer', noche: 'Noche' } as const satisfies Record<ScenePhase, string>;

/** Slider value 0..100 (whole steps) -> scene time. `morning` decides whether the middle is dawn or dusk. */
export function sliderToSceneTime(value: number, morning: boolean): SceneTime {
  const t = sliderToT(value);
  return { t, morning, phase: scenePhase(t, morning) };
}

const sliderToT = (value: number): number => (Number.isFinite(value) ? Math.min(100, Math.max(0, Math.round(value))) / 100 : 0);

/** Scene time 0..1 -> nearest slider step 0..100. */
export function sceneTimeToSlider(t: number): number {
  return Math.min(100, Math.max(0, Math.round(t * 100)));
}

export function phaseLabel(t: number, morning: boolean): string {
  return PHASE_LABELS[scenePhase(t, morning)];
}

/** The label under the middle of the slider. */
export function midPhaseLabel(morning: boolean): string {
  return PHASE_LABELS[morning ? 'amanecer' : 'atardecer'];
}

export type HeroTone = 'light' | 'dark';

/**
 * Colour palette of the hero text for the scene: dark text on a bright day sky, light text from
 * t = 0.3 on (artboard: `theme = t < 0.3 ? 'light' : 'dark'`).
 */
export function heroTone(t: number): HeroTone {
  return t < 0.3 ? 'light' : 'dark';
}

/** The live weather is refreshed this often. */
export const WEATHER_REFRESH_MS = 15 * 60_000;

/** Refresh every 15 minutes, never while the tab is hidden. */
export function shouldRefreshWeather({ lastFetchedAt, now, hidden }: { lastFetchedAt: number; now: number; hidden: boolean }): boolean {
  return !hidden && now - lastFetchedAt >= WEATHER_REFRESH_MS;
}
