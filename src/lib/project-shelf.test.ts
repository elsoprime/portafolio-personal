import { describe, expect, it } from 'vitest';
import { applyShelfAssignments, SHELF_CARVINGS, SHELF_PLAZAS, shelfForPanel, shelfSelection } from './project-shelf';
import { demoShelfAssignments } from './project-shelf-demo';
import type { ProjectObject } from '@/types/house';

/**
 * The shelf of the cocina sureña (S1, S3, S4; M7 S5): at most three plazas, the Trauco, the Pincoya and the Camahueto. The association
 * figura–proyecto is optional and lives in the CMS (carving/onShelf on each ProjectObject); nothing is invented
 * here. The kitchen exhibits a selection: every published project stays reachable in the catalogue (/proyectos) and
 * the panel list, with or without a carving.
 */

const make = (slug: string, patch: Partial<ProjectObject> = {}): ProjectObject => ({
  slug,
  title: `Proyecto ${slug}`,
  status: 'Prototipo',
  excerpt: 'Resumen.',
  description: undefined,
  tech: [],
  github: undefined,
  live: undefined,
  previewUrl: undefined,
  kind: 'neutral',
  objectName: 'Objeto del muelle',
  carving: null,
  onShelf: false,
  ...patch,
});

describe('SHELF_CARVINGS / SHELF_PLAZAS', () => {
  it('names the three carvings of the repisa and its three plazas', () => {
    expect([...SHELF_CARVINGS]).toEqual(['trauco', 'pincoya', 'camahueto']);
    expect(SHELF_PLAZAS).toBe(3);
  });
});

describe('applyShelfAssignments', () => {
  it('enriches only the assigned projects; the rest of the catalogue keeps the CMS defaults', () => {
    const objects = [make('a'), make('b'), make('c')];
    const shelf = applyShelfAssignments(objects, [{ slug: 'b', carving: 'trauco' }]);
    expect(shelf.map((object) => [object.carving, object.onShelf])).toEqual([
      [null, false],
      ['trauco', true],
      [null, false],
    ]);
  });

  it('carries the catalogue fields through untouched (one source of truth, no duplicated ficha)', () => {
    const objects = [make('a', { title: 'ERP Solutions', tech: ['Next.js'], previewUrl: 'http://localhost:1337/uploads/a.png', description: 'Texto largo.' })];
    const [only] = applyShelfAssignments(objects, [{ slug: 'a', carving: 'trauco' }]);
    expect(only).toMatchObject({ slug: 'a', title: 'ERP Solutions', tech: ['Next.js'], previewUrl: 'http://localhost:1337/uploads/a.png', description: 'Texto largo.' });
  });

  it('ignores assignments for slugs that are not published projects', () => {
    const objects = [make('a')];
    const shelf = applyShelfAssignments(objects, [{ slug: 'fantasma', carving: 'pincoya' }]);
    expect(shelf.map((object) => object.carving)).toEqual([null]);
  });

  it('does not mutate the catalogue order or its objects', () => {
    const objects = [make('a'), make('b')];
    const copy = [...objects];
    applyShelfAssignments(objects, [{ slug: 'b', carving: 'trauco' }]);
    expect(objects).toEqual(copy);
  });
});

describe('shelfSelection', () => {
  it('is empty when nothing is assigned: the honest repisa without figures (S4)', () => {
    expect(shelfSelection([])).toEqual([]);
    expect(shelfSelection([make('a'), make('b')])).toEqual([]);
  });

  it('orders the plazas deterministically: Trauco, Pincoya, Camahueto, whatever the CMS order', () => {
    const objects = [make('c', { carving: 'camahueto', onShelf: true }), make('b', { carving: 'pincoya', onShelf: true }), make('a', { carving: 'trauco', onShelf: true })];
    expect(shelfSelection(objects).map((object) => [object.slug, object.carving])).toEqual([
      ['a', 'trauco'],
      ['b', 'pincoya'],
      ['c', 'camahueto'],
    ]);
  });

  it('keeps the first project in CMS order when two claim the same carving (deterministic dedupe)', () => {
    const objects = [make('primero', { carving: 'trauco', onShelf: true }), make('segundo', { carving: 'trauco', onShelf: true })];
    const selected = shelfSelection(objects);
    expect(selected).toHaveLength(1);
    expect(selected[0]?.slug).toBe('primero');
  });

  it('never exceeds the three plazas of the repisa (S3: the kitchen exhibits a selection): a carving claimed again does not add one', () => {
    const objects = [
      make('a', { carving: 'trauco', onShelf: true }),
      make('b', { carving: 'pincoya', onShelf: true }),
      make('c', { carving: 'camahueto', onShelf: true }),
      make('d', { carving: 'trauco', onShelf: true }),
    ];
    const selected = shelfSelection(objects);
    expect(selected).toHaveLength(SHELF_PLAZAS);
    expect(selected.map((object) => object.slug)).toEqual(['a', 'b', 'c']);
  });

  it('leaves out a project assigned but not on the shelf (onShelf false): it stays in the catalogue (S3)', () => {
    const objects = [make('a', { carving: 'trauco', onShelf: false }), make('b', { carving: 'pincoya', onShelf: true })];
    const selected = shelfSelection(objects);
    expect(selected.map((object) => object.slug)).toEqual(['b']);
    // Still published: the flag only decides the exhibition, never the existence.
    expect(objects.map((object) => object.slug)).toEqual(['a', 'b']);
  });
});

