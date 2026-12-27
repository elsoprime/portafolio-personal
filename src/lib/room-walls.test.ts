import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import {
  ROOM_BASE_PATH,
  ROOM_CEILING,
  ROOM_FACES,
  ROOM_FLOOR,
  ROOM_OBJECTS,
  ROOM_WINDOW,
  ROOM_ZONES,
  type RoomRect,
  type RoomVariant,
} from '@/lib/room-walls';

const PUBLIC_DIR = path.join(process.cwd(), 'public', ROOM_BASE_PATH);
const FACE_NAMES = ['frente', 'izquierda', 'derecha', 'salida'] as const;
const WIDTHS = [960, 1600, 2560, 3840];
const MASTER = { width: 5376, height: 3024 };
/** D-d: the four published projects (live Strapi slugs on 2026-12-27; «ERP Solutions» is `project`). */
const SLUGS = ['este-portafolio', 'project', 'prototipo-saas-multi-tenant', 'selgesur-sitio-web-empresarial'];

type Files = { readonly avif: string; readonly webp: string };
const fileOf = (name: string): string => path.join(PUBLIC_DIR, name);
const namesOf = (variant: Files): string[] => [variant.avif, variant.webp];
const inside = (r: RoomRect): boolean => r.x >= 0 && r.y >= 0 && r.w > 0 && r.h > 0 && r.x + r.w <= 100 && r.y + r.h <= 100;
const zones = [ROOM_ZONES.screen, ROOM_ZONES.photo, ROOM_ZONES.shelf, ...ROOM_ZONES.window.panes];

