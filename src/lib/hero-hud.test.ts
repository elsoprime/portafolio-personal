import { describe, expect, it } from 'vitest';
import { WEATHER_REFRESH_MS, heroTone, midPhaseLabel, phaseLabel, sceneTimeToSlider, shouldRefreshWeather, skyBrightness, sliderToSceneTime } from './hero-hud';

describe('time slider', () => {
  it('maps the slider 0..100 to the scene time 0..1 and names its phase', () => {
    expect(sliderToSceneTime(0, false)).toEqual({ t: 0, morning: false, phase: 'dia' });
    expect(sliderToSceneTime(50, false)).toEqual({ t: 0.5, morning: false, phase: 'atardecer' });
    expect(sliderToSceneTime(50, true)).toEqual({ t: 0.5, morning: true, phase: 'amanecer' });
    expect(sliderToSceneTime(100, false)).toEqual({ t: 1, morning: false, phase: 'noche' });
  });

  it('puts the phase boundaries at 25 and 75 like the artboard', () => {
    expect(sliderToSceneTime(24, false).phase).toBe('dia');
    expect(sliderToSceneTime(25, false).phase).toBe('atardecer');
    expect(sliderToSceneTime(74, false).phase).toBe('atardecer');
    expect(sliderToSceneTime(75, false).phase).toBe('noche');
  });

  it('keeps out-of-range or fractional values inside 0..1', () => {
    expect(sliderToSceneTime(-10, false).t).toBe(0);
    expect(sliderToSceneTime(250, false).t).toBe(1);
    expect(sliderToSceneTime(33.4, false).t).toBe(0.33);
    expect(sliderToSceneTime(Number.NaN, false).t).toBe(0);
  });

  it('turns a scene time back into the nearest slider step', () => {
    expect(sceneTimeToSlider(0)).toBe(0);
    expect(sceneTimeToSlider(0.5)).toBe(50);
    expect(sceneTimeToSlider(0.333)).toBe(33);
    expect(sceneTimeToSlider(1)).toBe(100);
    expect(sceneTimeToSlider(7)).toBe(100);
    expect(sceneTimeToSlider(-1)).toBe(0);
  });

  it('round-trips every slider step', () => {
    for (let value = 0; value <= 100; value++) expect(sceneTimeToSlider(sliderToSceneTime(value, false).t)).toBe(value);
  });
});

describe('phase labels', () => {
  it('names the phase for aria-valuetext, with Amanecer before noon and Atardecer after', () => {
    expect(phaseLabel(0, false)).toBe('Día');
    expect(phaseLabel(0.5, true)).toBe('Amanecer');
    expect(phaseLabel(0.5, false)).toBe('Atardecer');
    expect(phaseLabel(1, true)).toBe('Noche');
  });

  it('names the middle tick of the slider', () => {
    expect(midPhaseLabel(true)).toBe('Amanecer');
    expect(midPhaseLabel(false)).toBe('Atardecer');
  });
});

describe('heroTone', () => {
  it('follows the brightness of the picture under the copy: dark text by day and at golden hour, light text at night', () => {
    expect(heroTone(0)).toBe('light');
    expect(heroTone(0.5)).toBe('light');
    expect(heroTone(0.6)).toBe('light');
    expect(heroTone(0.9)).toBe('dark');
    expect(heroTone(1)).toBe('dark');
  });

  it('switches once, going from day to night', () => {
    const tones = Array.from({ length: 101 }, (_, i) => heroTone(i / 100));
    expect(tones.filter((tone, i) => i > 0 && tone !== tones[i - 1])).toHaveLength(1);
  });

  it('gets darker as the night comes in', () => {
    expect(skyBrightness(1)).toBeLessThan(skyBrightness(0.5));
    expect(skyBrightness(0.5)).toBeGreaterThan(0.5);
    expect(skyBrightness(0)).toBeGreaterThan(skyBrightness(0.5));
    expect(skyBrightness(1)).toBeLessThan(0.5);
  });
});

describe('shouldRefreshWeather', () => {
  it('refreshes after 15 minutes, only while the page is visible', () => {
    expect(WEATHER_REFRESH_MS).toBe(15 * 60_000);
    expect(shouldRefreshWeather({ lastFetchedAt: 0, now: WEATHER_REFRESH_MS - 1, hidden: false })).toBe(false);
    expect(shouldRefreshWeather({ lastFetchedAt: 0, now: WEATHER_REFRESH_MS, hidden: false })).toBe(true);
    expect(shouldRefreshWeather({ lastFetchedAt: 0, now: WEATHER_REFRESH_MS * 3, hidden: true })).toBe(false);
  });
});
