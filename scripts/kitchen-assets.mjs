#!/usr/bin/env node
/**
 * Kitchen asset pipeline (cocina definitiva, T1): the owner's four painted walls + the D5 frame photos -> AVIF + WebP in
 * public/interior/cocina/ and the manifest src/lib/kitchen-walls.ts (files, sizes, blur placeholders and measured zones).
 *
 *   npm run kitchen:assets
 *   npm run kitchen:assets -- <dir>        (or KITCHEN_SOURCE_DIR=<dir>; default Imagenes/cocina, read only)
 *
 * Inputs (outside the frontend, never published): `paredes/01 - Frente.png`, `paredes/02 - Izquierda.png`, `paredes/03 - Derecha.png`, `paredes/04 - Salida.png`
 * (5376 x 3024 each, 16:9) and the five `marcos/` photos chosen in D5.
 *
 * Outputs (names carry the first 8 hex of the SHA-256 of the file: a new picture is a new name, so next.config.ts can serve them immutable):
 *  - <face>-<width>.<hash>.{avif,webp}  per wall at 960, 1600, 2560 and 3840 px. The 16:9 of the master is kept (960x540 ... 3840x2160): the 3D
 *    box textures the faces as they are, so no crop is needed. The front also has the window panes cut out (alpha), see below.
 *  - ventana-vista-<faceWidth>.<hash>.* the day view of the window (D2): the master's own pixels of the window rect, one image per face width
 *    (scaled like that face), painted BEHIND the front face. Front-over-view is pixel-identical to the master (checked on the lossless frames, every run).
 *  - techo-<width> / piso-<width>: seamless tiles for the box's ceiling and floor, built from the master's own strips (see CEILING and FLOOR).
 *  - marco-<id>.<hash>.* the four D5 photos cropped to the aspect of the frame they hang in, 600 px on the long side.
 *  - caleuche.<width>.<hash>.* the Caleuche in a glass bottle on its stand (T3, the owner's art, `caleuche/image_6f5abf53.png`, 1344 x 756 with alpha): trimmed to the
 *    alpha bounding box (alpha > 8), kept with its alpha (the glass is semi-transparent) at 640 px and at the trimmed source width (the cap: never enlarged). It goes
 *    on the top shelf (kitchen-pictures.ts sizes it by the shelf's height). `image_cba1c19a.png` next to it is the ship alone and is not used.
 *  - myth-<id>.<hash>.* the three myth prints of S3 (brujo, voladora, invunche: 216 x 240 cut-outs with alpha) fitted (contain, never enlarged past their width) on a transparent
 *    canvas of the aspect of the tall frame they hang in. The kitchen owns these files: it does not read public/hero/ (the hero dropped the myths in personal#35). Source: the
 *    hero-lab originals (MYTH_SOURCES, first that exists; public/hero/marea/<id>.webp is the same file, kept for the ficha).
 *  - the manifest also has a ~24 px wide blur placeholder per face (WebP data URL), and the measured zones (frames, shelves, door) in % of the face.
 *
 * Window (D2, S2). The window of `01 - Frente.png` has six panes (3 x 2). The clear glass is each pane minus the lace curtains: the panes are
 * measured from the red frame (rows/columns where > 70 % of the pixels are red, MULLIONS below), the curtain edges are traced by hand on the
 * full-size master (LACE_LEFT, LACE_RIGHT: x of the curtain edge for each y) and kept 12 px away. Everything outside the clear glass stays opaque in
 * the front face (frame, mullions, sill, lace). LIMITATION for the future night/weather work: the lace is painted over the sky in the master,
 * so a different view would show through the clear glass only; the translucent lace keeps the day sky behind it. If that ever shows, the lace has
 * to be repainted as its own layer (it cannot be separated from the master).
 *
 * Measured zones (MEASURES, source pixels of the 5376 x 3024 masters, converted to % of the face here), method: frames: for each frame a flood from
 * its centre over pixels within 48 RGB distance of the paper's median colour (the paper/mat opening where the picture goes), checked on the overlays
 * in .atl/cocina-definitiva/; shelves: grid-overlay readings of the board edges confirmed against the row-luminance gradient in the band x 2620-2900
 * (the board's top edge is where the items stand); door: grid-overlay readings of the lintel, posts and leaf edges. Accuracy about +-8 px of 5376.
 */
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT_DIR = path.join(ROOT, 'public', 'interior', 'cocina');
const MANIFEST = path.join(ROOT, 'src', 'lib', 'kitchen-walls.ts');
const DEFAULT_SOURCE = 'H:/PORTAFOLIO-PERSONAL/Imagenes/cocina';
const PUBLIC_PATH = '/interior/cocina/';

