import { describe, expect, it } from 'vitest';
import { HERO_ASSETS } from '@/lib/hero-assets';
import { heroImage, heroSizes } from '@/lib/hero-image';

describe('heroImage', () => {
  it('lists every width in AVIF and WebP and falls back to the largest WebP', () => {
    const image = heroImage('plate', 'day');
    expect(image.avif).toBe('/hero/plate-day-800.avif 800w, /hero/plate-day-1600.avif 1600w');
    expect(image.webp).toBe('/hero/plate-day-800.webp 800w, /hero/plate-day-1600.webp 1600w');
    expect(image.src).toBe('/hero/plate-day-1600.webp');
    expect(image).toMatchObject({ width: HERO_ASSETS.width, height: HERO_ASSETS.height });
  });

  it('names the layers by time of day, and the windows only for the night', () => {
    expect(heroImage('front', 'tarde').src).toBe('/hero/front-tarde-1600.webp');
    expect(heroImage('windows', 'night').src).toBe('/hero/windows-night-1600.webp');
  });
});

describe('heroSizes', () => {
  it('is the picture width of artLayout: cover capped at the width that fits the houses', () => {
    expect(heroSizes()).toMatch(/^max\(100vw, min\(max\(100vw, 235\.3vh\), 3\d\d\.\dvw\)\)$/);
  });
});
