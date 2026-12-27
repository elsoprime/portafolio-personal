import { describe, expect, it } from 'vitest';
import { projectCount, projectNames, STACK_GROUPS } from './stack-data';
import { buildStackWall, monogramOf, PAINT_ORDER, ROW_CAPACITY, WallRowSchema, wallRows } from './stack-from-profile';

const OWNER_SKILLS = [
  { name: 'TypeScript', level: 'Avanzado', group: 'Frontend' },
  { name: 'Next.js', level: 'Avanzado', group: 'Frontend' },
  { name: 'Node.js', level: 'Intermedio', group: 'Backend' },
  { name: 'PostgreSQL', level: 'Intermedio', group: 'Base de datos' },
];

const PROJECTS = [
  { title: 'SaaS', tech: ['typescript', 'Next.js', 'Node.js'] },
  { title: 'Este portafolio', tech: ['TypeScript', 'Strapi'] },
];

describe('buildStackWall without skills (S5)', () => {
  it('keeps today\'s 5 courses and 14 tiles, with the same projects and monograms', () => {
    const wall = buildStackWall([], PROJECTS);
    expect(wall.map((group) => [group.id, group.title, group.subtitle, group.paintId])).toEqual(STACK_GROUPS.map((group) => [group.id, group.title, group.subtitle, group.id]));
    const tiles = wall.flatMap((group) => group.tiles);
    expect(tiles).toHaveLength(14);
    expect(tiles.map((tile) => [tile.name, tile.projects.join(', '), tile.glyph])).toEqual(STACK_GROUPS.flatMap((group) => group.tiles.map((tile) => [tile.name, projectNames(tile), 'glyph' in tile ? tile.glyph : undefined])));
    expect(tiles.map((tile) => tile.projects.length)).toEqual(STACK_GROUPS.flatMap((group) => group.tiles.map((tile) => projectCount(tile))));
    expect(tiles.every((tile) => tile.level === undefined)).toBe(true);
  });
});

describe('buildStackWall with the owner\'s skills (S2, S3, S7)', () => {
  const wall = buildStackWall(OWNER_SKILLS, PROJECTS);

  it('makes one course per distinct group, in order of first appearance (3 courses, 4 tiles)', () => {
    expect(wall.map((group) => group.title)).toEqual(['Frontend', 'Backend', 'Base de datos']);
    expect(wall.map((group) => group.tiles.map((tile) => tile.name))).toEqual([['TypeScript', 'Next.js'], ['Node.js'], ['PostgreSQL']]);
  });

  it('rotates the paints over the five current ones', () => {
    expect(wall.map((group) => group.paintId)).toEqual(PAINT_ORDER.slice(0, 3));
    const many = buildStackWall(Array.from({ length: 7 }, (_, i) => ({ name: `T${i}`, level: '', group: `G${i}` })), []);
    expect(many.map((group) => group.paintId)).toEqual([...PAINT_ORDER, PAINT_ORDER[0], PAINT_ORDER[1]]);
  });

  it('gives each course a unique id distinct from the fallback ids, and a subtitle', () => {
    expect(new Set(wall.map((group) => group.id)).size).toBe(3);
    expect(wall.every((group) => group.subtitle.length > 0)).toBe(true);
  });

  it('keeps the level exactly as the owner typed it, and no level when blank', () => {
    expect(wall.flatMap((group) => group.tiles.map((tile) => tile.level))).toEqual(['Avanzado', 'Avanzado', 'Intermedio', 'Intermedio']);
    expect(buildStackWall([{ name: 'Go', level: '  ', group: 'Backend' }], [])[0]?.tiles[0]?.level).toBeUndefined();
  });

  it('lists the projects that use the technology, ignoring case (S4)', () => {
    const tiles = wall.flatMap((group) => group.tiles);
    expect(tiles.map((tile) => [tile.name, tile.projects])).toEqual([
      ['TypeScript', ['SaaS', 'Este portafolio']],
      ['Next.js', ['SaaS']],
      ['Node.js', ['SaaS']],
      ['PostgreSQL', []],
    ]);
  });

  it('uses the brand mark when there is one and a monogram otherwise (S6)', () => {
    const tiles = buildStackWall([{ name: 'TypeScript', level: '', group: 'A' }, { name: 'Swing', level: '', group: 'A' }, { name: 'Inteligencia Artificial', level: '', group: 'A' }], []).flatMap((group) => group.tiles);
    expect(tiles.map((tile) => tile.glyph)).toEqual([undefined, 'Sw', 'IA']);
  });

  it('puts skills with a blank group in one «Otras» course and does not mutate its input', () => {
    const input = [{ name: 'Go', level: 'Básico', group: ' ' }];
    const copy = structuredClone(input);
    expect(buildStackWall(input, [])[0]?.title).toBe('Otras');
    expect(input).toEqual(copy);
  });
});

describe('monogramOf', () => {
  it('takes the initials of several words and the first two letters of one', () => {
    expect(monogramOf('Inteligencia Artificial')).toBe('IA');
    expect(monogramOf('Swing')).toBe('Sw');
    expect(monogramOf('a')).toBe('A');
  });
});

describe('wallRows (stack-filas-bajada S1, S2)', () => {
  it('fits a row to the longest course of the fixed wall (4 tejuelas)', () => {
    expect(ROW_CAPACITY).toBe(Math.max(...STACK_GROUPS.map((group) => group.tiles.length)));
    expect(ROW_CAPACITY).toBe(4);
  });

  it('keeps one row per course when every course fits (the fixed wall and short groups)', () => {
    const fixed = buildStackWall([], []);
    expect(wallRows(fixed).map((row) => [row.group.id, row.first, row.tiles])).toEqual(fixed.map((group) => [group.id, true, group.tiles]));
    const short = buildStackWall(OWNER_SKILLS, PROJECTS);
    expect(wallRows(short).map((row) => [row.group.title, row.first, row.tiles.map((tile) => tile.name)])).toEqual([
      ['Frontend', true, ['TypeScript', 'Next.js']],
      ['Backend', true, ['Node.js']],
      ['Base de datos', true, ['PostgreSQL']],
    ]);
  });

  it('continues a longer group on the rows below, in order, with its label only on the first row', () => {
    const skills = Array.from({ length: 14 }, (_, i) => ({ name: `T${i}`, level: '', group: 'Frontend' }));
    const rows = wallRows(buildStackWall([...skills, { name: 'Go', level: '', group: 'Backend' }], []));
    expect(rows.map((row) => [row.group.title, row.first, row.start, row.tiles.map((tile) => tile.name)])).toEqual([
      ['Frontend', true, 0, ['T0', 'T1', 'T2', 'T3']],
      ['Frontend', false, 4, ['T4', 'T5', 'T6', 'T7']],
      ['Frontend', false, 8, ['T8', 'T9', 'T10', 'T11']],
      ['Frontend', false, 12, ['T12', 'T13']],
      ['Backend', true, 0, ['Go']],
    ]);
    expect(new Set(rows.map((row) => row.key)).size).toBe(rows.length);
    expect(rows.every((row) => WallRowSchema.safeParse(row).success)).toBe(true);
  });
});
