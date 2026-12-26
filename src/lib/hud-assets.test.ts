import { existsSync, statSync } from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { HUD_BUTTONS, HUD_SPRITES, moonSprite, type HudImage } from '@/lib/hud-assets';

const PUBLIC = path.join(process.cwd(), 'public');
const FORMATS = ['avif', 'webp'] as const;
const KB = 1024;

const images: readonly HudImage[] = [
  ...HUD_SPRITES.marco,
  ...HUD_SPRITES.medallon,
  HUD_SPRITES.sol,
  ...HUD_SPRITES.lunas,
  ...Object.values(HUD_BUTTONS),
];

describe('HUD sprites (hud-reloj-arco T1, S2, D-T8)', () => {
  it('lists the owner\'s frame at 1236 and 2472 px (2472 x 946 native), the medallion at 256 and 512, the sun at 192, six moons at 128 and three button plates', () => {
    expect(HUD_SPRITES.marco.map((m) => [m.width, m.height])).toEqual([[1236, 473], [2472, 946]]);
    expect(HUD_SPRITES.medallon.map((m) => [m.width, m.height])).toEqual([[256, 256], [512, 512]]);
    expect([HUD_SPRITES.sol.width, HUD_SPRITES.sol.height]).toEqual([192, 192]);
    expect(HUD_SPRITES.lunas.map((m) => [m.avif, m.width, m.height])).toEqual([1, 2, 3, 4, 5, 6].map((i) => [`/hero/hud/luna-${i}.avif`, 128, 128]));
    expect(Object.fromEntries(Object.entries(HUD_BUTTONS).map(([name, b]) => [name, [b.width, b.height]]))).toEqual({ activo: [430, 162], cristal: [423, 153], chico: [255, 124] });
  });

  for (const image of images) {
    for (const format of FORMATS) {
      const url = image[format];
      it(`publishes ${url} at ${image.width} x ${image.height}, transparent at the corners, under its budget`, async () => {
        expect(url).toMatch(new RegExp(`^/hero/hud/[a-z0-9-]+\\.${format}$`));
        const file = path.join(PUBLIC, url);
        expect(existsSync(file), url).toBe(true);
        const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
        expect([info.width, info.height]).toEqual([image.width, image.height]);
        for (const [x, y] of [[0, 0], [info.width - 1, 0], [0, info.height - 1], [info.width - 1, info.height - 1]] as const) {
          expect(data[(y * info.width + x) * 4 + 3], `alpha at ${x},${y}`).toBe(0);
        }
        // The 1236 px frame is a quarter of the 2472's pixels: ~80-100 KB at the AVIF q80 / WebP q88 floor, so it gets its own budget.
        const budget = url.startsWith('/hero/hud/marco-2472.') ? 350 * KB : url.startsWith('/hero/hud/marco-1236.') ? 120 * KB : 60 * KB;
        expect(statSync(file).size, `${url} bytes`).toBeLessThanOrEqual(budget);
      });
    }
  }

  // Each plate's 9-slice insets (border-image-slice: y x) leave stretchable middles: between the left and right slices the top and bottom of
  // the silhouette are straight (no corner plate or rounded end gets stretched), between the top and bottom slices its sides move ≤ 3 px.
  for (const [name, button] of Object.entries(HUD_BUTTONS)) {
    it(`slices the ${name} plate where its silhouette is straight (y ${button.slice.y}, x ${button.slice.x})`, async () => {
      const { data, info } = await sharp(path.join(PUBLIC, button.webp)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
      const { width, height } = info;
      const alpha = (x: number, y: number): number => data[(y * width + x) * 4 + 3] ?? 0;
      const edge = (length: number, at: (i: number) => number): number => {
        let i = 0;
        while (i < length && at(i) <= 128) i++;
        return i;
      };
      const spread = (values: number[]): number => Math.max(...values) - Math.min(...values);
      const { x: sx, y: sy } = button.slice;
      expect(2 * sx).toBeLessThan(width);
      expect(2 * sy).toBeLessThan(height);
      const columns = Array.from({ length: width - 2 * sx }, (_, i) => sx + i);
      const rows = Array.from({ length: height - 2 * sy }, (_, i) => sy + i);
      expect(spread(columns.map((x) => edge(height, (y) => alpha(x, y)))), 'top edge').toBeLessThanOrEqual(1);
      expect(spread(columns.map((x) => edge(height, (y) => alpha(x, height - 1 - y)))), 'bottom edge').toBeLessThanOrEqual(1);
      expect(spread(rows.map((y) => edge(width, (x) => alpha(x, y)))), 'left edge').toBeLessThanOrEqual(3);
      expect(spread(rows.map((y) => edge(width, (x) => alpha(width - 1 - x, y)))), 'right edge').toBeLessThanOrEqual(3);
    });
  }
});

describe('moonSprite (S5, L10): the owner\'s northern moons, seen from Ancud', () => {
  it.each([
    ['new moon: barely lit, the dim crescent', 0, { index: 1, mirror: true, dim: true }],
    ['new moon at the end of the cycle', 0.99, { index: 1, mirror: true, dim: true }],
    ['waxing crescent', 0.125, { index: 1, mirror: true, dim: false }],
    ['first quarter', 0.25, { index: 2, mirror: true, dim: false }],
    ['waxing gibbous', 0.375, { index: 3, mirror: true, dim: false }],
    ['full moon', 0.5, { index: 4, mirror: true, dim: false }],
    ['waning gibbous', 0.625, { index: 5, mirror: true, dim: false }],
    ['last quarter: the northern first quarter as it is', 0.75, { index: 2, mirror: false, dim: false }],
    ['waning crescent', 0.875, { index: 6, mirror: true, dim: false }],
    ['between waxing crescent and first quarter, the nearest', 0.2, { index: 2, mirror: true, dim: false }],
    ['a phase of 1 is a new moon', 1, { index: 1, mirror: true, dim: true }],
  ] as const)('%s (%s)', (_, phase, expected) => {
    expect(moonSprite(phase)).toEqual(expected);
  });
});
