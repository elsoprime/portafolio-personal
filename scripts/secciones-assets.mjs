#!/usr/bin/env node
/**
 * The two bands of the home sections (fix-puerta-retrato T3, L25), each a painting in a day and a night version with no sun or moon painted
 * (the live sky goes over them): banda1 the owner's palafitos, banda2 a Chiloé wooden church by the sea -> AVIF + WebP in public/secciones/.
 *
 *   node scripts/secciones-assets.mjs [<design dir>]
 *
 * `<design dir>` defaults to design/secciones-chiloe/ of the workspace (the folder above this repository); read only. For each of
 * banda1-dia, banda1-noche, banda2-dia and banda2-noche it takes the owner's `<name>.jpg` there when it exists. Until the owner delivers
 * them it bakes PROVISIONAL versions from the sunset painting referencia-atardecer-palafitos.jpg (1493 x 640): banda1-dia as it is,
 * banda1-noche darkened and graded blue; banda2 is only a placeholder (the same painting mirrored and re-graded), clearly not the church.
 * Swapping in the owner's paintings is just re-running this script. Widths 780 (phones at density 1, small screens), 1200 (phones at
 * density 2: the band is 320 px tall there, so about 750 px wide) and 1440 (desktop); never enlarged.
 */
import { access, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DESIGN = process.argv[2] ?? path.resolve(ROOT, '..', 'design', 'secciones-chiloe');
const SUNSET = path.join(DESIGN, 'referencia-atardecer-palafitos.jpg');
const OUT_DIR = path.join(ROOT, 'public', 'secciones');
const WIDTHS = [780, 1200, 1440];

/** Night grade of the provisional versions: darker, desaturated and turned blue. */
const night = (image) => image.modulate({ brightness: 0.38, saturation: 0.55, hue: 200 }).linear(1.08, -3);

/** How to bake each file when the owner's painting is not there yet (provisional). */
const PROVISIONAL = {
  'banda1-dia': (image) => image,
  'banda1-noche': (image) => night(image),
  // Placeholder for the church (banda2): the sunset painting mirrored and re-graded, only so the two bands differ until the owner paints it.
  'banda2-dia': (image) => image.flop().modulate({ hue: -28, saturation: 0.8, brightness: 1.05 }),
  'banda2-noche': (image) => night(image.flop().modulate({ hue: -28, saturation: 0.8 })),
};

const exists = (file) => access(file).then(() => true, () => false);

await mkdir(OUT_DIR, { recursive: true });
for (const [name, bake] of Object.entries(PROVISIONAL)) {
  const owner = path.join(DESIGN, `${name}.jpg`);
  const fromOwner = await exists(owner);
  const source = fromOwner ? sharp(owner) : bake(sharp(SUNSET));
  // Bake the grade once at full size, then resize from that.
  const base = await source.toBuffer();
  console.log(`${name}: ${fromOwner ? path.relative(ROOT, owner) : 'provisional from the sunset painting'}`);
  for (const width of WIDTHS) {
    const resized = sharp(base).resize({ width, withoutEnlargement: true });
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