const MASTER = { width: 5376, height: 3024 };
const FACE_FILES = { frente: '01 - Frente.png', izquierda: '02 - Izquierda.png', derecha: '03 - Derecha.png', salida: '04 - Salida.png' };
const WIDTHS = [960, 1600, 2560, 3840];
const HASH_LENGTH = 8;

/**
 * Quality per format. Wood grain, lace and the painted wall are fine texture: AVIF q62 (4:2:0, effort 6) keeps them inside the budget (front at 2560 px
 * about 400 KB, at 1600 px well below, see the bytes table); WebP q80 is the fallback for browsers without AVIF (heavier per pixel). The small
 * sizes are the same pictures, so they take the same quality.
 */
const AVIF = { quality: 62, effort: 6, chromaSubsampling: '4:2:0' };
const WEBP = { quality: 80, effort: 6, smartSubsample: true };
const PLACEHOLDER = { width: 24, quality: 60 };

/** Measured zones, in master pixels: [x0, y0, x1, y1]. See the header for the method. */
export const MEASURES = {
  /** Left wall: the paper/mat opening of the seven frames, left to right and top to bottom of the wall. `photo`: D5 photo hung in it; `myth`: the print of S3. */
  frames: [
    { id: 'marco-1', box: [250, 769, 500, 952], content: { kind: 'photo', id: 'corcovado' } },
    { id: 'marco-2', box: [721, 701, 1141, 1281], content: { kind: 'myth', id: 'brujo' } },
    { id: 'marco-3', box: [1365, 757, 1525, 984], content: { kind: 'photo', id: 'achao' } },
    { id: 'marco-4', box: [246, 1144, 503, 1538], content: { kind: 'myth', id: 'voladora' } },
    { id: 'marco-5', box: [1349, 1163, 1603, 1508], content: { kind: 'myth', id: 'invunche' } },
    { id: 'marco-6', box: [689, 1474, 819, 1673], content: { kind: 'photo', id: 'dalcahue' } },
    { id: 'marco-7', box: [975, 1498, 1169, 1647], content: { kind: 'photo', id: 'pudeto' } },
  ],
  /**
   * Left bookshelf, top shelf first. `box` is the usable surface: x between the side posts, y from the underside of the board above (or the
   * cornice) down to the TOP edge of the board the items stand on. `obstacles` are the books and bookends the master already paints there.
   * The base (below the fourth board) is a fifth surface the owner did not count.
   */
  shelves: [
    { id: 'estante-1', box: [1906, 646, 3474, 940], purpose: 'caleuche', obstacles: [] },
    { id: 'estante-2', box: [1906, 980, 3474, 1361], purpose: 'talla', obstacles: [[2860, 1056, 3420, 1361]] },
    { id: 'estante-3', box: [1906, 1402, 3474, 1764], purpose: 'talla', obstacles: [[1966, 1470, 2566, 1764]] },
    { id: 'estante-4', box: [1906, 1820, 3474, 2154], purpose: 'talla', obstacles: [] },
  ],
  base: [1906, 2238, 3474, 2548],
  /** Exit wall: `box` the door with its frame and lintel (the click target), `leaf` the leaf only. */
  door: { box: [2096, 590, 3280, 2680], leaf: [2252, 700, 3124, 2672] },
};

