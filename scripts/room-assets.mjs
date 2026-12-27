#!/usr/bin/env node
/**
 * Room asset pipeline (habitación del palafito amarillo, T1a): the owner's four painted walls, the two window views and the four showcase objects
 * -> AVIF + WebP in public/interior/habitacion/ and the manifest src/lib/room-walls.ts (files, sizes, blur placeholders and measured zones).
 *
 *   node scripts/room-assets.mjs
 *   node scripts/room-assets.mjs <dir>     (or ROOM_SOURCE_DIR=<dir>; default ../Imagenes/habitacion from this repo, read only)
 *
 * Inputs (outside the frontend, never published): `01 - Frente.png`, `02 - Izquierda.png`, `03 - Derecha.png`, `04 - Salida.png` (5376 x 3024, 16:9),
 * `05 - Ventana dia.png`, `06 - Ventana noche.png` (5376 x 3024) and the objects `07 - ERP Solutions.png` ... `10 - Este portafolio.png` (1254 x 1254 on magenta).
 *
 * Outputs (names carry the first 8 hex of the SHA-256 of the file, like the kitchen, so next.config.ts serves them immutable):
 *  - <face>-<width>.<hash>.{avif,webp}  per wall at 960, 1600, 2560 and 3840 px (16:9 kept: the 3D box textures the faces as they are). The magenta
 *    zones of the walls are transparent (see KEY): front = the four window panes and the notebook screen, left = the photo frame, right = the empty shelf.
 *  - ventana-dia-<faceWidth> / ventana-noche-<faceWidth>: the views of 05 and 06, cover-cropped (centred) to the aspect of the window rect and scaled like
 *    the face of that width; they go BEHIND the front face at ROOM_WINDOW.rect.
 *  - techo-<width> / piso-<width>: tiles for the box's ceiling and floor, built from the walls' own strips exactly like the kitchen (CEILING, FLOOR).
 *  - objeto-<slug>-<width>: the showcase objects keyed out of the magenta, trimmed to their alpha box, at 320 and 640 px (never enlarged).
 *  - the manifest also has a ~24 px wide blur placeholder per face (WebP data URL; the keyed zones are filled with CUT_COLOR, never magenta) and the
 *    measured zones, in source pixels and in % of the face (the unit the kitchen box already uses).
 *
 * Measured strips (grid overlays of the full-size masters, about +-6 px): the ceiling strip (beams and ledger, down to where the wall planks start) ends at
 * y ~212 on the four walls (front ~215); the floor starts under the skirting at y ~2665-2680 (left, front, exit) and ~2620 on the right (the bookcase plinth).
 * The ceiling tile is the clean plank gap between two beams of the right wall (CEILING.box); the floor tile the rows of the right wall's floor under the
 * chair's wheels (FLOOR.y0), the only wall whose floor strip has full-width clean rows (the exit wall has its rug down to y ~2930, the left wall the bed).
 *
 * KEY (magenta #FF00FF, S1/criterion 2). `s = min(r, b) - g` is 255 on the pure key and <= ~0 on the paint next to it (wood, brass, bezel). The zones are
 * the connected areas of s >= KEY.full (all of them are exact #FF00FF in today's masters); a band of KEY.band px around them is unmixed: the key share
 * k = (s - KEY.low) / (KEY.full - KEY.low) becomes the transparency and the colour is recovered as (C - k * magenta) / (1 - k), then any magenta cast left
 * (min(r, b) > g) is removed. Fully keyed pixels get CUT_COLOR (alpha 0) so neither the resize (premultiplied) nor the lossy encoders can bleed pink.
 * The objects are keyed the same way over the whole picture (their holes, between the chains and the stilts, are key too).
 */
