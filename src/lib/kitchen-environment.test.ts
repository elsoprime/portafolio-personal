import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { KitchenWindow } from '../components/kitchen-environment';
import { moonIllumination } from './astro';
import { skyPoint } from './sky-projection';
import { kitchenEnvironment, resolveKitchenEnvironment } from './kitchen-environment';
import { ancudInstant } from './sun-sky';
import { moonAtApex } from './moon-sky';
import type { HeroSceneState } from './hero-scene-store';

describe('kitchen environment', () => {
  it('uses the shared projection and lunar phase and dims rain', () => {
    const date = new Date('2026-12-27T15:00:00Z');
    const clear = kitchenEnvironment(date, 'despejado');
    const rain = kitchenEnvironment(date, 'lluvia');
    expect(clear.sun).toEqual(skyPoint('sun', date));
    expect(clear.moon).toEqual(skyPoint('moon', date));
    expect(clear.phase).toBe(moonIllumination(date).phase);
    expect(clear.ambient).toBeGreaterThan(rain.ambient);
    expect(clear.ambient).toBeLessThanOrEqual(1);
    expect(clear.dark).toBe(false);
    expect(rain.rain).toBe(true);
    expect(kitchenEnvironment(new Date('2026-12-27T04:00:00Z'), 'despejado').dark).toBe(true);
  });
  it('renders a clipped SVG overlay without replacing the window or creating a canvas', () => {
    const env = kitchenEnvironment(new Date('2026-12-27T04:00:00Z'), 'lluvia');
    const html = renderToStaticMarkup(createElement(KitchenWindow, { environment: env }));
    expect(html).toContain('<svg');
    expect(html).toContain('viewBox="0 0 1120 630"');
    expect(html).toContain('clip-path=');
    expect(html).toContain('M401 66H456V184H367');
    expect(html).toContain('pointer-events:none');
    expect(html).not.toContain('<canvas');
    expect(html).not.toContain('<image');
  });
  it('inherits explorer time, weather and pause while the moon follows the real instant', () => {
    const now = new Date('2026-12-27T04:00:00Z');
    const scene: HeroSceneState = { t: 0, minutes: 720, clockMinutes: 720, weather: 'lluvia', paused: true, sunrise: 6, sunset: 21 };
    const env = resolveKitchenEnvironment(now, null, undefined, scene);
    expect(env.sun).toEqual(skyPoint('sun', ancudInstant(now, 720)));
    expect(env.moon).toEqual(skyPoint('moon', now));
    expect(env.phase).toBe(moonIllumination(now).phase);
    expect(env).toMatchObject({ weather: 'lluvia', rain: true, paused: true });
  });
  it('prioritizes explicit kitchen overrides and puts a forced moon at the shared apex', () => {
    const now = new Date('2026-12-27T04:00:00Z');
    const scene: HeroSceneState = { t: 0, minutes: 720, weather: 'lluvia', paused: true, sunrise: 6, sunset: 21 };
    const override = { time: { t: 1, morning: false, phase: 'noche' } as const, weather: 'viento' as const, moon: 0.5 };
    const env = resolveKitchenEnvironment(now, null, override, scene);
    expect(env.sun).not.toEqual(skyPoint('sun', ancudInstant(now, 720)));
    expect(env).toMatchObject({ weather: 'viento', paused: true, phase: 0.5, cloud: false, moonApex: { x: moonAtApex(0.5).x, y: moonAtApex(0.5).y } });
    expect(renderToStaticMarkup(createElement(KitchenWindow, { environment: env }))).toContain(`translate(${337 + moonAtApex(0.5).x * 400} ${68 + moonAtApex(0.5).y * 165})`);
  });
  it('uses live clock and weather on a direct visit with no snapshot', () => {
    const now = new Date('2026-12-27T15:00:00Z');
    expect(resolveKitchenEnvironment(now, null, undefined, null)).toMatchObject({ sun: skyPoint('sun', now), weather: 'despejado', paused: false });
  });
  it('honors the lunar override and maps wind to a clear sky', () => {
    const date = new Date('2026-12-27T15:00:00Z');
    expect(kitchenEnvironment(date, 'viento', 0.5)).toMatchObject({ phase: 0.5, cloud: false, rain: false });
  });
});
