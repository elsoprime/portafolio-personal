import { describe, expect, it } from 'vitest';
import { HERO_ASSETS } from '@/lib/hero-assets';
import { SKY_BOTTOM, nightStars } from '@/lib/hero-night';

describe('nightStars', () => {
  it('is deterministic, so the server and the client draw the same sky', () => {
    expect(nightStars()).toEqual(nightStars());
    expect(nightStars(10, 3)).not.toEqual(nightStars(10, 4));
  });

  it('keeps every star over the open sky (above the hills of the islands) and inside the background', () => {
    const stars = nightStars();
    expect(stars).toHaveLength(56);
    for (const star of stars) {
      expect(star.x).toBeGreaterThanOrEqual(0);
      expect(star.x).toBeLessThanOrEqual(HERO_ASSETS.width);
      expect(star.y).toBeGreaterThanOrEqual(10);
      expect(star.y).toBeLessThan(SKY_BOTTOM);
      expect(star.r).toBeGreaterThan(0);
    }
  });
});
