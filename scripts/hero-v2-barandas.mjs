#!/usr/bin/env node
/**
 * Hero V2 railings (Cielo Vivo V2, PR 03): the lab's 24 desktop SVG of the four houses (wood, lamp and letters, by day and by night) ->
 * 20 cropped, content-hashed SVG in public/hero/v2/barandas/ and the `HERO_V2_DOORS` export of the manifest src/lib/hero-v2-assets.ts.
 *
 *   node scripts/hero-v2-barandas.mjs <path to hero-lab/cielo-v2/arte/muelle/cuatro>
 *
 * The lab draws on a 3840 x 2347 canvas; adding (435, 130) once takes a point to the 4637 x 2608 master system (plan §3.1). Each piece is
 * wrapped in that translation and keeps its own viewBox in master pixels, cropped to what it paints (rasterised once to find the bounds, plus a
 * small margin), so there is no full-screen layer. The wood of day and night is the same file (asserted), so 24 inputs give 20 files. The
 * lab's files are only read. `HERO_V2_DOORS` is appended to (or replaced in) the manifest, which keeps everything else as it is.
 */
import { createHash } from 'node:crypto';
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT_DIR = path.join(ROOT, 'public', 'hero', 'v2', 'barandas');
const MANIFEST = path.join(ROOT, 'src', 'lib', 'hero-v2-assets.ts');
const OFFSET = { x: 435, y: 130 };
const CANVAS = { width: 3840, height: 2347 };
/** Margin around what a piece paints, in master pixels (antialias and the stroke's half width). The letters get more: their bounds depend on the system's Georgia. */
const MARGIN = { wood: 2, lamp: 2, letters: 6 };

/**
 * Owner decision L4 («Oscurecer un poco esas letras»): the night letters of house 1 (red) do not reach 4.5:1 (C9) over the wood with the lab's ink #392012,
 * so only `letters-1-noche` is drawn with #2b180c. Its shadow copy is #c59858 (no #392012) and the stroke #321b0c stays. Every other piece is the lab's
 * file as it is (C4); the only difference of this one is the ink colour.
 */
const DARKER_INK = { from: '#392012', to: '#2b180c' };

const source = process.argv[2];
if (!source) {
  console.error('usage: node scripts/hero-v2-barandas.mjs <path to hero-lab/cielo-v2/arte/muelle/cuatro>');
  process.exit(1);
}

/** Where a lab SVG paints: the bounding box of its non-transparent pixels, in canvas pixels. */
async function paintedBounds(svg) {
  const { data, info } = await sharp(Buffer.from(svg)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  let x0 = info.width, y0 = info.height, x1 = -1, y1 = -1;
  for (let y = 0; y < info.height; y++) {
    for (let x = 0; x < info.width; x++) {
      if ((data[(y * info.width + x) * 4 + 3] ?? 0) === 0) continue;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
  }
  if (x1 < 0) throw new Error('a piece paints nothing');
  return { x: x0, y: y0, width: x1 - x0 + 1, height: y1 - y0 + 1 };
}

/** The lab's SVG (its content is everything inside the root element) as a master-system SVG cropped to `box` (master pixels). */
function cropped(svg, box) {
  const inner = svg.replace(/^[\s\S]*?<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${box.width}" height="${box.height}" viewBox="${box.x} ${box.y} ${box.width} ${box.height}"><g transform="translate(${OFFSET.x} ${OFFSET.y})">${inner}</g></svg>\n`;
}

const names = new Set(await readdir(source));
const read = async (set, house, part) => {
  const name = `${set}-${house}-${part}.svg`;
  if (!names.has(name)) throw new Error(`missing ${name} in ${source}`);
  return readFile(path.join(source, name), 'utf8');
};

await rm(OUT_DIR, { recursive: true, force: true });
await mkdir(OUT_DIR, { recursive: true });
const written = new Map();

async function piece(svg, kind, house, label) {
  const lab = await paintedBounds(svg);
  const m = MARGIN[kind];
  const box = { x: Math.max(0, lab.x - m) + OFFSET.x, y: Math.max(0, lab.y - m) + OFFSET.y, width: Math.min(CANVAS.width, lab.x + lab.width + m) - Math.max(0, lab.x - m), height: Math.min(CANVAS.height, lab.y + lab.height + m) - Math.max(0, lab.y - m) };
  const darker = kind === 'letters' && house === 1 && label === 'noche';
  if (darker && !svg.includes(`fill="${DARKER_INK.from}"`)) throw new Error('the ink of letters-1-noche is not the expected one');
  const body = cropped(darker ? svg.replace(`fill="${DARKER_INK.from}"`, `fill="${DARKER_INK.to}"`) : svg, box);
  const hash = createHash('sha256').update(body).digest('hex').slice(0, 8);
  const file = `${kind}-${house}${kind === 'wood' ? '' : `-${label}`}.${hash}.svg`;
  if (!written.has(file)) {
    await writeFile(path.join(OUT_DIR, file), body);
    written.set(file, Buffer.byteLength(body));
  }
  return { file, ...box, bytes: Buffer.byteLength(body) };
}

const doors = { offset: OFFSET, canvas: CANVAS, wood: [], dia: { lamp: [], letters: [] }, noche: { lamp: [], letters: [] } };
for (const house of [1, 2, 3, 4]) {
  const dayWood = await read('dia', house, 'wood');
  if (dayWood !== (await read('noche', house, 'wood'))) throw new Error(`the wood of house ${house} differs between day and night`);
  const wood = await piece(dayWood, 'wood', house, '');
  // The measured rail: the first path of the wood is `M0 0H<width>...` inside `translate(x y)` (the lab's own coordinates).
  const rail = /<g transform="translate\(([\d.]+) ([\d.]+)\)">\s*<path d="M0 0H([\d.]+)V/.exec(dayWood);
  if (!rail) throw new Error(`cannot find the rail of house ${house}`);
  doors.wood.push({ ...wood, rail: { x: Number(rail[1]) + OFFSET.x, y: Number(rail[2]) + OFFSET.y, width: Number(rail[3]) } });
  for (const set of ['dia', 'noche']) {
    doors[set].lamp.push(await piece(await read(set, house, 'lamp'), 'lamp', house, set));
    doors[set].letters.push(await piece(await read(set, house, 'letters'), 'letters', house, set));
  }
}

const block = `export const HERO_V2_DOORS = ${JSON.stringify(doors, null, 2)} as const;\n`;
const raw = await readFile(MANIFEST, 'utf8');
const current = raw.replace(/\r\n/g, '\n');
const marker = '\n// Railings of PR 03 (scripts/hero-v2-barandas.mjs). Do not edit by hand.\n';
const head = (current.includes(marker) ? current.slice(0, current.indexOf(marker)) : current).replace(/\s*$/, '\n');
const text = `${head}${marker}${block}`;
await writeFile(MANIFEST, raw.includes('\r\n') ? text.replace(/\n/g, '\r\n') : text);
const total = [...written.values()].reduce((a, b) => a + b, 0);
console.log(`${written.size} files, ${total} bytes in ${path.relative(ROOT, OUT_DIR)}`);
