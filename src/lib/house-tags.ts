import type { HouseIndex } from '@/types/hero';
import type { HouseId } from '@/types/house';

/**
 * The four house labels of the hero, in house order. `id` is the stable internal identifier, `title` is the public label,
 * and `casa` is its colour on the render. `targets` are the page section ids "Ver sección completa" goes to, best first: the gallery is
 * only on the page when there are photos, so Galería falls back to Sobre mí (where the gallery lives).
 */
export const HOUSE_TAGS = [
  { index: 0, id: 'proyectos', number: '01', title: 'Mitos de Chiloé', casa: 'casa roja', targets: ['proyectos'] },
  { index: 1, id: 'sobre-mi', number: '02', title: 'Sobre mí', casa: 'casa amarilla', targets: ['sobre-mi'] },
  { index: 2, id: 'galeria', number: '03', title: 'Galería', casa: 'casa turquesa', targets: ['fotos', 'sobre-mi'] },
  { index: 3, id: 'contacto', number: '04', title: 'Contacto', casa: 'casa verde', targets: ['contacto', 'sobre-mi'] },
] as const satisfies readonly { index: HouseIndex; id: HouseId; number: string; title: string; casa: string; targets: readonly string[] }[];

/** The first section of `targets` that exists on the page, or null. */
export function resolveTarget(targets: readonly string[], exists: (id: string) => boolean): string | null {
  return targets.find(exists) ?? null;
}
