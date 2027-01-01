#!/usr/bin/env node
/**
 * Hero V2 asset pipeline (Cielo Vivo V2, PR 01 and 02): the owner-approved high-resolution master «C» of each of the six scenes -> WebP at 1920,
 * 2560 and 3840 px (the widths production's desktop hero serves, none larger) in public/hero/v2/ and the manifest src/lib/hero-v2-assets.ts.
 *
 *   node scripts/hero-v2-assets.mjs [scene ...]
 *
 * With no argument every scene of SCENES is processed; with names only those (e.g. `node scripts/hero-v2-assets.mjs noche-parcial noche-cubierto`).
 * A scene whose high-resolution master does not exist yet is skipped with a message (the run fails only if nothing could be processed). The entries of
 * the scenes that are not processed stay in the manifest as they were (it is read back before it is written), and so do their files.
 *
 * Each HD master is the approved 4637 x 2608 master scaled by k (7748 x 4358 for the five Upscayl 4x masters, k = 6416 / 3840): every coordinate below
 * stays in the approved 4637 x 2608 system and a point p of it sits at p * k in the HD. Each width is derived straight from the HD with one Lanczos
 * resize (no 4637 intermediate). The HD masters live outside the repo (HD_DIR, .atl/cielo-vivo-v2-calidad/ of the workspace); they are only read: the
 * manifest records each SHA-256, and no step writes next to them.
 *
 * SKY EXTENSION (L5, D4): each scene has its own, built from the top rows of its own HD master (downscaled to 4637 x 2608 with Lanczos) with the lab's
 * recipe, hero-lab/cielo-v2/extension-cielo/extender.cjs of the plan worktree, ported below (`skyExtension`; same constants, same arithmetic): the field is
 * the mean of the top 16 rows blurred over 801 px, darkened up to 14 % towards a uniform zenith, plus the top row's detail fading with distance, and
 * the row at the seam is exactly row 0 of the master. It is derived at the same widths (<scene>-cielo-<width>) and drawn above the master, so a hero
 * taller than 16:9 shows sky, never a flat colour; above it the hero takes the extension's uniform zenith colour. PR 06 regenerates it from the fixed sky.
 *
 * Same encoder and quality as scripts/hero-assets.mjs (WebP q80, effort 6 plus the `photo` preset, content-hashed names <scene>-<width>.<hash>.webp,
 * the first 8 hex of the file's SHA-256).
 *
 * Encoding (L9, measured on C against its lossless Lanczos resize at each width, Laplacian variance of the luma): WebP q80 keeps 96-99 % of the
 * lossless sharpness (whole image / house band) and beats AVIF at equal bytes (AVIF q70 is 94-95 %, q60 about 90 %); the `photo` preset is smaller than
 * the default at the same quality and as sharp, so it is the encoding, with no <picture> fallback needed.
 *
 * Points are in master pixels and shared by the six scenes (same painting layout; the registration of PR 02 checks it per scene, hero-v2-relief.ts).
 * How they were measured (on the master itself, by eye on zoomed crops with the boxes drawn over it; none of this is computed from the image except the sky colour):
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
import { existsSync } from 'node:fs';
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT_DIR = path.join(ROOT, 'public', 'hero', 'v2');
const MANIFEST = path.join(ROOT, 'src', 'lib', 'hero-v2-assets.ts');
/** The workspace root is two levels above a worktree of the repo (`<workspace>/.worktrees/<branch>`), and the repo itself when it sits in the workspace. */
const WORKSPACE = existsSync(path.join(ROOT, '..', '..', '.atl')) ? path.resolve(ROOT, '..', '..') : path.resolve(ROOT, '..');
const HD_DIR = path.join(WORKSPACE, '.atl', 'cielo-vivo-v2-calidad');

/** Scene -> its high-resolution master. The sky extension of each is built from that same file, and every output is named after the scene. */
const SCENES = [
  { scene: 'dia-parcial', hd: path.join(HD_DIR, 'dia-parcial-hd.png') },
  { scene: 'dia-cubierto', hd: path.join(HD_DIR, 'escenas', 'dia-cubierto-hd.png') },
  { scene: 'atardecer-parcial', hd: path.join(HD_DIR, 'escenas', 'atardecer-parcial-hd.png') },
  { scene: 'atardecer-cubierto', hd: path.join(HD_DIR, 'escenas', 'atardecer-cubierto-hd.png') },
  { scene: 'noche-parcial', hd: path.join(HD_DIR, 'escenas', 'noche-parcial-hd.png') },
  { scene: 'noche-cubierto', hd: path.join(HD_DIR, 'escenas', 'noche-cubierto-hd.png') },
];

const MASTER = { width: 4637, height: 2608 };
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
const SKY_HEIGHT = 1600;
/** The lab's extender.cjs constants. */
const SAMPLE_ROWS = 16, FIELD_BLUR = 400, DARKEN = 0.14, DETAIL_FADE = 160, BLUR_PER_ROW = 2, UNIFORM_FROM = 600;