import { createHash } from 'node:crypto';
import { mkdir, readdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT_DIR = path.join(ROOT, 'public', 'interior', 'habitacion');
const MANIFEST = path.join(ROOT, 'src', 'lib', 'room-walls.ts');
const DEFAULT_SOURCE = path.resolve(ROOT, '..', 'Imagenes', 'habitacion');
const PUBLIC_PATH = '/interior/habitacion/';

const MASTER = { width: 5376, height: 3024 };
const FACE_FILES = { frente: '01 - Frente.png', izquierda: '02 - Izquierda.png', derecha: '03 - Derecha.png', salida: '04 - Salida.png' };
const VIEW_FILES = { dia: '05 - Ventana dia.png', noche: '06 - Ventana noche.png' };
/** D-d: one object per published project, fixed map slug -> painting. `project` is the live slug of «ERP Solutions» in Strapi (2026-12-27). */
const OBJECT_FILES = {
  project: '07 - ERP Solutions.png',
  'prototipo-saas-multi-tenant': '08 - SaaS multi-tenant.png',
  'selgesur-sitio-web-empresarial': '09 - Selgesur.png',
  'este-portafolio': '10 - Este portafolio.png',
};
const WIDTHS = [960, 1600, 2560, 3840];
const OBJECT_WIDTHS = [320, 640];
const HASH_LENGTH = 8;

/** Same qualities as the kitchen (scripts/kitchen-assets.mjs): AVIF q62 4:2:0, WebP q80; the alpha of the cut-outs is kept at full quality in WebP. */
const AVIF = { quality: 62, effort: 6, chromaSubsampling: '4:2:0' };
const WEBP = { quality: 80, effort: 6, smartSubsample: true, alphaQuality: 100 };
const PLACEHOLDER = { width: 24, quality: 60 };

/** Magenta key, see the header. `minArea`: a zone has at least this many key pixels (the smallest, the photo frame, has ~64 000). */
const KEY = { full: 240, low: 10, band: 6, opaqueBelow: 0.04, clearAbove: 0.92, minArea: 500 };
/** Colour under the keyed zones (invisible; dark and flat so the encoder spends nothing there and no edge can turn pink). */
const CUT_COLOR = [40, 30, 24];
/** Extra source px around the panes for the view layer (it must reach under the anti-aliased edge of the glass). */
const WINDOW_PAD = 6;
/** Zones expected per face, in the order they are named (front: the panes top-left, top-right, bottom-left, bottom-right, then the screen below them). */
const EXPECTED_ZONES = { frente: 5, izquierda: 1, derecha: 1, salida: 0 };

/** Ceiling: the clean plank gap between two beams of 03 - Derecha (x 2545-2910, above the ledger seam at y ~160). */
const CEILING = { file: 'derecha', box: [2545, 4, 2910, 160], width: 1600 };
/** Floor: the clean rows of the floor strip of 03 - Derecha (below the chair's wheels, y ~2796), full width. */
const FLOOR = { file: 'derecha', y0: 2816, widths: [1600, 2560], blur: 120 };

const sha8 = (buffer) => createHash('sha256').update(buffer).digest('hex').slice(0, HASH_LENGTH);
const rawOf = (image, channels) => ({ raw: { width: image.width, height: image.height, channels } });

async function loadRaw(file) {
  const { data, info } = await sharp(file).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height, channels: 3 };
}

/** Encodes `pipeline` as AVIF and WebP, writes both under their content hash and returns the file names (copied from kitchen-assets.mjs). */
async function writeBoth(pipeline, stem, outDir, bytes) {
  const files = {};
  for (const [format, options] of [['avif', AVIF], ['webp', WEBP]]) {
    const encoded = await (format === 'avif' ? pipeline.clone().avif(options) : pipeline.clone().webp(options)).toBuffer();
    const file = `${stem}.${sha8(encoded)}.${format}`;
    await writeFile(path.join(outDir, file), encoded);
    bytes[file] = encoded.length;
    files[format] = file;
  }
  return files;
}

const percent = (value, total) => Number(((value / total) * 100).toFixed(3));
const rectOf = ([x0, y0, x1, y1], size = MASTER) => ({ x: percent(x0, size.width), y: percent(y0, size.height), w: percent(x1 - x0, size.width), h: percent(y1 - y0, size.height) });
const pointOf = ([x, y]) => ({ x: percent(x, MASTER.width), y: percent(y, MASTER.height) });

