/**
 * What the box of a first-person room (the kitchen, the yellow room) needs from its generated manifest: the `<picture>` sources of each
 * wall, the view of the window (one, or a day and a night view stacked), and the tiles of the ceiling and the floor. Pure, so the paths are
 * unit-tested; `KitchenBox` only renders them. Each room passes its own manifest (`kitchen-walls.ts`, `room-walls.ts`).
 */

export type PictureFormat = 'avif' | 'webp';
export type FaceName = 'frente' | 'izquierda' | 'derecha' | 'salida';
export type FaceRect = { readonly x: number; readonly y: number; readonly w: number; readonly h: number };
type Variant = { readonly width: number; readonly height: number; readonly avif: string; readonly webp: string };
type WindowVariant = Variant & { readonly faceWidth: number };

/** The view behind the window: the day one always; a room may add its night one (opacity by the hour of Ancud). */
export type WindowView = 'day' | 'night';

export type WallsManifest = {
  readonly basePath: string;
  readonly faces: Readonly<Record<FaceName, { readonly variants: readonly Variant[]; readonly blur: string }>>;
  readonly window: { readonly rect: FaceRect; readonly day: readonly WindowVariant[]; readonly night?: readonly WindowVariant[] };
  readonly ceiling: { readonly nativeWidth: number; readonly variants: readonly Variant[] };
  /** `tileWidth`: CSS width (room units) of one repeat of the floor tile. */
  readonly floor: { readonly tileWidth: number; readonly variants: readonly Variant[] };
};

export type TileFill = { avif: string; webp: string; /** CSS width (room units) of one repeat of the tile. */ tileWidth: number };

/**
 * The width a wall takes on the screen, for the browser to pick a file. The room's focal length is the larger of width / 1.5626 and
 * height / 1.08 (`focalLength`), and a wall at the distance of half its width fills 2 × the focal length: 1.28 × the viewport width
 * in a wide room, 1.85 × its height in a tall one (a phone shows a quarter of the wall at a time). A bit above the viewport, as the
 * perspective magnifies the edges. The same for every room: the box and the camera are the same.
 */
export const WALL_SIZES = 'max(128vw, 185vh)';

export type WallPictures = ReturnType<typeof wallPictures>;

/** The picture helpers of one room's manifest. */
export function wallPictures(manifest: WallsManifest) {
  const urlOf = (file: string): string => `${manifest.basePath}${file}`;
  const setOf = (variants: readonly Variant[], format: PictureFormat): string => variants.map((variant) => `${urlOf(variant[format])} ${variant.width}w`).join(', ');
  const viewOf = (view: WindowView): readonly WindowVariant[] => {
    const variants = view === 'night' ? manifest.window.night : manifest.window.day;
    if (!variants) throw new Error(`the manifest has no ${view} view`);
    return variants;
  };
  return {
    windowRect: manifest.window.rect,
    hasNightView: manifest.window.night !== undefined,
    faceSrcSet: (name: FaceName, format: PictureFormat): string => setOf(manifest.faces[name].variants, format),
    /** The `<img>` of a wall: the 1600 px WebP (browsers without `<picture>` support still get a wall), its intrinsic size and the blur painted until it decodes. */
    faceFallback(name: FaceName): { src: string; width: number; height: number; blur: string } {
      const face = manifest.faces[name];
      const variant = face.variants.find((candidate) => candidate.width === 1600) ?? face.variants[0];
      if (!variant) throw new Error(`the manifest has no picture of the ${name} wall`);
      return { src: urlOf(variant.webp), width: variant.width, height: variant.height, blur: face.blur };
    },
    windowSrcSet: (format: PictureFormat, view: WindowView = 'day'): string => setOf(viewOf(view), format),
    /** The window view takes its share of the front wall. */
    windowSizes: (): string => `calc(${Number((manifest.window.rect.w / 100).toFixed(3))} * ${WALL_SIZES})`,
    windowFallback(view: WindowView = 'day'): { src: string; width: number; height: number } {
      const variants = viewOf(view);
      const variant = variants.find((candidate) => candidate.faceWidth === 1600) ?? variants[0];
      if (!variant) throw new Error('the manifest has no window view');
      return { src: urlOf(variant.webp), width: variant.width, height: variant.height };
    },
    /** The ceiling: the mirrored plank tile at its native width. */
    ceilingFill(): TileFill {
      const variant = manifest.ceiling.variants[0];
      if (!variant) throw new Error('the manifest has no ceiling tile');
      return { avif: urlOf(variant.avif), webp: urlOf(variant.webp), tileWidth: manifest.ceiling.nativeWidth };
    },
    floorFill(): TileFill {
      const variant = manifest.floor.variants[0];
      if (!variant) throw new Error('the manifest has no floor tile');
      return { avif: urlOf(variant.avif), webp: urlOf(variant.webp), tileWidth: manifest.floor.tileWidth };
    },
  };
}
