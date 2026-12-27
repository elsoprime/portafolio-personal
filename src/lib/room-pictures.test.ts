import { existsSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { KITCHEN_PICTURES } from '@/lib/kitchen-pictures';
import { ROOM_DOOR, ROOM_LAMP, ROOM_MUG_STEAM, ROOM_PICTURES } from '@/lib/room-habitacion';
import { WALL_SIZES } from '@/lib/room-pictures';
import { ROOM_BASE_PATH, ROOM_FACES, ROOM_WINDOW, ROOM_ZONES } from '@/lib/room-walls';

const PUBLIC_DIR = path.join(process.cwd(), 'public');
const urlsOf = (srcSet: string): string[] => srcSet.split(',').map((entry) => entry.trim().split(' ')[0] ?? '');
const inside = (r: { x: number; y: number; w: number; h: number }): boolean => r.x >= 0 && r.y >= 0 && r.x + r.w <= 100 && r.y + r.h <= 100;
const overlaps = (a: { x: number; y: number; w: number; h: number }, b: { x: number; y: number; w: number; h: number }): boolean => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

describe('the yellow room as pictures (T1b)', () => {
  it('lists every wall of the room per format from its own folder, and every file exists', () => {
    for (const name of ['frente', 'izquierda', 'derecha', 'salida'] as const) {
      for (const format of ['avif', 'webp'] as const) {
        const set = ROOM_PICTURES.faceSrcSet(name, format);
        expect(set.split(',').map((entry) => entry.trim().split(' ')[1])).toEqual(['960w', '1600w', '2560w', '3840w']);
        for (const url of urlsOf(set)) {
          expect(url).toMatch(new RegExp(`^${ROOM_BASE_PATH}${name}-\\d+\\.[0-9a-f]{8}\\.${format}$`));
          expect(existsSync(path.join(PUBLIC_DIR, url)), url).toBe(true);
        }
      }
      expect(ROOM_PICTURES.faceFallback(name).blur).toBe(ROOM_FACES[name].blur);
    }
  });

  it('has a day and a night view of the window at the same place, each with its own files', () => {
    expect(ROOM_PICTURES.hasNightView).toBe(true);
    expect(KITCHEN_PICTURES.hasNightView).toBe(false);
    expect(ROOM_PICTURES.windowRect).toEqual(ROOM_WINDOW.rect);
    const day = urlsOf(ROOM_PICTURES.windowSrcSet('avif', 'day'));
    const night = urlsOf(ROOM_PICTURES.windowSrcSet('avif', 'night'));
    expect(day).toHaveLength(ROOM_WINDOW.day.length);
    expect(night).toHaveLength(ROOM_WINDOW.night.length);
    for (const url of [...day, ...night]) expect(existsSync(path.join(PUBLIC_DIR, url)), url).toBe(true);
    expect(day.every((url) => url.includes('/ventana-dia-'))).toBe(true);
    expect(night.every((url) => url.includes('/ventana-noche-'))).toBe(true);
    expect(ROOM_PICTURES.windowFallback('night').src).toMatch(/\/ventana-noche-1600\.[0-9a-f]{8}\.webp$/);
    // The default is the day view: the kitchen's single view keeps working as before.
    expect(ROOM_PICTURES.windowSrcSet('webp')).toBe(ROOM_PICTURES.windowSrcSet('webp', 'day'));
    expect(ROOM_PICTURES.windowSizes()).toBe(`calc(${Number((ROOM_WINDOW.rect.w / 100).toFixed(3))} * ${WALL_SIZES})`);
  });

  it('a manifest without a night view says so instead of inventing one', () => {
    expect(() => KITCHEN_PICTURES.windowSrcSet('avif', 'night')).toThrow(/no night view/);
  });

  it('builds the ceiling and the floor from the room tiles', () => {
    for (const fill of [ROOM_PICTURES.ceilingFill(), ROOM_PICTURES.floorFill()]) {
      expect(fill.avif.startsWith(ROOM_BASE_PATH)).toBe(true);
      expect(existsSync(path.join(PUBLIC_DIR, fill.avif))).toBe(true);
      expect(existsSync(path.join(PUBLIC_DIR, fill.webp))).toBe(true);
      expect(fill.tileWidth).toBeGreaterThan(0);
    }
  });

  it('the door, the lamp glow and the steam lie inside their walls, apart from the keyed zones', () => {
    for (const rect of [ROOM_DOOR, ROOM_LAMP, ROOM_MUG_STEAM]) expect(inside(rect)).toBe(true);
    // The steam rises from the desk, not in front of the notebook screen or the window.
    expect(overlaps(ROOM_MUG_STEAM, ROOM_ZONES.screen.rect)).toBe(false);
    expect(overlaps(ROOM_MUG_STEAM, ROOM_WINDOW.rect)).toBe(false);
    // The door is the left half of the exit wall: the showcase (T2) is on the right.
    expect(ROOM_DOOR.x + ROOM_DOOR.w).toBeLessThan(50);
  });
});