const keyScore = (data, i) => Math.min(data[i], data[i + 2]) - data[i + 1];

/** Chebyshev dilation of a 0/1 mask by `radius` (separable max filter). */
function dilate(mask, width, height, radius) {
  const pass = (src, horizontal) => {
    const out = new Uint8Array(src.length);
    const [outer, inner] = horizontal ? [height, width] : [width, height];
    for (let a = 0; a < outer; a++) {
      let count = 0;
      const at = (b) => (horizontal ? a * width + b : b * width + a);
      for (let b = 0; b < Math.min(radius, inner); b++) count += src[at(b)];
      for (let b = 0; b < inner; b++) {
        if (b + radius < inner) count += src[at(b + radius)];
        if (b - radius - 1 >= 0) count -= src[at(b - radius - 1)];
        if (count) out[at(b)] = 1;
      }
    }
    return out;
  };
  return pass(pass(mask, true), false);
}

/** Connected areas (4-neighbour) of the mask with at least `minArea` pixels: bounding box [x0, y0, x1, y1) and corner quad (tl, tr, br, bl). */
function components(mask, width, height, minArea) {
  const seen = new Uint8Array(mask.length);
  const stack = new Int32Array(mask.length);
  const found = [];
  for (let start = 0; start < mask.length; start++) {
    if (!mask[start] || seen[start]) continue;
    let top = 0;
    stack[top++] = start;
    seen[start] = 1;
    let n = 0, x0 = width, y0 = height, x1 = -1, y1 = -1;
    const corner = { tl: [0, 0, Infinity], tr: [0, 0, -Infinity], br: [0, 0, -Infinity], bl: [0, 0, Infinity] };
    while (top) {
      const i = stack[--top];
      const x = i % width;
      const y = (i - x) / width;
      n++;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      if (x + y < corner.tl[2]) corner.tl = [x, y, x + y];
      if (x + y > corner.br[2]) corner.br = [x + 1, y + 1, x + y];
      if (x - y > corner.tr[2]) corner.tr = [x + 1, y, x - y];
      if (x - y < corner.bl[2]) corner.bl = [x, y + 1, x - y];
      const neighbours = [x > 0 ? i - 1 : -1, x < width - 1 ? i + 1 : -1, y > 0 ? i - width : -1, y < height - 1 ? i + width : -1];
      for (const j of neighbours) {
        if (j < 0 || seen[j] || !mask[j]) continue;
        seen[j] = 1;
        stack[top++] = j;
      }
    }
    if (n >= minArea) found.push({ area: n, box: [x0, y0, x1 + 1, y1 + 1], quad: [corner.tl, corner.tr, corner.br, corner.bl].map(([x, y]) => [x, y]) });
  }
  return found;
}

/**
 * Keys the magenta out of an RGB image (see KEY in the header). `zonesOnly`: the band is built around the key areas of at least KEY.minArea pixels
 * (the walls); otherwise around every key pixel (the objects). Returns the RGBA buffer, the zones and how many pixels were cleared / unmixed.
 */
export function keyMagenta(image, { zonesOnly }) {
  const { data, width, height } = image;
  const count = width * height;
  const full = new Uint8Array(count);
  for (let p = 0; p < count; p++) if (keyScore(data, p * 3) >= KEY.full) full[p] = 1;
  const zones = components(full, width, height, zonesOnly ? KEY.minArea : 1);
  let seeds = full;
  if (zonesOnly) {
    seeds = new Uint8Array(count);
    for (const { box: [x0, y0, x1, y1] } of zones) for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) if (full[y * width + x]) seeds[y * width + x] = 1;
  }
  const band = dilate(seeds, width, height, KEY.band);
  const rgba = Buffer.alloc(count * 4);
  let cleared = 0;
  let unmixed = 0;
  for (let p = 0; p < count; p++) {
    const s = p * 3;
    const o = p * 4;
    let r = data[s], g = data[s + 1], b = data[s + 2], a = 255;
    if (band[p]) {
      const k = Math.max(0, Math.min(1, (keyScore(data, s) - KEY.low) / (KEY.full - KEY.low)));
      if (k >= KEY.clearAbove) {
        [r, g, b] = CUT_COLOR;
        a = 0;
        cleared++;
      } else {
        if (k > KEY.opaqueBelow) {
          r = (r - k * 255) / (1 - k);
          g = g / (1 - k);
          b = (b - k * 255) / (1 - k);
          a = Math.round(255 * (1 - k));
          unmixed++;
        }
        const cast = Math.min(r, b) - g;
        if (cast > 0) { r -= cast; b -= cast; }
        r = Math.max(0, Math.min(255, Math.round(r)));
        g = Math.max(0, Math.min(255, Math.round(g)));
        b = Math.max(0, Math.min(255, Math.round(b)));
      }
    }
    rgba[o] = r; rgba[o + 1] = g; rgba[o + 2] = b; rgba[o + 3] = a;
  }
  return { rgba, zones, cleared, unmixed };
}

