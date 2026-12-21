import { describe, expect, it } from 'vitest';
import { HERO_ASSETS } from '@/lib/hero-assets';
import { heroImage, heroSizes } from '@/lib/hero-image';

describe('heroImage', () => {
  it('lists every width in WebP and uses the largest as the src', () => {
    const image = heroImage('day');
    expect(image.webp).toBe('/hero/marea/day-960.webp 960w, /hero/marea/day-1921.webp 1921w');
    expect(image.src).toBe('/hero/marea/day-1921.webp');
    expect(image).toMatchObject({ width: HERO_ASSETS.width, height: HERO_ASSETS.height });
  });

  it('names the backgrounds by time of day', () => {
    expect(heroImage('tarde').src).toBe('/hero/marea/tarde-1921.webp');
    expect(heroImage('night').webp).toContain('/hero/marea/night-960.webp 960w');
  });
});

describe('heroSizes', () => {
  it('is the picture width of artLayout: cover capped at the width that fits the houses, and the aspect term floored like the hero container (`.hero` is max(700px, 100vh) tall and container-type: size), so a short viewport is not offered a smaller picture than it renders', () => {
    // On a 537x334 window (hero height floored to 700px) the box is about 1115px wide: the old sizes resolved to 783px there and the browser picked day-960.webp for it (the pixelated palafitos).
    expect(heroSizes()).toMatch(/^max\(100vw, min\(max\(100vw, max\(1641\.9px, 234\.6vh\)\), 2\d\d\.\dvw\)\)$/);
  });
});
