import { describe, expect, it } from 'vitest';
import { HERO_ASSETS } from '@/lib/hero-assets';
import { getHeroScene, publishHeroScene, subscribeHeroScene } from '@/lib/hero-scene-store';
import {
  WATER_FRAGMENT,
  WATER_GUARD,
  WATER_LIMITS,
  WATER_PHASES,
  WATER_VERTEX,
  guardDecision,
  waterCanvasSize,
  waterTextureUrl,
  heroSrcParts,
  waterTextureWidth,
  waveEnergy,
} from '@/lib/hero-water';
import { HERO_PHASES } from '@/types/hero';

const frames = (ms: number, count: number): number[] => Array.from({ length: count }, () => ms);

describe('guardDecision (the low-GPU guard)', () => {
  const needed = WATER_GUARD.warmup + WATER_GUARD.frames;

  it('keeps measuring until it has the warm-up plus the counted frames', () => {
    expect(guardDecision([])).toBe('measuring');
    expect(guardDecision(frames(16.7, needed - 1))).toBe('measuring');
  });

  it('runs the water when the median frame time is at 30 fps or better', () => {
    expect(guardDecision(frames(16.7, needed))).toBe('run');
    expect(guardDecision(frames(WATER_GUARD.medianLimitMs, needed))).toBe('run');
  });

  it('falls back to the static picture when the median is slower than the limit', () => {
    expect(guardDecision(frames(WATER_GUARD.medianLimitMs + 1, needed))).toBe('fallback');
    expect(guardDecision(frames(100, needed))).toBe('fallback');
  });

  it('does not count the warm-up frames (shader compile and texture upload)', () => {
    const warmup = frames(400, WATER_GUARD.warmup);
    expect(guardDecision([...warmup, ...frames(16.7, WATER_GUARD.frames)])).toBe('run');
  });

  it('judges by the median, so a few hitches do not cancel the water but a slow device does', () => {
    const hitches = [...frames(16.7, WATER_GUARD.warmup), ...frames(16.7, WATER_GUARD.frames - 4), 120, 120, 120, 120];
    expect(guardDecision(hitches)).toBe('run');
    const slow = [...frames(16.7, WATER_GUARD.warmup), ...frames(90, WATER_GUARD.frames - 4), 16, 16, 16, 16];
    expect(guardDecision(slow)).toBe('fallback');
  });
});

describe('waterCanvasSize', () => {
  it('caps the pixel ratio and the width, keeps the background aspect', () => {
    expect(waterCanvasSize({ boxWidth: 2111, dpr: 2, narrow: false })).toEqual({ width: WATER_LIMITS.maxWidth, height: HERO_ASSETS.height });
    expect(waterCanvasSize({ boxWidth: 1000, dpr: 3, narrow: false }).width).toBe(1250);
    expect(waterCanvasSize({ boxWidth: 800, dpr: 3, narrow: true }).width).toBe(1000);
    expect(waterCanvasSize({ boxWidth: 1600, dpr: 3, narrow: true }).width).toBe(WATER_LIMITS.maxWidthNarrow);
    const { width, height } = waterCanvasSize({ boxWidth: 700, dpr: 1, narrow: false });
    expect(height).toBe(Math.round((width * HERO_ASSETS.height) / HERO_ASSETS.width));
  });

  it('survives a zero box or an invalid pixel ratio', () => {
    expect(waterCanvasSize({ boxWidth: 0, dpr: Number.NaN, narrow: false }).width).toBeGreaterThanOrEqual(2);
    expect(waterCanvasSize({ boxWidth: 500, dpr: 0, narrow: false }).width).toBe(500);
  });
});