/** Names the front's five zones: the four panes (two rows of two, read top-left to bottom-right) and the screen (the one below the window). */
function nameZones(name, zones) {
  if (zones.length !== EXPECTED_ZONES[name]) throw new Error(`${name}: ${zones.length} magenta zones, expected ${EXPECTED_ZONES[name]} (${JSON.stringify(zones.map((z) => z.box))})`);
  if (name === 'izquierda') return { photo: zones[0] };
  if (name === 'derecha') return { shelf: zones[0] };
  if (name !== 'frente') return {};
  const byTop = [...zones].sort((a, b) => a.box[1] - b.box[1]);
  const screen = byTop[4];
  const panes = byTop.slice(0, 4).sort((a, b) => (Math.abs(a.box[1] - b.box[1]) > 200 ? a.box[1] - b.box[1] : a.box[0] - b.box[0]));
  return { panes, screen };
}

const zoneOf = (face, zone) => ({ face, source: zone.box, rect: rectOf(zone.box), quad: zone.quad.map(pointOf) });

async function buildFaces(sourceDir, outDir, bytes) {
  const faces = {};
  const zones = {};
  const keyed = {};
  for (const [name, file] of Object.entries(FACE_FILES)) {
    const image = await loadRaw(path.join(sourceDir, file));
    if (image.width !== MASTER.width || image.height !== MASTER.height) throw new Error(`${file}: ${image.width}x${image.height}, expected ${MASTER.width}x${MASTER.height}`);
    const { rgba, zones: found, cleared, unmixed } = keyMagenta(image, { zonesOnly: true });
    const named = nameZones(name, found);
    keyed[name] = { cleared, unmixed };
    if (named.panes) {
      const box = [Math.min(...named.panes.map((z) => z.box[0])), Math.min(...named.panes.map((z) => z.box[1])), Math.max(...named.panes.map((z) => z.box[2])), Math.max(...named.panes.map((z) => z.box[3]))];
      zones.window = { face: name, source: box, rect: rectOf(box), panes: named.panes.map((z) => zoneOf(name, z)) };
      zones.screen = zoneOf(name, named.screen);
    }
    if (named.photo) zones.photo = zoneOf(name, named.photo);
    if (named.shelf) zones.shelf = zoneOf(name, named.shelf);
    const hasAlpha = found.length > 0;
    const variants = [];
    for (const width of WIDTHS) {
      const height = Math.round((MASTER.height * width) / MASTER.width);
      const source = hasAlpha ? sharp(rgba, rawOf(image, 4)) : sharp(image.data, rawOf(image, 3));
      const files = await writeBoth(source.resize(width, height, { kernel: 'lanczos3' }), `${name}-${width}`, outDir, bytes);
      variants.push({ width, height, ...files });
    }
    // The placeholder never shows the key: the zones are flattened onto CUT_COLOR.
    const tinySource = hasAlpha ? sharp(rgba, rawOf(image, 4)).flatten({ background: { r: CUT_COLOR[0], g: CUT_COLOR[1], b: CUT_COLOR[2] } }) : sharp(image.data, rawOf(image, 3));
    const tiny = await tinySource.resize(PLACEHOLDER.width).webp({ quality: PLACEHOLDER.quality, effort: 6 }).toBuffer();
    faces[name] = { variants, blur: `data:image/webp;base64,${tiny.toString('base64')}` };
    console.log(`face ${name}: ${variants.map((v) => v.width).join('/')}, zones ${found.length}, cleared ${cleared}, unmixed ${unmixed}`);
  }
  return { faces, zones, keyed };
}

