import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { HERO_ASSETS, HERO_FILES, HERO_PLACEHOLDERS } from '@/lib/hero-assets';
import { HERO_BOATS } from '@/lib/hero-boats';
import { HERO_PHASES } from '@/types/hero';

const PUBLIC_HERO = path.join(process.cwd(), 'public', 'hero', 'marea');
const SOURCE = path.join(process.cwd(), 'scripts', 'marea', 'source');
const FILES: Readonly<Record<string, Readonly<Record<number, string>>>> = HERO_FILES;
/** The published file of a background at a width (its content-hashed name comes from the manifest). */
const background = (phase: string, width: number): string => path.join(PUBLIC_HERO, FILES[phase]?.[width] ?? `${phase}-${width}.missing`);

type Gray = { data: Float64Array; width: number; height: number };

/** Luminance (0..255) of an image, resized to the 1921 px picture space when `width` is given. */
async function gray(file: string, width?: number): Promise<Gray> {
  const image = width ? sharp(file).resize(width) : sharp(file);
  const { data, info } = await image.removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const out = new Float64Array(info.width * info.height);
  for (let i = 0; i < out.length; i++) out[i] = 0.2126 * (data[i * 3] ?? 0) + 0.7152 * (data[i * 3 + 1] ?? 0) + 0.0722 * (data[i * 3 + 2] ?? 0);
  return { data: out, width: info.width, height: info.height };
}

/** Luminance values of the pixels whose centre is inside the rectangle and, if `hole` is given, outside it. */
function pixels(image: Gray, box: { x0: number; y0: number; x1: number; y1: number }, hole?: { x0: number; y0: number; x1: number; y1: number }): number[] {
  const values: number[] = [];
  for (let y = Math.round(box.y0); y <= Math.round(box.y1); y++) {
    for (let x = Math.round(box.x0); x <= Math.round(box.x1); x++) {
      if (hole && x >= hole.x0 && x <= hole.x1 && y >= hole.y0 && y <= hole.y1) continue;
      values.push(image.data[y * image.width + x] ?? 0);
    }
  }
  return values;
}
const mean = (values: number[]): number => values.reduce((sum, v) => sum + v, 0) / values.length;
const percentile = (values: number[], p: number): number => [...values].sort((a, b) => a - b)[Math.floor((values.length - 1) * p)] ?? 0;

/**
 * Lit windows of the v3 night sheet (hero-volcan-noche-1921-v3.webp, measured), in 1921 picture pixels: centre and half size, and the row
 * where the water starts below them. The far village (x 460-680) and the right-hand group (x 1550-1840; the big window is the 2 x 2 pane).
 */
const GROUPS = {
  village: {
    windows: [[468, 526, 1.5, 1.5], [479.5, 526, 1.5, 1.5], [490.5, 526, 1, 1.5], [551, 521, 1.5, 1.5], [560.5, 521, 2, 2], [570.5, 521, 2, 2], [580.5, 521, 2, 2], [624.5, 525, 1, 1.5], [653, 528, 1.5, 1.5]],
    water: 537,
    x: [460, 680],
  },
  right: { windows: [[1561.6, 539.4, 3, 3.5], [1589, 517, 3.5, 4.5], [1606, 517, 3.5, 4.5], [1598.6, 537.6, 5, 4], [1633, 534.5, 4.5, 4], [1827.3, 517.5, 10.5, 16.5]], water: 575, x: [1550, 1840] },
} as const;

type Window = readonly [x: number, y: number, halfWidth: number, halfHeight: number];

/** Per window, the brightest quarter of its pixels (bars and frame left out) over the mean of a 3 px ring just outside it; the mean of all. */
function windowContrast(image: Gray, windows: readonly Window[]): number {
  const ratios = windows.map(([x, y, w, h]) => {
    const inside = { x0: x - w, y0: y - h, x1: x + w, y1: y + h };
    const near = { x0: x - w - 2, y0: y - h - 2, x1: x + w + 2, y1: y + h + 2 };
    const ring = pixels(image, { x0: x - w - 5, y0: y - h - 5, x1: x + w + 5, y1: y + h + 5 }, near);
    return percentile(pixels(image, inside), 0.75) / Math.max(mean(ring), 1);
  });
  return mean(ratios);
}

