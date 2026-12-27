import { projectObjects } from '@/lib/project-objects';
import type { FaceRect } from '@/lib/room-pictures';
import { ROOM_BASE_PATH, ROOM_OBJECTS, type RoomObjectSlug } from '@/lib/room-walls';
import type { Project } from '@/types/content';
import type { ProjectObject } from '@/types/house';

/**
 * The vitrina de triunfos of the exit wall (T2, S1, D7, D-d): one painted object per project, a fixed map by slug, standing on the glass
 * shelves of the painted vitrina. All in % of the face, measured on the 5376 x 3024 master (`04 - Salida.png`, pixels in the comments).
 */

const FACE_ASPECT = 16 / 9;

/** The glass of the two doors, inside the carved frame: x 3420-4780, y 620 (under the top rail) - 2062 (the velvet floor). */
export const VITRINA_GLASS = { x: 63.616, y: 20.503, w: 25.298, h: 47.685 } as const satisfies FaceRect;

/** The inside of each door, left and right of the central mullion: x 3420-4058 and 4152-4780. */
export const VITRINA_DOORS = [
  { x: 63.616, w: 11.868 },
  { x: 77.232, w: 11.682 },
] as const;

/**
 * The four compartments, top to bottom: from under the shelf above (the top rail for the first) down to the glass shelf an object stands on
 * (the bright front edge of the glass, foot at y 995, 1325, 1651 and 1905). Tops: 620, 1004, 1335, 1662.
 */
export const VITRINA_SHELVES = [
  { y: 20.503, h: 12.401 },
  { y: 33.201, h: 10.615 },
  { y: 44.147, h: 10.45 },
  { y: 54.96, h: 8.036 },
] as const;

type Place = { readonly slug: RoomObjectSlug; readonly shelf: 0 | 1 | 2 | 3; readonly door: 0 | 1; /** Share of the compartment's height. */ readonly fill: number };

/**
 * Where each object stands, in reading order (the order of the keyboard and of «Anterior / Siguiente»): the book and the palafito under the
 * lamps of the top shelf, the lighthouse and the bottle on the second; the lower shelves stay free for the next projects. The fills follow the
 * objects' real sizes (the bottle lies down, the lighthouse is the tallest).
 */
const VITRINA_PLACES: readonly Place[] = [
  { slug: 'project', shelf: 0, door: 0, fill: 0.74 },
  { slug: 'prototipo-saas-multi-tenant', shelf: 0, door: 1, fill: 0.86 },
  { slug: 'selgesur-sitio-web-empresarial', shelf: 1, door: 0, fill: 0.9 },
  { slug: 'este-portafolio', shelf: 1, door: 1, fill: 0.5 },
];

export const VITRINA_ORDER: readonly RoomObjectSlug[] = VITRINA_PLACES.map((place) => place.slug);

/** The box of an object: centred in its door, its foot on the glass of its shelf, the painting's proportions on the 16:9 face. */
export function vitrinaBox(slug: RoomObjectSlug): FaceRect {
  const place = VITRINA_PLACES.find((candidate) => candidate.slug === slug);
  if (!place) throw new Error(`the vitrina has no place for ${slug}`);
  const shelf = VITRINA_SHELVES[place.shelf];
  const door = VITRINA_DOORS[place.door];
  const h = shelf.h * place.fill;
  const w = (h * ROOM_OBJECTS[slug].aspect) / FACE_ASPECT;
  return { x: door.x + door.w / 2 - w / 2, y: shelf.y + shelf.h - h, w, h };
}

export type VitrinaTrophy = { readonly slug: RoomObjectSlug; readonly project: ProjectObject };

/** The objects shown: a mapped object whose project is in Strapi, in the vitrina's order. A project without an object is not here (it lives on the home and /proyectos). */
export function vitrinaTrophies(projects: readonly Project[]): VitrinaTrophy[] {
  const objects = projectObjects(projects);
  return VITRINA_ORDER.flatMap((slug) => {
    const project = objects.find((candidate) => candidate.slug === slug);
    return project ? [{ slug, project }] : [];
  });
}

/** The `<picture>` of an object: AVIF and WebP srcsets of its sizes, the smallest WebP as the `<img>`. */
export function trophyPicture(slug: RoomObjectSlug): { avifSrcSet: string; webpSrcSet: string; src: string; width: number; height: number } {
  const variants = ROOM_OBJECTS[slug].variants;
  const setOf = (format: 'avif' | 'webp'): string => variants.map((variant) => `${ROOM_BASE_PATH}${variant[format]} ${variant.width}w`).join(', ');
  const [smallest] = variants;
  return { avifSrcSet: setOf('avif'), webpSrcSet: setOf('webp'), src: `${ROOM_BASE_PATH}${smallest.webp}`, width: smallest.width, height: smallest.height };
}
