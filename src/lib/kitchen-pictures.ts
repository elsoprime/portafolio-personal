import type { Carving } from '@/types/content';
import {
  KITCHEN_BASE_PATH,
  KITCHEN_CALEUCHE,
  KITCHEN_CEILING,
  KITCHEN_DOOR,
  KITCHEN_FACES,
  KITCHEN_FLOOR,
  KITCHEN_FRAME_PHOTOS,
  KITCHEN_FRAMES,
  KITCHEN_SHELVES,
  KITCHEN_WINDOW,
  type KitchenFaceName,
  type KitchenRect,
  type KitchenVariant,
} from '@/lib/kitchen-walls';

/**
 * What the box of the kitchen (T2) needs from the generated manifest `kitchen-walls.ts`: the `<picture>` sources of each wall,
 * the window view, the tiles of the ceiling and the floor, and where the layers stand on the walls (carvings, prints and photos,
 * the door), all in % of the face. Pure, so the paths and the placements are unit-tested; the components only render them.
 */

export type PictureFormat = 'avif' | 'webp';

/** Every wall is 16:9 (the masters are 5376 x 3024). */
export const FACE_ASPECT = 16 / 9;

/**
 * The width a wall takes on the screen, for the browser to pick a file. The room's focal length is the larger of width / 1.5626 and
 * height / 1.08 (`focalLength`), and a wall at the distance of half its width fills 2 × the focal length: 1.28 × the viewport width
 * in a wide room, 1.85 × its height in a tall one (a phone shows a quarter of the wall at a time). A bit above the viewport, as the
 * perspective magnifies the edges.
 */
export const KITCHEN_SIZES = 'max(128vw, 185vh)';

const urlOf = (file: string): string => `${KITCHEN_BASE_PATH}${file}`;
const setOf = (variants: readonly KitchenVariant[], format: PictureFormat): string => variants.map((variant) => `${urlOf(variant[format])} ${variant.width}w`).join(', ');

export const faceSrcSet = (name: KitchenFaceName, format: PictureFormat): string => setOf(KITCHEN_FACES[name].variants, format);

/** The `<img>` of a wall: the 1600 px WebP (browsers without `<picture>` support still get a wall), its intrinsic size and the blur painted until it decodes. */
export function faceFallback(name: KitchenFaceName): { src: string; width: number; height: number; blur: string } {
  const face = KITCHEN_FACES[name];
  const variant = face.variants.find((candidate) => candidate.width === 1600) ?? face.variants[0];
  if (!variant) throw new Error(`the manifest has no picture of the ${name} wall`);
  return { src: urlOf(variant.webp), width: variant.width, height: variant.height, blur: face.blur };
}

export const windowSrcSet = (format: PictureFormat): string => setOf(KITCHEN_WINDOW.variants, format);
/** The window view takes its share of the front wall. */
export const windowSizes = (): string => `calc(${Number((KITCHEN_WINDOW.rect.w / 100).toFixed(3))} * ${KITCHEN_SIZES})`;
export function windowFallback(): { src: string; width: number; height: number } {
  const variant = KITCHEN_WINDOW.variants.find((candidate) => candidate.faceWidth === 1600) ?? KITCHEN_WINDOW.variants[0];
  if (!variant) throw new Error('the manifest has no window view');
  return { src: urlOf(variant.webp), width: variant.width, height: variant.height };
}

export type TileFill = { avif: string; webp: string; /** CSS width (room units) of one repeat of the tile. */ tileWidth: number };

/** The ceiling: the 2 x 2 mirrored plank gap, native 800 px wide in a 1600 px picture (sharp on a 2x screen). */
export function ceilingFill(): TileFill {
  const variant = KITCHEN_CEILING.variants[0];
  if (!variant) throw new Error('the manifest has no ceiling tile');
  return { avif: urlOf(variant.avif), webp: urlOf(variant.webp), tileWidth: KITCHEN_CEILING.nativeWidth };
}

/** The floor: the boards of the walls' floor strip, two repeats across the room. */
export function floorFill(): TileFill {
  const variant = KITCHEN_FLOOR.variants[0];
  if (!variant) throw new Error('the manifest has no floor tile');
  return { avif: urlOf(variant.avif), webp: urlOf(variant.webp), tileWidth: 840 };
}

/* ---- Layers on the walls (all in % of the face) ---- */

/** The carving sprites are 440 x 489. */
export const CARVING_SPRITE_RATIO = 440 / 489;

/**
 * Which shelf of the bookcase (2 to 4, top to bottom: the first is the Caleuche's) each carving stands on, and where along it (the
 * centre, in % of the face width). The books the master paints on shelves 2 and 3 are on the right and on the left, so those two
 * carvings stand on the free side; the fourth shelf is empty.
 */
