import { describe, expect, it } from 'vitest';
import { chronological, formatPeriod } from './experience-view';

describe('formatPeriod', () => {
  it('formats a closed period', () => {
    expect(formatPeriod('2020-01-15', '2022-12-01')).toBe('ene 2020 — dic 2022');
  });

  it('marks an open period as ongoing', () => {
    expect(formatPeriod('2022-03-01', undefined)).toBe('mar 2022 — actualidad');
  });
});

describe('chronological', () => {
  it('orders the oldest first without mutating the input', () => {
    const input = [
      { id: 1, startDate: '2022-03-01' },
      { id: 2, startDate: '2020-01-01' },
      { id: 3, startDate: '2021-06-01' },
    ];
    expect(chronological(input).map((item) => item.id)).toEqual([2, 3, 1]);
    expect(input.map((item) => item.id)).toEqual([1, 2, 3]);
  });
});
