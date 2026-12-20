import { HERO_ASSETS } from '@/lib/hero-assets';
import { phaseWeights } from '@/lib/hero-phase';
import { HERO_PHASES } from '@/types/hero';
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

const luminance = (hex: string): number => {
  const channel = (start: number): number => parseInt(hex.slice(start, start + 2), 16) / 255;
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
};

/** How bright the top of the picture is at scene time `t`: the plates' sky colours weighted by how much each render shows. */
export function skyBrightness(t: number): number {
  const weights = phaseWeights(t);
  return HERO_PHASES.reduce((sum, phase) => sum + weights[phase] * luminance(HERO_ASSETS.skyTop[phase]), 0);
}

/**
 * Colour palette of the hero text for the picture: the light palette (dark text) while the sky is bright, the dark palette
 * (light text) once it is not. It follows the real brightness of the renders (the golden-hour sky is the brightest one).
 */
export function heroTone(t: number): HeroTone {
  return skyBrightness(t) >= 0.5 ? 'light' : 'dark';
}

/** The live weather is refreshed this often. */
export const WEATHER_REFRESH_MS = 15 * 60_000;

/** Refresh every 15 minutes, never while the tab is hidden. */
export function shouldRefreshWeather({ lastFetchedAt, now, hidden }: { lastFetchedAt: number; now: number; hidden: boolean }): boolean {
  return !hidden && now - lastFetchedAt >= WEATHER_REFRESH_MS;
}
