import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import {
  KITCHEN_BASE_PATH,
  KITCHEN_CALEUCHE,
  KITCHEN_CEILING,
  KITCHEN_DOOR,
  KITCHEN_FACES,
  KITCHEN_FLOOR,
  KITCHEN_FRAME_PHOTOS,
  KITCHEN_FRAMES,
  KITCHEN_SHELF_BASE,
  KITCHEN_SHELVES,
  KITCHEN_WINDOW,
  type KitchenRect,
} from '@/lib/kitchen-walls';

const PUBLIC_DIR = path.join(process.cwd(), 'public', KITCHEN_BASE_PATH);
const FACE_NAMES = ['frente', 'izquierda', 'derecha', 'salida'] as const;
const WIDTHS = [960, 1600, 2560, 3840];

type Files = { readonly avif: string; readonly webp: string };
const fileOf = (name: string): string => path.join(PUBLIC_DIR, name);
/** Every file name a variant lists (avif and webp). */
const namesOf = (variant: Files): string[] => [variant.avif, variant.webp];
const inside = (r: KitchenRect): boolean => r.x >= 0 && r.y >= 0 && r.w > 0 && r.h > 0 && r.x + r.w <= 100 && r.y + r.h <= 100;

describe('kitchen walls manifest (T1)', () => {
  it('lists the four faces at the four widths, 16:9, with a blur placeholder', () => {
    expect(Object.keys(KITCHEN_FACES).sort()).toEqual([...FACE_NAMES].sort());
    for (const name of FACE_NAMES) {
      const face = KITCHEN_FACES[name];
      expect(face.variants.map((v) => v.width)).toEqual(WIDTHS);
      for (const v of face.variants) expect(v.height).toBe(Math.round((v.width * 9) / 16));
      expect(face.blur).toMatch(/^data:image\/webp;base64,/);
      expect(face.blur.length).toBeLessThan(900);
    }
  });

  it('every published file exists in public/ and its name carries the first 8 hex of its SHA-256', () => {
    const variants: Files[] = [
      ...FACE_NAMES.flatMap((name): readonly Files[] => KITCHEN_FACES[name].variants),
      ...KITCHEN_WINDOW.variants,
      ...KITCHEN_CEILING.variants,
      ...KITCHEN_FLOOR.variants,
      ...Object.values(KITCHEN_FRAME_PHOTOS),
      ...KITCHEN_CALEUCHE.variants,
    ];
    const names = variants.flatMap(namesOf);
    expect(names.length).toBeGreaterThan(40);
    for (const name of names) {
      const file = fileOf(name);
      expect(existsSync(file), name).toBe(true);
      const hash = createHash('sha256').update(readFileSync(file)).digest('hex').slice(0, 8);
      expect(name, name).toMatch(new RegExp(`\\.${hash}\\.(avif|webp)$`));
    }
  });

  it('the window layer sits inside the front face and matches the front widths', () => {
    expect(inside(KITCHEN_WINDOW.rect)).toBe(true);
    expect(KITCHEN_WINDOW.variants.map((v) => v.faceWidth)).toEqual(WIDTHS);
    for (const v of KITCHEN_WINDOW.variants) {
      // The layer is the window rect scaled like its face: same aspect as the rect on a 16:9 face, within a pixel of rounding.
      const faceHeight = (v.faceWidth * 9) / 16;
      expect(Math.abs(v.width - (KITCHEN_WINDOW.rect.w / 100) * v.faceWidth)).toBeLessThan(1);
      expect(Math.abs(v.height - (KITCHEN_WINDOW.rect.h / 100) * faceHeight)).toBeLessThan(1);
    }
  });

  it('has ceiling and floor tiles', () => {
    for (const tile of [KITCHEN_CEILING, KITCHEN_FLOOR]) {
      expect(tile.variants.length).toBeGreaterThan(0);
      for (const v of tile.variants) expect(v.width).toBeGreaterThan(v.height);
    }
  });

  it('measures the seven frames of the left wall: three tall myth prints and four D5 photos', () => {
    expect(KITCHEN_FRAMES).toHaveLength(7);
    expect(new Set(KITCHEN_FRAMES.map((f) => f.id)).size).toBe(7);
    for (const frame of KITCHEN_FRAMES) expect(inside(frame.rect), frame.id).toBe(true);
    const myths = KITCHEN_FRAMES.filter((f) => f.content.kind === 'myth');
    expect(myths.map((f) => f.content.id).sort()).toEqual(['brujo', 'invunche', 'voladora']);
    for (const f of myths) expect(f.orientation).toBe('vertical');
    const photos = KITCHEN_FRAMES.filter((f) => f.content.kind === 'photo');
    expect(photos.map((f) => f.content.id).sort()).toEqual(['achao', 'corcovado', 'dalcahue', 'pudeto']);
    expect(photos.filter((f) => f.orientation === 'horizontal').map((f) => f.content.id).sort()).toEqual(['corcovado', 'pudeto']);
    for (const f of photos) {
      const photo = KITCHEN_FRAME_PHOTOS[f.content.id as keyof typeof KITCHEN_FRAME_PHOTOS];
      expect(photo.frame).toBe(f.id);
      // The crop has the aspect of its frame (rects are % of a 16:9 face, so the pixel aspect is rect.w * 16 / (rect.h * 9)).
      const frameAspect = (f.rect.w * 16) / (f.rect.h * 9);
      expect(Math.abs(photo.width / photo.height - frameAspect) / frameAspect).toBeLessThan(0.01);
    }
  });

  it('measures four shelves, top first, with the Caleuche on the top one', () => {
    expect(KITCHEN_SHELVES).toHaveLength(4);
    expect(KITCHEN_SHELVES[0]?.purpose).toBe('caleuche');
    let previousBottom = 0;
    for (const shelf of KITCHEN_SHELVES) {
      expect(inside(shelf.rect), shelf.id).toBe(true);
      expect(shelf.rect.y).toBeGreaterThanOrEqual(previousBottom);
      previousBottom = shelf.rect.y + shelf.rect.h;
      for (const o of shelf.obstacles) expect(inside(o), `${shelf.id} obstacle`).toBe(true);
    }
    expect(inside(KITCHEN_SHELF_BASE)).toBe(true);
    expect(KITCHEN_SHELF_BASE.y).toBeGreaterThanOrEqual(previousBottom);
  });

  it('measures the door of the exit wall, its leaf inside it', () => {
    expect(inside(KITCHEN_DOOR.rect)).toBe(true);
    expect(inside(KITCHEN_DOOR.leaf)).toBe(true);
    const { rect, leaf } = KITCHEN_DOOR;
    expect(leaf.x).toBeGreaterThanOrEqual(rect.x);
    expect(leaf.y).toBeGreaterThanOrEqual(rect.y);
    expect(leaf.x + leaf.w).toBeLessThanOrEqual(rect.x + rect.w);
    expect(leaf.y + leaf.h).toBeLessThanOrEqual(rect.y + rect.h);
  });

  it('the Caleuche (T3): a glass bottle with alpha, trimmed to its box, in ascending widths capped at the 1344 px source, for the top shelf', async () => {
    expect(KITCHEN_CALEUCHE.shelf).toBe('estante-1');
    expect(KITCHEN_SHELVES.find((shelf) => shelf.id === KITCHEN_CALEUCHE.shelf)?.purpose).toBe('caleuche');
    const widths = KITCHEN_CALEUCHE.variants.map((v) => v.width);
    expect(widths).toEqual([...widths].sort((a, b) => a - b));
    expect(Math.max(...widths)).toBeLessThanOrEqual(1344);
    expect(widths.length).toBeGreaterThanOrEqual(2);
    for (const v of KITCHEN_CALEUCHE.variants) {
      // Every size has the aspect of the trimmed bottle.
      expect(Math.abs(v.width / v.height - KITCHEN_CALEUCHE.aspect) / KITCHEN_CALEUCHE.aspect).toBeLessThan(0.01);
      for (const name of namesOf(v)) {
        const meta = await sharp(fileOf(name)).metadata();
        expect([meta.width, meta.height], name).toEqual([v.width, v.height]);
        // The glass is semi-transparent alpha, kept; the corners of the trimmed box are empty.
        expect(meta.hasAlpha, name).toBe(true);
        const { data } = await sharp(fileOf(name)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
        expect(data[3], `${name} top-left corner`).toBeLessThan(40);
      }
    }
  });
});
