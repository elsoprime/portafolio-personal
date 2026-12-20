import { describe, expect, it } from 'vitest';
import { HERO_ASSETS } from '@/lib/hero-assets';
import { COAST, narrowBox, visibleWindow, type CoastName } from '@/lib/hero-coast';

const NAMES = Object.keys(COAST) as CoastName[];
const PHONES = [
  { name: 'phone 390x844', width: 390, height: 844 },
  { name: 'phone 412x915', width: 412, height: 915 },
  { name: 'small phone 360x740', width: 360, height: 740 },
  { name: 'tablet 768x1024', width: 768, height: 1024 },
] as const;

describe('coast on a phone (D8: the launches and the Caleuche stay inside the frame)', () => {
  it.each(PHONES)('shows every moved painting completely inside the picture window ($name)', ({ width, height }) => {
    const window = visibleWindow({ width, height });
    for (const name of NAMES) {
      const box = narrowBox(name);
      expect(box.left, `${name} left`).toBeGreaterThanOrEqual(window.left);
      expect(box.left + box.width, `${name} right`).toBeLessThanOrEqual(window.left + window.width);
      expect(box.top, `${name} top`).toBeGreaterThanOrEqual(0);
      expect(box.top + box.height, `${name} bottom`).toBeLessThanOrEqual(HERO_ASSETS.height);
    }
  });

  it('puts the launches in front of the pier and the Caleuche left of the houses, never over the first house', () => {
    const [red] = HERO_ASSETS.houses;
    const caleuche = narrowBox('caleuche');
    expect(caleuche.left + caleuche.width).toBeLessThanOrEqual(red.x + 20);
    for (const name of ['orange', 'green'] as const) expect(narrowBox(name).top).toBeGreaterThanOrEqual(COAST[name].top);
  });

  it('keeps the phone window narrower than the picture: that is why the paintings move', () => {
    const window = visibleWindow({ width: 390, height: 844 });
    expect(window.width).toBeLessThan(HERO_ASSETS.width / 1.8);
    expect(COAST.caleuche.left).toBeLessThan(window.left);
  });
});

describe('coast on a desktop', () => {
  it.each([
    { name: 'desktop 1440x900', width: 1440, height: 900 },
    { name: 'laptop 1280x720', width: 1280, height: 720 },
  ])('keeps the paintings where the owner drew them, at least 80 % of each one in view ($name)', ({ width, height }) => {
    const window = visibleWindow({ width, height });
    for (const name of NAMES) {
      const box = COAST[name];
      const visible = Math.min(box.left + box.width, window.left + window.width) - Math.max(box.left, window.left);
      expect(visible / box.width, name).toBeGreaterThanOrEqual(0.8);
    }
  });
});
