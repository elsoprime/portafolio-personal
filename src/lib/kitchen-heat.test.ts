import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createKitchenHeat } from './kitchen-heat';
import { KitchenSteam } from '../components/kitchen-steam';

describe('kitchen steam', () => {
  it('renders independent mate and heat-dependent kettle and pots on the wall', () => {
    const html = renderToStaticMarkup(createElement(KitchenSteam));
    expect(html).toContain('viewBox="0 0 1120 630"');
    expect(html).toContain('class="kitchen-steam__mate"');
    expect(html).toContain('class="kitchen-steam__heated"');
    expect(html).toContain('kitchen-steam__kettle');
    expect(html).toContain('kitchen-steam__pot');
    expect(html).not.toContain('<canvas');
  });
});

describe('kitchen heat', () => {
  it('starts lit on every entry', () => {
    const first = createKitchenHeat();
    expect(first.toggle(0)).toBe(false);
    expect(createKitchenHeat().state(0)).toEqual({ flame: 1, embers: 1, heat: 1 });
  });

  it('cools flames, embers and heat at the lab rates', () => {
    const fire = createKitchenHeat();
    expect(fire.toggle(0)).toBe(false);
    const a = fire.state(0.7), b = fire.state(4), c = fire.state(9);
    expect(a.flame).toBeGreaterThan(0);
    expect(a.flame).toBeLessThan(1);
    expect(b.flame).toBe(0);
    expect(b.embers).toBeGreaterThan(0);
    expect(b.embers).toBeLessThan(1);
    expect(c.embers).toBe(0);
    expect(a.heat).toBeGreaterThan(b.heat);
    expect(b.heat).toBeGreaterThan(c.heat);
    expect(c.heat).toBeGreaterThan(0);
    expect(fire.state(14)).toEqual({ flame: 0, embers: 0, heat: 0 });
  });

  it('continues smoothly when interrupted in either direction', () => {
    const fire = createKitchenHeat();
    fire.toggle(1);
    const cooling = fire.state(6);
    expect(fire.toggle(6)).toBe(true);
    expect(fire.state(6)).toEqual(cooling);
    expect(fire.state(7).flame).toBeGreaterThan(cooling.flame);
    expect(fire.state(7).heat).toBeGreaterThan(cooling.heat);
    const heating = fire.state(7);
    expect(fire.toggle(7)).toBe(false);
    expect(fire.state(7)).toEqual(heating);
    expect(fire.state(21)).toEqual({ flame: 0, embers: 0, heat: 0 });
    expect(fire.toggle(21)).toBe(true);
    expect(fire.state(27)).toEqual({ flame: 1, embers: 1, heat: 1 });
  });
});
