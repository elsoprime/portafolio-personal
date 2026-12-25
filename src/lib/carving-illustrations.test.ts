import { describe, expect, it } from 'vitest';
import { CARVING_ILLUSTRATIONS, DECORATIVE_PRINTS } from '@/lib/carving-illustrations';
import { CARVING_NAMES } from '@/lib/carving-myths';

describe('the illustration of each myth (M7-c, D9)', () => {
  it('uses the new shelf carvings for Trauco and Pincoya, retaining Camahueto', () => {
    expect(CARVING_ILLUSTRATIONS).toEqual({
      trauco: '/interior/trauco.webp',
      pincoya: '/interior/pincoya.webp',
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
