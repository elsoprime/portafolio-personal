import { describe, expect, it } from 'vitest';
import { blendDip, dominantPhase, phaseOpacities, phaseWeights } from '@/lib/hero-phase';
import type { HeroPhase } from '@/types/hero';

describe('phaseWeights', () => {
  it('is day at t=0, tarde at t=0.5 and night at t=1', () => {
    expect(phaseWeights(0)).toEqual({ day: 1, tarde: 0, night: 0 });
    expect(phaseWeights(0.5)).toEqual({ day: 0, tarde: 1, night: 0 });
    expect(phaseWeights(1)).toEqual({ day: 0, tarde: 0, night: 1 });
  });

  it('blends day into tarde before the middle and tarde into night after it, evenly in the middle of each half', () => {
    expect(phaseWeights(0.25)).toEqual({ day: 0.5, tarde: 0.5, night: 0 });
    expect(phaseWeights(0.75)).toEqual({ day: 0, tarde: 0.5, night: 0.5 });
  });

  it('holds one picture for the first 40 % of each half and the other for the last 40 % (no two half-suns for long)', () => {
    const holds: [number, HeroPhase][] = [[0.1, 'day'], [0.175, 'day'], [0.325, 'tarde'], [0.4, 'tarde'], [0.6, 'tarde'], [0.675, 'tarde'], [0.825, 'night'], [0.9, 'night']];
    for (const [t, phase] of holds) expect(phaseWeights(t)[phase], `t=${t}`).toBeCloseTo(1, 9);
  });

  it('never goes backwards: the day only gives way and the night only grows', () => {
    let previous = phaseWeights(0);
    for (let t = 0.01; t <= 1; t += 0.01) {
      const now = phaseWeights(t);
      expect(now.day).toBeLessThanOrEqual(previous.day + 1e-12);
      expect(now.night).toBeGreaterThanOrEqual(previous.night - 1e-12);
      previous = now;
    }
  });

  it('always sums to 1 and clamps out-of-range or invalid times', () => {
    for (let t = 0; t <= 1; t += 0.05) {
      const { day, tarde, night } = phaseWeights(t);
      expect(day + tarde + night).toBeCloseTo(1, 10);
    }
    expect(phaseWeights(-3)).toEqual(phaseWeights(0));
    expect(phaseWeights(7)).toEqual(phaseWeights(1));
    expect(phaseWeights(Number.NaN)).toEqual(phaseWeights(0));
  });
});

describe('phaseOpacities', () => {
  it('stacks tarde over day and night over both', () => {
    expect(phaseOpacities(0)).toEqual({ tarde: 0, night: 0 });
    expect(phaseOpacities(0.25)).toEqual({ tarde: 0.5, night: 0 });
    expect(phaseOpacities(0.5)).toEqual({ tarde: 1, night: 0 });
    expect(phaseOpacities(0.75)).toEqual({ tarde: 1, night: 0.5 });
    expect(phaseOpacities(1)).toEqual({ tarde: 1, night: 1 });
    expect(phaseOpacities(0.1)).toEqual({ tarde: 0, night: 0 });
    expect(phaseOpacities(0.9)).toEqual({ tarde: 1, night: 1 });
  });

  it('reproduces the weights when the opaque layers are blended bottom to top', () => {
    for (let t = 0; t <= 1; t += 0.1) {
      const { tarde, night } = phaseOpacities(t);
      const blended = { day: (1 - tarde) * (1 - night), tarde: tarde * (1 - night), night };
      const weights = phaseWeights(t);
      expect(blended.day).toBeCloseTo(weights.day, 10);
      expect(blended.tarde).toBeCloseTo(weights.tarde, 10);
      expect(blended.night).toBeCloseTo(weights.night, 10);
    }
  });
});

describe('blendDip', () => {
  it('is zero wherever one picture holds (the ends, the middle of the day, the night) and darkest in the middle of each crossfade', () => {
    for (const t of [0, 0.1, 0.2, 0.3, 0.5, 0.7, 0.8, 1]) expect(blendDip(t), `t=${t}`).toBeCloseTo(0, 9);
    expect(blendDip(0.25)).toBeCloseTo(0.3, 9);
    expect(blendDip(0.75)).toBeCloseTo(0.3, 9);
  });

  it('never goes above the maximum or below zero, and survives invalid times', () => {
    for (let t = 0; t <= 1; t += 0.01) {
      expect(blendDip(t)).toBeGreaterThanOrEqual(0);
      expect(blendDip(t)).toBeLessThanOrEqual(0.3 + 1e-9);
    }
    expect(blendDip(Number.NaN)).toBe(0);
  });
});

describe('dominantPhase', () => {
  it('names the render to load first', () => {
    expect(dominantPhase(0)).toBe('day');
    expect(dominantPhase(0.2)).toBe('day');
    expect(dominantPhase(0.5)).toBe('tarde');
    expect(dominantPhase(0.8)).toBe('night');
    expect(dominantPhase(1)).toBe('night');
  });
});