/** Window panes of the front: columns and rows between the red mullions (master pixels, inclusive), see the header. */
const PANE_COLUMNS = [[1560, 2197], [2235, 2910], [2947, 3720]];
const PANE_ROWS = [[306, 894], [938, 1549]];
const PANE_INSET = 4;
const LACE_MARGIN = 12;
/** Edge of the left curtain: x where the curtain ends, for each y (linear between points). Glass is to the right of it. */
const LACE_LEFT = [[250, 1935], [307, 1932], [379, 1927], [493, 1915], [579, 1901], [679, 1858], [736, 1822], [807, 1787], [864, 1744], [921, 1701], [993, 1665], [1064, 1632], [1093, 1612], [1136, 1611], [1407, 1643], [1507, 1669], [1560, 1668], [1600, 1660]];
/** Edge of the right curtain: x where the curtain starts, for each y. Glass is to the left of it. */
const LACE_RIGHT = [[250, 3243], [307, 3243], [393, 3257], [464, 3271], [564, 3293], [621, 3321], [693, 3343], [793, 3374], [864, 3407], [950, 3436], [993, 3464], [1050, 3500], [1121, 3555], [1129, 3564], [1250, 3543], [1393, 3507], [1507, 3479], [1560, 3479]];
/** Colour under the cut-out glass in the front face (invisible; flat so the encoder spends nothing there). */
const CUT_COLOR = [104, 36, 30];

/** Ceiling: the clean plank gap between two beams of 03 - Derecha (the widest one: nothing else in the strip is free of beams). */
const CEILING = { file: 'derecha', box: [2688, 10, 3088, 134], width: 1600 };
/** Floor: the clean rows of the floor strip of 04 - Salida (below the furniture feet), full width. */
const FLOOR = { file: 'salida', y0: 2812, widths: [1600, 2560], blur: 120 };

/** D5 photo crops: source file, crop box [x0, y0, x1, y1] in source pixels (height set, width from the frame's aspect), `frame`: the frame it hangs in. */
const PHOTOS = {
  corcovado: { file: '012 - A2 - Vista Volcan Corcovado  (Isla Cailín).jpg', frame: 'marco-1', top: 100, height: 3050, centerX: 2650 },
  pudeto: { file: '009 - Muelle Pudeto Alto - Caleta de Pescadores Ancud - Color.jpg', frame: 'marco-7', top: 0, height: 1640, right: 4838 },
  achao: { file: '001 - Iglesia Achao.jpg', frame: 'marco-3', top: 0, height: 3080, left: 2560 },
  dalcahue: { file: '003 - Amanecer Muelle Dalcahue.jpg', frame: 'marco-6', top: 0, height: 3000, centerX: 2490 },
};
const PHOTO_LONG_SIDE = 600;

/** Where the myth prints are read from, in order of preference (the hero-lab originals, then the webp the ficha keeps in public/). Same bytes today. */
const MYTH_SOURCE_DIRS = ['H:/PORTAFOLIO-PERSONAL/hero-lab/assets', path.join(ROOT, 'public', 'hero', 'marea')];

/** The Caleuche in its bottle: source (relative to the source dir), alpha level that counts as part of the picture, and the widths offered (the last is capped at the trimmed source). */
const CALEUCHE = { file: path.join('caleuche', 'image_6f5abf53.png'), alphaThreshold: 8, widths: [640, Infinity], shelf: 'estante-1' };
/** WebP keeps the alpha of the glass at full quality (the colour channels use WEBP's). */
const WEBP_ALPHA = { ...WEBP, alphaQuality: 100 };

const sha8 = (buffer) => createHash('sha256').update(buffer).digest('hex').slice(0, HASH_LENGTH);
const rawOf = (image, channels) => ({ raw: { width: image.width, height: image.height, channels } });

async function loadRaw(file) {
  const { data, info } = await sharp(file).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height, channels: 3 };
}

/** Encodes `pipeline` as AVIF and WebP, writes both under their content hash and returns the file names and bytes. */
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
const rectOf = ([x0, y0, x1, y1]) => ({ x: percent(x0, MASTER.width), y: percent(y0, MASTER.height), w: percent(x1 - x0, MASTER.width), h: percent(y1 - y0, MASTER.height) });

/** Linear interpolation of an edge polyline [[y, x], ...] at y (clamped at the ends). */
function edgeAt(points, y) {
  if (y <= points[0][0]) return points[0][1];
  for (let i = 1; i < points.length; i++) {
    const [y1, x1] = points[i];
    const [y0, x0] = points[i - 1];
    if (y <= y1) return x0 + ((x1 - x0) * (y - y0)) / (y1 - y0);
  }
  return points[points.length - 1][1];
}

