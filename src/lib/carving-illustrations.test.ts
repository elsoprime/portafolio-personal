import { describe, expect, it } from 'vitest';
import { CARVING_ILLUSTRATIONS, DECORATIVE_PRINTS } from '@/lib/carving-illustrations';
import { CARVING_NAMES } from '@/lib/carving-myths';

describe('the illustration of each myth (M7-c, D9)', () => {
  it('gives every carving of the shelf its own illustration of the hero-lab designs', () => {
    expect(CARVING_ILLUSTRATIONS).toEqual({
      trauco: '/hero/marea/trauco.webp',
      pincoya: '/hero/marea/pincoya.webp',
      camahueto: '/hero/mitos/camahueto.webp',
    });
    expect(Object.keys(CARVING_ILLUSTRATIONS).sort()).toEqual(Object.keys(CARVING_NAMES).sort());
  });

  it('hangs the three decorative prints, left to right: Invunche, Voladora, Brujo', () => {
    expect(DECORATIVE_PRINTS.map((print) => print.id)).toEqual(['invunche', 'voladora', 'brujo']);
    expect(DECORATIVE_PRINTS.map((print) => print.src)).toEqual(['/hero/marea/invunche.webp', '/hero/marea/voladora.webp', '/hero/marea/brujo.webp']);
    const xs = DECORATIVE_PRINTS.map((print) => print.x);
    expect([...xs].sort((a, b) => a - b)).toEqual(xs);
  });
});
