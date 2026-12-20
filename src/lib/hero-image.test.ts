import { describe, expect, it } from 'vitest';
import { HERO_ASSETS } from '@/lib/hero-assets';
import { heroImage, heroSizes } from '@/lib/hero-image';

describe('heroImage', () => {
  it('lists every width in AVIF and WebP and falls back to the largest WebP', () => {
    const image = heroImage('day');
    expect(image.avif).toBe('/hero/marea/day-960.avif 960w, /hero/marea/day-1921.avif 1921w');
    expect(image.webp).toBe('/hero/marea/day-960.webp 960w, /hero/marea/day-1921.webp 1921w');
    expect(image.src).toBe('/hero/marea/day-1921.webp');
    expect(image).toMatchObject({ width: HERO_ASSETS.width, height: HERO_ASSETS.height });
  });

  it('names the backgrounds by time of day', () => {
    expect(heroImage('tarde').src).toBe('/hero/marea/tarde-1921.webp');
    expect(heroImage('night').avif).toContain('/hero/marea/night-960.avif 960w');
  });
});

describe('heroSizes', () => {
  it('is the picture width of artLayout: cover capped at the width that fits the houses', () => {
    expect(heroSizes()).toMatch(/^max\(100vw, min\(max\(100vw, 234\.6vh\), 2\d\d\.\dvw\)\)$/);
  });
});