/** True where the clear glass is (the pane minus the frame bevel minus the lace and its margin). */
export function isClearGlass(x, y) {
  const column = PANE_COLUMNS.some(([a, b]) => x >= a + PANE_INSET && x <= b - PANE_INSET);
  const row = PANE_ROWS.some(([a, b]) => y >= a + PANE_INSET && y <= b - PANE_INSET);
  return column && row && x > edgeAt(LACE_LEFT, y) + LACE_MARGIN && x < edgeAt(LACE_RIGHT, y) - LACE_MARGIN;
}

/** The window: front RGBA with the clear glass cut out (alpha 0), the rect of the view layer and the lossless check against the master. */
function windowParts(front) {
  const W = front.width;
  const rgba = Buffer.alloc(W * front.height * 4);
  let x0 = W, y0 = front.height, x1 = -1, y1 = -1, cleared = 0;
  for (let y = 0; y < front.height; y++) {
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4;
      const s = (y * W + x) * 3;
      if (x >= 1500 && x <= 3800 && y >= 250 && y <= 1650 && isClearGlass(x, y)) {
        rgba[i] = CUT_COLOR[0]; rgba[i + 1] = CUT_COLOR[1]; rgba[i + 2] = CUT_COLOR[2]; rgba[i + 3] = 0;
        cleared++;
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      } else {
        rgba[i] = front.data[s]; rgba[i + 1] = front.data[s + 1]; rgba[i + 2] = front.data[s + 2]; rgba[i + 3] = 255;
      }
    }
  }
  const pad = 6;
  const box = [x0 - pad, y0 - pad, x1 + 1 + pad, y1 + 1 + pad];
  return { rgba, box, cleared };
}

/**
 * Front-over-view against the master, on the lossless frames (the lossless full-size RGBA front and the view cropped from the master, both through PNG):
 * the view goes in a master-sized canvas at its rect, the front is composited over it with `over`, and every pixel is compared with the master.
 */
export async function verifyWindow(front, rgba, box) {
  const [x0, y0, x1, y1] = box;
  const frontPng = await sharp(rgba, rawOf(front, 4)).png({ compressionLevel: 3 }).toBuffer();
  const viewPng = await sharp(front.data, rawOf(front, 3)).extract({ left: x0, top: y0, width: x1 - x0, height: y1 - y0 }).png({ compressionLevel: 3 }).toBuffer();
  const composed = await sharp({ create: { width: front.width, height: front.height, channels: 3, background: { r: 0, g: 0, b: 0 } } })
    .composite([{ input: viewPng, left: x0, top: y0 }, { input: frontPng, left: 0, top: 0 }])
    .removeAlpha()
    .raw()
    .toBuffer();
  let differing = 0;
  let maxDiff = 0;
  for (let i = 0; i < composed.length; i++) {
    const d = Math.abs(composed[i] - front.data[i]);
    if (d) differing++;
    if (d > maxDiff) maxDiff = d;
  }
  return { pixelsCompared: front.width * front.height, channelsDiffering: differing, maxDiff };
}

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

/**
 * Evens out the lighting of a strip that wraps sideways: each pixel is scaled by (mean colour / local average colour), the local average being a
 * wide blur of the strip repeated three times (so the wrap stays continuous). The floor strip carries the sun patch and the room's vignette; the
 * box lights its own floor, so the texture keeps only the boards.
 */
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
    let buffer = await sharp(image.data, rawOf(image, 3)).resize(width).raw().toBuffer({ resolveWithObject: true });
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

