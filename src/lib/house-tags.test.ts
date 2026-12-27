import { describe, expect, it } from 'vitest';
import { HOUSE_TAGS, resolveTarget } from './house-tags';

describe('HOUSE_TAGS', () => {
  it('labels the red house as myths without changing its internal identifier or projects anchor', () => {
    expect(HOUSE_TAGS[0].title).toBe('Mitos de Chiloé');
    expect(HOUSE_TAGS[0].id).toBe('proyectos');
    expect(HOUSE_TAGS[0].targets).toContain('proyectos');
  });

  it('lists the four houses in order with the artboard numbers and titles', () => {
    expect(HOUSE_TAGS.map((tag) => [tag.index, tag.number, tag.title])).toEqual([
      [0, '01', 'Mitos de Chiloé'],
      [1, '02', 'Sobre mí'],
      [2, '03', 'Galería'],
      [3, '04', 'Contacto'],
    ]);
  });
});

describe('resolveTarget', () => {
  const exists = (ids: string[]) => (id: string) => ids.includes(id);

  it('goes to the first section of the list that is on the page', () => {
    const [, , gallery] = HOUSE_TAGS;
    expect(gallery && resolveTarget(gallery.targets, exists(['sobre-mi', 'fotos']))).toBe('fotos');
  });

  it('sends Galería to Sobre mí when the gallery is hidden (no photos)', () => {
    const [, , gallery] = HOUSE_TAGS;
    expect(gallery && resolveTarget(gallery.targets, exists(['sobre-mi']))).toBe('sobre-mi');
  });

  it('is null when nothing in the list is on the page', () => {
    expect(resolveTarget(['fotos', 'sobre-mi'], exists([]))).toBeNull();
  });
});
