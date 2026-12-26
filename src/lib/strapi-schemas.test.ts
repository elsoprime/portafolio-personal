import { describe, expect, it } from 'vitest';
import { ProfileSchema, ProjectSchema } from './strapi-schemas';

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

describe('ProfileSchema portrait knobs (T2, D-T2)', () => {
  const profileRow = { displayName: 'Nombre', headline: 'Rol', heroDescription: 'Descripción.' };

  it("keeps today's values when the CMS leaves the knobs empty", () => {
    expect(ProfileSchema.parse(profileRow)).toMatchObject({
      portraitOpacity: 0.92,
      portraitBlur: 10,
      portraitScale: 1,
      portraitX: 0,
      portraitY: 0,
      maskStop: 72,
    });
  });

  it('passes values inside the ranges through unchanged', () => {
    const knobs = { portraitOpacity: 0.5, portraitBlur: 20, portraitScale: 1.2, portraitX: -30, portraitY: 40, maskStop: 60 };
    expect(ProfileSchema.parse({ ...profileRow, ...knobs })).toMatchObject(knobs);
  });

  it('clamps values outside the ranges to their nearest bound', () => {
    expect(
      ProfileSchema.parse({ ...profileRow, portraitOpacity: 3, portraitBlur: -5, portraitScale: 9, portraitX: -999, portraitY: 999, maskStop: 5 }),
    ).toMatchObject({ portraitOpacity: 1, portraitBlur: 0, portraitScale: 1.5, portraitX: -120, portraitY: 120, maskStop: 40 });
    expect(ProfileSchema.parse({ ...profileRow, portraitOpacity: -1, portraitBlur: 500, portraitScale: 0, maskStop: 100 })).toMatchObject({
      portraitOpacity: 0,
      portraitBlur: 80,
      portraitScale: 0.5,
      maskStop: 95,
    });
  });
});
