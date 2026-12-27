import { describe, expect, it } from 'vitest';
import type { FaceRect } from '@/lib/room-pictures';
import { VITRINA_DOORS, VITRINA_GLASS, VITRINA_SHELVES, trophyPicture, vitrinaBox, vitrinaTrophies, VITRINA_ORDER } from '@/lib/room-vitrina';
import { ROOM_BASE_PATH, ROOM_OBJECTS } from '@/lib/room-walls';
import type { Project } from '@/types/content';

const make = (patch: Partial<Project> & { id: number; slug: string }): Project => ({
  title: `Proyecto ${patch.id}`,
  excerpt: 'Resumen.',
  tech: [],
  category: 'website',
  tags: [],
  featured: false,
  order: 0,
  artifact: null,
  description: undefined,
  github: undefined,
  live: undefined,
  objectName: undefined,
  thumbnailUrl: undefined,
  previewUrl: undefined,
  ...patch,
});

/** The four projects of Strapi on 2026-12-27, in the order the API sends them (ids 6, 15, 16, 17). */
const LIVE = [
  make({ id: 6, slug: 'este-portafolio', title: 'Este portafolio', order: 3 }),
  make({ id: 15, slug: 'selgesur-sitio-web-empresarial', title: 'Selgesur, sitio web empresarial', order: 2 }),
  make({ id: 16, slug: 'project', title: 'ERP Solutions', order: 1 }),
  make({ id: 17, slug: 'prototipo-saas-multi-tenant', title: 'Prototipo SaaS multi-tenant', order: 1 }),
];

const contains = (outer: FaceRect, inner: FaceRect): boolean => inner.x >= outer.x && inner.y >= outer.y && inner.x + inner.w <= outer.x + outer.w + 1e-9 && inner.y + inner.h <= outer.y + outer.h + 1e-9;

describe('vitrinaTrophies (D7, D-d: one object per project, fixed map by slug)', () => {
  it('shows the four live projects in the reading order of the vitrina, with their Strapi content', () => {
    const trophies = vitrinaTrophies(LIVE);
    expect(trophies.map((trophy) => trophy.slug)).toEqual(['project', 'prototipo-saas-multi-tenant', 'selgesur-sitio-web-empresarial', 'este-portafolio']);
    expect(trophies.map((trophy) => trophy.project.title)).toEqual(['ERP Solutions', 'Prototipo SaaS multi-tenant', 'Selgesur, sitio web empresarial', 'Este portafolio']);
    expect(trophies[0]?.project.excerpt).toBe('Resumen.');
  });

  it('a mapped object whose project is not in Strapi is not shown, and the others keep their order', () => {
    const trophies = vitrinaTrophies(LIVE.filter((project) => project.slug !== 'prototipo-saas-multi-tenant'));
    expect(trophies.map((trophy) => trophy.slug)).toEqual(['project', 'selgesur-sitio-web-empresarial', 'este-portafolio']);
  });

  it('a project without an object is not in the vitrina', () => {
    const trophies = vitrinaTrophies([...LIVE, make({ id: 30, slug: 'proyecto-nuevo', order: 0 })]);
    expect(trophies.map((trophy) => trophy.slug)).not.toContain('proyecto-nuevo');
    expect(trophies).toHaveLength(4);
  });

  it('no projects (Strapi unreachable): an empty vitrina', () => {
    expect(vitrinaTrophies([])).toEqual([]);
  });

  it('the order is the vitrina’s, not the CMS’s: reordering in Strapi does not move the objects', () => {
    const reordered = LIVE.map((project) => ({ ...project, order: 10 - project.order }));
    expect(vitrinaTrophies(reordered).map((trophy) => trophy.slug)).toEqual(VITRINA_ORDER);
  });
});

describe('vitrinaBox (placement on the glass shelves of the exit wall)', () => {
  it('every mapped object has a place, and every place is a mapped object', () => {
    expect([...VITRINA_ORDER].sort()).toEqual(Object.keys(ROOM_OBJECTS).sort());
  });

  it('each object stands inside the glass of the vitrina, inside one door, on a shelf (its foot on the shelf line, under the shelf above)', () => {
    for (const slug of VITRINA_ORDER) {
      const box = vitrinaBox(slug);
      expect(contains(VITRINA_GLASS, box), slug).toBe(true);
      expect(VITRINA_DOORS.some((door) => contains({ x: door.x, y: VITRINA_GLASS.y, w: door.w, h: VITRINA_GLASS.h }, box)), slug).toBe(true);
      const shelf = VITRINA_SHELVES.find((candidate) => Math.abs(candidate.y + candidate.h - (box.y + box.h)) < 1e-9);
      expect(shelf, slug).toBeDefined();
      if (shelf) expect(box.y, slug).toBeGreaterThanOrEqual(shelf.y);
    }
  });

  it('keeps the painting’s proportions of each object on the 16:9 face', () => {
    for (const slug of VITRINA_ORDER) {
      const box = vitrinaBox(slug);
      expect((box.w * 16) / (box.h * 9)).toBeCloseTo(ROOM_OBJECTS[slug].aspect, 3);
    }
  });

  it('no two objects overlap', () => {
    const boxes = VITRINA_ORDER.map(vitrinaBox);
    for (const [i, a] of boxes.entries()) {
      for (const b of boxes.slice(i + 1)) {
        const apart = a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y;
        expect(apart).toBe(true);
      }
    }
  });
});

describe('trophyPicture', () => {
  it('AVIF and WebP srcsets of the 320 and 640 sizes from /interior/habitacion/, the smallest WebP as the fallback', () => {
    const picture = trophyPicture('project');
    expect(picture.avifSrcSet).toBe(`${ROOM_BASE_PATH}objeto-project-320.b1fc8ce2.avif 320w, ${ROOM_BASE_PATH}objeto-project-640.f8df5c42.avif 640w`);
    expect(picture.webpSrcSet).toBe(`${ROOM_BASE_PATH}objeto-project-320.4972b85a.webp 320w, ${ROOM_BASE_PATH}objeto-project-640.1fd05ad5.webp 640w`);
    expect(picture.src).toBe(`${ROOM_BASE_PATH}objeto-project-320.4972b85a.webp`);
    expect([picture.width, picture.height]).toEqual([320, 391]);
  });
});
