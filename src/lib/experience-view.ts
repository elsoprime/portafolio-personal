const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

// `date` is an ISO date (YYYY-MM-DD) already validated by the Strapi schema.
function monthYear(date: string): string {
  const [year, month] = date.split('-');
  const name = MONTHS[Number(month) - 1];
  return name ? `${name} ${year}` : (year ?? date);
}

export function formatPeriod(startDate: string, endDate: string | undefined): string {
  return `${monthYear(startDate)} — ${endDate ? monthYear(endDate) : 'actualidad'}`;
}

/** Oldest first (`git log --reverse`); ISO dates sort as strings. */
export function chronological<T extends { startDate: string }>(items: readonly T[]): T[] {
  return [...items].sort((a, b) => a.startDate.localeCompare(b.startDate));
}
