#!/usr/bin/env node
/**
 * Share image (D21): src/app/opengraph-image.jpg, 1200 x 630, cropped from the MAREA day background.
 *
 *   node scripts/og-image.mjs
 *
 * Input: scripts/marea/source/day.webp (1921 x 819, the committed source of the hero; generated with AI and edited by the
 * owner, D10). The crop keeps the full height and takes a 1200:630 window centred on the four houses (x 797-1537),
 * clamped to the right edge, then scales it to 1200 x 630. Next serves the file and writes the og:image tags itself.
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SOURCE = path.join(ROOT, 'scripts', 'marea', 'source', 'day.webp');
const OUTPUT = path.join(ROOT, 'src', 'app', 'opengraph-image.jpg');

const WIDTH = 1200;
const HEIGHT = 630;
/** Centre of the houses in source pixels (first and last cut of HOUSE_CUTS in hero-assets.mjs). */
const HOUSES_CENTER_X = (797 + 1537) / 2;

const { width: sourceWidth, height: sourceHeight } = await sharp(SOURCE).metadata();
if (!sourceWidth || !sourceHeight) throw new Error(`Cannot read the size of ${SOURCE}`);

const cropWidth = Math.round((sourceHeight * WIDTH) / HEIGHT);
const left = Math.min(Math.max(0, Math.round(HOUSES_CENTER_X - cropWidth / 2)), sourceWidth - cropWidth);

const info = await sharp(SOURCE)
  .extract({ left, top: 0, width: cropWidth, height: sourceHeight })
  .resize(WIDTH, HEIGHT)
  .jpeg({ quality: 85, mozjpeg: true })
  .toFile(OUTPUT);

console.log(`${path.relative(ROOT, OUTPUT)}: ${info.width} x ${info.height}, ${info.size} bytes (crop x ${left}-${left + cropWidth} of ${sourceWidth})`);
