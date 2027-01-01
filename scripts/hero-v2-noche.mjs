#!/usr/bin/env node
/**
 * Hero V2 night pipeline (Cielo Vivo V2, PR 05): the Milky Way texture, the mask of the painted clouds and the 22 twinkling stars of the partial night.
 *
 *   node scripts/hero-v2-noche.mjs
 *
 * PORTED FROM the lab's hero-lab/cielo-v2/cielo-profundo/capas.cjs (read only, in the plan worktree), line by line and with the same generator, so the same seed gives the same sky:
 *  1. the stars: local maxima of the luminance of the lab's fixed night sky (`noche-parcial-fondo.png`, 4637 x 1099) that stand 29 levels above the four samples 6 px away and are the top of their 7 x 7
 *     window (96 candidates); 22 of them (23 %) are picked by shuffling with the seed 74109's generator (a linear congruential one) and keeping the first round(96 x .23).
 *  2. the band (`polvo`): the lab's multiscale noise along the artistic axis x = 1110 + 0.80 y (NOT an ephemeris), two dust lanes, fading out by y 990. The lab made it 4637 x 1099 with content only at x < 3100 and
 *     y < 990; only that rectangle is computed and written (WebP quality 68, the lab's; the rest of the lab's image is black, so cropping loses nothing), at the lab's position (0, 0) of the master.
 *  3. D1, the painted clouds until PR 06: the master already carries its clouds, so the band and the twinkle must not show through them. The lab's cloud layer (`noche-parcial-nubes.png`, 3988 wide, repeated from
 *     x 0: the lab's own rule in capas.cjs, and the only offset at which the lab composite matches the V2 master) gives their alpha. The mask is (1 - alpha) over the band's rectangle reduced 5 x (620 x 198,
 *     soft like the clouds) as the alpha of a white WebP, used as a CSS mask on the band; each star gets the share of its 7 x 7 disc (radius 3) that the clouds leave open, so the twinkle is weighed by the same layer.
 *  4. the brightness is recalibrated on the V2 master (the approved HD one, reduced to 4637 x 2608): the positions agree with the lab's within 1 px but the levels do not, so each star takes the top of its
 *     3 x 3 neighbourhood there, and its own `v` (peak) and `bg` (the top of the four samples 6 px away).
 * Writes public/hero/v2/noche/ (content-hashed names) and src/lib/hero-v2-night-data.ts, with the SHA-256 of every input and output. The lab's 2.1 MB PNG does not enter the repo.
 */
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT_DIR = path.join(ROOT, 'public', 'hero', 'v2', 'noche');
const DATA = path.join(ROOT, 'src', 'lib', 'hero-v2-night-data.ts');
/** The workspace root is two levels above a worktree of the repo (`<workspace>/.worktrees/<branch>`), and the repo itself when it sits in the workspace (as scripts/hero-v2-assets.mjs). */
const WORKSPACE = existsSync(path.join(ROOT, '..', '..', '.atl')) ? path.resolve(ROOT, '..', '..') : path.resolve(ROOT, '..');
const LAB = path.join(WORKSPACE, '.worktrees', 'cielo-vivo-v2-plan', '.atl', 'cielo-vivo-v2', 'encaje-estatico', 'prueba-02', 'panorama', 'alejamiento-10', 'escritorio', 'animado');
const SKY_FILE = path.join(LAB, 'noche-parcial-fondo.png');
const CLOUDS_FILE = path.join(LAB, 'noche-parcial-nubes.png');
const MASTER_FILE = path.join(WORKSPACE, '.atl', 'cielo-vivo-v2-calidad', 'escenas', 'noche-parcial-hd.png');

const W = 4637;
const H = 1099;
const MASTER_H = 2608;
const CLOUDS_W = 3988;
const SEED = 74109;
const CONTENT = { width: 3100, height: 990 };
const MASK_SCALE = 5;
const WEBP_QUALITY = 68;
const STAR_DISC = 3;

const sha = (buffer) => createHash('sha256').update(buffer).digest('hex');
const short = (buffer) => sha(buffer).slice(0, 8);