const hex = (r, g, b) => `#${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

const houses = HOUSE_CUTS.slice(0, 4).map((x, i) => ({ x, y: HOUSE_TOP, width: (HOUSE_CUTS[i + 1] ?? x) - x, height: HOUSE_BOTTOM - HOUSE_TOP }));
houses.forEach((box, i) => {
  const [from, to] = RAILS[i] ?? [0, 0];
  if (box.x > from || box.x + box.width < to) throw new Error(`house ${i}: box x ${box.x}-${box.x + box.width} does not contain its rail ${from}-${to}`);
});

const requested = process.argv.slice(2);
for (const name of requested) if (!SCENES.some((entry) => entry.scene === name)) throw new Error(`unknown scene "${name}"; scenes: ${SCENES.map((entry) => entry.scene).join(', ')}`);
const selected = SCENES.filter((entry) => requested.length === 0 || requested.includes(entry.scene));

/** The sky extension above a master: lab recipe (extender.cjs) on the master's top rows (`top`: raw RGB, MASTER.width wide, at least SAMPLE_ROWS rows). */
function skyExtension(top) {
  const W = MASTER.width, H = SKY_HEIGHT;
  const px = (x, y, c) => top[(y * W + x) * 3 + c] ?? 0;
  const boxBlur = (src, r) => { // per channel, edges clamped, via prefix sums
    if (r < 1) return Float64Array.from(src);
    const out = new Float64Array(W * 3);
    for (let c = 0; c < 3; c++) {
      const pre = new Float64Array(W + 1);
      for (let x = 0; x < W; x++) pre[x + 1] = (pre[x] ?? 0) + (src[x * 3 + c] ?? 0);
      for (let x = 0; x < W; x++) { const a = Math.max(0, x - r), b = Math.min(W - 1, x + r); out[x * 3 + c] = ((pre[b + 1] ?? 0) - (pre[a] ?? 0)) / (b - a + 1); }
    }
    return out;
  };
  const mean = new Float64Array(W * 3);
  for (let x = 0; x < W; x++) for (let c = 0; c < 3; c++) { let s = 0; for (let y = 0; y < SAMPLE_ROWS; y++) s += px(x, y, c); mean[x * 3 + c] = s / SAMPLE_ROWS; }
  const field = boxBlur(mean, FIELD_BLUR);
  const zenith = [0, 1, 2].map((c) => { let s = 0; for (let x = 0; x < W; x++) s += field[x * 3 + c] ?? 0; return (s / W) * (1 - DARKEN); });
  const detail0 = new Float64Array(W * 3);
  for (let x = 0; x < W; x++) for (let c = 0; c < 3; c++) detail0[x * 3 + c] = px(x, 0, c) - (field[x * 3 + c] ?? 0);
  const out = Buffer.alloc(W * H * 3);
  for (let row = 0; row < H; row++) {
    const e = H - 1 - row; // distance above the seam
    const detail = boxBlur(detail0, Math.round(e * BLUR_PER_ROW));
    const keep = Math.exp(-e / DETAIL_FADE);
    const up = smooth(0, H, e), uni = smooth(UNIFORM_FROM, H - 1, e);
    for (let x = 0; x < W; x++) for (let c = 0; c < 3; c++) {
      const sky = (field[x * 3 + c] ?? 0) * (1 - DARKEN * up);
      const base = sky * (1 - uni) + (zenith[c] ?? 0) * uni;
      const v = e === 0 ? px(x, 0, c) : base + (detail[x * 3 + c] ?? 0) * keep;
      out[(row * W + x) * 3 + c] = Math.max(0, Math.min(255, Math.round(v)));
    }
  }
  return { data: out, zenith: hex(...zenith.map((v) => Math.round(v))) };
}

/** The same widths and encoder for the master and its sky extension; `edge` is the row (top of the master, bottom of the sky) the seam is measured on. */
async function derive(input, options, name, sourceHeight, edge) {
  const files = {};
  const bytes = {};
  const edges = {};
  for (const width of WIDTHS) {
    const height = Math.round((sourceHeight * width) / MASTER.width);
    const encoded = await sharp(input, options).removeAlpha().resize(width, height, { kernel: 'lanczos3' }).webp({ quality: WEBP_QUALITY, effort: 6, preset: 'photo' }).toBuffer();
    const decoded = await sharp(encoded).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    const row = edge === 'top' ? 0 : decoded.info.height - 1;
    edges[width] = decoded.data.subarray(row * width * 3, (row + 1) * width * 3);
    const file = `${name}-${width}.${createHash('sha256').update(encoded).digest('hex').slice(0, HASH_LENGTH)}.webp`;
    await writeFile(path.join(OUT_DIR, file), encoded);
    files[width] = file;
    bytes[width] = encoded.length;
    console.log(`${file.padEnd(40)} ${String(encoded.length).padStart(9)} B`);
  }
  return { files, bytes, edges };
}

/** What the manifest already says about each scene, so a partial run keeps the others (the entries are the JSON the previous run wrote). */
let entries = {};
if (existsSync(MANIFEST)) {
  const match = /export const HERO_V2_SCENE_ASSETS = (\{[\s\S]*?\n\}) as const;/.exec(await readFile(MANIFEST, 'utf8'));
  if (match?.[1]) entries = JSON.parse(match[1]);
}

await mkdir(OUT_DIR, { recursive: true });
const done = [];
for (const { scene, hd } of selected) {
  if (!existsSync(hd)) {
    console.log(`skip ${scene}: high-resolution master not found at ${hd}`);
    continue;
  }
  const info = await sharp(hd).metadata();
  const k = (info.width ?? 0) / MASTER.width;
  if (k < 1 || Math.abs((info.height ?? 0) - MASTER.height * k) > 1) throw new Error(`${hd} is ${info.width}x${info.height}, not ${MASTER.width}k x ${MASTER.height}k (k >= 1)`);
  const masterSha256 = createHash('sha256').update(await readFile(hd)).digest('hex');
  // The extension comes from this scene's own HD: its top rows at the 4637 x 2608 system.
  const top = await sharp(hd).removeAlpha().resize(MASTER.width, MASTER.height, { kernel: 'lanczos3' }).raw().toBuffer();
  const sky = skyExtension(top);
  let seam = 0;
  for (let x = 0; x < MASTER.width * 3; x++) seam = Math.max(seam, Math.abs((sky.data[(SKY_HEIGHT - 1) * MASTER.width * 3 + x] ?? 0) - (top[x] ?? 0)));
  if (seam !== 0) throw new Error(`${scene}: the sky extension does not meet the master (max diff ${seam})`);
  const skySha256 = createHash('sha256').update(sky.data).digest('hex');
  console.log(`${scene}: ${info.width}x${info.height} (k ${k.toFixed(4)}), sky zenith ${sky.zenith}, seam 0`);

  // Only this scene's files are replaced.
  const own = new RegExp(`^${scene}-(cielo-)?\\d+\\.[0-9a-f]{${HASH_LENGTH}}\\.webp$`);
  for (const entry of await readdir(OUT_DIR, { withFileTypes: true })) if (entry.isFile() && own.test(entry.name)) await rm(path.join(OUT_DIR, entry.name));
  const master = await derive(hd, undefined, scene, MASTER.height, 'top');
  const extension = await derive(sky.data, { raw: { width: MASTER.width, height: SKY_HEIGHT, channels: 3 } }, `${scene}-cielo`, SKY_HEIGHT, 'bottom');
  /** Seam between the derived sky's last row and the derived master's first row, in 8-bit levels per channel, per width (decoded WebP, as the browser paints it). */
  for (const width of WIDTHS) {
    const a = master.edges[width];
    const b = extension.edges[width];
    if (!a || !b) throw new Error(`no edge rows at ${width}`);
    let max = 0;
    let sum = 0;
    for (let i = 0; i < a.length; i++) {
      const step = Math.abs((a[i] ?? 0) - (b[i] ?? 0));
      max = Math.max(max, step);
      sum += step;
    }
    console.log(`seam ${width}: mean ${(sum / a.length).toFixed(2)}, max ${max} levels`);
  }
  entries[scene] = { masterSha256, sky: { sha256: skySha256, zenith: sky.zenith }, files: master.files, bytes: master.bytes, skyFiles: extension.files, skyBytes: extension.bytes };
  done.push(scene);
}

if (done.length === 0) {
  console.error('nothing to do: none of the requested scenes has its high-resolution master');
  process.exit(1);
}

const shared = {
  width: MASTER.width, height: MASTER.height, widths: WIDTHS, skyLimit: SKY_LIMIT,
  sky: { height: SKY_HEIGHT },
  houses, anchors: ANCHORS, summit: SUMMIT, communities: COMMUNITIES,
};
const ordered = Object.fromEntries(SCENES.filter(({ scene }) => entries[scene]).map(({ scene }) => [scene, entries[scene]]));
await writeFile(
  MANIFEST,
  `// Generated by scripts/hero-v2-assets.mjs. Do not edit by hand. Coordinates are master pixels (${MASTER.width} x ${MASTER.height}) and shared by the six scenes.\n\n` +
    `export const HERO_V2_ASSETS = ${JSON.stringify(shared, null, 2)} as const;\n\n` +
    `export const HERO_V2_SCENES = ${JSON.stringify(SCENES.map(({ scene }) => scene))} as const;\n\n` +
    `export type HeroV2Scene = (typeof HERO_V2_SCENES)[number];\n\n` +
    `/**\n * Per scene derived so far: the SHA-256 of its high-resolution master, its sky extension above the master (L5: SHA-256 of the 4637 x ${SKY_HEIGHT} RGB source and the\n * zenith colour the hero takes above it), the file of the picture and of the extension per width under /hero/v2/ (named by content) and their size in bytes.\n */\n` +
    `export const HERO_V2_SCENE_ASSETS = ${JSON.stringify(ordered, null, 2)} as const;\n`,
);
console.log(`manifest: ${Object.keys(ordered).join(', ')} (processed now: ${done.join(', ')})`);
