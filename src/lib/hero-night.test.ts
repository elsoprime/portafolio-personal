import { describe, expect, it } from 'vitest';
import { SILHOUETTES } from '@/lib/myth-paths';
import { CALEUCHE_LIGHTS, FLYERS, MYTH_PLACES, SHAPE_BOX, nightStars } from '@/lib/hero-night';

describe('nightStars', () => {
  it('is deterministic, so the server and the client draw the same sky', () => {
    expect(nightStars()).toEqual(nightStars());
    expect(nightStars(10, 3)).not.toEqual(nightStars(10, 4));
  });

  it('keeps every star over the sky (above the cordillera) and inside the render', () => {
    const stars = nightStars();
    expect(stars).toHaveLength(56);
    for (const star of stars) {
      expect(star.x).toBeGreaterThanOrEqual(0);
      expect(star.x).toBeLessThanOrEqual(1600);
      expect(star.y).toBeGreaterThanOrEqual(10);
      expect(star.y).toBeLessThan(300);
      expect(star.duration).toBeGreaterThan(0);
    }
  });
});

describe('mythology', () => {
  it('draws only the five silhouettes of D5: no Imbunche, no broom witches', () => {
    expect(Object.keys(SILHOUETTES).sort()).toEqual(['brujo', 'caleuche', 'pincoya', 'trauco', 'voladora']);
    expect(Object.keys(SHAPE_BOX).sort()).toEqual(Object.keys(SILHOUETTES).sort());
    expect(JSON.stringify([FLYERS, MYTH_PLACES])).not.toMatch(/imbunche|escoba|broom/i);
    for (const flyer of FLYERS) expect(['brujo', 'voladora']).toContain(flyer.shape);
  });

  it('has a schedule for each figure: a period longer than its offset', () => {
    for (const figure of [...FLYERS, MYTH_PLACES.caleuche, MYTH_PLACES.pincoya, MYTH_PLACES.trauco]) {
      expect(figure.period).toBeGreaterThan(figure.offset);
    }
  });

  it('puts the Caleuche lights inside its viewbox', () => {
    for (const [x, y] of CALEUCHE_LIGHTS) {
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThanOrEqual(SHAPE_BOX.caleuche.width);
      expect(y).toBeGreaterThanOrEqual(0);
      expect(y).toBeLessThanOrEqual(SHAPE_BOX.caleuche.height);
    }
  });
});
