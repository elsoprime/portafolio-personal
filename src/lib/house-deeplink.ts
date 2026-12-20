import { z } from 'zod';
import type { HouseIndex } from '@/types/hero';

/** `?casa=1..4` (house number, 1-based). Loaded on demand, only when the URL has the parameter, so Zod stays out of the first JavaScript. */
const HouseParamSchema = z.enum(['1', '2', '3', '4']).transform((value): HouseIndex => {
  switch (value) {
    case '1':
      return 0;
    case '2':
      return 1;
    case '3':
      return 2;
    case '4':
      return 3;
  }
});

/** The house a URL asks to open, or null for a missing, repeated or invalid `casa`. */
export function parseHouseParam(search: string): HouseIndex | null {
  const values = new URLSearchParams(search).getAll('casa');
  if (values.length !== 1) return null;
  const parsed = HouseParamSchema.safeParse(values[0]);
  return parsed.success ? parsed.data : null;
}
