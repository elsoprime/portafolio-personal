import { describe, expect, it } from 'vitest';
import { getHeroScene, publishHeroScene, subscribeHeroScene } from './hero-scene-store';

// G-2 D6: the HUD also publishes the Ancud minute of the scene while the time is set by hand, so the sun follows it (hero-water.test.ts keeps the rest).
describe('hero scene store: the minute of the scene', () => {
  it('carries the minute set by hand, notifies when only it changes, and is absent in «Tiempo real»', () => {
    let calls = 0;
    const stop = subscribeHeroScene(() => {
      calls += 1;
    });
    publishHeroScene({ t: 0.2, weather: 'despejado', paused: false, minutes: 600 });
    expect(getHeroScene()).toEqual({ t: 0.2, weather: 'despejado', paused: false, minutes: 600 });
    publishHeroScene({ t: 0.2, weather: 'despejado', paused: false, minutes: 600 });
    expect(calls).toBe(1);
    publishHeroScene({ t: 0.2, weather: 'despejado', paused: false, minutes: 601 });
    expect(calls).toBe(2);
    publishHeroScene({ t: 0.2, weather: 'despejado', paused: false });
    expect(calls).toBe(3);
    expect(getHeroScene()).toEqual({ t: 0.2, weather: 'despejado', paused: false });
    stop();
  });
});

// PR 04: the atmosphere travels with the scene only in «Tiempo real»; the store just carries it and notifies on a change by value.
describe('hero scene store: the atmosphere', () => {
  it('carries the atmosphere, ignores an equal one, notifies when a field or its absence changes', () => {
    let calls = 0;
    const stop = subscribeHeroScene(() => {
      calls += 1;
    });
    const base = { t: 0.2, weather: 'despejado', paused: false } as const;
    publishHeroScene({ ...base, atmosphere: { windSpeed: 12, windGust: 30 } });
    const first = calls;
    expect(getHeroScene()?.atmosphere).toEqual({ windSpeed: 12, windGust: 30 });
    publishHeroScene({ ...base, atmosphere: { windSpeed: 12, windGust: 30 } });
    expect(calls).toBe(first);
    publishHeroScene({ ...base, atmosphere: { windSpeed: 12, windGust: 31 } });
    expect(calls).toBe(first + 1);
    publishHeroScene(base);
    expect(calls).toBe(first + 2);
    expect(getHeroScene()).toEqual(base);
    stop();
  });
});
