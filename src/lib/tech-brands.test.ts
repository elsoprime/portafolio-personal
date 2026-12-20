import { describe, expect, it } from 'vitest';
import { getTechBrand } from './tech-brands';

describe('getTechBrand', () => {
  it('uses the brand hex as the glyph color', () => {
    expect(getTechBrand('TypeScript')?.color).toBe('#3178C6');
  });

  it('uses the theme text color for black brands so they stay visible on dark', () => {
    expect(getTechBrand('Next.js')?.color).toBe('var(--text-strong)');
  });

  it('resolves the artboard stack names, with the Java color override', () => {
    expect(getTechBrand('WordPress')?.color).toBe('#21759B');
    expect(getTechBrand('Java')?.color).toBe('#E76F00');
    expect(getTechBrand('WebGL')?.title).toBe('WebGL');
    expect(getTechBrand('Blender')?.title).toBe('Blender');
  });

  it('returns null for an unknown technology', () => {
    expect(getTechBrand('Swing')).toBeNull();
  });
});
