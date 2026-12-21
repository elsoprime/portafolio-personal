import { describe, expect, it } from 'vitest';
import { DEFAULT_OBJECT_NAMES, adjacentProject, objectKind, projectObjects } from './project-objects';
import { ProjectSchema } from './strapi-schemas';
import projectsFixture from './__fixtures__/projects.json';
import type { Project } from '@/types/content';

const real: Project[] = projectsFixture.data.map((row) => ProjectSchema.parse(row));
const make = (patch: Partial<Project> & { id: number }): Project => ({
  slug: `p-${patch.id}`,
  title: `Proyecto ${patch.id}`,
  excerpt: 'Resumen.',
  tech: [],
  category: 'website',
  tags: [],
  featured: false,
  order: 0,
  artifact: null,
  carving: null,
  onShelf: false,
  description: undefined,
  github: undefined,
  live: undefined,
  objectName: undefined,
  thumbnailUrl: undefined,
  previewUrl: undefined,
  ...patch,
});

describe('objectKind', () => {
  it('maps the Strapi artifact to the object, and a project without one to the neutral object', () => {
    expect(objectKind('libro')).toBe('libro');
    expect(objectKind('diario')).toBe('diario');
    expect(objectKind('botella')).toBe('botella');
    expect(objectKind(null)).toBe('neutral');
  });
});

describe('projectObjects', () => {
  it('turns the real projects into the book, the framed newspaper and the pier in a bottle, with the Strapi object names', () => {
    const objects = projectObjects(real);
    expect(objects.map((object) => [object.slug, object.kind, object.objectName])).toEqual([
      ['prototipo-saas-multi-tenant', 'libro', 'Libro de registros'],
      ['selgesur-sitio-web-empresarial', 'diario', 'El diario'],
      ['este-portafolio', 'botella', 'Muelle en una botella'],
    ]);
  });

  it('carries title, status badge, excerpt, tech and links through', () => {
    const [saas] = projectObjects(real);
    expect(saas).toMatchObject({
      title: 'Prototipo SaaS multi-tenant',
      status: 'Prototipo',
      tech: ['Next.js', 'TypeScript', 'Node.js', 'MongoDB'],
      github: 'https://github.com/elsoprime/FRONTEND-STACK-NEXT-TAILWIND',
    });
    expect(saas?.live).toBeUndefined();
    expect(saas?.previewUrl).toBeUndefined();
  });

  it('names the object by its kind when Strapi gives no name; a null artifact gets a neutral object', () => {
    const objects = projectObjects([make({ id: 1, artifact: 'libro' }), make({ id: 2, artifact: 'diario' }), make({ id: 3, artifact: 'botella' }), make({ id: 4 })]);
    expect(objects.map((object) => object.objectName)).toEqual([
      'Libro de registros',
      'Diario enmarcado',
      'Muelle en una botella',
      DEFAULT_OBJECT_NAMES.neutral,
    ]);
    expect(objects[3]?.kind).toBe('neutral');
  });

  it('orders by the CMS order, then by id, without touching the input', () => {
    const input = [make({ id: 3, order: 2 }), make({ id: 2, order: 0 }), make({ id: 1, order: 2 }), make({ id: 4, order: 1 })];
    const copy = [...input];
    expect(projectObjects(input).map((object) => object.slug)).toEqual(['p-2', 'p-4', 'p-1', 'p-3']);
    expect(input).toEqual(copy);
  });

  it('carries the optional carving and the shelf flag through, defaulting to no carving and off the shelf', () => {
    const objects = projectObjects([make({ id: 1, carving: 'trauco', onShelf: true }), make({ id: 2 })]);
    expect(objects.map((object) => [object.carving, object.onShelf])).toEqual([
      ['trauco', true],
      [null, false],
    ]);
  });

  it('keeps the real screenshot when there is one (D2) and the description for the detail', () => {
    const [object] = projectObjects([make({ id: 1, previewUrl: 'http://localhost:1337/uploads/a.png', description: 'Texto largo.' })]);
    expect(object?.previewUrl).toBe('http://localhost:1337/uploads/a.png');
    expect(object?.description).toBe('Texto largo.');
  });
});

describe('adjacentProject', () => {
  const slugs = ['a', 'b', 'c'];
  it('goes to the next and previous project, wrapping around', () => {
    expect(adjacentProject(slugs, 'a', 1)).toBe('b');
    expect(adjacentProject(slugs, 'c', 1)).toBe('a');
    expect(adjacentProject(slugs, 'a', -1)).toBe('c');
    expect(adjacentProject(slugs, 'b', -1)).toBe('a');
  });
  it('is null for an unknown project or an empty list', () => {
    expect(adjacentProject(slugs, 'x', 1)).toBeNull();
    expect(adjacentProject([], 'a', 1)).toBeNull();
  });
});
