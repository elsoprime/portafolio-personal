import { existsSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { HERO_V2_ASSETS, HERO_V2_DOORS, HERO_V2_SCENES } from './hero-v2-assets';
import { heroV2DoorSet, heroV2Doors, heroV2DoorShare } from './hero-v2-doors';
import { heroV2Layout } from './hero-v2-layout';

const SIZES = [[1920, 950], [1440, 900], [2560, 1080], [3440, 1440], [1024, 768], [1280, 1024]] as const;
const NAMES = ['Mitos de Chiloé', 'Sobre mí', 'Galería', 'Contacto'];
/** The lab's rails (3840 x 2347 canvas) plus the single (435, 130) that takes them to the master's system, as measured in PR 03 (C2). */
const RAILS = [
  { x: 1707, width: 264 },
  { x: 2456, width: 193 },
  { x: 3087, width: 173 },
  { x: 3646, width: 182 },
];
const inside = (inner: { x: number; y: number; width: number; height: number }, outer: { x: number; y: number; width: number; height: number }): boolean =>
  inner.x >= outer.x && inner.y >= outer.y && inner.x + inner.width <= outer.x + outer.width && inner.y + inner.height <= outer.y + outer.height;

describe('heroV2DoorSet: which railings a scene wears (S3)', () => {
  it('uses the day set for día and atardecer, the night set for noche, whatever the coverage', () => {
    const sets = Object.fromEntries(HERO_V2_SCENES.map((scene) => [scene, heroV2DoorSet(scene)]));
    expect(sets).toEqual({
      'dia-parcial': 'dia',
      'dia-cubierto': 'dia',
      'atardecer-parcial': 'dia',
      'atardecer-cubierto': 'dia',
      'noche-parcial': 'noche',
      'noche-cubierto': 'noche',
    });
  });
});

describe('the railings of the manifest', () => {
  it('add (435, 130) once to the lab system: the measured rails land on their master pixels (C2)', () => {
    expect(HERO_V2_DOORS.offset).toEqual({ x: 435, y: 130 });
    HERO_V2_DOORS.wood.forEach((piece, i) => {
      expect(piece.rail.x).toBe(RAILS[i]?.x);
      expect(piece.rail.width).toBe(RAILS[i]?.width);
      expect(piece.rail.y).toBe(1593);
    });
  });

  it('has four houses in order with their exact names, the same wood by day and night, and only files that exist', () => {
    for (const set of ['dia', 'noche'] as const) {
      const doors = heroV2Doors(set);
      expect(doors.map((door) => door.name)).toEqual(NAMES);
      expect(doors.map((door) => door.index)).toEqual([0, 1, 2, 3]);
      for (const door of doors) for (const piece of [door.wood, door.lamp, door.letters]) expect(existsSync(path.join(process.cwd(), 'public', 'hero', 'v2', 'barandas', piece.file)), piece.file).toBe(true);
    }
    expect(heroV2Doors('dia').map((door) => door.wood.file)).toEqual(heroV2Doors('noche').map((door) => door.wood.file));
    expect(new Set([...heroV2Doors('dia'), ...heroV2Doors('noche')].flatMap((door) => [door.wood.file, door.lamp.file, door.letters.file])).size).toBe(20);
  });

  it('crops every piece to its own bounds: none is a full-screen layer', () => {
    for (const door of [...heroV2Doors('dia'), ...heroV2Doors('noche')]) for (const piece of [door.wood, door.lamp, door.letters]) expect(piece.width * piece.height).toBeLessThan(HERO_V2_ASSETS.width * HERO_V2_ASSETS.height * 0.02);
  });

  it('keeps each railing and its letters (the lamp glow may spill) inside its house box, and the boxes apart (C6)', () => {
    const doors = heroV2Doors('noche');
    for (const door of doors) {
      expect(inside(door.wood, door.box), `wood ${door.index}`).toBe(true);
      expect(inside(door.letters, door.box), `letters ${door.index}`).toBe(true);
    }
    doors.forEach((a, i) => {
      for (const b of doors.slice(i + 1)) expect(a.box.x + a.box.width <= b.box.x || b.box.x + b.box.width <= a.box.x, `${a.index}/${b.index}`).toBe(true);
    });
  });

  it('gives every box at least 44 x 44 CSS px at the six sizes (C6)', () => {
    for (const [w, h] of SIZES) {
      const layout = heroV2Layout(w, h);
      for (const door of heroV2Doors('dia')) {
        expect(door.box.width * layout.scale, `${w}x${h} width ${door.index}`).toBeGreaterThanOrEqual(44);
        expect(door.box.height * layout.scale, `${w}x${h} height ${door.index}`).toBeGreaterThanOrEqual(44);
      }
    }
  });
});

describe('heroV2DoorShare: a piece as shares of its house box', () => {
  it('maps the box to 0..100 % and a piece to its offset inside it', () => {
    const box = { x: 100, y: 200, width: 400, height: 100 };
    expect(heroV2DoorShare(box, box)).toEqual({ left: 0, top: 0, width: 100, height: 100 });
    expect(heroV2DoorShare({ x: 200, y: 250, width: 100, height: 25 }, box)).toEqual({ left: 25, top: 50, width: 25, height: 25 });
  });
});
