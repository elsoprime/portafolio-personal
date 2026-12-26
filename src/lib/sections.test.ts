import { describe, expect, it } from 'vitest';
import { visibleSections } from './sections';

describe('visibleSections', () => {
  it('lists every section in order, numbered 01. to 05. (Contacto included, fix-puerta-retrato L7)', () => {
    expect(visibleSections({ hasExperiences: true, hasGithub: true })).toEqual([
      { id: 'sobre-mi', label: 'Sobre mí', num: '01.' },
      { id: 'stack', label: 'Stack', num: '02.' },
      { id: 'proyectos', label: 'Proyectos', num: '03.' },
      { id: 'trayectoria', label: 'Trayectoria', num: '04.' },
      { id: 'contacto', label: 'Contacto', num: '05.' },
    ]);
  });

  it('hides Trayectoria when there are no experiences and renumbers the rest', () => {
    const sections = visibleSections({ hasExperiences: false, hasGithub: true });
    expect(sections.map((section) => section.id)).toEqual(['sobre-mi', 'stack', 'proyectos', 'contacto']);
    expect(sections.map((section) => section.num)).toEqual(['01.', '02.', '03.', '04.']);
  });

  it('hides Contacto when the profile has no GitHub url', () => {
    const sections = visibleSections({ hasExperiences: true, hasGithub: false });
    expect(sections.map((section) => section.id)).toEqual(['sobre-mi', 'stack', 'proyectos', 'trayectoria']);
    expect(sections.map((section) => section.num)).toEqual(['01.', '02.', '03.', '04.']);
  });
});
