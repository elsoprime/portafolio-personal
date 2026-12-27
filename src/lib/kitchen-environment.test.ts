import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { KitchenWindow } from '../components/kitchen-environment';
import { moonIllumination } from './astro';
import { skyPoint } from './sky-projection';
import { kitchenEnvironment } from './kitchen-environment';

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
  it('honors the lunar override and maps wind to a clear sky', () => {
    const date = new Date('2026-12-27T15:00:00Z');
    expect(kitchenEnvironment(date, 'viento', 0.5)).toMatchObject({ phase: 0.5, cloud: false, rain: false });
  });
});