/** The two views behind the window: each one cover-cropped (centred) to the padded pane rect's aspect and scaled like the face of each width. */
async function buildWindow(sourceDir, windowZone, outDir, bytes) {
  const [x0, y0, x1, y1] = windowZone.source;
  const box = [x0 - WINDOW_PAD, y0 - WINDOW_PAD, x1 + WINDOW_PAD, y1 + WINDOW_PAD];
  const views = {};
  for (const [id, file] of Object.entries(VIEW_FILES)) {
    const source = path.join(sourceDir, file);
    const meta = await sharp(source).metadata();
    if (meta.width !== MASTER.width || meta.height !== MASTER.height) throw new Error(`${file}: ${meta.width}x${meta.height}, expected ${MASTER.width}x${MASTER.height}`);
    const variants = [];
    for (const faceWidth of WIDTHS) {
      const scale = faceWidth / MASTER.width;
      const width = Math.round((box[2] - box[0]) * scale);
      const height = Math.round((box[3] - box[1]) * scale);
      const pipeline = sharp(source).removeAlpha().resize(width, height, { fit: 'cover', position: 'centre', kernel: 'lanczos3' });
      const files = await writeBoth(pipeline, `ventana-${id}-${faceWidth}`, outDir, bytes);
      variants.push({ faceWidth, width, height, ...files });
    }
    views[id] = variants;
  }
  return { rect: rectOf(box), sourceBox: box, day: views.dia, night: views.noche };
}

/* ---- Ceiling and floor: the kitchen's method (scripts/kitchen-assets.mjs), copied because it does not export these helpers. ---- */

/** A horizontally seamless copy of a strip: near the two edges the strip shifted by half its width takes over (smoothstep over 12 % of the width). */
function seamless(strip) {
  const { width, height, data } = strip;
  const out = Buffer.alloc(data.length);
  const band = width * 0.12;
  for (let x = 0; x < width; x++) {
    const d = Math.min(x, width - 1 - x);
    const t = Math.min(1, d / band);
    const a = t * t * (3 - 2 * t);
    const x2 = (x + (width >> 1)) % width;
    for (let y = 0; y < height; y++) for (let c = 0; c < 3; c++) out[(y * width + x) * 3 + c] = Math.round(data[(y * width + x) * 3 + c] * a + data[(y * width + x2) * 3 + c] * (1 - a));
  }
  return { data: out, width, height, channels: 3 };
}

/** Evens out the lighting of a strip that wraps sideways (the lamp patches on the floor): each pixel scaled by mean colour / wide local average. */
async function flatten(strip, sigma) {
  const { width, height, data } = strip;
  const png = await sharp(data, rawOf(strip, 3)).png().toBuffer();
  const wide = await sharp({ create: { width: width * 3, height, channels: 3, background: { r: 0, g: 0, b: 0 } } })
    .composite([0, 1, 2].map((i) => ({ input: png, left: i * width, top: 0 })))
    .png()
    .toBuffer();
  const blurred = await sharp(wide).blur(sigma).extract({ left: width, top: 0, width, height }).raw().toBuffer();
  const mean = [0, 0, 0];
  for (let i = 0; i < data.length; i++) mean[i % 3] += data[i] / (width * height);
  const out = Buffer.alloc(data.length);
  for (let i = 0; i < data.length; i++) out[i] = Math.max(0, Math.min(255, Math.round((data[i] * mean[i % 3]) / Math.max(1, blurred[i]))));
  return { data: out, width, height, channels: 3 };
}

