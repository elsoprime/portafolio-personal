#!/usr/bin/env node
/**
 * Hero V2 asset pipeline (Cielo Vivo V2, PR 01): the owner-approved high-resolution master «C» of the «día parcial» scene (L9) -> WebP at 1920,
 * 2560 and 3840 px (the widths production's desktop hero serves, none larger) in public/hero/v2/ and the manifest src/lib/hero-v2-assets.ts.
 *
 *   node scripts/hero-v2-assets.mjs <path to dia-parcial-hd.png> <path to dia-parcial-cielo-arriba-4637x1600.png>
 *
 * C is the approved 4637 x 2608 master scaled by K = 6416 / 3840 (7748 x 4358): every coordinate below stays in the approved 4637 x 2608 system and
 * a point p of it sits at p * K in C. Each width is derived straight from C with one Lanczos resize (no 4637 intermediate).
 *
 * The second input is the lab's sky continuation above the master (L5, hero-lab/cielo-v2/extension-cielo/ of the plan worktree): same 4637 px
 * width, seamless with the master's row y = 0. It is derived at the same widths (dia-parcial-cielo-<width>) and drawn above the master, so a
 * hero taller than 16:9 shows sky, never a flat colour; above it the hero takes the extension's uniform zenith colour.
 *
 * C lives outside the repo (.atl/cielo-vivo-v2-calidad/dia-parcial-hd.png). It is only read: the manifest records its SHA-256, and no step writes next to it. Same encoder and quality as scripts/hero-assets.mjs
 * (WebP q80, effort 6 plus the `photo` preset, content-hashed names <scene>-<width>.<hash>.webp, the first 8 hex of the file's SHA-256).
 *
 * Encoding (L9, measured on C against its lossless Lanczos resize at each width, Laplacian variance of the luma): WebP q80 keeps 96-99 % of the
 * lossless sharpness (whole image / house band) and beats AVIF at equal bytes (AVIF q70 is 94-95 %, q60 about 90 %); the `photo` preset is smaller than
 * the default at the same quality and as sharp, so it is the encoding, with no <picture> fallback needed.
 *
 * Points are in master pixels. How they were measured (on the master itself, by eye on zoomed crops with the boxes drawn over it; none of this is
 * computed from the image except the sky colour):
 *  - HOUSES: each box runs from the chimney tops (y 1105) to the deck's top beam (y 1700, 595 high). The cuts between houses sit where the
 *    neighbouring annexes meet (the red shed ends at x 2297 and the yellow roof starts at 2275: cut 2283; yellow shed 2817 / turquoise roof 2800:
 *    cut 2808; turquoise roof 3287 / green awning 3255: cut 3270), so no box covers part of the next house; the outer edges are the red awning
 *    (1703) and the green rail (3867) with 3 px of margin. Each box must contain the lab's rail span at y 1593 (RAILS): this script asserts it.
 *  - SUMMIT: the Corcovado's highest snow, (4085, 1138).
 *  - COMMUNITIES: the bounding box of the houses of each shore village: left x 617-1672 (y 1494-1681), right x 3862-4198 (y 1545-1668).
 *  - SKY: the lab's fixed skies are 4637 x 1099 (RELEVO-B.md), so y = 1099 is the limit of what a screen wider than 16:9 may crop. `zenith` is the
 *    mean colour of the extension's top row (uniform by its recipe): the hero's colour above the extension.
 *  - ANCHORS: RELEVO-B.md «Flota aprobada» (centre of each waterline, and the side of its square canvas).
 */
import { createHash } from 'node:crypto';
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT_DIR = path.join(ROOT, 'public', 'hero', 'v2');
const MANIFEST = path.join(ROOT, 'src', 'lib', 'hero-v2-assets.ts');

const SCENE = 'dia-parcial';
const MASTER = { width: 4637, height: 2608 };
const SCALE = 6416 / 3840;
const SOURCE = { width: Math.round(MASTER.width * SCALE), height: Math.round(MASTER.height * SCALE) };
const WIDTHS = [1920, 2560, 3840];
const HASH_LENGTH = 8;
const WEBP_QUALITY = 80;
const SKY_LIMIT = 1099;
const HOUSE_TOP = 1105;
const HOUSE_BOTTOM = 1700;
const HOUSE_CUTS = [1700, 2283, 2808, 3270, 3870];
const RAILS = [[1707, 1971], [2456, 2649], [3087, 3260], [3646, 3828]];
const ANCHORS = [
  { name: 'amarilla', x: 634, y: 2320, side: 1100 },
  { name: 'ancud', x: 4038, y: 2065, side: 830 },
  { name: 'velero', x: 1455, y: 1785, side: 552 },
];
const SUMMIT = { x: 4085, y: 1138 };
const COMMUNITIES = { left: { x0: 617, y0: 1494, x1: 1672, y1: 1681 }, right: { x0: 3862, y0: 1545, x1: 4198, y1: 1668 } };

const hex = (r, g, b) => `#${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')}`;

