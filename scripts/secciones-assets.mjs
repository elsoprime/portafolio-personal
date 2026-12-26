#!/usr/bin/env node
/**
 * The two bands of the home sections (fix-puerta-retrato T3, L25), each one of the owner's paintings in a day and a night version with no
 * sun or moon painted (the live sky goes over them): banda1 the palafitos, banda2 a Chiloé village with its wooden church -> AVIF + WebP in
 * public/secciones/.
 *
 *   node scripts/secciones-assets.mjs [<design dir>]
 *
 * `<design dir>` defaults to design/secciones-chiloe/ of the workspace (the folder above this repository); read only. It takes
 * banda1-dia.jpg, banda1-noche.jpg, banda2-dia.jpg and banda2-noche.jpg there (2880 px wide). Widths 780 (phones at density 1, small
 * screens), 1200 (phones at density 2: the band is 320 px tall there, so about 750 px wide) and 1440 (desktop); never enlarged.
 */
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DESIGN = process.argv[2] ?? path.resolve(ROOT, '..', 'design', 'secciones-chiloe');
const OUT_DIR = path.join(ROOT, 'public', 'secciones');
const NAMES = ['banda1-dia', 'banda1-noche', 'banda2-dia', 'banda2-noche'];
const WIDTHS = [780, 1200, 1440];

await mkdir(OUT_DIR, { recursive: true });
for (const name of NAMES) {
  const source = path.join(DESIGN, `${name}.jpg`);
  console.log(`${name}: ${path.relative(ROOT, source)}`);
  for (const width of WIDTHS) {
    const resized = sharp(source).resize({ width, withoutEnlargement: true });
    for (const [format, options] of [
      ['avif', { quality: 55, effort: 6 }],
      ['webp', { quality: 78 }],
    ]) {
      const file = path.join(OUT_DIR, `${name}-${width}.${format}`);
      const info = await resized.clone().toFormat(format, options).toFile(file);
      console.log(`  ${path.relative(ROOT, file)}  ${info.width}x${info.height}  ${(info.size / 1024).toFixed(1)} KB`);
    }
  }
}