async function buildFaces(sourceDir, outDir, bytes) {
  const faces = {};
  let front = null;
  for (const [name, file] of Object.entries(FACE_FILES)) {
    const image = await loadRaw(path.join(sourceDir, 'paredes', file));
    if (image.width !== MASTER.width || image.height !== MASTER.height) throw new Error(`${file}: ${image.width}x${image.height}, expected ${MASTER.width}x${MASTER.height}`);
    if (name === 'frente') front = image;
    const variants = [];
    let rgba = null;
    let box = null;
    let windowCheck = null;
    if (name === 'frente') {
      ({ rgba, box } = windowParts(image));
      windowCheck = await verifyWindow(image, rgba, box);
      if (windowCheck.maxDiff !== 0) throw new Error(`window composite differs from the master: ${JSON.stringify(windowCheck)}`);
    }
    for (const width of WIDTHS) {
      const height = Math.round((MASTER.height * width) / MASTER.width);
      const source = name === 'frente' ? sharp(rgba, rawOf(image, 4)) : sharp(image.data, rawOf(image, 3));
      const files = await writeBoth(source.resize(width, height, { kernel: 'lanczos3' }), `${name}-${width}`, outDir, bytes);
      variants.push({ width, height, ...files });
    }
    const tiny = await sharp(image.data, rawOf(image, 3)).resize(PLACEHOLDER.width).webp({ quality: PLACEHOLDER.quality, effort: 6 }).toBuffer();
    faces[name] = { variants, blur: `data:image/webp;base64,${tiny.toString('base64')}` };
    if (name === 'frente') faces[name] = { ...faces[name], window: { box, check: windowCheck } };
    console.log(`face ${name}: ${variants.map((v) => v.width).join('/')}`);
  }
  return { faces, front };
}

async function buildWindowView(front, box, outDir, bytes) {
  const [x0, y0, x1, y1] = box;
  const crop = sharp(front.data, rawOf(front, 3)).extract({ left: x0, top: y0, width: x1 - x0, height: y1 - y0 });
  const variants = [];
  for (const faceWidth of WIDTHS) {
    const scale = faceWidth / MASTER.width;
    const width = Math.round((x1 - x0) * scale);
    const height = Math.round((y1 - y0) * scale);
    const files = await writeBoth(crop.clone().resize(width, height, { kernel: 'lanczos3' }), `ventana-vista-${faceWidth}`, outDir, bytes);
    variants.push({ faceWidth, width, height, ...files });
  }
  return { rect: rectOf(box), variants };
}

async function buildCeiling(sourceDir, outDir, bytes) {
  const master = await loadRaw(path.join(sourceDir, 'paredes', FACE_FILES[CEILING.file]));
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
  const master = await loadRaw(path.join(sourceDir, 'paredes', FACE_FILES[FLOOR.file]));
  const height = master.height - FLOOR.y0;
  const strip = await sharp(master.data, rawOf(master, 3)).extract({ left: 0, top: FLOOR.y0, width: master.width, height }).raw().toBuffer();
  const base = await flatten(seamless({ data: strip, width: master.width, height }), FLOOR.blur);
  const variants = [];
  for (const width of FLOOR.widths) {
    // Four stripes: the strip, its mirror, the mirror of the strip shifted by a third, and the shifted strip: seamless vertically (mirror joins) and
    // the repeat does not read as one board row.
    const { pipeline, height: tileHeight } = await stackStrips([{ image: base }, { image: base, flip: true }, { image: base, flip: true, shift: 1 / 3 }, { image: base, shift: 1 / 3 }], width);
    const files = await writeBoth(pipeline, `piso-${width}`, outDir, bytes);
    variants.push({ width, height: tileHeight, ...files });
  }
  return { sourceRows: [FLOOR.y0, master.height], variants };
}

async function buildPhotos(sourceDir, outDir, bytes) {
  const photos = {};
  const frames = Object.fromEntries(MEASURES.frames.map((f) => [f.id, f.box]));
  for (const [id, spec] of Object.entries(PHOTOS)) {
    const [fx0, fy0, fx1, fy1] = frames[spec.frame];
    const aspect = (fx1 - fx0) / (fy1 - fy0);
    const file = path.join(sourceDir, 'marcos', spec.file);
    const meta = await sharp(file).metadata();
    const cropWidth = Math.round(spec.height * aspect);
    const left = spec.left ?? (spec.right ? spec.right - cropWidth : Math.round(spec.centerX - cropWidth / 2));
    if (left < 0 || left + cropWidth > meta.width || spec.top + spec.height > meta.height) throw new Error(`${id}: crop ${left},${spec.top} ${cropWidth}x${spec.height} outside ${meta.width}x${meta.height}`);
    const width = aspect >= 1 ? PHOTO_LONG_SIDE : Math.round(PHOTO_LONG_SIDE * aspect);
    const height = aspect >= 1 ? Math.round(PHOTO_LONG_SIDE / aspect) : PHOTO_LONG_SIDE;
    const pipeline = sharp(file).rotate().extract({ left, top: spec.top, width: cropWidth, height: spec.height }).resize(width, height, { kernel: 'lanczos3' });
    const files = await writeBoth(pipeline, `marco-${id}`, outDir, bytes);
    photos[id] = { frame: spec.frame, width, height, crop: { x: left, y: spec.top, w: cropWidth, h: spec.height }, ...files };
  }
  return photos;
}

