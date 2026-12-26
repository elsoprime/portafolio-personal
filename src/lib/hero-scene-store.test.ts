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
