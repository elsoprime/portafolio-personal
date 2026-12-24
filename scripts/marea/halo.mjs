/**
 * Halo check for the baked backgrounds. The owner's shader treated a hard rectangle around the houses differently from
 * the rest of the picture (x 791..1546, y >= 405 at 1921 x 819), which showed as a lighter box in tarde and night.
 * This measures the luminance step across the edges of that old rectangle, only where the untouched day picture is
 * air or water (blue dominant: houses and wood are skipped, their own edges are real). A clean picture has steps like the
 * day picture itself (the control), a haloed one a step of several levels along the whole edge.
 *
 *   node scripts/marea/halo.mjs <image> [<image> ...]
 */
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import sharp from 'sharp';

/**
 * @typedef {{ data: Uint8Array | Buffer, width: number, height: number }} Frame  RGBA, 4 bytes per pixel
 * @typedef {{ left: number, right: number, top: number, bottom: number }} Rect
 * @typedef {{ samples: number, median: number, signed: number }} EdgeStep
 */

/** The old hard rectangle, in source pixels. */
export const OLD_RECT = { left: 791, right: 1546, top: 405, bottom: 616 };

/** @param {Frame['data']} data @param {number} width @param {number} x @param {number} y */
const luminance = (data, width, x, y) => {
  const i = (y * width + x) * 4;
  return 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
};

/** @param {Frame['data']} data @param {number} width @param {number} x @param {number} y */
const airOrWater = (data, width, x, y) => {
  const i = (y * width + x) * 4;
  return data[i + 2] - data[i] > 40;
};

/** The picture's own space: OLD_RECT is in these pixels. */
export const FRAME_WIDTH = 1921;

/**
 * Reads an image as RGBA; `width` scales it first (the day source is the 3842 px master, the rectangle is in 1921 px picture space).
 * @param {string} file @param {number} [width] @returns {Promise<Frame>}
 */
export async function readFrame(file, width) {
  const image = width ? sharp(file).resize(width) : sharp(file);
  const { data, info } = await image.ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
}

/**
 * Mean luminance of the 3 pixels on each side of an edge point; `vertical` edges are crossed in x, horizontal ones in y.
 * @param {Frame} frame @param {number} x @param {number} y @param {boolean} vertical
 */
function stepAt(frame, x, y, vertical) {
  let out = 0;
  let inside = 0;
  for (let d = 1; d <= 3; d++) {
    out += vertical ? luminance(frame.data, frame.width, x - d, y) : luminance(frame.data, frame.width, x, y - d);
    inside += vertical ? luminance(frame.data, frame.width, x + d - 1, y) : luminance(frame.data, frame.width, x, y + d - 1);
  }
  return (inside - out) / 3;
}

/** @param {number[]} values */
const median = (values) => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] ?? 0;
};

/**
 * Steps along the left, right and top edge of the old rectangle, at the points where `day` is air or water.
 * `signed` is the mean inside-minus-outside luminance (a halo makes it systematically one sign), `median` the median of |step|.
 *
 * @param {Frame} frame @param {Frame} day @param {Rect} [rect]
 * @returns {Record<'left' | 'right' | 'top', EdgeStep>}
 */
export function edgeSteps(frame, day, rect = OLD_RECT) {
  const edges = {
    left: { vertical: true, points: range(rect.top, rect.bottom).map((y) => [rect.left, y]) },
    right: { vertical: true, points: range(rect.top, rect.bottom).map((y) => [rect.right + 1, y]) },
    top: { vertical: false, points: range(rect.left + 4, rect.right - 4).map((x) => [x, rect.top]) },
  };
  /** @type {Record<string, EdgeStep>} */
  const result = {};
  for (const [name, { vertical, points }] of Object.entries(edges)) {
    const used = points.filter(([x, y]) => airOrWater(day.data, day.width, x, y) && airOrWater(day.data, day.width, vertical ? x - 4 : x, vertical ? y : y - 4));
    const steps = used.map(([x, y]) => stepAt(frame, x, y, vertical));
    result[name] = {
      samples: steps.length,
      median: median(steps.map(Math.abs)),
      signed: steps.length ? steps.reduce((sum, s) => sum + s, 0) / steps.length : 0,
    };
  }
  return result;
}

/** @param {number} from @param {number} to */
const range = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => from + i);

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const [day, ...files] = [path.join(path.dirname(fileURLToPath(import.meta.url)), 'source', 'day.webp'), ...process.argv.slice(2)];
  const control = await readFrame(day, FRAME_WIDTH);
  for (const file of [day, ...files]) {
    const steps = edgeSteps(await readFrame(file, FRAME_WIDTH), control);
    console.log(path.basename(file).padEnd(22), Object.entries(steps).map(([edge, s]) => `${edge} median ${s.median.toFixed(1)} signed ${s.signed.toFixed(1)} (${s.samples})`).join(' | '));
  }
}