const CARVING_PLACES: Readonly<Record<Carving, { shelf: 'estante-2' | 'estante-3' | 'estante-4'; centre: number }>> = {
  pincoya: { shelf: 'estante-2', centre: 44.3 },
  camahueto: { shelf: 'estante-3', centre: 56.2 },
  trauco: { shelf: 'estante-4', centre: 50 },
};
/** A carving is this share of the height of its shelf (a little headroom under the board above). */
const CARVING_FILL = 0.9;

/** The box of a carving on the left wall: its foot on the bottom edge of the shelf, the sprite's proportions on the 16:9 face. */
export function carvingBox(carving: Carving): KitchenRect {
  const place = CARVING_PLACES[carving];
  const shelf = KITCHEN_SHELVES.find((candidate) => candidate.id === place.shelf);
  if (!shelf) throw new Error(`the manifest has no ${place.shelf}`);
  const h = shelf.rect.h * CARVING_FILL;
  const w = (h * CARVING_SPRITE_RATIO) / FACE_ASPECT;
  return { x: place.centre - w / 2, y: shelf.rect.y + shelf.rect.h - h, w, h };
}

/** Order the carvings are reached by the keyboard: down the bookcase. */
export const CARVING_ORDER: readonly Carving[] = ['pincoya', 'camahueto', 'trauco'];

/** The click target of the door of the exit wall: the leaf with its frame and lintel. */
export const doorBox = (): KitchenRect => ({ ...KITCHEN_DOOR.rect });

const PHOTO_ALTS = {
  corcovado: 'Volcán Corcovado visto desde la isla Cailín, Chiloé',
  pudeto: 'Muelle de Pudeto Alto y la caleta de pescadores, Ancud',
  achao: 'Iglesia de Achao, Chiloé',
  dalcahue: 'Amanecer en el muelle de Dalcahue',
} as const;
const MYTH_PRINT_FILES = { brujo: '/hero/marea/brujo', voladora: '/hero/marea/voladora', invunche: '/hero/marea/invunche' } as const;

export type FrameLayer = { id: string; kind: 'myth' | 'photo'; rect: KitchenRect; avif: string; webp: string; alt: string; width: number; height: number };

/** What hangs in each of the seven frames of the left wall, in the order of the manifest: the three tall ones take the myth prints (decorative), the others the D5 photos. */
export function frameLayers(): FrameLayer[] {
  return KITCHEN_FRAMES.map((frame): FrameLayer => {
    if (frame.content.kind === 'myth') {
      const base = MYTH_PRINT_FILES[frame.content.id];
      // The three prints are 216 x 240 (9:10).
      return { id: frame.content.id, kind: 'myth', rect: frame.rect, avif: `${base}.avif`, webp: `${base}.webp`, alt: '', width: 216, height: 240 };
    }
    const photo = KITCHEN_FRAME_PHOTOS[frame.content.id];
    return { id: frame.content.id, kind: 'photo', rect: frame.rect, avif: urlOf(photo.avif), webp: urlOf(photo.webp), alt: PHOTO_ALTS[frame.content.id], width: photo.width, height: photo.height };
  });
}

/** The bottle is this share of the height of its shelf's bay (the bay is only as tall as the board above leaves it). */
const CALEUCHE_FILL = 0.96;
/** Where its middle is on the shelf, in % of the face width: a little right of the middle of the shelf (the carvings below zigzag around the middle). */
const CALEUCHE_CENTRE = 51.5;

export type CaleucheLayer = { box: KitchenRect; avifSrcSet: string; webpSrcSet: string; sizes: string; src: string; width: number; height: number; alt: string };

/** The Caleuche in its bottle on the top shelf (T3): decoration with a text, not a button. Its foot, the stand, rests on the bottom edge of the shelf. */
export function caleucheLayer(): CaleucheLayer {
  const shelf = KITCHEN_SHELVES.find((candidate) => candidate.id === KITCHEN_CALEUCHE.shelf);
  if (!shelf) throw new Error(`the manifest has no ${KITCHEN_CALEUCHE.shelf}`);
  const h = shelf.rect.h * CALEUCHE_FILL;
  const w = (h * KITCHEN_CALEUCHE.aspect) / FACE_ASPECT;
  const box = { x: CALEUCHE_CENTRE - w / 2, y: shelf.rect.y + shelf.rect.h - h, w, h };
  const largest = KITCHEN_CALEUCHE.variants[KITCHEN_CALEUCHE.variants.length - 1];
  const smallest = KITCHEN_CALEUCHE.variants[0];
  if (!largest || !smallest) throw new Error('the manifest has no Caleuche picture');
  return {
    box,
    avifSrcSet: setOf(KITCHEN_CALEUCHE.variants, 'avif'),
    webpSrcSet: setOf(KITCHEN_CALEUCHE.variants, 'webp'),
    sizes: `calc(${Number((w / 100).toFixed(3))} * ${KITCHEN_SIZES})`,
    src: urlOf(smallest.webp),
    width: largest.width,
    height: largest.height,
    alt: 'El Caleuche, barco dentro de una botella sobre un soporte de alerce',
  };
}