async function buildMyths(outDir, bytes) {
  const myths = {};
  const dir = MYTH_SOURCE_DIRS.find((candidate) => ['brujo', 'voladora', 'invunche'].every((id) => existsSync(path.join(candidate, `${id}.webp`))));
  if (!dir) throw new Error(`no source for the myth prints in ${MYTH_SOURCE_DIRS.join(' or ')}`);
  for (const frame of MEASURES.frames.filter((f) => f.content.kind === 'myth')) {
    const id = frame.content.id;
    const [fx0, fy0, fx1, fy1] = frame.box;
    const aspect = (fx1 - fx0) / (fy1 - fy0);
    const file = path.join(dir, `${id}.webp`);
    const meta = await sharp(file).metadata();
    // Contain: the print keeps its proportions and takes the limiting side of the frame; the canvas has the frame's aspect.
    const width = aspect < meta.width / meta.height ? meta.width : Math.round(meta.height * aspect);
    const height = Math.round(width / aspect);
    const pipeline = sharp(file).ensureAlpha().resize(width, height, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 }, withoutEnlargement: false, kernel: 'lanczos3' });
    const files = await writeBoth(pipeline, `myth-${id}`, outDir, bytes);
    myths[id] = { frame: frame.id, width, height, source: path.basename(dir), ...files };
  }
  return myths;
}

/** Alpha bounding box [x0, y0, x1, y1) of a picture: the pixels over `threshold` (the faint halo of the glass stays out of the box). */
async function alphaBox(file, threshold) {
  const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  let x0 = info.width;
  let y0 = info.height;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < info.height; y++) {
    for (let x = 0; x < info.width; x++) {
      if (data[(y * info.width + x) * 4 + 3] <= threshold) continue;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
  }
  if (x1 < 0) throw new Error(`${file}: no pixel over alpha ${threshold}`);
  return [x0, y0, x1 + 1, y1 + 1];
}

async function buildCaleuche(sourceDir, outDir, bytes) {
  const file = path.join(sourceDir, CALEUCHE.file);
  const box = await alphaBox(file, CALEUCHE.alphaThreshold);
  const [x0, y0, x1, y1] = box;
  const trimmedWidth = x1 - x0;
  const trimmedHeight = y1 - y0;
  const trimmed = await sharp(file).ensureAlpha().extract({ left: x0, top: y0, width: trimmedWidth, height: trimmedHeight }).png().toBuffer();
  const variants = [];
  for (const wanted of CALEUCHE.widths) {
    const width = Math.min(wanted, trimmedWidth);
    if (variants.some((v) => v.width === width)) continue;
    const height = Math.round((trimmedHeight * width) / trimmedWidth);
    const pipeline = width === trimmedWidth ? sharp(trimmed) : sharp(trimmed).resize(width, height, { kernel: 'lanczos3' });
    const files = {};
    for (const [format, encoded] of [['avif', pipeline.clone().avif(AVIF)], ['webp', pipeline.clone().webp(WEBP_ALPHA)]]) {
      const data = await encoded.toBuffer();
      const name = `caleuche-${width}.${sha8(data)}.${format}`;
      await writeFile(path.join(outDir, name), data);
      bytes[name] = data.length;
      files[format] = name;
    }
    variants.push({ width, height, ...files });
  }
  variants.sort((a, b) => a.width - b.width);
  return { shelf: CALEUCHE.shelf, sourceBox: box, aspect: Number((trimmedWidth / trimmedHeight).toFixed(4)), variants };
}

