import { describe, expect, it } from 'vitest';
import { MitoSchema, ProfileSchema, ProjectSchema } from './strapi-schemas';

describe('MitoSchema', () => {
  const mito = { id: 1, documentId: 'doc', figura: 'trauco', nombre: 'Trauco', origen: 'Origen\n\nSegundo párrafo', impacto: 'Impacto', publishedAt: '2026-12-26T00:00:00.000Z' };

  it('preserves published myth content and rejects unknown figures and missing text', () => {
    expect(MitoSchema.parse(mito)).toEqual(mito);
    expect(MitoSchema.safeParse({ ...mito, figura: 'otro' }).success).toBe(false);
    expect(MitoSchema.safeParse({ ...mito, origen: null }).success).toBe(false);
  });
});

/** Explicit test row (S4): never used as a real or seed assignment. */
const row = {
  id: 1,
  title: 'Proyecto de prueba',
  slug: 'proyecto-de-prueba',
  excerpt: 'Resumen de prueba.',
  category: 'website',
};

describe('ProjectSchema retired shelf fields', () => {
  it('ignores carving and onShelf even when the CMS returns invalid legacy values', () => {
    const project = ProjectSchema.parse({ ...row, carving: 'caleuche', onShelf: 'legacy' });
    expect(project).not.toHaveProperty('carving');
    expect(project).not.toHaveProperty('onShelf');
    expect(project.title).toBe(row.title);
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

describe('ProfileSchema alternate portrait (T5b, D1)', () => {
  const profileRow = { displayName: 'Nombre', headline: 'Rol', heroDescription: 'Descripción.' };
  const media = {
    url: '/uploads/retrato_b.png',
    formats: { medium: { url: '/uploads/medium_retrato_b.png' }, thumbnail: { url: '/uploads/thumbnail_retrato_b.png' } },
  };

  it('has no alternate portrait when the CMS leaves it out, empty or on the old schema', () => {
    expect(ProfileSchema.parse(profileRow).portraitAlternateUrl).toBeUndefined();
    expect(ProfileSchema.parse({ ...profileRow, portraitAlternate: null }).portraitAlternateUrl).toBeUndefined();
  });

  it('resolves the alternate portrait like the main one: the original file, against STRAPI_URL', () => {
    const parsed = ProfileSchema.parse({ ...profileRow, portrait: media, portraitAlternate: media });
    expect(parsed.portraitAlternateUrl).toBe(parsed.portraitUrl);
    expect(parsed.portraitAlternateUrl).toMatch(/\/uploads\/retrato_b\.png$/);
    expect(parsed.portraitAlternateUrl).toMatch(/^https?:\/\//);
  });

  it('gives the aspect of the main portrait, so the box of the two photos never moves when they swap (CLS 0)', () => {
    expect(ProfileSchema.parse({ ...profileRow, portrait: { ...media, width: 1200, height: 2075 } }).portraitAspect).toBeCloseTo(1200 / 2075, 10);
    expect(ProfileSchema.parse({ ...profileRow, portrait: media }).portraitAspect).toBeUndefined();
    expect(ProfileSchema.parse({ ...profileRow, portrait: { ...media, width: 0, height: 10 } }).portraitAspect).toBeUndefined();
    expect(ProfileSchema.parse(profileRow).portraitAspect).toBeUndefined();
  });

  it('rejects a malformed alternate portrait instead of rendering a broken picture', () => {
    expect(ProfileSchema.safeParse({ ...profileRow, portraitAlternate: { name: 'sin url' } }).success).toBe(false);
  });
});

describe('ProfileSchema forest message (mensaje-bosque, S4)', () => {
  const profileRow = { displayName: 'Nombre', headline: 'Rol', heroDescription: 'Descripción.' };

  it('has no message when the CMS leaves the fields out (old schema) or null', () => {
    const sin = ProfileSchema.parse(profileRow);
    expect(sin.forestTitle).toBeUndefined();
    expect(sin.forestMessage).toBeUndefined();
    const nulos = ProfileSchema.parse({ ...profileRow, forestTitle: null, forestMessage: null });
    expect(nulos.forestTitle).toBeUndefined();
    expect(nulos.forestMessage).toBeUndefined();
  });

  it('trims both texts and treats empty or blank as absent', () => {
    expect(ProfileSchema.parse({ ...profileRow, forestTitle: '  La magia  ', forestMessage: '\n Texto. \n' })).toMatchObject({
      forestTitle: 'La magia',
      forestMessage: 'Texto.',
    });
    const vacios = ProfileSchema.parse({ ...profileRow, forestTitle: '', forestMessage: '   ' });
    expect(vacios.forestTitle).toBeUndefined();
    expect(vacios.forestMessage).toBeUndefined();
  });

  it('keeps one of the two when only one is set', () => {
    const parsed = ProfileSchema.parse({ ...profileRow, forestTitle: 'Solo título' });
    expect(parsed.forestTitle).toBe('Solo título');
    expect(parsed.forestMessage).toBeUndefined();
  });

  it('rejects a non-text value instead of rendering it', () => {
    expect(ProfileSchema.safeParse({ ...profileRow, forestTitle: 5 }).success).toBe(false);
  });
});
