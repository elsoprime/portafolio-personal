import { describe, expect, it } from 'vitest';
import { BOOK_HEIGHTS, BOOK_LEATHERS, bookLabel, bookLook, periodYear, shelfBooks } from '@/lib/room-books';
import type { Experience, ProfileEducation } from '@/types/content';

const experience = (patch: Partial<Experience> & { id: number; startDate: string }): Experience => ({
  company: `Empresa ${patch.id}`,
  role: `Cargo ${patch.id}`,
  endDate: undefined,
  description: undefined,
  tech: [],
  logoUrl: undefined,
  ...patch,
});

const education = (patch: Partial<ProfileEducation>): ProfileEducation => ({ title: 'Ingeniería en Informática', institution: '', period: '', highlight: '', ...patch });

/** Strapi on 2026-12-27: one experience, and the education with a title only. */
const LIVE_EXPERIENCE = experience({ id: 1, company: 'elsomedia', role: 'Desarrollador', startDate: '2015-12-15', tech: ['Next.js'] });

describe('periodYear (the education has a free-text period)', () => {
  it('takes the first year of the period', () => {
    expect(periodYear('2015-2020')).toBe(2015);
    expect(periodYear('mar 2009 — dic 2014')).toBe(2009);
    expect(periodYear('Desde 2021')).toBe(2021);
  });
  it('gives no year when the text has none (no invented data)', () => {
    expect(periodYear('')).toBeUndefined();
    expect(periodYear('en curso')).toBeUndefined();
    expect(periodYear('12345')).toBeUndefined();
  });
});

describe('shelfBooks (D1, D8, D-b: one book per Trayectoria entry, by year)', () => {
  it('today: the experience with its year and period, and the education without year last, with nothing invented', () => {
    const books = shelfBooks([LIVE_EXPERIENCE], education({}));
    expect(books.map((book) => book.key)).toEqual(['experiencia-1', 'formacion']);
    expect(books[0]).toEqual({ key: 'experiencia-1', title: 'Desarrollador', place: 'elsomedia', year: 2015, period: 'dic 2015 — actualidad', description: undefined, tech: ['Next.js'], look: 0 });
    expect(books[1]).toEqual({ key: 'formacion', title: 'Ingeniería en Informática', place: undefined, year: undefined, period: undefined, description: undefined, tech: [], look: 1 });
  });

  it('orders experiences by start date and places the education at its year (first in a shared year)', () => {
    const books = shelfBooks(
      [experience({ id: 3, startDate: '2021-03-01', endDate: '2023-01-31' }), experience({ id: 1, startDate: '2015-12-15' }), experience({ id: 2, startDate: '2019-06-01' })],
      education({ period: '2019-2023', institution: 'Universidad de Los Lagos', highlight: 'Tesis sobre sistemas web.' }),
    );
    expect(books.map((book) => book.key)).toEqual(['experiencia-1', 'formacion', 'experiencia-2', 'experiencia-3']);
    expect(books.map((book) => book.year)).toEqual([2015, 2019, 2019, 2021]);
    expect(books.map((book) => book.look)).toEqual([0, 1, 2, 3]);
    expect(books[1]).toMatchObject({ place: 'Universidad de Los Lagos', period: '2019-2023', description: 'Tesis sobre sistemas web.' });
    expect(books[3]?.period).toBe('mar 2021 — ene 2023');
  });

  it('without an education title (the schema drops it) or experiences, the shelf has only what exists', () => {
    expect(shelfBooks([LIVE_EXPERIENCE], undefined).map((book) => book.key)).toEqual(['experiencia-1']);
    expect(shelfBooks([], education({ period: '2010-2015' })).map((book) => book.year)).toEqual([2010]);
    expect(shelfBooks([], undefined)).toEqual([]);
  });
});

describe('bookLabel and bookLook', () => {
  it('names the spine «Libro: <role> · <company>» or «Libro: <title>», with the engraved year when there is one', () => {
    expect(bookLabel({ title: 'Desarrollador', place: 'elsomedia', year: 2015 })).toBe('Libro: Desarrollador · elsomedia · 2015');
    expect(bookLabel({ title: 'Ingeniería en Informática', place: undefined, year: undefined })).toBe('Libro: Ingeniería en Informática');
    expect(bookLabel({ title: 'Ingeniería en Informática', place: 'ULagos', year: 2010 })).toBe('Libro: Ingeniería en Informática · ULagos · 2010');
  });
  it('gives neighbours different leathers and heights, cycling past the palette', () => {
    expect(bookLook(0)).toEqual({ color: BOOK_LEATHERS[0], height: BOOK_HEIGHTS[0] });
    expect(bookLook(1).color).not.toBe(bookLook(0).color);
    expect(bookLook(1).height).not.toBe(bookLook(0).height);
    expect(bookLook(BOOK_LEATHERS.length).color).toBe(BOOK_LEATHERS[0]);
    for (const height of BOOK_HEIGHTS) expect(height).toBeLessThanOrEqual(0.9);
  });
});
