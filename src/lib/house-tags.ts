import type { HouseIndex } from '@/scene/constants';

/**
 * The four house labels of the hero, in house order. `targets` are the page section ids the label
 * scrolls to, best first: the gallery is only on the page when there are photos, so Galería falls back
 * to Sobre mí (where the gallery lives).
 */
export const HOUSE_TAGS = [
  { index: 0, number: '01', title: 'Proyectos', targets: ['proyectos'] },
  { index: 1, number: '02', title: 'Sobre mí', targets: ['sobre-mi'] },
  { index: 2, number: '03', title: 'Galería', targets: ['fotos', 'sobre-mi'] },
  { index: 3, number: '04', title: 'Contacto', targets: ['contacto', 'sobre-mi'] },
] as const satisfies readonly { index: HouseIndex; number: string; title: string; targets: readonly string[] }[];

/** The first section of `targets` that exists on the page, or null. */
export function resolveTarget(targets: readonly string[], exists: (id: string) => boolean): string | null {
  return targets.find(exists) ?? null;
}