// The lab's generator and noise (capas.cjs), unchanged.
let state = SEED;
const rand = () => (state = (Math.imul(1664525, state) + 1013904223) >>> 0) / 4294967296;
const r = Float32Array.from({ length: 65536 }, rand);
const fade = (v) => v * v * (3 - 2 * v);
const sat = (x) => Math.min(1, Math.max(0, x));
function noise(x, y) {
  const i = Math.floor(x), j = Math.floor(y), u = fade(x - i), v = fade(y - j);
  const a = (j & 255) * 256, b = ((j + 1) & 255) * 256, l = i & 255, k = (i + 1) & 255;
  return (r[a + l] * (1 - u) + r[a + k] * u) * (1 - v) + (r[b + l] * (1 - u) + r[b + k] * u) * v;
}

for (const file of [SKY_FILE, CLOUDS_FILE, MASTER_FILE]) if (!existsSync(file)) throw new Error(`input not found (read only, outside the repo): ${file}`);

// 1. The candidates and the 22 chosen.
const sky = await sharp(SKY_FILE).greyscale().raw().toBuffer();
const candidates = [];
for (let y = 7; y < 920; y++) for (let x = 7; x < W - 7; x++) {
  const i = y * W + x, v = sky[i];
  if (v < 50 || v > 223 || v <= sky[i - 1] || v < sky[i + 1] || v <= sky[i - W] || v < sky[i + W]) continue;
  const bg = Math.max(sky[i - 6], sky[i + 6], sky[i - 6 * W], sky[i + 6 * W]);
  if (v - bg < 29) continue;
  let peak = true;
  for (let j = -3; j <= 3; j++) for (let k = -3; k <= 3; k++) if (sky[i + j * W + k] > v) peak = false;
  if (peak && !candidates.slice(-18).some(([a, b]) => Math.hypot(x - a, y - b) < 7)) candidates.push([x, y, v, bg]);
}
const chosen = candidates.map((s) => [rand(), s]).sort((a, b) => a[0] - b[0]).slice(0, Math.round(candidates.length * 0.23)).map(([, s]) => s);
if (candidates.length !== 96 || chosen.length !== 22) throw new Error(`expected 96 candidates and 22 stars, got ${candidates.length} and ${chosen.length}`);

// 2. The band, only its useful rectangle (the same loops, so the same draws of the generator).
const texture = Buffer.alloc(CONTENT.width * CONTENT.height);
for (let y = 0; y < CONTENT.height; y++) for (let x = 0; x < CONTENT.width; x++) {
  const a = (x - 1110) * 0.78 - y * 0.625, b = (x - 1110) * 0.625 + y * 0.78;
  const warp = 110 * (noise(b / 391, a / 345) - 0.5) + 42 * (noise(a / 66, b / 132) - 0.5);
  const u = a + warp;
  const broad = Math.exp((-u * u) / 152000);
  if (broad < 0.001) continue;
  const fine = noise(a / 18, b / 24) * 0.34 + noise(a / 6, b / 8) * 0.25 + noise(a / 2, b / 3) * 0.2 + rand() * 0.21;
  const grain = 0.25 + noise(a / 84, b / 145) * 0.68 + noise(a / 176, b / 193) * 0.46;
  const split = u + 40 * Math.sin(b / 105) + 70 * (fine - 0.5);
  const dust = 1 - 0.86 * Math.exp((-split * split) / 3400) - 0.34 * Math.exp(-((split - 128) ** 2) / 1200);
  const core = Math.exp((-u * u) / 37700);
  const veil = (broad * 0.32 + core * 0.58) * grain * (0.36 + 1.18 * fine) * dust;
  const flecks = rand() > 0.973 ? rand() * 0.48 : 0;
  texture[y * CONTENT.width + x] = Math.round(255 * sat((veil + flecks * broad) * fade(sat((990 - y) / 290))));
}
const galaxy = await sharp(texture, { raw: { width: CONTENT.width, height: CONTENT.height, channels: 1 } }).webp({ quality: WEBP_QUALITY }).toBuffer();

// 3. The painted clouds (D1): the lab layer's alpha, repeated from x 0 over the master's columns.
const clouds = await sharp(CLOUDS_FILE).extractChannel('alpha').raw().toBuffer();
const cloudAlpha = (x, y) => clouds[y * CLOUDS_W + (x % CLOUDS_W)];
const open = Buffer.alloc(CONTENT.width * CONTENT.height);
for (let y = 0; y < CONTENT.height; y++) for (let x = 0; x < CONTENT.width; x++) open[y * CONTENT.width + x] = 255 - cloudAlpha(x, y);
const openSmall = await sharp(open, { raw: { width: CONTENT.width, height: CONTENT.height, channels: 1 } }).resize(CONTENT.width / MASK_SCALE, CONTENT.height / MASK_SCALE, { kernel: 'lanczos3' }).raw().toBuffer();
const mask = await sharp(Buffer.alloc(openSmall.length * 3, 255), { raw: { width: CONTENT.width / MASK_SCALE, height: CONTENT.height / MASK_SCALE, channels: 3 } })
  .joinChannel(openSmall, { raw: { width: CONTENT.width / MASK_SCALE, height: CONTENT.height / MASK_SCALE, channels: 1 } })
  .webp({ quality: 50, alphaQuality: 60, effort: 6 })
  .toBuffer();

