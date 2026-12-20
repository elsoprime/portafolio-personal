#!/usr/bin/env node
/**
 * Hero asset pipeline: Blender renders -> optimized AVIF + WebP layers in public/hero/ and the manifest
 * src/lib/hero-assets.ts (sizes and house boxes in source-pixel space).
 *
 *   npm run hero:assets [-- <folder with the renders>]
 *
 * The folder defaults to the Blender team's previews. Two kinds of input are understood, picked by which
 * files exist (both give the same three outputs per time of day, so the site never changes):
 *
 *  - "layers" (the delivery of BRIEF-chiloe-en-vivo.md §7, drop-in): plate_<time>.png, palafitos_<time>.png,
 *    botes_<time>.png and optionally ventanas_night.png, for time in day | tarde | night.
 *  - "previews" (what exists today): final_<time>.png plus the transparent layers 04_palafitos_layer_<time>.png,
 *    06_botes_layer_<time>.png and 05_brujas_layer_night.png. final_night has two broom witches baked in (D5:
 *    no broom witches), so they are painted out using 04_palafitos_night.png (same camera, no witches) as a guide.
 *    The previews have no empty background plate either: it is made by filling the houses and boats out of final_<time>.
 *
 * Outputs per time: plate (opaque scene without houses and boats), front (houses + boats, RGBA, aligned with the
 * plate) and, at night, windows (blurred lit windows, for the glow). Stacking plate + front gives the render back.
 */
import { mkdir, readdir, rm, stat, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DEFAULT_SOURCE = 'H:/PORTAFOLIO-PERSONAL/blender-assets/previews';
const OUT_DIR = path.join(ROOT, 'public', 'hero');
const MANIFEST = path.join(ROOT, 'src', 'lib', 'hero-assets.ts');

const PHASES = ['day', 'tarde', 'night'];
/** Output widths; one wider than the source is never made (no upscaling). */
const WIDTHS = [800, 1600, 3200];
const AVIF = { quality: 52, effort: 6, chromaSubsampling: '4:2:0' };
const WEBP = { quality: 80, effort: 6, alphaQuality: 90 };
/** Parallax moves layers a few px: the plate is painted this far around each object (px at source size). */
const FILL_MARGIN = 10;
const WITCH_MARGIN = 8;

// ---------- raw RGBA helpers ----------

async function readRgba(file) {
  const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data: new Uint8Array(data.buffer, data.byteOffset, data.length), width: info.width, height: info.height };
}

const cloneImage = (image) => ({ ...image, data: new Uint8Array(image.data) });

const alphaAbove = (image, threshold) => {
  const mask = new Uint8Array(image.width * image.height);
  for (let i = 0; i < mask.length; i++) mask[i] = image.data[i * 4 + 3] > threshold ? 1 : 0;
  return mask;
};

/** Square dilation by `radius` px (separable). */
function dilate(mask, width, height, radius) {
  const pass = (src, horizontal) => {
    const out = new Uint8Array(src.length);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        let hit = 0;
        for (let d = -radius; d <= radius && !hit; d++) {
          const nx = horizontal ? x + d : x;
          const ny = horizontal ? y : y + d;
          if (nx >= 0 && ny >= 0 && nx < width && ny < height && src[ny * width + nx]) hit = 1;
        }
        out[y * width + x] = hit;
      }
    }
    return out;
  };
  return pass(pass(mask, true), false);
}

/**
 * Paints each masked run of a row with a straight blend between the colours just left and right of it (the average of a few
 * unmasked pixels), or with the one colour it has when the run touches the image edge. Water is streaked horizontally, so
 * this continues it the way it already runs; filling from the nearest pixel (any direction) left vertical stripes and a
 * lighter strip beside the boat where the plate shows through the front.
 */
function fillRows(image, mask, sample = 6) {
  const { width, height, data } = image;
  const edgeColor = (row, from, step) => {
    const sum = [0, 0, 0];
    let n = 0;
    for (let x = from; x >= 0 && x < width && n < sample; x += step) {
      const i = row * width + x;
      if (mask[i]) break;
      for (let c = 0; c < 3; c++) sum[c] += data[i * 4 + c];
      n++;
    }
    return n ? sum.map((v) => v / n) : null;
  };
  for (let y = 0; y < height; y++) {
    let x = 0;
    while (x < width) {
      if (!mask[y * width + x]) {
        x++;
        continue;
      }
      const start = x;
      while (x < width && mask[y * width + x]) x++;
      const end = x - 1;
      const left = start > 0 ? edgeColor(y, start - 1, -1) : null;
      const right = end < width - 1 ? edgeColor(y, end + 1, 1) : null;
      const from = left ?? right;
      const to = right ?? left;
      if (!from || !to) continue;
      for (let k = start; k <= end; k++) {
        const t = (k - start + 1) / (end - start + 2);
        for (let c = 0; c < 3; c++) data[(y * width + k) * 4 + c] = Math.round(from[c] + (to[c] - from[c]) * t);
      }
    }
  }
}

