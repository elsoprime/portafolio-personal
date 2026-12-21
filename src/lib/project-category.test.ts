import { describe, expect, it } from 'vitest';
import { parseCategory } from './project-category';

describe('parseCategory', () => {
  it('returns the category in lower case', () => {
    expect(parseCategory('website')).toBe('website');
    expect(parseCategory('  Internal_System ')).toBe('internal_system');
  });

  it('treats a missing, "all", empty, repeated or malformed value as no filter', () => {
    expect(parseCategory(undefined)).toBeNull();
    expect(parseCategory('all')).toBeNull();
    expect(parseCategory('')).toBeNull();
    expect(parseCategory(['website', 'mobile'])).toBeNull();
    expect(parseCategory('<script>alert(1)</script>')).toBeNull();
    expect(parseCategory('a'.repeat(41))).toBeNull();
  });
});
