import { z } from 'zod';

const CATEGORY_LABELS: Record<string, string> = {
  automation: 'Automatización',
  dashboard: 'Dashboard y analítica',
  website: 'Website',
  ecommerce: 'E-commerce',
  internal_system: 'Sistema interno',
  mobile: 'Móvil',
};

// Status tags the CMS uses on projects, shown as the card badge (artboard: "Prototipo", "En construcción").
const STATUS_TAGS: Record<string, string> = {
  prototipo: 'Prototipo',
  'en-construccion': 'En construcción',
};

const CategoryParamSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z][a-z_-]{0,39}$/);

/** `?category=` of /proyectos. Anything missing, repeated, malformed or "all" means no filter (null). */
export function parseCategory(raw: string | string[] | undefined): string | null {
  const parsed = CategoryParamSchema.safeParse(raw);
  if (!parsed.success || parsed.data === 'all') return null;
  return parsed.data;
}

export function categoryLabel(category: string): string {
  return CATEGORY_LABELS[category] ?? category;
}

export function projectBadge(tags: readonly string[], category: string): string {
  for (const tag of tags) {
    const label = STATUS_TAGS[tag];
    if (label) return label;
  }
  return categoryLabel(category);
}

/** Two letters for the illustrative card, from the first two words longer than two characters. */
export function projectInitials(title: string): string {
  const words = title.split(/\s+/).filter((word) => word.replace(/[^\p{L}]/gu, '').length > 2);
  const source = words.length > 0 ? words : [title];
  const letters = source
    .slice(0, 2)
    .map((word) => word.replace(/[^\p{L}]/gu, '').charAt(0))
    .join('');
  return (letters.length >= 2 ? letters : title.replace(/[^\p{L}]/gu, '').slice(0, 2)).toUpperCase();
}