const houses = HOUSE_CUTS.slice(0, 4).map((x, i) => ({ x, y: HOUSE_TOP, width: (HOUSE_CUTS[i + 1] ?? x) - x, height: HOUSE_BOTTOM - HOUSE_TOP }));
houses.forEach((box, i) => {
  const [from, to] = RAILS[i] ?? [0, 0];
  if (box.x > from || box.x + box.width < to) throw new Error(`house ${i}: box x ${box.x}-${box.x + box.width} does not contain its rail ${from}-${to}`);
});

const [, , source, skySource] = process.argv;
if (!source || !skySource) throw new Error('usage: node scripts/hero-v2-assets.mjs <path to dia-parcial.png> <path to the sky extension png>');

const masterSha256 = createHash('sha256').update(await readFile(source)).digest('hex');
const info = await sharp(source).metadata();
if (info.width !== SOURCE.width || info.height !== SOURCE.height) throw new Error(`${source} is ${info.width}x${info.height}, not ${SOURCE.width}x${SOURCE.height}`);

const skySha256 = createHash('sha256').update(await readFile(skySource)).digest('hex');
const sky = await sharp(skySource).removeAlpha().raw().toBuffer({ resolveWithObject: true });
if (sky.info.width !== MASTER.width) throw new Error(`${skySource} is ${sky.info.width} px wide, not ${MASTER.width}`);
const sums = [0, 0, 0];
for (let x = 0; x < MASTER.width; x++) for (let c = 0; c < 3; c++) sums[c] += sky.data[x * 3 + c] ?? 0;
const zenith = hex(...sums.map((sum) => Math.round(sum / MASTER.width)));

await mkdir(OUT_DIR, { recursive: true });
for (const entry of await readdir(OUT_DIR, { withFileTypes: true })) if (entry.isFile() && entry.name.endsWith('.webp')) await rm(path.join(OUT_DIR, entry.name));
/** The same widths and encoder for the master and its sky extension; `edge` is the row (top of the master, bottom of the sky) the seam is measured on. */
async function derive(input, name, sourceHeight, edge) {
  const files = {};
  const bytes = {};
  const edges = {};
  for (const width of WIDTHS) {
    const height = Math.round((sourceHeight * width) / MASTER.width);
    const encoded = await sharp(input).removeAlpha().resize(width, height, { kernel: 'lanczos3' }).webp({ quality: WEBP_QUALITY, effort: 6, preset: 'photo' }).toBuffer();
    const decoded = await sharp(encoded).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    const row = edge === 'top' ? 0 : decoded.info.height - 1;
    edges[width] = decoded.data.subarray(row * width * 3, (row + 1) * width * 3);
    const file = `${name}-${width}.${createHash('sha256').update(encoded).digest('hex').slice(0, HASH_LENGTH)}.webp`;
    await writeFile(path.join(OUT_DIR, file), encoded);
    files[width] = file;
    bytes[width] = encoded.length;
    console.log(`${file.padEnd(34)} ${String(encoded.length).padStart(9)} B`);
  }
  return { files, bytes, edges };
}
const { files, bytes, edges: masterEdges } = await derive(source, SCENE, MASTER.height, 'top');
const skyFiles = await derive(skySource, `${SCENE}-cielo`, sky.info.height, 'bottom');
/** Seam between the derived sky's last row and the derived master's first row, in 8-bit levels per channel, per width (decoded WebP, as the browser paints it). */
for (const width of WIDTHS) {
  const top = masterEdges[width];
  const bottom = skyFiles.edges[width];
  if (!top || !bottom) throw new Error(`no edge rows at ${width}`);
  let max = 0;
  let sum = 0;
  for (let i = 0; i < top.length; i++) {
    const step = Math.abs((top[i] ?? 0) - (bottom[i] ?? 0));
    max = Math.max(max, step);
    sum += step;
  }
  console.log(`seam ${width}: mean ${(sum / top.length).toFixed(2)}, max ${max} levels`);
}

const manifest = {
  scene: SCENE, ...MASTER, widths: WIDTHS, masterSha256, skyLimit: SKY_LIMIT,
  sky: { height: sky.info.height, sha256: skySha256, zenith },
  houses, anchors: ANCHORS, summit: SUMMIT, communities: COMMUNITIES,
};
await writeFile(
  MANIFEST,
  `// Generated by scripts/hero-v2-assets.mjs. Do not edit by hand. Coordinates are master pixels (${MASTER.width} x ${MASTER.height}).\n\n` +
    `export const HERO_V2_ASSETS = ${JSON.stringify(manifest, null, 2)} as const;\n\n` +
    `/** File of the derived picture per width under /hero/v2/, named by its content, and its size in bytes. */\n` +
    `export const HERO_V2_FILES = ${JSON.stringify(files, null, 2)} as const;\n\n` +
    `export const HERO_V2_BYTES = ${JSON.stringify(bytes, null, 2)} as const;\n\n` +
    `/** The sky extension above the master (L5), per width, and its size in bytes. */\n` +
    `export const HERO_V2_SKY_FILES = ${JSON.stringify(skyFiles.files, null, 2)} as const;\n\n` +
    `export const HERO_V2_SKY_BYTES = ${JSON.stringify(skyFiles.bytes, null, 2)} as const;\n`,
);
console.log(`master sha256 ${masterSha256}, sky ${skySha256} (zenith ${zenith}), houses ${JSON.stringify(houses)}`);