function manifestSource({ faces, windowView, ceiling, floor, photos, myths, caleuche }) {
  const faceData = Object.fromEntries(Object.entries(faces).map(([name, face]) => [name, { variants: face.variants, blur: face.blur }]));
  const frames = MEASURES.frames.map((f) => {
    const [x0, y0, x1, y1] = f.box;
    return { id: f.id, rect: rectOf(f.box), orientation: x1 - x0 >= y1 - y0 ? 'horizontal' : 'vertical', content: f.content };
  });
  const shelves = MEASURES.shelves.map((s) => ({ id: s.id, rect: rectOf(s.box), purpose: s.purpose, obstacles: s.obstacles.map(rectOf) }));
  const door = { rect: rectOf(MEASURES.door.box), leaf: rectOf(MEASURES.door.leaf) };
  const json = (value) => JSON.stringify(value, null, 2);
  return (
    `// Generated by scripts/kitchen-assets.mjs (npm run kitchen:assets). Do not edit by hand.\n` +
    `// Rects are in % of the face (x, y = top left; w, h = size). Zones were measured on the full-size 5376 x 3024 masters (method: the script's header).\n\n` +
    `/** Folder (under public/) of every file named below; the names carry their content hash, so they are served immutable. */\nexport const KITCHEN_BASE_PATH = '${PUBLIC_PATH}';\n\n` +
    `export type KitchenFaceName = 'frente' | 'izquierda' | 'derecha' | 'salida';\nexport type KitchenRect = { readonly x: number; readonly y: number; readonly w: number; readonly h: number };\n` +
    `/** One size of a picture: its intrinsic pixels and the file per format (AVIF first, WebP as the fallback). */\n` +
    `export type KitchenVariant = { readonly width: number; readonly height: number; readonly avif: string; readonly webp: string };\n` +
    `export type KitchenWindowVariant = KitchenVariant & { readonly faceWidth: number };\n` +
    `export type KitchenFrameContent = { readonly kind: 'myth'; readonly id: 'brujo' | 'voladora' | 'invunche' } | { readonly kind: 'photo'; readonly id: 'corcovado' | 'pudeto' | 'achao' | 'dalcahue' };\n` +
    `export type KitchenFrame = { readonly id: string; readonly rect: KitchenRect; readonly orientation: 'horizontal' | 'vertical'; readonly content: KitchenFrameContent };\n` +
    `export type KitchenShelf = { readonly id: string; readonly rect: KitchenRect; readonly purpose: 'caleuche' | 'talla'; readonly obstacles: readonly KitchenRect[] };\n\n` +
    `/** The four walls, 16:9 each, ascending widths. \`blur\`: a ~24 px wide WebP as a data URL, painted blurred until the picture decodes. The front's window panes are transparent (KITCHEN_WINDOW is behind it). */\n` +
    `export const KITCHEN_FACES = ${json(faceData)} as const satisfies Readonly<Record<KitchenFaceName, { readonly variants: readonly KitchenVariant[]; readonly blur: string }>>;\n\n` +
    `/** The day view of the window (D2): the picture goes behind the front face, at \`rect\` of the front. \`variants\` are matched to the face widths (\`faceWidth\`). */\n` +
    `export const KITCHEN_WINDOW = ${json(windowView)} as const satisfies { readonly rect: KitchenRect; readonly variants: readonly KitchenWindowVariant[] };\n\n` +
    `/** Seamless tile of the ceiling (a 2 x 2 mirror of the plank gap between two beams: the walls' strips have no more clean wood), repeat it. */\n` +
    `export const KITCHEN_CEILING = ${json(ceiling)} as const satisfies { readonly sourceBox: readonly number[]; readonly nativeWidth: number; readonly variants: readonly KitchenVariant[] };\n\n` +
    `/** Seamless tile of the floor (four stripes of the walls' floor strip, mirrored and shifted), repeat it. */\n` +
    `export const KITCHEN_FLOOR = ${json(floor)} as const satisfies { readonly sourceRows: readonly number[]; readonly variants: readonly KitchenVariant[] };\n\n` +
    `/** Left wall: the seven frames (the paper opening, where the picture hangs). Three tall ones take the myth prints (S3), four small ones the D5 photos. */\n` +
    `export const KITCHEN_FRAMES = ${json(frames)} as const satisfies readonly KitchenFrame[];\n\n` +
    `/** The D5 photos cropped to the aspect of their frame (\`frame\`: its id in KITCHEN_FRAMES; \`crop\`: the box taken from the source photo). */\n` +
    `export const KITCHEN_FRAME_PHOTOS = ${json(photos)} as const satisfies Readonly<Record<string, KitchenVariant & { readonly frame: string; readonly crop: { readonly x: number; readonly y: number; readonly w: number; readonly h: number } }>>;\n\n` +
    `/** The three myth prints of S3, fitted on a transparent canvas of the aspect of their frame (\`frame\`). The kitchen's own files: it never reads public/hero/. */\n` +
    `export const KITCHEN_FRAME_MYTHS = ${json(myths)} as const satisfies Readonly<Record<'brujo' | 'voladora' | 'invunche', KitchenVariant & { readonly frame: string; readonly source: string }>>;\n\n` +
    `/** Left wall bookshelf, top shelf first: the usable surface (items stand on its bottom edge); \`obstacles\` are the books the master already paints. The top shelf is the Caleuche's (S3). */\n` +
    `export const KITCHEN_SHELVES = ${json(shelves)} as const satisfies readonly KitchenShelf[];\n\n` +
    `/** The Caleuche in its bottle (T3, the owner's art): a picture with alpha, trimmed to \`sourceBox\` (source pixels), \`aspect\` = width / height. It stands on the shelf \`shelf\` (the top one). */\n` +
    `export const KITCHEN_CALEUCHE = ${json(caleuche)} as const satisfies { readonly shelf: string; readonly sourceBox: readonly number[]; readonly aspect: number; readonly variants: readonly KitchenVariant[] };\n\n` +
    `/** The surface under the fourth shelf (a fifth place nobody counted). */\nexport const KITCHEN_SHELF_BASE: KitchenRect = ${json(rectOf(MEASURES.base))};\n\n` +
    `/** Exit wall (S4): \`rect\` the door with frame and lintel (the click target), \`leaf\` the leaf alone. */\n` +
    `export const KITCHEN_DOOR = ${json(door)} as const satisfies { readonly rect: KitchenRect; readonly leaf: KitchenRect };\n`
  );
}