/** Rows of a stack of strips (each vertically flipped when `flip`), shifted sideways by `shift` px (wrapping). */
async function stackStrips(strips, width) {
  const parts = [];
  let height = 0;
  for (const { image, flip, shift } of strips) {
    const buffer = await sharp(image.data, rawOf(image, 3)).resize(width).raw().toBuffer({ resolveWithObject: true });
    let data = buffer.data;
    const h = buffer.info.height;
    if (shift) {
      const shifted = Buffer.alloc(data.length);
      const s = Math.round((shift * width) % width);
      for (let y = 0; y < h; y++) for (let x = 0; x < width; x++) for (let c = 0; c < 3; c++) shifted[(y * width + ((x + s) % width)) * 3 + c] = data[(y * width + x) * 3 + c];
      data = shifted;
    }
    let pipeline = sharp(data, { raw: { width, height: h, channels: 3 } });
    if (flip) pipeline = pipeline.flip();
    parts.push({ input: await pipeline.png().toBuffer(), left: 0, top: height });
    height += h;
  }
  return { pipeline: sharp({ create: { width, height, channels: 3, background: { r: 0, g: 0, b: 0 } } }).composite(parts).removeAlpha(), width, height };
}

async function buildCeiling(sourceDir, outDir, bytes) {
  const master = await loadRaw(path.join(sourceDir, FACE_FILES[CEILING.file]));
  const [x0, y0, x1, y1] = CEILING.box;
  const gap = await sharp(master.data, rawOf(master, 3)).extract({ left: x0, top: y0, width: x1 - x0, height: y1 - y0 }).raw().toBuffer({ resolveWithObject: true });
  const w = gap.info.width;
  const h = gap.info.height;
  const gapPng = await sharp(gap.data, { raw: { width: w, height: h, channels: 3 } }).png().toBuffer();
  const flipH = await sharp(gapPng).flop().png().toBuffer();
  const flipV = await sharp(gapPng).flip().png().toBuffer();
  const flipHV = await sharp(gapPng).flip().flop().png().toBuffer();
  // 2 x 2 mirror: seamless in both directions by construction.
  const tile = sharp({ create: { width: w * 2, height: h * 2, channels: 3, background: { r: 0, g: 0, b: 0 } } })
    .composite([{ input: gapPng, left: 0, top: 0 }, { input: flipH, left: w, top: 0 }, { input: flipV, left: 0, top: h }, { input: flipHV, left: w, top: h }])
    .removeAlpha();
  const native = await tile.png().toBuffer();
  const height = Math.round((h * 2 * CEILING.width) / (w * 2));
  const files = await writeBoth(sharp(native).resize(CEILING.width, height, { kernel: 'lanczos3' }), `techo-${CEILING.width}`, outDir, bytes);
  return { sourceBox: CEILING.box, nativeWidth: w * 2, variants: [{ width: CEILING.width, height, ...files }] };
}

async function buildFloor(sourceDir, outDir, bytes) {
  const master = await loadRaw(path.join(sourceDir, FACE_FILES[FLOOR.file]));
  const height = master.height - FLOOR.y0;
  const strip = await sharp(master.data, rawOf(master, 3)).extract({ left: 0, top: FLOOR.y0, width: master.width, height }).raw().toBuffer();
  const base = await flatten(seamless({ data: strip, width: master.width, height }), FLOOR.blur);
  const variants = [];
  for (const width of FLOOR.widths) {
    // Four stripes (the strip, its mirror, the mirror shifted by a third, the shifted strip): seamless vertically and not one repeated board row.
    const { pipeline, height: tileHeight } = await stackStrips([{ image: base }, { image: base, flip: true }, { image: base, flip: true, shift: 1 / 3 }, { image: base, shift: 1 / 3 }], width);
    const files = await writeBoth(pipeline, `piso-${width}`, outDir, bytes);
    variants.push({ width, height: tileHeight, ...files });
  }
  return { sourceRows: [FLOOR.y0, master.height], variants };
}

