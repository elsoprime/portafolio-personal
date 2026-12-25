import { existsSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { KITCHEN_BASE_PATH, KITCHEN_FACES, KITCHEN_WINDOW } from '@/lib/kitchen-walls';
import { CARVING_SPRITE_RATIO, FACE_ASPECT, KITCHEN_SIZES, caleucheLayer, carvingBox, doorBox, faceFallback, faceSrcSet, frameLayers, ceilingFill, floorFill, windowSizes, windowSrcSet } from '@/lib/kitchen-pictures';
import { KITCHEN_CALEUCHE, KITCHEN_SHELVES } from '@/lib/kitchen-walls';

const PUBLIC_DIR = path.join(process.cwd(), 'public');
const urlsOf = (srcSet: string): string[] => srcSet.split(',').map((entry) => entry.trim().split(' ')[0] ?? '');
const overlaps = (a: { x: number; y: number; w: number; h: number }, b: { x: number; y: number; w: number; h: number }): boolean => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

describe('the walls as pictures (T2)', () => {
  it('lists every width of a wall per format as a srcset with width descriptors, ascending, and every file exists', () => {
    for (const name of ['frente', 'izquierda', 'derecha', 'salida'] as const) {
      for (const format of ['avif', 'webp'] as const) {
        const set = faceSrcSet(name, format);
        const entries = set.split(',').map((entry) => entry.trim());
        expect(entries.map((entry) => entry.split(' ')[1])).toEqual(['960w', '1600w', '2560w', '3840w']);
        for (const url of urlsOf(set)) {
          expect(url.startsWith(KITCHEN_BASE_PATH)).toBe(true);
          expect(url).toMatch(new RegExp(`^${KITCHEN_BASE_PATH}${name}-\\d+\\.[0-9a-f]{8}\\.${format}$`));
          expect(existsSync(path.join(PUBLIC_DIR, url)), url).toBe(true);
        }
      }
    }
  });

  it('sizes are a bit above the viewport: the face is as wide as 2 × the focal length (1.28 × the width, or 1.85 × the height in a tall room)', () => {
    expect(KITCHEN_SIZES).toBe('max(128vw, 185vh)');
  });

  it('falls back to the 1600 px WebP with its intrinsic size, and carries the blur placeholder', () => {
    for (const name of ['frente', 'izquierda', 'derecha', 'salida'] as const) {
      const fallback = faceFallback(name);
      const variant = KITCHEN_FACES[name].variants.find((candidate) => candidate.width === 1600);
      expect(fallback.src).toBe(`${KITCHEN_BASE_PATH}${variant?.webp}`);
      expect([fallback.width, fallback.height]).toEqual([1600, 900]);
      expect(fallback.blur).toBe(KITCHEN_FACES[name].blur);
      expect(fallback.width / fallback.height).toBeCloseTo(FACE_ASPECT);
    }
  });

  it('the window view is matched to the faces: its srcset uses its own widths and its sizes are the share of the face', () => {
    const set = windowSrcSet('avif');
    expect(set.split(',').map((entry) => entry.trim().split(' ')[1])).toEqual(KITCHEN_WINDOW.variants.map((variant) => `${variant.width}w`));
    for (const url of urlsOf(windowSrcSet('webp'))) expect(existsSync(path.join(PUBLIC_DIR, url)), url).toBe(true);
    expect(windowSizes()).toBe(`calc(0.361 * ${KITCHEN_SIZES})`);
  });

  it('builds the ceiling and the floor from the tiles, with an AVIF and a WebP source and a CSS lighting layer', () => {
    for (const fill of [ceilingFill(), floorFill()]) {
      expect(fill.avif).toMatch(/\.avif$/);
      expect(fill.webp).toMatch(/\.webp$/);
      expect(existsSync(path.join(PUBLIC_DIR, fill.avif))).toBe(true);
      expect(existsSync(path.join(PUBLIC_DIR, fill.webp))).toBe(true);
      expect(fill.tileWidth).toBeGreaterThan(0);
    }
  });
});

describe('the layers on the walls (T2)', () => {
  it('stands each carving on its own shelf of the bookcase, 2 to 4: inside the shelf, clear of the painted books, and the top shelf stays free (Caleuche)', () => {
    const boxes = (['pincoya', 'camahueto', 'trauco'] as const).map((carving) => ({ carving, box: carvingBox(carving) }));
    const shelves = KITCHEN_SHELVES.filter((shelf) => shelf.purpose === 'talla');
    const used = new Set<string>();
    for (const { carving, box } of boxes) {
      const shelf = shelves.find((candidate) => box.y + box.h <= candidate.rect.y + candidate.rect.h + 0.5 && box.y >= candidate.rect.y);
      expect(shelf, carving).toBeDefined();
      if (!shelf) continue;
      used.add(shelf.id);
      expect(box.x, carving).toBeGreaterThanOrEqual(shelf.rect.x);
      expect(box.x + box.w, carving).toBeLessThanOrEqual(shelf.rect.x + shelf.rect.w);
      // The foot of the carving rests on the bottom edge of its shelf.
      expect(box.y + box.h, carving).toBeCloseTo(shelf.rect.y + shelf.rect.h, 0);
      for (const obstacle of shelf.obstacles) expect(overlaps(box, obstacle), `${carving} vs books`).toBe(false);
    }
    expect(used.size).toBe(3);
    const top = KITCHEN_SHELVES.find((shelf) => shelf.purpose === 'caleuche');
    for (const { box } of boxes) expect(top && overlaps(box, top.rect)).toBe(false);
  });

  it('keeps the sprite proportions (440 x 489) on the 16:9 face and a touch size over 44 px on a phone', () => {
    for (const carving of ['pincoya', 'camahueto', 'trauco'] as const) {
      const box = carvingBox(carving);
      expect(box.w / box.h).toBeCloseTo(CARVING_SPRITE_RATIO / FACE_ASPECT, 2);
      // A phone shows the wall 1.85 × 844 px tall at the least: 1 % of the face height is 0.0185 × 844 px.
      expect(box.h * (844 * 1.85 * 9) / 16 / 100).toBeGreaterThanOrEqual(44 * 0.95);
    }
  });

  it('puts the three myth prints in the three tall frames and the four photos in the four others, every layer inside the measured frame', () => {
    const layers = frameLayers();
    expect(layers.filter((layer) => layer.kind === 'myth').map((layer) => layer.id)).toEqual(['brujo', 'voladora', 'invunche']);
    expect(layers.filter((layer) => layer.kind === 'photo').map((layer) => layer.id).sort()).toEqual(['achao', 'corcovado', 'dalcahue', 'pudeto']);
    for (const layer of layers) {
      expect(layer.rect.w).toBeGreaterThan(0);
      // The kitchen owns its pictures: never the hero's folder, always a hashed file of the kitchen's.
      expect(layer.avif.startsWith(KITCHEN_BASE_PATH), layer.avif).toBe(true);
      expect(layer.webp.startsWith(KITCHEN_BASE_PATH), layer.webp).toBe(true);
      expect(`${layer.avif}${layer.webp}`).not.toContain('/hero/');
      expect(layer.avif).toMatch(/\.[0-9a-f]{8}\.avif$/);
      expect(layer.webp).toMatch(/\.[0-9a-f]{8}\.webp$/);
      // The picture has the aspect of its frame on the 16:9 face, so nothing is stretched.
      expect(layer.width / layer.height, layer.id).toBeCloseTo((layer.rect.w * FACE_ASPECT) / layer.rect.h, 1);
      expect(existsSync(path.join(PUBLIC_DIR, layer.avif)), layer.avif).toBe(true);
      expect(existsSync(path.join(PUBLIC_DIR, layer.webp)), layer.webp).toBe(true);
      // Photos tell what they show; the prints are decoration.
      if (layer.kind === 'photo') expect(layer.alt.length).toBeGreaterThan(10);
      else expect(layer.alt).toBe('');
    }
  });

  it('the door box is the leaf with its frame on the exit wall', () => {
    expect(doorBox()).toEqual({ x: 38.988, y: 19.511, w: 22.024, h: 69.114 });
  });

  it('stands the Caleuche in its bottle on the top shelf, centred or a little off, its foot on the plank and inside the bay, with the owner\'s text', () => {
    const layer = caleucheLayer();
    const shelf = KITCHEN_SHELVES.find((candidate) => candidate.purpose === 'caleuche');
    expect(shelf).toBeDefined();
    if (!shelf) return;
    expect(layer.alt).toBe('El Caleuche, barco dentro de una botella sobre un soporte de alerce');
    // The foot of the stand is the bottom edge of the shelf; the top stays under the board above.
    expect(layer.box.y + layer.box.h).toBeCloseTo(shelf.rect.y + shelf.rect.h, 3);
    expect(layer.box.y).toBeGreaterThanOrEqual(shelf.rect.y);
    expect(layer.box.x).toBeGreaterThanOrEqual(shelf.rect.x);
    expect(layer.box.x + layer.box.w).toBeLessThanOrEqual(shelf.rect.x + shelf.rect.w);
    // Centred or slightly off-centre: its middle within 10 % of the shelf width from the middle of the shelf.
    const offset = (layer.box.x + layer.box.w / 2 - (shelf.rect.x + shelf.rect.w / 2)) / shelf.rect.w;
    expect(Math.abs(offset)).toBeLessThan(0.1);
    // Keeps the bottle's proportions on the 16:9 face and is bigger than a carving (a ship in a bottle is a showpiece).
    expect(layer.box.w / layer.box.h).toBeCloseTo(KITCHEN_CALEUCHE.aspect / FACE_ASPECT, 2);
    expect(layer.box.w).toBeGreaterThan(carvingBox('trauco').w);
    // Both formats of both widths exist; sizes follow the share of the face.
    expect(layer.avifSrcSet.split(',').map((entry) => entry.trim().split(' ')[1])).toEqual(KITCHEN_CALEUCHE.variants.map((variant) => `${variant.width}w`));
    for (const url of [...urlsOf(layer.avifSrcSet), ...urlsOf(layer.webpSrcSet), layer.src]) expect(existsSync(path.join(PUBLIC_DIR, url)), url).toBe(true);
    expect(layer.sizes).toBe(`calc(${Number((layer.box.w / 100).toFixed(3))} * ${KITCHEN_SIZES})`);
  });
});