export async function buildKitchenAssets({ sourceDir = DEFAULT_SOURCE, outDir = OUT_DIR, manifestFile = MANIFEST } = {}) {
  await mkdir(outDir, { recursive: true });
  for (const entry of await readdir(outDir, { withFileTypes: true })) if (entry.isFile() && /\.(avif|webp)$/.test(entry.name)) await rm(path.join(outDir, entry.name));
  const bytes = {};
  const { faces, front } = await buildFaces(sourceDir, outDir, bytes);
  const windowView = await buildWindowView(front, faces.frente.window.box, outDir, bytes);
  const ceiling = await buildCeiling(sourceDir, outDir, bytes);
  const floor = await buildFloor(sourceDir, outDir, bytes);
  const photos = await buildPhotos(sourceDir, outDir, bytes);
  const myths = await buildMyths(outDir, bytes);
  const caleuche = await buildCaleuche(sourceDir, outDir, bytes);
  await writeFile(manifestFile, manifestSource({ faces, windowView, ceiling, floor, photos, myths, caleuche }));
  return { bytes, windowCheck: faces.frente.window.check, windowBox: faces.frente.window.box };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const argument = process.argv.slice(2).find((a) => !a.startsWith('--'));
  const sourceDir = argument ?? process.env.KITCHEN_SOURCE_DIR ?? DEFAULT_SOURCE;
  const started = Date.now();
  const { bytes, windowCheck, windowBox } = await buildKitchenAssets({ sourceDir });
  const kb = (n) => `${(n / 1024).toFixed(1)} KB`;
  console.log(`source: ${sourceDir}`);
  for (const [file, size] of Object.entries(bytes)) console.log(`${file.padEnd(40)} ${String(size).padStart(8)} B  ${kb(size)}`);
  console.log(`window rect (master px) ${JSON.stringify(windowBox)}; front-over-view vs master: ${JSON.stringify(windowCheck)}`);
  console.log(`done in ${((Date.now() - started) / 1000).toFixed(0)} s`);
}