/**
 * Removes the masked pixels using a witch-free `guide` of the same camera: each masked pixel takes the colour of the
 * unmasked pixel nearby whose guide colour is closest (so moon, mountain and sky keep their edges).
 */
function guidedFill(image, mask, guide, radius = 44) {
  const { width, height, data } = image;
  const out = new Uint8Array(data);
  const guideAt = (i) => [guide.data[i * 4], guide.data[i * 4 + 1], guide.data[i * 4 + 2]];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      if (!mask[i]) continue;
      const [gr, gg, gb] = guideAt(i);
      const candidates = [];
      for (let dy = -radius; dy <= radius; dy++) {
        for (let dx = -radius; dx <= radius; dx++) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
          const j = ny * width + nx;
          if (mask[j]) continue;
          const [r, g, b] = guideAt(j);
          candidates.push({ j, cost: ((r - gr) ** 2 + (g - gg) ** 2 + (b - gb) ** 2) * 0.02 + dx * dx + dy * dy });
        }
      }
      candidates.sort((a, b) => a.cost - b.cost);
      const best = candidates.slice(0, 4);
      for (let c = 0; c < 3; c++) out[i * 4 + c] = Math.round(best.reduce((sum, { j }) => sum + data[j * 4 + c], 0) / best.length);
    }
  }
  data.set(out);
}

// ---------- composing the stacks ----------

/** `front` colours are un-premultiplied against the plate, so plate + front gives `scene` back exactly. */
function splitScene(scene, frontAlpha) {
  const { width, height } = scene;
  const mask = dilate(frontAlpha.map((a) => (a > 0 ? 1 : 0)), width, height, FILL_MARGIN);
  const plate = cloneImage(scene);
  fillRows(plate, mask);
  const front = cloneImage(scene);
  for (let i = 0; i < frontAlpha.length; i++) {
    const a = frontAlpha[i] / 255;
    front.data[i * 4 + 3] = frontAlpha[i];
    if (a <= 0) continue;
    for (let c = 0; c < 3; c++) {
      const foreground = (scene.data[i * 4 + c] - plate.data[i * 4 + c] * (1 - a)) / a;
      front.data[i * 4 + c] = Math.min(255, Math.max(0, Math.round(foreground)));
    }
  }
  return { plate, front };
}

const unionAlpha = (a, b) => Uint8Array.from(a, (value, i) => Math.max(value, b[i] ?? 0));
const alphaOf = (image) => Uint8Array.from({ length: image.width * image.height }, (_, i) => image.data[i * 4 + 3]);

/** The lit windows of the night render as a soft warm glow (alpha only varies), for a screen-blended pulse. */
async function windowsGlow(scene, houseAlpha) {
  const { width, height } = scene;
  const lit = new Uint8Array(width * height);
  for (let i = 0; i < lit.length; i++) {
    const [r, g, b] = [scene.data[i * 4], scene.data[i * 4 + 1], scene.data[i * 4 + 2]];
    if (houseAlpha[i] > 200 && r > 200 && g > 150 && r - b > 40) lit[i] = 255;
  }
  const blurred = await sharp(lit, { raw: { width, height, channels: 1 } }).blur(6).linear(2.4, 0).extractChannel(0).raw().toBuffer();
  const glow = new Uint8Array(width * height * 4);
  for (let i = 0; i < blurred.length; i++) glow.set([255, 196, 120, Math.min(255, blurred[i])], i * 4);
  return { data: glow, width, height };
}

// ---------- house boxes ----------

/**
 * The four houses side by side, split where the alpha columns of the roofs and walls are thinnest.
 * Returns boxes `{ x, y, width, height }` in source pixels, left to right (Proyectos, Sobre mí, Galería, Contacto).
 */
