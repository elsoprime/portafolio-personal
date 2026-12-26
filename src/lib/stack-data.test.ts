import { describe, expect, it } from 'vitest';
import { projectCount, projectCountLabel, STACK_GROUPS } from './stack-data';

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

describe('projectCountLabel', () => {
  it('says «1 proyecto» and «N proyectos»', () => {
    expect(projectCountLabel(1)).toBe('1 proyecto');
    expect(projectCountLabel(2)).toBe('2 proyectos');
  });
});
