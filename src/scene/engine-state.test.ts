import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseSceneOverride } from '@/lib/scene-override';
import { autoQuality } from './quality';
import { clampFrame, createSceneState, settle, stepState } from './state';

describe('clampFrame', () => {
  it('clamps the elapsed time to 0.25 s and the animation step to 0.05 s, and never goes backwards', () => {
    expect(clampFrame(1000, 984)).toEqual({ elapsed: 0.016, dt: 0.016 });
    expect(clampFrame(2000, 1000)).toEqual({ elapsed: 0.25, dt: 0.05 });
    expect(clampFrame(1000, 1500)).toEqual({ elapsed: 0, dt: 0 });
  });
});

describe('scene state', () => {
  const start = () => createSceneState({ t: 0.5, morning: false, weather: 'llovizna', high: true, reducedMotion: false });

  it('starts at the given time with the rain of the weather (no easing on load)', () => {
    const s = start();
    expect([s.t, s.tGoal, s.rainMix, s.paused]).toEqual([0.5, 0.5, 0.35, false]);
  });

  it('eases the time of day and the rain towards their goals and reports movement', () => {
    const s = start();
    s.tGoal = 1;
    s.weather = 'lluvia';
    let steps = 0;
    while (stepState(s, 0.1)) {
      steps++;
      expect(steps).toBeLessThan(500);
    }
    expect(s.t).toBe(1);
    expect(s.rainMix).toBe(1);
    expect(stepState(s, 0.1)).toBe(false);
  });

  it('settle jumps to the end state (reduced motion)', () => {
    const s = createSceneState({ t: 0, morning: true, weather: 'despejado', high: false, reducedMotion: true });
    s.tGoal = 0.8;
    s.weather = 'niebla';
    settle(s);
    expect([s.t, s.rainMix]).toEqual([0.8, 0]);
    expect(s.paused).toBe(true);
  });
});

describe('autoQuality', () => {
  it('picks low on narrow screens and weak devices, high otherwise', () => {
    expect(autoQuality({ width: 1440, cores: 8, memoryGb: 8 })).toBe('high');
    expect(autoQuality({ width: 390, cores: 8, memoryGb: 8 })).toBe('low');
    expect(autoQuality({ width: 1440, cores: 2, memoryGb: 8 })).toBe('low');
    expect(autoQuality({ width: 1440, cores: 8, memoryGb: 2 })).toBe('low');
    expect(autoQuality({ width: 1440 })).toBe('high');
  });
});

describe('parseSceneOverride (development only)', () => {
  it('is ignored in production builds', () => {
    expect(parseSceneOverride('?hora=noche&clima=lluvia', false)).toEqual({});
  });

  it('forces the time and the weather in development', () => {
    expect(parseSceneOverride('?hora=noche&clima=lluvia', true)).toEqual({ time: { t: 1, morning: false, phase: 'noche' }, weather: 'lluvia' });
    expect(parseSceneOverride('?hora=amanecer', true)).toEqual({ time: { t: 0.5, morning: true, phase: 'amanecer' } });
    expect(parseSceneOverride('?hora=Atardecer', true).time?.phase).toBe('atardecer');
    expect(parseSceneOverride('?hora=dia', true).time).toEqual({ t: 0, morning: false, phase: 'dia' });
  });

  it('drops values that are not valid instead of failing', () => {
    expect(parseSceneOverride('?hora=medianoche&clima=lluvia', true)).toEqual({ weather: 'lluvia' });
    expect(parseSceneOverride('?clima=granizo', true)).toEqual({});
    expect(parseSceneOverride('', true)).toEqual({});
  });
});

describe('source rules', () => {
  const dir = __dirname;
  const sources = readdirSync(dir)
    .filter((f) => f.endsWith('.ts') && !f.endsWith('.test.ts'))
    .map((f) => ({ f, text: readFileSync(join(dir, f), 'utf8') }));

  it('reuses moonPhase from src/lib/ancud-time and never redefines it', () => {
    for (const { f, text } of sources) expect(text, f).not.toMatch(/function moonPhase|const moonPhase\s*=/);
    const engine = sources.find((s) => s.f === 'engine.ts');
    expect(engine?.text).toMatch(/import \{[^}]*moonPhase[^}]*\} from '@\/lib\/ancud-time'/);
  });

  it('keeps the renderer and the DOM out of the world builder and its modules', () => {
    const renderer = /WebGLRenderer|EffectComposer|\b(?:window|document)\.\w/;
    for (const { f, text } of sources) {
      if (['engine.ts', 'textures.ts'].includes(f)) continue;
      expect(text, f).not.toMatch(renderer);
    }
  });

  it('never uses any or unchecked casts to any', () => {
    for (const { f, text } of sources) expect(text, f).not.toMatch(/:\s*any\b|\bas any\b|<any>/);
  });
});