/** Pixels that read as the magenta key (criterion 2) in the decoded file flattened over `background`, inside `box` (pixels of that file). */
async function magentaIn(file: string, background: string, box: readonly [number, number, number, number]): Promise<number> {
  const { data, info } = await sharp(fileOf(file)).flatten({ background }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const [x0, y0, x1, y1] = box;
  let count = 0;
  for (let y = Math.max(0, y0); y < Math.min(info.height, y1); y++) {
    for (let x = Math.max(0, x0); x < Math.min(info.width, x1); x++) {
      const i = (y * info.width + x) * 3;
      if ((data[i] ?? 0) > 180 && (data[i + 2] ?? 0) > 180 && (data[i + 1] ?? 255) < 90) count++;
    }
  }
  return count;
}

describe('room walls manifest (habitación T1a)', () => {
  it('lists the four faces at the four widths, 16:9, with a blur placeholder', () => {
    expect(Object.keys(ROOM_FACES).sort()).toEqual([...FACE_NAMES].sort());
    for (const name of FACE_NAMES) {
      const face = ROOM_FACES[name];
      expect(face.variants.map((v) => v.width)).toEqual(WIDTHS);
      for (const v of face.variants) expect(v.height).toBe(Math.round((v.width * 9) / 16));
      expect(face.blur).toMatch(/^data:image\/webp;base64,/);
      expect(face.blur.length).toBeLessThan(900);
    }
  });

  it('every published file exists in public/ and its name carries the first 8 hex of its SHA-256', () => {
    const variants: Files[] = [
      ...FACE_NAMES.flatMap((name): readonly Files[] => ROOM_FACES[name].variants),
      ...ROOM_WINDOW.day,
      ...ROOM_WINDOW.night,
      ...ROOM_CEILING.variants,
      ...ROOM_FLOOR.variants,
      ...Object.values(ROOM_OBJECTS).flatMap((o): readonly Files[] => o.variants),
    ];
    const names = variants.flatMap(namesOf);
    expect(names.length).toBe(70);
    for (const name of names) {
      const file = fileOf(name);
      expect(existsSync(file), name).toBe(true);
      const hash = createHash('sha256').update(readFileSync(file)).digest('hex').slice(0, 8);
      expect(name, name).toMatch(new RegExp(`\\.${hash}\\.(avif|webp)$`));
    }
  });

  it('measures the keyed zones inside their faces: four window panes and the screen on the front, the photo on the left, the shelf on the right', () => {
    expect(ROOM_ZONES.window.face).toBe('frente');
    expect(ROOM_ZONES.window.panes).toHaveLength(4);
    expect(ROOM_ZONES.screen.face).toBe('frente');
    expect(ROOM_ZONES.photo.face).toBe('izquierda');
    expect(ROOM_ZONES.shelf.face).toBe('derecha');
    expect(inside(ROOM_ZONES.window.rect)).toBe(true);
    for (const zone of zones) {
      expect(inside(zone.rect)).toBe(true);
      const [x0 = -1, y0 = -1, x1 = -1, y1 = -1] = zone.source;
      expect(x0 >= 0 && y0 >= 0 && x1 > x0 && y1 > y0 && x1 <= MASTER.width && y1 <= MASTER.height, JSON.stringify(zone.source)).toBe(true);
      expect(zone.quad).toHaveLength(4);
      for (const p of zone.quad) {
        expect(p.x).toBeGreaterThanOrEqual(zone.rect.x - 0.01);
        expect(p.x).toBeLessThanOrEqual(zone.rect.x + zone.rect.w + 0.01);
      }
    }
    // The panes are inside the window rect (3-decimal % rounding), and the screen is below it.
    const w = ROOM_ZONES.window.rect;
    for (const pane of ROOM_ZONES.window.panes) {
      expect(pane.rect.x).toBeGreaterThanOrEqual(w.x - 0.01);
      expect(pane.rect.x + pane.rect.w).toBeLessThanOrEqual(w.x + w.w + 0.01);
      expect(pane.rect.y + pane.rect.h).toBeLessThanOrEqual(w.y + w.h + 0.01);
    }
    expect(ROOM_ZONES.screen.rect.y).toBeGreaterThan(w.y + w.h);
  });

  it('the day and night views cover the window rect at each face width', async () => {
    expect(inside(ROOM_WINDOW.rect)).toBe(true);
    const w = ROOM_ZONES.window.rect;
    expect(ROOM_WINDOW.rect.x).toBeLessThanOrEqual(w.x);
    expect(ROOM_WINDOW.rect.y).toBeLessThanOrEqual(w.y);
    expect(ROOM_WINDOW.rect.x + ROOM_WINDOW.rect.w).toBeGreaterThanOrEqual(w.x + w.w);
    expect(ROOM_WINDOW.rect.y + ROOM_WINDOW.rect.h).toBeGreaterThanOrEqual(w.y + w.h);
    for (const views of [ROOM_WINDOW.day, ROOM_WINDOW.night]) {
      expect(views.map((v) => v.faceWidth)).toEqual(WIDTHS);
      for (const v of views) {
        const faceHeight = (v.faceWidth * 9) / 16;
        expect(Math.abs(v.width - (ROOM_WINDOW.rect.w / 100) * v.faceWidth)).toBeLessThan(1);
        expect(Math.abs(v.height - (ROOM_WINDOW.rect.h / 100) * faceHeight)).toBeLessThan(1);
        const meta = await sharp(fileOf(v.webp)).metadata();
        expect([meta.width, meta.height]).toEqual([v.width, v.height]);
      }
    }
  });

  it('has ceiling and floor tiles', () => {
    for (const tile of [ROOM_CEILING, ROOM_FLOOR]) {
      expect(tile.variants.length).toBeGreaterThan(0);
      for (const v of tile.variants) expect(v.width).toBeGreaterThan(v.height);
    }
  });

  it('has one trimmed cut-out object per project slug, ascending widths, transparent corners', async () => {
    expect(Object.keys(ROOM_OBJECTS).sort()).toEqual(SLUGS);
    for (const object of Object.values(ROOM_OBJECTS)) {
      const variants: readonly RoomVariant[] = object.variants;
      const widths = variants.map((v) => v.width);
      expect(widths).toEqual([...widths].sort((a, b) => a - b));
      expect(Math.max(...widths)).toBeLessThanOrEqual(640);
      for (const v of variants) {
        expect(Math.abs(v.width / v.height - object.aspect) / object.aspect).toBeLessThan(0.01);
        for (const name of namesOf(v)) {
          const meta = await sharp(fileOf(name)).metadata();
          expect([meta.width, meta.height], name).toEqual([v.width, v.height]);
          expect(meta.hasAlpha, name).toBe(true);
        }
      }
    }
  });

  it('no magenta survives around the keyed zones or the objects, at the smallest and largest sizes, over green and black (criterion 2)', async () => {
    const byFace = { frente: [ROOM_ZONES.window, ROOM_ZONES.screen], izquierda: [ROOM_ZONES.photo], derecha: [ROOM_ZONES.shelf] };
    for (const [face, faceZones] of Object.entries(byFace) as [keyof typeof byFace, (typeof byFace)[keyof typeof byFace]][]) {
      for (const v of ROOM_FACES[face].variants.filter((variant) => variant.width === 960 || variant.width === 3840)) {
        const scale = v.width / MASTER.width;
        for (const zone of faceZones) {
          const [x0 = 0, y0 = 0, x1 = 0, y1 = 0] = zone.source;
          const margin = Math.ceil(12 * scale) + 2;
          const box = [Math.floor(x0 * scale) - margin, Math.floor(y0 * scale) - margin, Math.ceil(x1 * scale) + margin, Math.ceil(y1 * scale) + margin] as const;
          for (const name of namesOf(v)) for (const background of ['#00ff00', '#000000']) expect(await magentaIn(name, background, box), `${name} over ${background}`).toBe(0);
        }
      }
    }
    for (const object of Object.values(ROOM_OBJECTS)) {
      for (const v of object.variants) for (const name of namesOf(v)) for (const background of ['#00ff00', '#000000']) expect(await magentaIn(name, background, [0, 0, v.width, v.height]), `${name} over ${background}`).toBe(0);
    }
  }, 120_000);
});