// 4. The V2 master, reduced to the system of the lab's sky (4637 x 2608; only its top 1099 rows matter).
const master = await sharp(MASTER_FILE, { limitInputPixels: false }).removeAlpha().resize(W, MASTER_H, { kernel: 'lanczos3' }).extract({ left: 0, top: 0, width: W, height: H }).greyscale().raw().toBuffer();
const stars = chosen.map(([labX, labY]) => {
  let x = labX, y = labY, v = -1;
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (master[(labY + dy) * W + labX + dx] > v) { v = master[(labY + dy) * W + labX + dx]; x = labX + dx; y = labY + dy; }
  const i = y * W + x;
  const bg = Math.max(master[i - 6], master[i + 6], master[i - 6 * W], master[i + 6 * W]);
  let seen = 0, total = 0;
  for (let dy = -STAR_DISC; dy <= STAR_DISC; dy++) for (let dx = -STAR_DISC; dx <= STAR_DISC; dx++) if (dx * dx + dy * dy <= STAR_DISC * STAR_DISC) { seen += 255 - cloudAlpha(x + dx, y + dy); total += 255; }
  return [x, y, v, bg, Math.round((seen / total) * 100) / 100];
}).sort((a, b) => a[1] - b[1] || a[0] - b[0]);

// Files: content-hashed names; the previous ones of this folder go.
await mkdir(OUT_DIR, { recursive: true });
for (const entry of await readdir(OUT_DIR, { withFileTypes: true })) if (entry.isFile()) await rm(path.join(OUT_DIR, entry.name));
const galaxyName = `via-lactea.${short(galaxy)}.webp`;
const maskName = `nubes-mascara.${short(mask)}.webp`;
await writeFile(path.join(OUT_DIR, galaxyName), galaxy);
await writeFile(path.join(OUT_DIR, maskName), mask);

const [skySha, cloudsSha, masterSha] = await Promise.all([readFile(SKY_FILE), readFile(CLOUDS_FILE), readFile(MASTER_FILE)].map(async (p) => sha(await p)));
const rows = stars.map((s) => `  [${s.join(', ')}],`).join('\n');
await writeFile(
  DATA,
  `// Generated by scripts/hero-v2-noche.mjs (PR 05): do not edit. See that script for what each number is and how it was measured.

/** The Milky Way (N2) and the mask of the painted clouds (D1, until PR 06), both in public/hero/v2/ and placed at (x, y) of the 4637 x 2608 master, \`width\` x \`height\` master pixels. */
export const NIGHT_GALAXY = {
  file: 'noche/${galaxyName}',
  mask: 'noche/${maskName}',
  x: 0,
  y: 0,
  width: ${CONTENT.width},
  height: ${CONTENT.height},
  bytes: ${galaxy.length},
  maskBytes: ${mask.length},
  sha256: '${sha(galaxy)}',
  maskSha256: '${sha(mask)}',
} as const;

/** One painted star: master x and y (integer pixels), its peak level \`v\` and the top level of the four samples 6 px away \`bg\` (both measured on the V2 master), and the share 0..1 of it the painted clouds leave open. */
export type NightStar = readonly [x: number, y: number, v: number, bg: number, open: number];

/** The 22 stars that twinkle: seed ${SEED} among ${candidates.length} candidates. */
export const NIGHT_STARS: readonly NightStar[] = [
${rows}
];

export const NIGHT_SOURCES = {
  seed: ${SEED},
  candidates: ${candidates.length},
  skySha256: '${skySha}',
  cloudsSha256: '${cloudsSha}',
  masterSha256: '${masterSha}',
} as const;
`,
);
console.log(`${candidates.length} candidates, ${chosen.length} stars`);
console.log(`${galaxyName}  ${galaxy.length} B (${(galaxy.length / 1024).toFixed(1)} KB)`);
console.log(`${maskName}  ${mask.length} B`);
console.log(stars.map((s) => s.join(' ')).join('\n'));
