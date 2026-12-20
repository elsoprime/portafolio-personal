import { describe, expect, it } from 'vitest';
import { categoryLabel, parseCategory, projectBadge, projectInitials } from './projects-view';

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

describe('categoryLabel', () => {
  it('labels the known categories and falls back to the raw value', () => {
    expect(categoryLabel('internal_system')).toBe('Sistema interno');
    expect(categoryLabel('website')).toBe('Website');
    expect(categoryLabel('otra')).toBe('otra');
  });
});

describe('projectBadge', () => {
  it('uses the status tag when there is one', () => {
    expect(projectBadge(['saas', 'prototipo'], 'internal_system')).toBe('Prototipo');
    expect(projectBadge(['web', 'en-construccion'], 'website')).toBe('En construcción');
  });

  it('falls back to the category label', () => {
    expect(projectBadge(['web'], 'website')).toBe('Website');
  });
});

describe('projectInitials', () => {
  it('takes the first letters of the first two meaningful words', () => {
    expect(projectInitials('Prototipo SaaS multi-tenant')).toBe('PS');
    expect(projectInitials('Selgesur, sitio web empresarial')).toBe('SS');
    expect(projectInitials('Este portafolio')).toBe('EP');
  });

  it('handles a single short word', () => {
    expect(projectInitials('Go')).toBe('GO');
  });
});
