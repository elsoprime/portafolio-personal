import { describe, expect, it } from 'vitest';
import { dominantPhase, phaseOpacities, phaseWeights } from '@/lib/hero-phase';

describe('phaseWeights', () => {
  it('is day at t=0, tarde at t=0.5 and night at t=1', () => {
    expect(phaseWeights(0)).toEqual({ day: 1, tarde: 0, night: 0 });
    expect(phaseWeights(0.5)).toEqual({ day: 0, tarde: 1, night: 0 });
    expect(phaseWeights(1)).toEqual({ day: 0, tarde: 0, night: 1 });
  });

  it('blends day into tarde before the middle and tarde into night after it', () => {
    expect(phaseWeights(0.25)).toEqual({ day: 0.5, tarde: 0.5, night: 0 });
    expect(phaseWeights(0.75)).toEqual({ day: 0, tarde: 0.5, night: 0.5 });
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

describe('dominantPhase', () => {
  it('names the render to load first', () => {
    expect(dominantPhase(0)).toBe('day');
    expect(dominantPhase(0.2)).toBe('day');
    expect(dominantPhase(0.5)).toBe('tarde');
    expect(dominantPhase(0.8)).toBe('night');
    expect(dominantPhase(1)).toBe('night');
  });
});
