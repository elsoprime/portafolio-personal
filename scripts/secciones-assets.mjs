#!/usr/bin/env node
/**
 * Sunset band of the home sections (fix-puerta-retrato T3, L5): the owner's painting of the palafitos at sunset -> AVIF + WebP in public/secciones/.
 *
 *   node scripts/secciones-assets.mjs [<painting>]
 *
 * Default input: design/secciones-chiloe/referencia-atardecer-palafitos.jpg of the workspace (1493 x 640), read only. Widths 780 (phones at
 * density 1, small screens), 1200 (phones at density 2: the band is 320 px tall there, so about 750 px wide) and 1440 (desktop); never enlarged.
 */
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SOURCE = process.argv[2] ?? path.resolve(ROOT, '..', 'design', 'secciones-chiloe', 'referencia-atardecer-palafitos.jpg');
const OUT_DIR = path.join(ROOT, 'public', 'secciones');
const WIDTHS = [780, 1200, 1440];

await mkdir(OUT_DIR, { recursive: true });
for (const width of WIDTHS) {
  const resized = sharp(SOURCE).resize({ width, withoutEnlargement: true });
  for (const [format, options] of [
    ['avif', { quality: 55, effort: 6 }],
    ['webp', { quality: 78 }],
  ]) {
    const file = path.join(OUT_DIR, `atardecer-${width}.${format}`);
    const info = await resized.clone().toFormat(format, options).toFile(file);
    console.log(`${path.relative(ROOT, file)}  ${info.width}x${info.height}  ${(info.size / 1024).toFixed(1)} KB`);
  }
}