export function houseBoxes(alpha, width, height, count = 4) {
  const solid = (x, y) => alpha[y * width + x] > 8;
  let top = height;
  let last = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (!solid(x, y)) continue;
      top = Math.min(top, y);
      last = Math.max(last, y);
    }
  }
  // The upper half of the layer holds only the houses (the stilts and the pier posts are below the deck).
  const upper = top + Math.round((last - top) / 2);
  let left = width;
  let right = 0;
  for (let y = top; y <= upper; y++) {
    for (let x = 0; x < width; x++) {
      if (!solid(x, y)) continue;
      left = Math.min(left, x);
      right = Math.max(right, x);
    }
  }
  // Floor of the houses: the last row as wide as the cluster, before the stilts thin it out.
  const coverage = (y) => {
    let n = 0;
    for (let x = left; x <= right; x++) if (solid(x, y)) n++;
    return n;
  };
  let widest = 0;
  for (let y = top; y <= last; y++) widest = Math.max(widest, coverage(y));
  let bottom = upper;
  for (let y = upper; y <= last && coverage(y) > widest * 0.85; y++) bottom = y;

  const columns = new Array(right - left + 1).fill(0);
  for (let x = left; x <= right; x++) for (let y = top; y <= bottom; y++) if (solid(x, y)) columns[x - left]++;
  const cuts = [left];
  const span = (right - left + 1) / count;
  for (let k = 1; k < count; k++) {
    const expected = Math.round(span * k);
    const radius = Math.round(span * 0.25);
    let best = expected;
    for (let c = expected - radius; c <= expected + radius; c++) if ((columns[c] ?? Infinity) < (columns[best] ?? Infinity)) best = c;
    cuts.push(left + best);
  }
  cuts.push(right + 1);
  return cuts.slice(0, -1).map((x0, k) => {
    const x1 = (cuts[k + 1] ?? right + 1) - 1;
    let boxTop = height;
    for (let y = top; y <= bottom; y++) for (let x = x0; x <= x1; x++) if (solid(x, y)) boxTop = Math.min(boxTop, y);
    return { x: x0, y: boxTop, width: x1 - x0 + 1, height: bottom - boxTop + 1 };
  });
}

// ---------- inputs ----------

async function loadPreviews(dir, phase) {
  const png = (name) => path.join(dir, `${name}.png`);
  let scene = await readRgba(png(`final_${phase}`));
  const houses = alphaOf(await readRgba(png(`04_palafitos_layer_${phase}`)));
  const boats = alphaOf(await readRgba(png(`06_botes_layer_${phase}`)));
  if (phase === 'night') {
    // D5: no broom witches. They are in final_night only; paint them out guided by the witch-free dark plate.
    const witches = alphaAbove(await readRgba(png('05_brujas_layer_night')), 0);
    const mask = dilate(witches, scene.width, scene.height, WITCH_MARGIN);
    scene = cloneImage(scene);
    guidedFill(scene, mask, await readRgba(png('04_palafitos_night')));
  }
  const { plate, front } = splitScene(scene, unionAlpha(houses, boats));
  return { scene, plate, front, houses };
}

async function loadLayers(dir, phase) {
  const png = (name) => path.join(dir, `${name}.png`);
  const plate = await readRgba(png(`plate_${phase}`));
  const houses = await readRgba(png(`palafitos_${phase}`));
  const boats = await readRgba(png(`botes_${phase}`));
  // front = houses over boats, both already aligned with the plate.
  const composed = await sharp(boats.data, { raw: { width: boats.width, height: boats.height, channels: 4 } })
    .composite([{ input: Buffer.from(houses.data), raw: { width: houses.width, height: houses.height, channels: 4 } }])
    .raw()
    .toBuffer();
  const front = { data: new Uint8Array(composed), width: plate.width, height: plate.height };
  const scene = await sharp(rgbaBuffer(plate), { raw: { width: plate.width, height: plate.height, channels: 4 } })
    .composite([{ input: Buffer.from(front.data), raw: { width: front.width, height: front.height, channels: 4 } }])
    .raw()
    .toBuffer();
  return { plate, front, houses: alphaOf(houses), scene: { ...plate, data: new Uint8Array(scene) } };
}

// ---------- outputs ----------

const rgbaBuffer = (image) => Buffer.from(image.data.buffer, image.data.byteOffset, image.data.length);

async function writeLayer(name, image, outDir) {
  const sizes = {};
  for (const width of WIDTHS) {
    if (width > image.width) continue;
    const height = Math.round((image.height * width) / image.width);
    for (const [format, options] of [['avif', AVIF], ['webp', WEBP]]) {
      const file = `${name}-${width}.${format}`;
      const base = sharp(rgbaBuffer(image), { raw: { width: image.width, height: image.height, channels: 4 } }).resize(width, height);
      await base[format](options).toFile(path.join(outDir, file));
      sizes[file] = (await stat(path.join(outDir, file))).size;
    }
  }
  return sizes;
}

