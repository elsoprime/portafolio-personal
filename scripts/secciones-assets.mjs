#!/usr/bin/env node
/**
 * The scene stills of the home sections (bandas-secciones T2/T4a, entrega Chiloé v2): three landscapes — bosque (banda1, Chiloé adentro),
 * iglesia (banda2, Iglesia y bahía) and faro (contacto y pie) — each in the owner's day, sunset and night versions, without sun or moon
 * painted (the live sky of each scene unit goes over them) -> AVIF + WebP in public/secciones/.
 *
 *   node scripts/secciones-assets.mjs [<design dir>]
 *
 * `<design dir>` defaults to design/bandas-secciones/entrega-chiloe-v2/ of the workspace (the folder above this repository); read only.
 *
 * Sources, matched to the arte/ trios by content, not by name (LEEME.md: «Usar las imágenes identificadas de arte como referencia para
 * emparejar las fuentes; no elegir por el nombre aleatorio»; mean per-pixel difference at 64x32 against each arte/*.avif, 2026-12-28):
 *  - bosque:   originales/bosque-dia.png, bosque-atardecer.png, bosque-noche.png (1914x822, the woodland masks' coordinate space).
 *  - iglesia:  originales/image_e964715f.jpg (dia, 1493x640), originales/iglesia-atardecer.png (1915x821), originales/image_553e5120.jpg
 *              (noche, 1493x640). The other two image_*.jpg match no arte/ landscape: they are the v1 palafitos paintings, unused in v2.
 *  - faro:     originales/footer-dia.jpeg (dia, 1344x756), originales/faro-atardecer.png (1672x941), originales/footer-noche.jpeg
 *              (noche, 1344x756).
 * Widths: 780 (phones at density 1), 1200 (phones at density 2: a band is 320 px tall there, about 750 px wide) and 1440 (desktop); the
 * faro's day and night paintings stop at their native 1344 — never enlarged — so their desktop candidate is 1344, while the sunset one
 * (1672 native) serves 1440. The woodland canvas draws on 1914x822 coordinates, but the band renders at most 100 vw, so 1440 is its
 * largest file.
 */
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// The workspace root holds design/ (the repo lives either in portafolio-personal/ or in .worktrees/<branch>/, one level below it).
const WORKSPACE = path.resolve(ROOT, '..', '..');
const DESIGN = process.argv[2] ?? path.join(WORKSPACE, 'design', 'bandas-secciones', 'entrega-chiloe-v2');
const OUT_DIR = path.join(ROOT, 'public', 'secciones');
const STATES = ['dia', 'atardecer', 'noche'];

const SCENES = [
  {
    id: 'bosque',
    sources: { dia: 'originales/bosque-dia.png', atardecer: 'originales/bosque-atardecer.png', noche: 'originales/bosque-noche.png' },
    widths: { dia: [780, 1200, 1440], atardecer: [780, 1200, 1440], noche: [780, 1200, 1440] },
  },
  {
    id: 'iglesia',
    sources: { dia: 'originales/image_e964715f.jpg', atardecer: 'originales/iglesia-atardecer.png', noche: 'originales/image_553e5120.jpg' },
    widths: { dia: [780, 1200, 1440], atardecer: [780, 1200, 1440], noche: [780, 1200, 1440] },
  },
  {
    id: 'faro',
    sources: { dia: 'originales/footer-dia.jpeg', atardecer: 'originales/faro-atardecer.png', noche: 'originales/footer-noche.jpeg' },
    widths: { dia: [780, 1200, 1344], atardecer: [780, 1200, 1440], noche: [780, 1200, 1344] },
  },
];

await mkdir(OUT_DIR, { recursive: true });
for (const scene of SCENES) {
  for (const state of STATES) {
    const source = path.join(DESIGN, scene.sources[state]);
    const meta = await sharp(source).metadata();
    const widths = (scene.widths[state] ?? scene.widths).filter((width) => width <= (meta.width ?? 0));
    console.log(`${scene.id}-${state}: ${path.relative(ROOT, source)} (${meta.width}x${meta.height})`);
    for (const width of widths) {
      const resized = sharp(source).resize({ width, withoutEnlargement: true });
      for (const [format, options] of [
        ['avif', { quality: 55, effort: 6 }],
        ['webp', { quality: 78 }],
      ]) {
        const file = path.join(OUT_DIR, `${scene.id}-${state}-${width}.${format}`);
        const info = await resized.clone().toFormat(format, options).toFile(file);
        console.log(`  ${path.relative(ROOT, file)}  ${info.width}x${info.height}  ${(info.size / 1024).toFixed(1)} KB`);
      }
    }
  }
}