/** Brightest 2 % of the water under a group over its median: streaks of light make it high, plain dark water keeps it near 1. */
function reflectionContrast(image: Gray, group: (typeof GROUPS)[keyof typeof GROUPS]): number {
  const band = pixels(image, { x0: group.x[0], y0: group.water + 2, x1: group.x[1], y1: group.water + 16 });
  return percentile(band, 0.98) / Math.max(percentile(band, 0.5), 1);
}

describe('hero manifest', () => {
  it('is the 1921 x 819 MAREA background', () => {
    expect(HERO_ASSETS).toMatchObject({ width: 1921, height: 819 });
    expect([...HERO_ASSETS.widths]).toEqual([960, 1921, 2560, 3840]);
  });

  it('lists four houses inside the background, left to right without overlapping', () => {
    const { houses, width, height } = HERO_ASSETS;
    expect(houses).toHaveLength(4);
    let previousEnd = 0;
    for (const house of houses) {
      expect(house.width).toBeGreaterThan(40);
      expect(house.height).toBeGreaterThan(40);
      expect(house.x).toBeGreaterThanOrEqual(previousEnd);
      expect(house.x + house.width).toBeLessThanOrEqual(width);
      expect(house.y).toBeGreaterThanOrEqual(0);
      expect(house.y + house.height).toBeLessThanOrEqual(height);
      previousEnd = house.x + house.width;
    }
  });

  it('measures the horizon (where the sea starts) in the lower half of the background, above the end of the houses', () => {
    const bottom = Math.max(...HERO_ASSETS.houses.map((house) => house.y + house.height));
    expect(HERO_ASSETS.horizon).toBeGreaterThan(HERO_ASSETS.height * 0.55);
    expect(HERO_ASSETS.horizon).toBeLessThan(HERO_ASSETS.height * 0.75);
    expect(HERO_ASSETS.horizon).toBeLessThan(bottom);
  });

  it('keeps each house box on its own house: the cuts sit where the neighbour\'s annex ends (the red shed to x 999, the yellow porch roof to 1179, the green side shed from 1331)', () => {
    const [red, yellow, cyan, green] = HERO_ASSETS.houses;
    expect(red.x + red.width).toBeGreaterThanOrEqual(995);
    expect(yellow.x + yellow.width).toBeGreaterThanOrEqual(1176);
    expect(cyan.x + cyan.width).toBeLessThanOrEqual(green.x);
    expect(green.x).toBeLessThanOrEqual(1331);
  });

  it('publishes the Caleuche for the Explorar hover and only the hero\'s boats (lanchas-realistas: yellow, ANCUD and the sailboat; the green launch left in T5), not the lab\'s lancha-0/1', () => {
    expect(existsSync(path.join(PUBLIC_HERO, 'caleuche.avif'))).toBe(true);
    expect(readdirSync(PUBLIC_HERO).filter((file) => /^(lancha|velero)/.test(file)).sort()).toEqual(['lancha-amarilla.avif', 'lancha-amarilla.webp', 'lancha-ancud.avif', 'lancha-ancud.webp', 'velero.avif', 'velero.webp']);
    expect(existsSync(path.join(SOURCE, 'lancha-verde.png')), 'the green launch\'s source').toBe(false);
    // The lab's sources stay in the source folder, unpublished.
    for (const name of ['lancha-0', 'lancha-1']) expect(existsSync(path.join(SOURCE, `${name}.webp`)), name).toBe(true);
  });

  it('cuts the boats out of the owner\'s art (T0 after L11, T3, T5): the size hero-boats.ts places, transparent around the boat, level at the waterline, a few tens of KB', async () => {
    for (const boat of HERO_BOATS) {
      expect(existsSync(path.join(SOURCE, `${boat.name}.png`)), `${boat.name}.png`).toBe(true);
      for (const format of ['avif', 'webp']) {
        const file = path.join(PUBLIC_HERO, `${boat.name}.${format}`);
        const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
        expect([info.width, info.height], `${boat.name}.${format}`).toEqual([boat.sprite.width, boat.sprite.height]);
        // The corners above the boat are background.
        for (const x of [0, info.width - 1]) expect(data[x * 4 + 3], `${boat.name}.${format} corner ${x}`).toBe(0);
        const alpha = (x: number, y: number): number => data[(y * info.width + x) * 4 + 3] ?? 0;
        const bottomRow = (x: number): number => {
          let y = info.height - 1;
          while (y > 0 && alpha(x, y) <= 128) y--;
          return y;
        };
        // Levelled: across the middle of the hull it is solid just above its waterline row, and it ends on one row under it, the horizontal cut
        // (from 40 %, the sailboat from 45 %: toward the stern the bottom curves up inside the margin kept under the waterline). ANCUD, seen from
        // astern, is symmetric: its hull at the waterline spans 17-83 % of the sprite (the fender and the tyre hang outside it).
        const lowest = new Set<number>();
        const levelFrom = boat.name === 'velero' ? 0.45 : 0.4;
        for (let x = Math.round(info.width * 0.25); x <= info.width * 0.75; x += 10) {
          expect(alpha(x, boat.sprite.waterline - 2), `${boat.name}.${format} solid at x ${x}`).toBeGreaterThan(200);
          if (x >= info.width * levelFrom) lowest.add(bottomRow(x));
        }
        expect(lowest.size, `${boat.name}.${format} lowest rows ${[...lowest].join(',')}`).toBe(1);
        expect([...lowest][0], `${boat.name}.${format}`).toBeGreaterThan(boat.sprite.waterline);
        if (boat.name === 'velero') {
          // The sailboat is levelled and cut like the yellow launch (L49, L51): a band of its red bottom shows just above the waterline from
          // stern to bow (in every column of 25-75 % some red within 10 px above the waterline row). Its hull is centred on C's (x 645-775,
          // centre 710) and inside it: smaller, so that its sails stay under the hero's buttons (hero-boats.ts).
          const red = (x: number, y: number): boolean => {
            const i = (y * info.width + x) * 4;
            const [r, g, b] = [data[i] ?? 0, data[i + 1] ?? 0, data[i + 2] ?? 0];
            return r > g + 40 && r > b + 40;
          };
          for (let x = Math.round(info.width * 0.25); x <= info.width * 0.75; x += 10) {
            const rows = Array.from({ length: 10 }, (_, k) => boat.sprite.waterline - 1 - k);
            expect(rows.some((y) => red(x, y)), `${boat.name}.${format} red band at x ${x}`).toBe(true);
          }
          // The hull: the widest solid run of the rows up to 14 % of the sprite's height above the waterline (the gunwale, under the bowsprit), in picture px.
          let best = { left: 0, right: -1 };
          for (let row = Math.round(boat.sprite.waterline - 0.14 * boat.sprite.height); row < boat.sprite.waterline; row++) {
            let start = -1;
            for (let x = 0; x <= info.width; x++) {
              if (x < info.width && alpha(x, row) > 128) start = start < 0 ? x : start;
              else if (start >= 0) [best, start] = [x - 1 - start > best.right - best.left ? { left: start, right: x - 1 } : best, -1];
            }
          }
          const [at] = boat.placements;
          const scale = at.width / boat.sprite.width;
          const [left, right] = [at.x + best.left * scale, at.x + (best.right + 1) * scale];
          expect(left, `${format} hull left`).toBeGreaterThanOrEqual(645);
          expect(right, `${format} hull right`).toBeLessThanOrEqual(775);
          expect(Math.abs((left + right) / 2 - 710), `${format} hull ${left}-${right}`).toBeLessThanOrEqual(3);
          expect(right - left, `${format} hull length`).toBeGreaterThan(90);
        }
        expect(statSync(file).size, `${boat.name}.${format} bytes`).toBeLessThan(100 * 1024);
      }
    }
  });

  it('has every file it promises: each time of day in each width, named <phase>-<width>.<hash>.webp, at that width and the picture aspect', async () => {
    for (const phase of HERO_PHASES) {
      for (const width of HERO_ASSETS.widths) {
        const name = FILES[phase]?.[width];
        expect(name, `${phase} ${width}`).toMatch(new RegExp(`^${phase}-${width}\\.[0-9a-f]{8}\\.${HERO_ASSETS.formats[0]}$`));
        expect(existsSync(background(phase, width)), name).toBe(true);
        const meta = await sharp(background(phase, width)).metadata();
        expect([meta.width, meta.height], name).toEqual([width, Math.round((width * HERO_ASSETS.height) / HERO_ASSETS.width)]);
      }
    }
  });

  it('names each background by its content (M6.3 T3): the hash is the first 8 hex of the SHA-256 of the file, so a new picture is a new name and the files can be cached immutable', () => {
    for (const phase of HERO_PHASES) {
      for (const width of HERO_ASSETS.widths) {
        const hash = createHash('sha256').update(readFileSync(background(phase, width))).digest('hex').slice(0, 8);
        expect(FILES[phase]?.[width], `${phase} ${width}`).toBe(`${phase}-${width}.${hash}.webp`);
      }
    }
  });

  it('publishes no background the manifest does not list (no unhashed or stale names left)', () => {
    const listed = HERO_PHASES.flatMap((phase) => HERO_ASSETS.widths.map((width) => FILES[phase]?.[width]));
    expect(readdirSync(PUBLIC_HERO).filter((file) => /^(day|tarde|night)-/.test(file)).sort()).toEqual([...listed].sort());
  });

  it('keeps the five figures only as the kitchen prints (lanchas-realistas T2): their lab WebP stays, the hero\'s AVIF and the islets are gone', () => {
    for (const name of ['brujo', 'voladora', 'pincoya', 'trauco', 'invunche']) {
      expect(existsSync(path.join(PUBLIC_HERO, `${name}.webp`)), `${name}.webp`).toBe(true);
      expect(existsSync(path.join(PUBLIC_HERO, `${name}.avif`)), `${name}.avif`).toBe(false);
    }
    expect(readdirSync(PUBLIC_HERO).filter((file) => file.startsWith('islote'))).toEqual([]);
  });

  it('has no separate Corcovado layer any more (M6.3): the volcano is painted in the background', () => {
    expect(readdirSync(PUBLIC_HERO).filter((file) => file.startsWith('corcovado'))).toEqual([]);
    expect(existsSync(path.join(SOURCE, 'corcovado.webp'))).toBe(false);
    expect(JSON.stringify(HERO_ASSETS)).not.toMatch(/corcovado/i);
  });

  it('has the full moon of the moon layer (B2): 256 px square, in AVIF and WebP, each under 30 KB', async () => {
    for (const format of ['avif', 'webp']) {
      const file = path.join(PUBLIC_HERO, `luna.${format}`);
      expect(existsSync(file), `luna.${format}`).toBe(true);
      const meta = await sharp(file).metadata();
      expect([meta.width, meta.height], `luna.${format}`).toEqual([256, 256]);
      expect(statSync(file).size, `luna.${format} bytes`).toBeLessThan(30 * 1024);
    }
  });

  it('inlines a tiny blurred-first-paint placeholder for every time of day (D22): a WebP data URL under 1 KB, at the aspect of the render', async () => {
    for (const phase of HERO_PHASES) {
      const url = HERO_PLACEHOLDERS[phase];
      expect(url, phase).toMatch(/^data:image\/webp;base64,[A-Za-z0-9+/]+={0,2}$/);
      expect(url.length, `${phase} data URL length`).toBeLessThan(1024);
      const meta = await sharp(Buffer.from(url.slice(url.indexOf(',') + 1), 'base64')).metadata();
      expect(meta.format, phase).toBe('webp');
      expect(meta.width, `${phase} width`).toBeLessThanOrEqual(32);
      expect((meta.width ?? 0) / (meta.height ?? 1), `${phase} aspect`).toBeCloseTo(HERO_ASSETS.width / HERO_ASSETS.height, 0);
    }
  });

  it('keeps the frame (M6.3, criterion 1): the same four house boxes in 1921 x 819 picture pixels', () => {
    expect(HERO_ASSETS.houses.map((house) => [house.x, house.y, house.width, house.height])).toEqual([
      [797, 344, 198, 270],
      [995, 344, 181, 270],
      [1176, 344, 155, 270],
      [1331, 344, 206, 270],
    ]);
  });

  it('gives a sky colour for every time of day, and never publishes wider than the 3842 px master (M6.3 T3: 2560 and 3840 are cut from it, not upscaled)', async () => {
    for (const phase of HERO_PHASES) expect(HERO_ASSETS.skyTop[phase]).toMatch(/^#[0-9a-f]{6}$/);
    const master = await sharp(path.join(SOURCE, 'day.webp')).metadata();
    expect(Math.max(...HERO_ASSETS.widths)).toBeLessThanOrEqual(master.width ?? 0);
  });
});

describe('v3 background (M6.3)', () => {
  const published = (phase: string) => gray(background(phase, 1921));

  it('is baked from the owner\'s 3842 x 1638 master (T0), twice the 1921 x 819 picture', async () => {
    const meta = await sharp(path.join(SOURCE, 'day.webp')).metadata();
    expect([meta.width, meta.height]).toEqual([3842, 1638]);
  });

  it('publishes the day as the master, untouched over the village and the right-hand group (no lights by day)', async () => {
    const [day, master] = await Promise.all([published('day'), gray(path.join(SOURCE, 'day.webp'), 1921)]);
    for (const [name, group] of Object.entries(GROUPS)) {
      const box = { x0: group.x[0], y0: 500, x1: group.x[1], y1: group.water + 20 };
      const a = pixels(day, box);
      const b = pixels(master, box);
      // Only the WebP q80 noise: no brighter on average, and the windows stand out exactly as much as in the master.
      expect(Math.abs(mean(a) - mean(b)), `${name} mean shift`).toBeLessThan(1);
      expect(mean(a.map((v, i) => Math.abs(v - (b[i] ?? 0)))), `${name} mean difference`).toBeLessThan(6);
      expect(Math.abs(windowContrast(day, group.windows) - windowContrast(master, group.windows)), `${name} windows`).toBeLessThan(0.1);
    }
  });

  for (const [name, group] of Object.entries(GROUPS)) {
    it(`lights the windows of the ${name} only at night (S3): lit on the night background, as dark as by day in tarde`, async () => {
      const [day, tarde, night] = await Promise.all([published('day'), published('tarde'), published('night')]);
      const lit = windowContrast(night, group.windows);
      expect(lit, 'night').toBeGreaterThan(2);
      expect(lit, 'night over tarde').toBeGreaterThan(windowContrast(tarde, group.windows) + 0.5);
      expect(windowContrast(tarde, group.windows), 'tarde like the day').toBeLessThan(windowContrast(day, group.windows) + 0.2);
    });

    it(`reflects the ${name}'s windows on the water only at night`, async () => {
      const [tarde, night] = await Promise.all([published('tarde'), published('night')]);
      // Before M6.3 (no reflections there) the night read 1.3 (village) and 1.9 (right); the lit streaks read 2.7 and 5.9.
      expect(reflectionContrast(night, group), 'night').toBeGreaterThan(2.2);
      expect(reflectionContrast(night, group), 'night over tarde').toBeGreaterThan(reflectionContrast(tarde, group) + 0.8);
    });
  }

  it('has no painted moon at night: the sky where the v3 sheet paints it (1255, 133) is like the sky around it (the moon is its own layer)', async () => {
    const night = await published('night');
    const [x, y] = [1255, 133];
    const disc = mean(pixels(night, { x0: x - 10, y0: y - 10, x1: x + 10, y1: y + 10 }));
    const around = mean(pixels(night, { x0: x - 45, y0: y - 45, x1: x + 45, y1: y + 45 }, { x0: x - 25, y0: y - 25, x1: x + 25, y1: y + 25 }));
    expect(Math.abs(disc - around)).toBeLessThan(6);
  });

  // The sun's wide glow flattens the tarde around its disc, so the sky is read on the same row (day) or above the houses' roofs (tarde), left and right of the halo.
  for (const [phase, x, y, rowY, near] of [['day', 1255, 135, 135, 60], ['tarde', 1166, 346, 320, 100]] as const) {
    it(`has no painted sun in ${phase}: the sky where the v3 sheet paints it (${x}, ${y}) is like the sky beside it (the sun is drawn in code, G-2)`, async () => {
      const image = await published(phase);
      const disc = mean(pixels(image, { x0: x - 10, y0: y - 10, x1: x + 10, y1: y + 10 }));
      const sides = [...pixels(image, { x0: x - near - 100, y0: rowY - 10, x1: x - near, y1: rowY + 10 }), ...pixels(image, { x0: x + near, y0: rowY - 10, x1: x + near + 100, y1: rowY + 10 })];
      expect(Math.abs(disc - mean(sides))).toBeLessThan(6);
    });
  }
});