const hex = (r, g, b) => `#${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')}`;

/** Average colour of `rows` rows at the top (or bottom) edge: the mobile hero continues the picture above and below with it. */
function edgeColor(image, fromTop) {
  const sums = [0, 0, 0];
  const rows = 4;
  for (let r = 0; r < rows; r++) {
    const y = fromTop ? r : image.height - 1 - r;
    for (let x = 0; x < image.width; x++) for (let c = 0; c < 3; c++) sums[c] += image.data[(y * image.width + x) * 4 + c];
  }
  const n = rows * image.width;
  return hex(...sums.map((sum) => Math.round(sum / n)));
}

/**
 * The row where the sea starts: the biggest jump of the row-average brightness in the middle band of the plate
 * (mountain base above, water below). It is the horizon the hero's night figures must stay under.
 */
function horizonRow(image) {
  const luminance = (y) => {
    let sum = 0;
    for (let x = 0; x < image.width; x++) {
      const i = (y * image.width + x) * 4;
      sum += 0.2126 * image.data[i] + 0.7152 * image.data[i + 1] + 0.0722 * image.data[i + 2];
    }
    return sum / image.width;
  };
  let best = 0;
  let row = 0;
  for (let y = Math.round(image.height * 0.3); y < Math.round(image.height * 0.7); y++) {
    const jump = Math.abs(luminance(y + 1) - luminance(y - 1));
    if (jump > best) {
      best = jump;
      row = y;
    }
  }
  return row;
}

export async function buildHeroAssets(sourceDir, { outDir = OUT_DIR, manifestFile = MANIFEST } = {}) {
  const layered = existsSync(path.join(sourceDir, 'plate_day.png'));
  const load = layered ? loadLayers : loadPreviews;
  await mkdir(outDir, { recursive: true });
  for (const file of await readdir(outDir)) if (/\.(avif|webp)$/.test(file)) await rm(path.join(outDir, file));

  const bytes = {};
  const skyTop = {};
  const seaBottom = {};
  const horizons = [];
  let houses;
  let size;
  for (const phase of PHASES) {
    const stack = await load(sourceDir, phase);
    size ??= { width: stack.plate.width, height: stack.plate.height };
    if (stack.plate.width !== size.width || stack.plate.height !== size.height) throw new Error(`${phase}: size differs from the other times of day`);
    houses ??= houseBoxes(stack.houses, size.width, size.height);
    horizons.push(horizonRow(stack.plate));
    skyTop[phase] = edgeColor(stack.plate, true);
    seaBottom[phase] = edgeColor(stack.plate, false);
    Object.assign(bytes, await writeLayer(`plate-${phase}`, stack.plate, outDir));
    Object.assign(bytes, await writeLayer(`front-${phase}`, stack.front, outDir));
    if (phase === 'night') {
      const windows = layered && existsSync(path.join(sourceDir, 'ventanas_night.png'))
        ? await readRgba(path.join(sourceDir, 'ventanas_night.png'))
        : await windowsGlow(stack.scene, stack.houses);
      Object.assign(bytes, await writeLayer('windows-night', windows, outDir));
    }
  }

  const widths = WIDTHS.filter((w) => w <= size.width);
  const manifest = {
    width: size.width,
    height: size.height,
    widths,
    formats: ['avif', 'webp'],
    houses,
    // Lowest of the three times of day: the sea has started at or above this row in all of them.
    horizon: Math.max(...horizons),
    skyTop,
    seaBottom,
  };
  const source = `// Generated by scripts/hero-assets.mjs (npm run hero:assets). Do not edit by hand.\nimport type { HeroAssets } from '@/types/hero';\n\nexport const HERO_ASSETS = ${JSON.stringify(manifest, null, 2)} as const satisfies HeroAssets;\n`;
  await writeFile(manifestFile, source);
  return { manifest, bytes, layered };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const sourceDir = path.resolve(process.argv[2] ?? DEFAULT_SOURCE);
  const { manifest, bytes, layered } = await buildHeroAssets(sourceDir);
  const kb = (n) => `${(n / 1024).toFixed(1)} KB`;
  console.log(`source: ${sourceDir} (${layered ? 'layers' : 'previews'}, ${manifest.width}x${manifest.height})`);
  for (const [file, size] of Object.entries(bytes)) console.log(`${file.padEnd(28)} ${kb(size)}`);
  console.log(`houses: ${JSON.stringify(manifest.houses)}`);
}
