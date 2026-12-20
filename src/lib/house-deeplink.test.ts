import { describe, expect, it } from 'vitest';
import { parseHouseParam } from './house-deeplink';

describe('parseHouseParam (?casa=1..4)', () => {
  it.each([
    ['?casa=1', 0],
    ['?casa=2', 1],
    ['?casa=3', 2],
    ['?casa=4', 3],
    ['casa=3', 2],
    ['?hora=noche&casa=4&clima=lluvia', 3],
  ])('%s opens house index %s', (search, index) => {
    expect(parseHouseParam(search)).toBe(index);
  });

  it.each(['', '?', '?casa=', '?casa=0', '?casa=5', '?casa=-1', '?casa=1.5', '?casa=01', '?casa=abc', '?casa=%20', '?casa=1&casa=2', '?otro=2'])(
    '%j is ignored',
    (search) => {
      expect(parseHouseParam(search)).toBeNull();
    },
  );
});
