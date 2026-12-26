import { describe, expect, it } from 'vitest';
import { getTechBrand } from './tech-brands';
import { projectCount, projectCountLabel, projectNames, STACK_GROUPS, type StackTile } from './stack-data';

describe('projectCount', () => {
  it('counts the projects listed in each note, as on the back of the tejuelas of the artboard', () => {
    const counts = Object.fromEntries(STACK_GROUPS.map((group) => [group.id, group.tiles.map((tile) => projectCount(tile))]));
    expect(counts).toEqual({ front: [2, 1, 2, 1], back: [1, 1, 1], cms: [1, 1], desk: [1, 1], site: [1, 1, 1] });
  });

  it('splits only on the « · » separator', () => {
    expect(projectCount({ name: 'X', note: 'SaaS · este portafolio' })).toBe(2);
    expect(projectCount({ name: 'X', note: 'Frontend y API del SaaS' })).toBe(1);
  });
});

describe('projectNames (the back of a tejuela, lámina v3)', () => {
  it('lists the projects of the note, joined with commas', () => {
    expect(projectNames({ name: 'X', note: 'SaaS · este portafolio' })).toBe('SaaS, este portafolio');
    expect(projectNames({ name: 'X', note: 'Selgesur (sitio)' })).toBe('Selgesur (sitio)');
  });

  it('gives every tejuela the project names of the artboard', () => {
    expect(STACK_GROUPS.flatMap((group) => group.tiles.map((tile) => `${tile.name}: ${projectNames(tile)}`))).toEqual([
      'Next.js: SaaS, este portafolio',
      'TypeScript: SaaS (frontend y API)',
      'Tailwind CSS: SaaS, Selgesur',
      'Astro: Selgesur (sitio)',
      'Node.js: SaaS (API REST)',
      'Express: SaaS (API REST)',
      'MongoDB: SaaS (datos)',
      'Strapi: este portafolio',
      'WordPress: Selgesur (contenido)',
      'Java: demos de operaciones',
      'Swing: aplicación veterinaria',
      'Next.js: este portafolio (páginas e ISR)',
      'Strapi: este portafolio (contenido editable)',
      'Ilustración IA: este portafolio (escena editada por mí)',
    ]);
  });
});

describe('the burned mark of each tejuela (lámina v3)', () => {
  it('is the Simple Icons mark, or a monogram where Simple Icons has none (Swing, the AI illustration)', () => {
    const tiles: StackTile[] = STACK_GROUPS.flatMap((group) => group.tiles);
    const marks = tiles.map((tile) => tile.glyph ?? getTechBrand(tile.name)?.title ?? null);
    expect(marks).toEqual(['Next.js', 'TypeScript', 'Tailwind CSS', 'Astro', 'Node.js', 'Express', 'MongoDB', 'Strapi', 'WordPress', 'OpenJDK', 'Sw', 'Next.js', 'Strapi', 'IA']);
  });
});

describe('projectCountLabel', () => {
  it('says «1 proyecto» and «N proyectos»', () => {
    expect(projectCountLabel(1)).toBe('1 proyecto');
    expect(projectCountLabel(2)).toBe('2 proyectos');
  });
});
