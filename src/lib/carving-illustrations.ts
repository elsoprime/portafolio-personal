import type { Carving } from '@/types/content';

/**
 * Ficha images: the new shelf carvings for Trauco and Pincoya, and the original Camahueto illustration.
 * A new carving without its illustration fails the typecheck.
 */
export const CARVING_ILLUSTRATIONS: Record<Carving, string> = {
  trauco: '/interior/trauco.webp',
  pincoya: '/interior/pincoya.webp',
  camahueto: '/hero/mitos/camahueto.webp',
};

/** The ficha's 9:10 image box; images are fitted within it. */
export const ILLUSTRATION_RATIO = { width: 216, height: 240 } as const;

export type DecorativePrint = { id: 'invunche' | 'voladora' | 'brujo'; src: string; name: string; /** Where it stands on the lower shelf of the left wall; `x` runs toward the window. */ x: number };

/** «Decorativas, sin proyecto»: framed prints on the lower shelf, left to right as in the approved prototype. */
export const DECORATIVE_PRINTS: readonly DecorativePrint[] = [
  { id: 'invunche', src: '/hero/marea/invunche.webp', name: 'Invunche', x: -130 },
  { id: 'voladora', src: '/hero/marea/voladora.webp', name: 'Voladora', x: 150 },
  { id: 'brujo', src: '/hero/marea/brujo.webp', name: 'Brujo', x: 430 },
];