/** Alpha bounding box [x0, y0, x1, y1) of an RGBA buffer: the pixels over `threshold`. */
function alphaBox(rgba, width, height, threshold) {
  let x0 = width, y0 = height, x1 = -1, y1 = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (rgba[(y * width + x) * 4 + 3] <= threshold) continue;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
  }
  if (x1 < 0) throw new Error(`no pixel over alpha ${threshold}`);
  return [x0, y0, x1 + 1, y1 + 1];
}

async function buildObjects(sourceDir, outDir, bytes) {
  const objects = {};
  for (const [slug, file] of Object.entries(OBJECT_FILES)) {
    const image = await loadRaw(path.join(sourceDir, file));
    const { rgba, cleared } = keyMagenta(image, { zonesOnly: false });
    if (!cleared) throw new Error(`${file}: no magenta background found`);
    const box = alphaBox(rgba, image.width, image.height, 8);
    const [x0, y0, x1, y1] = box;
    const trimmedWidth = x1 - x0;
    const trimmedHeight = y1 - y0;
    const trimmed = await sharp(rgba, rawOf(image, 4)).extract({ left: x0, top: y0, width: trimmedWidth, height: trimmedHeight }).png().toBuffer();
    const variants = [];
    for (const wanted of OBJECT_WIDTHS) {
      const width = Math.min(wanted, trimmedWidth);
      if (variants.some((v) => v.width === width)) continue;
      const height = Math.round((trimmedHeight * width) / trimmedWidth);
      const files = await writeBoth(sharp(trimmed).resize(width, height, { kernel: 'lanczos3' }), `objeto-${slug}-${width}`, outDir, bytes);
      variants.push({ width, height, ...files });
    }
    objects[slug] = { source: file, sourceBox: box, aspect: Number((trimmedWidth / trimmedHeight).toFixed(4)), variants };
    console.log(`object ${slug}: box ${JSON.stringify(box)}, ${variants.map((v) => `${v.width}x${v.height}`).join(' ')}`);
  }
  return objects;
}

function manifestSource({ faces, zones, windowView, ceiling, floor, objects }) {
  const json = (value) => JSON.stringify(value, null, 2);
  return (
    `// Generated by scripts/room-assets.mjs (node scripts/room-assets.mjs). Do not edit by hand.\n` +
    `// Rects and points are in % of the face (x, y = top left; w, h = size); \`source\` boxes are [x0, y0, x1, y1) in pixels of the 5376 x 3024 masters.\n\n` +
    `/** Folder (under public/) of every file named below; the names carry their content hash, so they are served immutable. */\nexport const ROOM_BASE_PATH = '${PUBLIC_PATH}';\n\n` +
    `export type RoomFaceName = 'frente' | 'izquierda' | 'derecha' | 'salida';\nexport type RoomRect = { readonly x: number; readonly y: number; readonly w: number; readonly h: number };\n` +
    `export type RoomPoint = { readonly x: number; readonly y: number };\n` +
    `/** One size of a picture: its intrinsic pixels and the file per format (AVIF first, WebP as the fallback). */\n` +
    `export type RoomVariant = { readonly width: number; readonly height: number; readonly avif: string; readonly webp: string };\n` +
    `export type RoomWindowVariant = RoomVariant & { readonly faceWidth: number };\n` +
    `/** A magenta zone of a wall, transparent in its face. \`quad\`: corners top-left, top-right, bottom-right, bottom-left (the photo frame stands in perspective). */\n` +
    `export type RoomZone = { readonly face: RoomFaceName; readonly source: readonly number[]; readonly rect: RoomRect; readonly quad: readonly RoomPoint[] };\n` +
    `export type RoomObjectSlug = ${Object.keys(objects).map((slug) => `'${slug}'`).join(' | ')};\n\n` +
    `/** The four walls, 16:9 each, ascending widths. \`blur\`: a ~24 px wide WebP as a data URL (zones filled dark, never magenta). The magenta zones are transparent. */\n` +
    `export const ROOM_FACES = ${json(faces)} as const satisfies Readonly<Record<RoomFaceName, { readonly variants: readonly RoomVariant[]; readonly blur: string }>>;\n\n` +
    `/** The keyed zones: the window (its four panes; \`source\`/\`rect\` their union), the notebook screen, the photo frame on the night table and the empty central shelf. */\n` +
    `export const ROOM_ZONES = ${json(zones)} as const satisfies { readonly window: Omit<RoomZone, 'quad'> & { readonly panes: readonly RoomZone[] }; readonly screen: RoomZone; readonly photo: RoomZone; readonly shelf: RoomZone };\n\n` +
    `/** The views behind the window (05 day, 06 night), at \`rect\` of the front (the panes plus a few px). \`faceWidth\`: the face width each size matches. */\n` +
    `export const ROOM_WINDOW = ${json(windowView)} as const satisfies { readonly rect: RoomRect; readonly sourceBox: readonly number[]; readonly day: readonly RoomWindowVariant[]; readonly night: readonly RoomWindowVariant[] };\n\n` +
    `/** Seamless tile of the ceiling (a 2 x 2 mirror of the plank gap between two beams of the right wall), repeat it. */\n` +
    `export const ROOM_CEILING = ${json(ceiling)} as const satisfies { readonly sourceBox: readonly number[]; readonly nativeWidth: number; readonly variants: readonly RoomVariant[] };\n\n` +
    `/** Seamless tile of the floor (four stripes of the right wall's floor strip, mirrored and shifted), repeat it. */\n` +
    `export const ROOM_FLOOR = ${json(floor)} as const satisfies { readonly sourceRows: readonly number[]; readonly variants: readonly RoomVariant[] };\n\n` +
    `/** The showcase objects (D7, D-d: fixed map by project slug), keyed out of the magenta and trimmed to \`sourceBox\` of their 1254 px painting; \`aspect\` = width / height. */\n` +
    `export const ROOM_OBJECTS = ${json(objects)} as const satisfies Readonly<Record<RoomObjectSlug, { readonly source: string; readonly sourceBox: readonly number[]; readonly aspect: number; readonly variants: readonly RoomVariant[] }>>;\n`
  );
}

