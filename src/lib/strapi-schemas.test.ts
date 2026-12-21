import { describe, expect, it } from 'vitest';
import { ProjectSchema } from './strapi-schemas';

/** Explicit test row (S4): never used as a real or seed assignment. */
const row = {
  id: 1,
  title: 'Proyecto de prueba',
  slug: 'proyecto-de-prueba',
  excerpt: 'Resumen de prueba.',
  category: 'website',
};

describe('ProjectSchema carving (S6)', () => {
  it('accepts the three carvings of the CMS: trauco, pincoya and camahueto', () => {
    for (const carving of ['trauco', 'pincoya', 'camahueto'] as const) {
      expect(ProjectSchema.parse({ ...row, carving, onShelf: true })).toMatchObject({ carving, onShelf: true });
    }
  });

  it('still rejects a carving the CMS does not define', () => {
    const result = ProjectSchema.safeParse({ ...row, carving: 'caleuche' });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.path).toEqual(['carving']);
  });
});