describe('textures', () => {
  it('reuses the width the <img> picked and only otherwise falls back to small on phones, full elsewhere', () => {
    expect(waterTextureWidth('http://x/hero/marea/day-1921.avif', true)).toBe(1921);
    expect(waterTextureWidth('http://x/hero/marea/night-960.webp', false)).toBe(960);
    expect(waterTextureWidth('', true)).toBe(960);
    expect(waterTextureWidth(undefined, false)).toBe(1921);
    expect(waterTextureWidth('http://x/hero/marea/day-5000.avif', false)).toBe(1921);
    expect(heroSrcParts('http://x/hero/marea/tarde-960.avif?v=1')).toEqual({ phase: 'tarde', width: 960 });
    expect(heroSrcParts('http://x/other.png')).toBeNull();
    expect([...WATER_PHASES]).toEqual([...HERO_PHASES]);
    expect(waterTextureUrl('tarde', 960)).toBe('/hero/marea/tarde-960.avif');
  });
});

describe('shaders', () => {
  it('are GLSL ES 3.00, take the three textures and the scene uniforms, and leave out the lab pointer ripples', () => {
    for (const source of [WATER_VERTEX, WATER_FRAGMENT]) expect(source.startsWith('#version 300 es')).toBe(true);
    for (const name of ['tex0', 'tex1', 'tex2', 'weights', 'solar', 'time', 'mist', 'energy']) expect(WATER_FRAGMENT).toContain(name);
    expect(WATER_FRAGMENT).not.toMatch(/\b(cursor|hit|age)\b/);
  });

  it('keeps the pier still: the waterline under the houses is below the stilts and the ramps fall outside the pier', () => {
    const [first, , , last] = HERO_ASSETS.houses;
    const left = first.x / HERO_ASSETS.width;
    const right = (last.x + last.width) / HERO_ASSETS.width;
    const ramp = /smoothstep\(([\d.]+),([\d.]+),p\.x\)\*\(1\.-smoothstep\(([\d.]+),([\d.]+),p\.x\)\)/.exec(WATER_FRAGMENT);
    expect(ramp).not.toBeNull();
    const [, inStart, inEnd, outStart, outEnd] = (ramp ?? []).map(Number);
    expect(inEnd).toBeLessThanOrEqual(left);
    expect(outStart).toBeGreaterThanOrEqual(right);
    expect(inStart).toBeLessThan(inEnd ?? 0);
    expect(outEnd).toBeGreaterThan(outStart ?? 1);
    const stiltsBottom = Math.max(...HERO_ASSETS.houses.map((house) => house.y + house.height)) / HERO_ASSETS.height;
    expect(Number(/mix\(shore,([\d.]+),houses\)/.exec(WATER_FRAGMENT)?.[1])).toBeGreaterThanOrEqual(stiltsBottom);
  });
});

describe('waveEnergy', () => {
  it('goes from calm to gale with the wind and stays in range', () => {
    expect(waveEnergy(0)).toBeCloseTo(0.7, 10);
    expect(waveEnergy(1)).toBeCloseTo(1.2, 10);
    expect(waveEnergy(5)).toBeCloseTo(1.2, 10);
    expect(waveEnergy(-1)).toBeCloseTo(0.7, 10);
  });
});

describe('hero scene store (how the HUD tells the water the time)', () => {
  it('starts empty, notifies subscribers on change only and stops after unsubscribe', () => {
    expect(getHeroScene()).toBeNull();
    let calls = 0;
    const stop = subscribeHeroScene(() => {
      calls += 1;
    });
    publishHeroScene({ t: 0.5, weather: 'despejado', paused: false });
    publishHeroScene({ t: 0.5, weather: 'despejado', paused: false });
    expect(calls).toBe(1);
    expect(getHeroScene()).toEqual({ t: 0.5, weather: 'despejado', paused: false });
    publishHeroScene({ t: 0.5, weather: 'despejado', paused: true });
    expect(calls).toBe(2);
    stop();
    publishHeroScene({ t: 1, weather: 'lluvia', paused: true });
    expect(calls).toBe(2);
    expect(getHeroScene()?.t).toBe(1);
  });
});
