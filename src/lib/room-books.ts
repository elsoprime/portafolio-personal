import { formatPeriod } from '@/lib/experience-view';
import type { Experience, ProfileEducation } from '@/types/content';

/**
 * The books of the central shelf of the right wall (T3, D1, D8, D-b): one per Trayectoria entry of Strapi, each experience and the
 * Profile's education, ordered by their year (oldest on the left). Built on the server, plain data for the room.
 */

export type RoomBook = {
  /** Stable key: `experiencia-<id>` or `formacion`. */
  readonly key: string;
  /** Spine label and ficha title: the role, or the education's title. */
  readonly title: string;
  /** The company or the institution, when there is one. */
  readonly place: string | undefined;
  /** The year engraved on the spine (D8); none when nothing gives it (no invented data). */
  readonly year: number | undefined;
  /** The period as the home's Trayectoria writes it, or the education's own text. */
  readonly period: string | undefined;
  readonly description: string | undefined;
  readonly tech: readonly string[];
  /** Index in the shelf's palette of leathers and heights. */
  readonly look: number;
};

/** The first year of a free-text period such as «2015-2020» or «mar 2015 — dic 2019», or undefined. */
export function periodYear(period: string): number | undefined {
  const match = /\b(19|20)\d{2}\b/.exec(period);
  return match ? Number(match[0]) : undefined;
}

/**
 * The spine's accessible name: «Libro: <role> · <company>», or «Libro: <title>» without a place, and the year engraved on it when it has
 * one (the name contains the visible text, WCAG 2.5.3).
 */
export function bookLabel(book: Pick<RoomBook, 'title' | 'place' | 'year'>): string {
  return `Libro: ${book.title}${book.place ? ` · ${book.place}` : ''}${book.year === undefined ? '' : ` · ${book.year}`}`;
}

/**
 * The shelf, oldest first: experiences by start date, the education (when it has a title) at its year; in the same year the education goes
 * first (it has no month). An education without a year goes last.
 */
export function shelfBooks(experiences: readonly Experience[], education: ProfileEducation | undefined): RoomBook[] {
  type Entry = Omit<RoomBook, 'look'> & { readonly sortKey: string | undefined };
  const entries: Entry[] = experiences.map((experience) => ({
    key: `experiencia-${experience.id}`,
    title: experience.role,
    place: experience.company || undefined,
    year: Number(experience.startDate.slice(0, 4)),
    period: formatPeriod(experience.startDate, experience.endDate),
    description: experience.description,
    tech: experience.tech,
    sortKey: experience.startDate,
  }));
  if (education?.title) {
    const year = periodYear(education.period);
    entries.push({
      key: 'formacion',
      title: education.title,
      place: education.institution || undefined,
      year,
      period: education.period || undefined,
      description: education.highlight || undefined,
      tech: [],
      sortKey: year === undefined ? undefined : String(year),
    });
  }
  const sorted = [...entries].sort((a, b) => {
    if (a.sortKey === undefined || b.sortKey === undefined) return a.sortKey === b.sortKey ? 0 : a.sortKey === undefined ? 1 : -1;
    return a.sortKey.localeCompare(b.sortKey);
  });
  return sorted.map((entry, look) => ({ key: entry.key, title: entry.title, place: entry.place, year: entry.year, period: entry.period, description: entry.description, tech: entry.tech, look }));
}

/** Warm leathers of the painted shelves (oxblood, cognac, forest, ochre, burgundy, tan), cycled by position. */
export const BOOK_LEATHERS = ['#7a2418', '#93531f', '#2f5136', '#a5772c', '#5e1f2c', '#b98250'] as const;
/** Spine heights as a share of the shelf's height, cycled by position so neighbours differ. */
export const BOOK_HEIGHTS = [0.84, 0.76, 0.9, 0.8, 0.72, 0.87, 0.78] as const;

export function bookLook(look: number): { color: string; height: number } {
  return { color: BOOK_LEATHERS[look % BOOK_LEATHERS.length] ?? BOOK_LEATHERS[0], height: BOOK_HEIGHTS[look % BOOK_HEIGHTS.length] ?? BOOK_HEIGHTS[0] };
}
