import { z } from 'zod';

// Only /proyectos parses the query string; keeping Zod out of projects-view.ts keeps it out of the home's house-panel chunk.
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