export async function buildRoomAssets({ sourceDir = DEFAULT_SOURCE, outDir = OUT_DIR, manifestFile = MANIFEST } = {}) {
  await mkdir(outDir, { recursive: true });
  for (const entry of await readdir(outDir, { withFileTypes: true })) if (entry.isFile() && /\.(avif|webp)$/.test(entry.name)) await rm(path.join(outDir, entry.name));
  const bytes = {};
  const { faces, zones, keyed } = await buildFaces(sourceDir, outDir, bytes);
  const windowView = await buildWindow(sourceDir, zones.window, outDir, bytes);
  const ceiling = await buildCeiling(sourceDir, outDir, bytes);
  const floor = await buildFloor(sourceDir, outDir, bytes);
  const objects = await buildObjects(sourceDir, outDir, bytes);
  const orderedZones = { window: zones.window, screen: zones.screen, photo: zones.photo, shelf: zones.shelf };
  await writeFile(manifestFile, manifestSource({ faces, zones: orderedZones, windowView, ceiling, floor, objects }));
  return { bytes, zones: orderedZones, keyed };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const argument = process.argv.slice(2).find((a) => !a.startsWith('--'));
  const sourceDir = argument ?? process.env.ROOM_SOURCE_DIR ?? DEFAULT_SOURCE;
  const started = Date.now();
  const { bytes, zones } = await buildRoomAssets({ sourceDir });
  const kb = (n) => `${(n / 1024).toFixed(1)} KB`;
  console.log(`source: ${sourceDir}`);
  for (const [file, size] of Object.entries(bytes)) console.log(`${file.padEnd(48)} ${String(size).padStart(8)} B  ${kb(size)}`);
  console.log(`total ${kb(Object.values(bytes).reduce((a, b) => a + b, 0))}`);
  for (const [id, zone] of Object.entries(zones)) console.log(`zone ${id}: ${JSON.stringify(zone.source)} ${JSON.stringify(zone.rect)}`);
  console.log(`done in ${((Date.now() - started) / 1000).toFixed(0)} s`);
}
