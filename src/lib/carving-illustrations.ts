import type { Carving } from '@/types/content';

/**
 * M7-c · the illustrations of the myths (the card designs of `hero-lab/assets`, web copies under `public/hero/`).
 * D9: when a carving of the shelf is chosen, its ficha shows the myth's illustration instead of the carving.
 * A new carving without its illustration fails the typecheck.
 */
export const CARVING_ILLUSTRATIONS: Record<Carving, string> = {
  trauco: '/hero/marea/trauco.webp',
  pincoya: '/hero/marea/pincoya.webp',
  camahueto: '/hero/mitos/camahueto.webp',
};

/** Intrinsic size of the illustrations (all 9:10; the Camahueto is cut at twice the size of the others). */
export const ILLUSTRATION_RATIO = { width: 216, height: 240 } as const;

export type DecorativePrint = { id: 'invunche' | 'voladora' | 'brujo'; src: string; name: string; /** Where it stands on the lower shelf of the left wall; `x` runs toward the window. */ x: number };

/** «Decorativas, sin proyecto»: framed prints on the lower shelf, left to right as in the approved prototype. */
export const DECORATIVE_PRINTS: readonly DecorativePrint[] = [
  { id: 'invunche', src: '/hero/marea/invunche.webp', name: 'Invunche', x: -130 },
  { id: 'voladora', src: '/hero/marea/voladora.webp', name: 'Voladora', x: 150 },
  { id: 'brujo', src: '/hero/marea/brujo.webp', name: 'Brujo', x: 430 },
];