describe('a project assigned the Camahueto (M7 S5: the third plaza)', () => {
  it('stands on the shelf like the other two carvings', () => {
    const objects = [make('camahueto', { carving: 'camahueto', onShelf: true }), make('otro')];
    expect(shelfSelection(objects).map((object) => [object.slug, object.carving])).toEqual([['camahueto', 'camahueto']]);
    expect(shelfForPanel(objects).map((object) => object.slug)).toEqual(['camahueto']);
    expect(objects.map((object) => object.slug)).toEqual(['camahueto', 'otro']);
  });

  it('keeps the Trauco and the Pincoya in their plazas', () => {
    const objects = [make('c', { carving: 'camahueto', onShelf: true }), make('a', { carving: 'trauco', onShelf: true }), make('b', { carving: 'pincoya', onShelf: true })];
    expect(shelfSelection(objects).map((object) => [object.slug, object.carving])).toEqual([
      ['a', 'trauco'],
      ['b', 'pincoya'],
      ['c', 'camahueto'],
    ]);
  });

  it('is left out when assigned but off the shelf (onShelf false)', () => {
    expect(shelfSelection([make('c', { carving: 'camahueto', onShelf: false })])).toEqual([]);
  });
});

describe('shelfForPanel', () => {
  it('exhibits a project with carving and onShelf from the CMS data, without any demonstration', () => {
    const objects = [make('real', { carving: 'trauco', onShelf: true }), make('otro')];
    const shelf = shelfForPanel(objects);
    expect(shelf.map((object) => [object.slug, object.carving])).toEqual([['real', 'trauco']]);
  });

  it('leaves out a carving assigned but off the shelf (onShelf false), straight from the data', () => {
    const objects = [make('borrador', { carving: 'pincoya', onShelf: false }), make('real', { carving: 'trauco', onShelf: true })];
    expect(shelfForPanel(objects).map((object) => object.slug)).toEqual(['real']);
  });

  it('with the demonstration assignments it exhibits those (the caller only passes them in development)', () => {
    const objects = [make('a'), make('b')];
    const shelf = shelfForPanel(objects, [
      { slug: 'a', carving: 'trauco', onShelf: true },
      { slug: 'b', carving: 'pincoya', onShelf: true },
    ]);
    expect(shelf.map((object) => [object.slug, object.carving])).toEqual([
      ['a', 'trauco'],
      ['b', 'pincoya'],
    ]);
  });

  it('with no demonstration and no assignments the repisa is honestly empty', () => {
    expect(shelfForPanel([make('a')])).toEqual([]);
  });
});

describe('demoShelfAssignments (datos explícitos solo para pruebas, L4)', () => {
  const objects = [make('a'), make('b'), make('c')];

  it('assigns the first published projects, in CMS order, to the three plazas — only in development with ?repisa=demo', () => {
    const assignments = demoShelfAssignments({ search: '/?repisa=demo', objects, isDevelopment: true });
    expect(assignments).toEqual([
      { slug: 'a', carving: 'trauco', onShelf: true },
      { slug: 'b', carving: 'pincoya', onShelf: true },
      { slug: 'c', carving: 'camahueto', onShelf: true },
    ]);
  });

  it('never assigns anything outside development (no real assignment without the CMS, S4)', () => {
    expect(demoShelfAssignments({ search: '/?repisa=demo', objects, isDevelopment: false })).toEqual([]);
  });

  it('ignores other values of the parameter and an absent one', () => {
    expect(demoShelfAssignments({ search: '/?repisa=strapi', objects, isDevelopment: true })).toEqual([]);
    expect(demoShelfAssignments({ search: '/?casa=0', objects, isDevelopment: true })).toEqual([]);
  });

  it('assigns only what exists: fewer published projects, fewer plazas dressed', () => {
    const assignments = demoShelfAssignments({ search: '/?repisa=demo', objects: [make('unica')], isDevelopment: true });
    expect(assignments).toEqual([{ slug: 'unica', carving: 'trauco', onShelf: true }]);
  });

  it('leaves the plazas the CMS already fills to their project: only the free carvings are dressed, on unassigned projects', () => {
    const catalogue = [make('a'), make('real', { carving: 'trauco', onShelf: true }), make('c')];
    expect(demoShelfAssignments({ search: '/?repisa=demo', objects: catalogue, isDevelopment: true })).toEqual([
      { slug: 'a', carving: 'pincoya', onShelf: true },
      { slug: 'c', carving: 'camahueto', onShelf: true },
    ]);
  });

  it('keeps the carving of a draft (assigned, not on the shelf) free, and never dresses the draft itself', () => {
    const catalogue = [make('borrador', { carving: 'trauco', onShelf: false }), make('b'), make('c'), make('d')];
    expect(demoShelfAssignments({ search: '/?repisa=demo', objects: catalogue, isDevelopment: true })).toEqual([
      { slug: 'b', carving: 'trauco', onShelf: true },
      { slug: 'c', carving: 'pincoya', onShelf: true },
      { slug: 'd', carving: 'camahueto', onShelf: true },
    ]);
  });

  it('adds nothing when the CMS already fills the three plazas', () => {
    const catalogue = [make('a', { carving: 'trauco', onShelf: true }), make('b', { carving: 'pincoya', onShelf: true }), make('c', { carving: 'camahueto', onShelf: true }), make('d')];
    expect(demoShelfAssignments({ search: '/?repisa=demo', objects: catalogue, isDevelopment: true })).toEqual([]);
  });

  it('does not mutate the catalogue', () => {
    const copy = [...objects];
    demoShelfAssignments({ search: '/?repisa=demo', objects, isDevelopment: true });
    expect(objects).toEqual(copy);
  });
});
