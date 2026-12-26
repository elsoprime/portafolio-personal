#!/usr/bin/env node
/**
 * Hero asset pipeline (MAREA): the owner's source art -> optimized AVIF + WebP in public/hero/marea/ and the manifest
 * src/lib/hero-assets.ts (sizes and house boxes in source-pixel space).
 *
 *   npm run hero:assets
 *   npm run hero:assets -- --placeholders    (only the inline placeholders, from the committed backgrounds; nothing in public/ changes)
 *
 * Inputs (committed, scripts/marea/source/): day.webp, the owner's v3 day master without the painted sun (stage G-2 A: the approved
 * Imagenes/propuestas-volcan-corcovado/hero-volcan-dia-3842-v3-sin-sol.png, the sun is drawn in code, 3842 x 1638, exactly twice the 1921 x 819 picture; AI illustration edited by
 * the owner, D10), stored as WebP q96 (SSIM over the four houses 0.995-0.996 against the PNG, 1.3 MB instead of 11.6 MB),
 * and the owner's lab sprites (D8, S17): caleuche.webp (only for the «Explorar proyectos» hover since M6.3 S8; the lab's lancha-0/1.webp stay in the
 * source folder but are not published: the realistic launches below replaced them), the five figures brujo, voladora, pincoya, trauco and
 * invunche (.webp, 216 x 240: since lanchas-realistas T2 only the kitchen carvings print them, src/lib/carving-illustrations.ts; the hero's night cast
 * and its islotes.webp left the scene), and luna.webp: the full moon of the moon layer (stage B2),
 * cut from the owner's Imagenes/luna/image_b93dbaa6.png (AI illustration, D10) to its disc (920 px square at 52, 52) and stored at 512 px, WebP q95.
 * tarde and night are not stored: they are baked here from day.webp with scripts/marea/solar.frag (a headless browser
 * runs the shader once per phase, at the master's full size), so the pipeline reproduces them and the halo fix is part of the source.
 * Every published width is cut from those full-size frames (any width up to the master's can be made by adding it to WIDTHS).
 * The boats of the hero (stage lanchas-realistas): lancha-amarilla.png is the owner's redraw (hero-lab/assets/lancha-amarilla-v2.png, T0 after
 * L11/L13), lancha-ancud.png the launch seen from astern (hero-lab/assets/Lancha-vista-popa.png, T3) and velero.png the sailboat that replaced the
 * green launch in the channel (hero-lab/assets/Velero-chiloe.png, T5, L40); AI illustrations (D10) on a transparent background, levelled and cut
 * at the waterline here (LAUNCHES).
 *
 * Outputs: <phase>-<width>.<hash>.webp for day, tarde, night at 960, 1921, 2560 and 3840 px wide (<hash>: the first 8 hex of the SHA-256 of
 * the file, listed in the manifest's HERO_FILES; a new picture is a new name, so next.config.ts serves them immutable); caleuche.avif at its
 * native size (never downscaled), and the five kitchen prints as the lab's own <name>.webp copied byte for byte.
 * The HUD clock's sprites (writeHudSprites) go to public/hero/hud/ with fixed names, from scripts/hud/source/ (src/lib/hud-assets.ts lists them).
 * The folder is wiped first, and so are the earlier Blender layers that sat directly in public/hero/ (plate-*, front-*, windows-*).
 * The manifest also gets HERO_PLACEHOLDERS: per phase a 32 px wide WebP of the written background as a data URL (a few hundred bytes,
 * inline in the HTML, D22), painted blurred under the sharp picture until it arrives. The bake of tarde and night is not byte-stable between runs
 * (SwiftShader), so `--placeholders` rebuilds only them from the committed 960 px backgrounds and keeps HERO_ASSETS and HERO_FILES as they are.
 */
import { createHash } from 'node:crypto';
import { copyFile, mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { bakePhases, SOURCE_DIR } from './marea/bake.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const HERO_DIR = path.join(ROOT, 'public', 'hero');
const OUT_DIR = path.join(HERO_DIR, 'marea');
const MANIFEST = path.join(ROOT, 'src', 'lib', 'hero-assets.ts');

const PHASES = ['day', 'tarde', 'night'];
/**
 * The picture's own space: the manifest's size and the house boxes are in these pixels, and the CSS places every layer in percentages of it.
 * The master has its exact aspect (checked), so the frame never moves whatever the source's resolution.
 */
const FRAME = { width: 1921, height: 819 };
/**
 * Published widths: 960 and 1921 for phones (the <img>'s own srcset), and 2560 and 3840 too for every screen wider than a phone (the
 * <picture>'s <source>, M6.3 S7), cut from the 3842 px master (never upscaled).
 */
const WIDTHS = [960, 1921, 2560, 3840];
/** Length of the content hash in the file names. */
const HASH_LENGTH = 8;
/**
 * Detail parity with the lab (S16, S17). The backgrounds are painterly texture, and WebP q80 keeps it better than AVIF per byte: over the houses
 * it keeps 99 % of the source's Laplacian variance and gradient (AVIF q65 4:2:0 kept 91 %, AVIF q90 4:4:4 98 % at twice the bytes: day 384 KB
 * against 188 KB, and +2.2 s of mobile Slow 4G LCP). On screen at 1440 px the two are within 1 % of each other. So the backgrounds are WebP only;
 * the small sprites below stay AVIF at q90, where the bytes are negligible.
 */
/** Night is dark and WebP bands its shadows at q80 (SSIM over the houses 0.957), so it takes q90 (0.979, like the AVIF q65 it replaces); day and tarde are 0.983 and 0.978 at q80. */
const WEBP_QUALITY = { day: 80, tarde: 80, night: 90 };
/** Sprites keep their native size at the same quality: a 2x crop is indistinguishable from the lab's WebP (SSIM >= 0.998). */
const SPRITE_AVIF = { quality: 90, effort: 6, chromaSubsampling: '4:4:4' };
const BOATS = ['caleuche'];
/** The figures the kitchen carvings print (src/lib/carving-illustrations.ts): published as the lab's WebP, untouched; the hero no longer shows them (T2). */
const KITCHEN_PRINTS = ['brujo', 'voladora', 'pincoya', 'trauco', 'invunche'];
/**
 * The launches (lanchas-realistas, T0 after L11: «la lancha que está más lejana está inclinada»). The redraws come with alpha and no light halo
 * (no opaque pixel with min(r, g, b) over 200 next to the transparent background; none seen on a dark ground), so nothing is keyed. They are still drawn three-quarter from
 * above, with the hull sloping and the whole keel showing. `waterline` is the line where each hull meets the water, through two source points
 * (measured along the boot-top: a band of the red bottom shows on B, of the green planking on C, as on a boat afloat): it is levelled by a
 * vertical shear (x stays, y -= slope * x), which keeps the mast and the wheelhouse plumb, where a rotation by the same angle leaned C's mast
 * 9° toward its stern. The hull is kept `below` source px under the levelled line (the stage clips it at the waterline: as the boat heaves up
 * and pitches, more of its wet bottom shows, never a gap under it; hero-boats.ts; C is cut along `contour` instead, with nothing under it and no
 * clip on the stage), the rest is cut away, faded over `feather` px, then cropped
 * tight: the waterline is the sprite's row `HERO_BOATS[].sprite.waterline`. Scaled to `width`: about twice the widest they are drawn (B 200 and C 130 of the 1921 px picture, 2.64x
 * on a 3840 x 2160 screen: 528 and 343 px). AVIF q80 and WebP q88 (the boats are a few tens of KB).
 */
const LAUNCHES = [
  // B, bow to the right: red bottom from y 500 at the stern (x 350) to 590 at the bow (x 1100); the line keeps ~25 px of it. Slope 0.110 (6.3°).
  { name: 'lancha-amarilla', waterline: [[300, 542], [1120, 632]], below: 40, feather: 5, width: 800 },
  // C, bow to the left: the stern's keel ends at y ≈ 535 (x 1120). Cut along its keel (slope −0.157, −8.9°) C still read as leaning to its left
  // (L16: «muy inclinada hacia su izquierda»): the three-quarter view lifts its gunwale toward the bow (slope −0.118 there). Of the cuts compared
  // at 3x (−0.157, −0.137, −0.118, −0.095, −0.075, and −0.095 with a 1.4° turn), −0.095 (−5.4°) reads level: the gunwale about flat, the
  // bow no longer up, the mast plumb; flatter (−0.075) sinks the bow. Cut at y 620 at the bow (L18), the line crossed the planking and left almost
  // no green under the yellow strake: the deck sat at the water (L22: «aun esta como se se estuviera hundiendo»). Of four cuts compared in the scene
  // (.atl/lanchas-realistas/v4/comparar-verde.png) the owner chose V2 (L23): the same slope, 51 px lower, at the bottom of the green planking
  // (where the hull turns under), but its stern ends above that line, in the air (L25: «se levantado como si alguien la estuviera en el aire»):
  // no straight line fits a hull drawn three-quarter from above. So `contour` (L26, after the owner's reference
  // .atl/lanchas-realistas/referencia-duenio-verde.png): the line is 10 px higher, at the fenders' bottom, and where the hull's bottom rises
  // above it (from ~60 % of the length to the rudder, measured from x 300 to 1155) the cut follows the bottom 8 px up, with a foam line 8 px
  // wide along it. Of the variants compared in the scene (.atl/lanchas-realistas/v5/comparar-verde.png) it is the closest to the reference.
  // `wet`: the last 14 px above the cut are darkened to half at it, the wet line of a boat afloat.
  // (The green launch C, cut that way, left the scene in T5: the sailboat below took its place, L40.)
  // ANCUD (T3), seen from astern: the hull is symmetric and its waterline a row, so no shear. Cut at y 855, just under the white strake below the
  // red band (the hull is 427 px wide there, of 562 at the gunwale): keel, rudder and propeller go; 14 px kept under it for the swell.
  { name: 'lancha-ancud', waterline: [[0, 855], [864, 855]], below: 14, feather: 3, width: 400 },
  // The sailboat (T5), bow to the right, levelled like B (L49: «replica la posición que tiene la embarcación en la cual se posa el ave ... alineada
  // correctamente popa y proa con el nivel del mar»). The top of its red bottom, measured at (160, 940), (260, 962), (460, 987) and (610, 992),
  // is a slightly curved line; the least-squares line through the four (slope 0.115, y 945.9 at x 160) is levelled by the vertical shear (the
  // mast stays plumb) and the hull is cut straight 25 px under it, so a band of red shows from stern to bow, as on B. Of three cuts compared
  // in the scene next to B (.atl/lanchas-realistas/t3-t5/v3/comparar-velero.png) the owner chose this one (L51). The tall box (the mast) makes
  // the stage's fade at the waterline a sailboat-only 1 % (globals.css), or it would hide the band.
  { name: 'velero', waterline: [[160, 970.9], [650, 1027.25]], below: 30, feather: 5, width: 480 },
];
const LAUNCH_AVIF = { quality: 80, effort: 6, chromaSubsampling: '4:4:4' };
const LAUNCH_WEBP = { quality: 88, alphaQuality: 90, effort: 6 };
/**
 * The moon is drawn at 2.6 % of the picture (≈ 37 px at 1440, 50 px at 1921): 256 px covers it at 2x and more. AVIF q70: 16 KB, 3 levels RMSE (q90 was 29 KB, more than the WebP).
 * Brightened here, not on screen (owner, B2 review: «Luna más clara y brillante»): gamma 1.8 lifts the disc's mean luminance from 153 to 189 of 255 and
 * keeps the highlights (99th percentile 234 → 243, nothing clipped), where a linear gain flattens the brightest craters to white.
 */
const MOON = { name: 'luna', size: 256, gamma: 1.8, avif: { quality: 70, effort: 6, chromaSubsampling: '4:4:4' }, webp: { quality: 85, effort: 6 } };
/** The blurred first paint (D22): 32 x 14 px, blurred on screen anyway; WebP q80 keeps the colours of the sky, the houses and the sea in < 420 bytes of data URL. */
const PLACEHOLDER = { width: 32, quality: 80 };
/**
 * The HUD clock's sprites (hud-reloj-arco T1, D-T8): the owner's transparent PNGs in scripts/hud/source/ -> public/hero/hud/<name>.avif|webp,
 * fixed names listed in src/lib/hud-assets.ts. `widths` names each file <name>-<width>; `size` fits a square; neither keeps the native size.
 */
const HUD_SOURCE = path.join(ROOT, 'scripts', 'hud', 'source');
const HUD_DIR = path.join(HERO_DIR, 'hud');
const HUD_SPRITES = [
  { source: 'lamina-marco-2x', name: 'marco', widths: [1236, 2472] },
  { source: 'medallon', name: 'medallon', widths: [256, 512] },
  { source: 'sol', name: 'sol', size: 192 },
  ...[1, 2, 3, 4, 5, 6].map((i) => ({ source: `luna-${i}`, name: `luna-${i}`, size: 128 })),
  ...['activo', 'cristal', 'chico'].map((plate) => ({ source: `boton-${plate}`, name: `boton-${plate}` })),
];
// 4:4:4 and high quality so the alpha edges and the gold gradients do not band.
const HUD_AVIF = { quality: 80, effort: 6, chromaSubsampling: '4:4:4' };
const HUD_WEBP = { quality: 88, alphaQuality: 100, effort: 6 };

/**
 * The four houses (Proyectos, Sobre mí, Galería, Contacto), left to right, in source pixels. Measured on day.webp: the
 * owner's boxes (41.5 / 51.15 / 60.8 / 70.45 %, 9.5 % wide, y 42 %, h 33 %) start each box inside its neighbour's side
 * annex (the red shed ends at x 999, the yellow porch roof at 1179, the green house's side shed starts at 1331), so the
 * cuts between houses sit where the annexes end and no box covers part of the next house. Top and bottom are the owner's.
 */
const HOUSE_CUTS = [797, 995, 1176, 1331, 1537];
const HOUSE_TOP = 344;
const HOUSE_BOTTOM = 614;
const houseBoxes = () => HOUSE_CUTS.slice(0, 4).map((x, i) => ({ x, y: HOUSE_TOP, width: (HOUSE_CUTS[i + 1] ?? x) - x, height: HOUSE_BOTTOM - HOUSE_TOP }));

const rgbaBuffer = (image) => Buffer.from(image.data.buffer, image.data.byteOffset, image.data.length);
const rawInput = (image) => ({ raw: { width: image.width, height: image.height, channels: 4 } });

async function readDay() {
  const { data, info } = await sharp(path.join(SOURCE_DIR, 'day.webp')).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data: new Uint8Array(data.buffer, data.byteOffset, data.length), width: info.width, height: info.height };
}

/** A full-size frame scaled down to the picture's own space (FRAME). */
async function toFrame(image) {
  const { data, info } = await sharp(rgbaBuffer(image), rawInput(image)).resize(FRAME.width, FRAME.height).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data: new Uint8Array(data.buffer, data.byteOffset, data.length), width: info.width, height: info.height };
}

/** Writes one background at every width as <name>-<width>.<hash>.webp; returns the bytes per file and the file name per width. */
async function writeBackground(name, image, outDir) {
  const sizes = {};
  const files = {};
  for (const width of WIDTHS) {
    const height = Math.round((image.height * width) / image.width);
    const encoded = await sharp(rgbaBuffer(image), rawInput(image)).resize(width, height).removeAlpha().webp({ quality: WEBP_QUALITY[name], effort: 6 }).toBuffer();
    const file = `${name}-${width}.${createHash('sha256').update(encoded).digest('hex').slice(0, HASH_LENGTH)}.webp`;
    await writeFile(path.join(outDir, file), encoded);
    sizes[file] = encoded.length;
    files[width] = file;
  }
  return { sizes, files };
}

/** The Caleuche: AVIF at native size. The kitchen prints: the lab's WebP copied unchanged. */
async function writeSprites(outDir) {
  const sizes = {};
  for (const name of BOATS) {
    const file = `${name}.avif`;
    await sharp(path.join(SOURCE_DIR, `${name}.webp`)).avif(SPRITE_AVIF).toFile(path.join(outDir, file));
    sizes[file] = (await stat(path.join(outDir, file))).size;
  }
  for (const name of KITCHEN_PRINTS) {
    await copyFile(path.join(SOURCE_DIR, `${name}.webp`), path.join(outDir, `${name}.webp`));
    sizes[`${name}.webp`] = (await stat(path.join(outDir, `${name}.webp`))).size;
  }
  Object.assign(sizes, await writeLaunches(outDir));
  const moon = sharp(path.join(SOURCE_DIR, `${MOON.name}.webp`)).resize(MOON.size).gamma(1, MOON.gamma);
  for (const [format, write] of [
    ['avif', (image) => image.avif(MOON.avif)],
    ['webp', (image) => image.webp(MOON.webp)],
  ]) {
    const file = `${MOON.name}.${format}`;
    await write(moon.clone()).toFile(path.join(outDir, file));
    sizes[file] = (await stat(path.join(outDir, file))).size;
  }
  return sizes;
}

/** Share of its colour a wet hull keeps at and under the waterline (LAUNCHES, `wet`). */
const WET_DARK = 0.5;

/** `contour`: the hull's bottom is the lowest row with this many opaque px side by side (the ropes and fenders hanging off it are narrower)... */
const CONTOUR_RUN = 17;
/** ...and the cut is smoothed by a moving average this many columns wide, so it has no jaggies and no corner where it leaves the straight line. */
const CONTOUR_SMOOTH = 61;
/** `contour.foam`: the colour of the foam line along the cut, and how much of it the hull takes at its peak, `feather` px above the cut. */
const FOAM = { rgb: [236, 243, 246], mix: 0.75 };

/**
 * The row each column is cut at with `contour` (LAUNCHES): the straight waterline `water`, or `draft` px above the hull's bottom where that rises
 * above it (the stern of a hull drawn three-quarter from above), so the hull meets the water along its whole length. Measured from `from` to
 * `to` (source x), smoothed, and held at the end rows outside that span (the stem and the rudder's top rise above it).
 */
function contourRows(data, width, height, dyOf, { from, to, draft }, water) {
  const half = (CONTOUR_RUN - 1) / 2;
  const solid = (x, y) => {
    for (let k = x - half; k <= x + half; k++) if (data[(y * width + k) * 4 + 3] <= 128) return false;
    return true;
  };
  const raw = [];
  for (let x = from; x <= to; x++) {
    let y = height - 1;
    while (y > 0 && !solid(x, y)) y--;
    raw.push(Math.min(water, y + 1 + dyOf(x) - draft));
  }
  const reach = (CONTOUR_SMOOTH - 1) / 2;
  const at = (i) => raw[Math.min(raw.length - 1, Math.max(0, i))];
  const rows = new Float64Array(width);
  for (let x = 0; x < width; x++) {
    const i = Math.min(to, Math.max(from, x)) - from;
    let sum = 0;
    for (let k = i - reach; k <= i + reach; k++) sum += at(k);
    rows[x] = sum / CONTOUR_SMOOTH;
  }
  return rows;
}

/**
 * One launch levelled and cut `below` px under its waterline (LAUNCHES), or with `contour` at the waterline and along its own bottom where that
 * rises above it, with a foam line `contour.foam` px wide along the cut; darkened over `wet` px toward the cut if set: straight RGBA, cropped to the boat.
 */
async function cutLaunch({ name, waterline, below = 0, contour, feather, wet = 0 }) {
  const { data, info } = await sharp(path.join(SOURCE_DIR, `${name}.png`)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width, height } = info;
  const [[x0, y0], [x1, y1]] = waterline;
  const slope = (y1 - y0) / (x1 - x0);
  // The shear moves column x by -slope * x: the levelled picture spans these rows, and the waterline lands on row `water`.
  const shift = Math.min(0, -slope * width);
  const outHeight = Math.ceil(height + Math.abs(slope) * width);
  const water = y0 - slope * x0 - shift + below;
  const rows = contour && contourRows(data, width, height, (x) => -slope * (x + 0.5) - shift, contour, water);
  const rgba = Buffer.alloc(width * outHeight * 4);
  let box = { left: width, top: outHeight, right: -1, bottom: -1 };
  for (let x = 0; x < width; x++) {
    const dy = -slope * (x + 0.5) - shift;
    // The row where this column is cut, and the waterline the wet line darkens toward (the same row with `contour`).
    const cutRow = rows ? rows[x] : water;
    const line = rows ? cutRow : water - below;
    for (let y = 0; y < outHeight; y++) {
      const cut = Math.min(1, Math.max(0, (cutRow - (y + 0.5)) / feather));
      if (cut <= 0) continue;
      // Linear between the two source rows, premultiplied so the transparent grey under the boat does not bleed into its edge.
      const sy = y - dy;
      const top = Math.floor(sy);
      const f = sy - top;
      const sum = [0, 0, 0, 0];
      for (const [row, weight] of [[top, 1 - f], [top + 1, f]]) {
        if (row < 0 || row >= height || weight === 0) continue;
        const i = (row * width + x) * 4;
        const a = (data[i + 3] / 255) * weight;
        for (let c = 0; c < 3; c++) sum[c] += data[i + c] * a;
        sum[3] += a;
      }
      const alpha = sum[3] * cut;
      if (alpha <= 0.02) continue;
      // The wet line: from 1 at `wet` px above the waterline down to WET_DARK at it and under it.
      const above = line - (y + 0.5);
      const dark = wet > 0 ? WET_DARK + (1 - WET_DARK) * Math.min(1, Math.max(0, above / wet)) : 1;
      const o = (y * width + x) * 4;
      // The foam line (`contour.foam`): toward FOAM.rgb, most at `feather` px above the cut, where the hull is still opaque.
      const foam = rows ? FOAM.mix * Math.exp(-(((above - feather) / contour.foam) ** 2)) : 0;
      for (let c = 0; c < 3; c++) rgba[o + c] = Math.round((sum[c] / sum[3]) * dark * (1 - foam) + FOAM.rgb[c] * foam);
      rgba[o + 3] = Math.round(alpha * 255);
      box = { left: Math.min(box.left, x), top: Math.min(box.top, y), right: Math.max(box.right, x), bottom: Math.max(box.bottom, y) };
    }
  }
  return sharp(rgba, { raw: { width, height: outHeight, channels: 4 } }).extract({ left: box.left, top: box.top, width: box.right - box.left + 1, height: box.bottom - box.top + 1 });
}

/** The launches as <name>.avif and <name>.webp (LAUNCHES). */
export async function writeLaunches(outDir) {
  const sizes = {};
  for (const launch of LAUNCHES) {
    const cut = await sharp(await (await cutLaunch(launch)).png().toBuffer()).resize(launch.width);
    for (const [format, write] of [
      ['avif', (image) => image.avif(LAUNCH_AVIF)],
      ['webp', (image) => image.webp(LAUNCH_WEBP)],
    ]) {
      const file = `${launch.name}.${format}`;
      await write(cut.clone()).toFile(path.join(outDir, file));
      sizes[file] = (await stat(path.join(outDir, file))).size;
    }
  }
  return sizes;
}

/** The HUD sprites (HUD_SPRITES) as AVIF and WebP in `outDir`; returns their sizes in bytes by file name. */
export async function writeHudSprites(outDir = HUD_DIR) {
  await mkdir(outDir, { recursive: true });
  const sizes = {};
  for (const sprite of HUD_SPRITES) {
    const source = sharp(path.join(HUD_SOURCE, `${sprite.source}.png`));
    const outputs = sprite.widths
      ? sprite.widths.map((width) => [`${sprite.name}-${width}`, source.clone().resize(width)])
      : [[sprite.name, sprite.size ? source.clone().resize(sprite.size, sprite.size, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }) : source.clone()]];
    for (const [name, image] of outputs) {
      for (const [format, write] of [
        ['avif', (img) => img.avif(HUD_AVIF)],
        ['webp', (img) => img.webp(HUD_WEBP)],
      ]) {
        const file = `${name}.${format}`;
        await write(image.clone()).toFile(path.join(outDir, file));
        sizes[file] = (await stat(path.join(outDir, file))).size;
      }
    }
  }
  return sizes;
}

const hex = (r, g, b) => `#${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')}`;

/** Average colour of 4 rows at the top (or bottom) edge: the narrow-screen hero continues the picture above and below with it. */
function edgeColor(image, fromTop) {
  const sums = [0, 0, 0];
  const rows = 4;
  for (let r = 0; r < rows; r++) {
    const y = fromTop ? r : image.height - 1 - r;
    for (let x = 0; x < image.width; x++) for (let c = 0; c < 3; c++) sums[c] += image.data[(y * image.width + x) * 4 + c];
  }
  const n = rows * image.width;
  return hex(...sums.map((sum) => Math.round(sum / n)));
}

/** Share of the picture the hero copy lies over on a wide screen (left, upper part): its brightness decides light or dark text. */
const COPY_REGION = { x0: 0.145, x1: 0.47, y0: 0.1, y1: 0.57 };

/** Mean luminance (0..1) of the picture under the hero copy. */
function copyLuma(image) {
  const [x0, x1] = [COPY_REGION.x0, COPY_REGION.x1].map((f) => Math.round(f * image.width));
  const [y0, y1] = [COPY_REGION.y0, COPY_REGION.y1].map((f) => Math.round(f * image.height));
  let sum = 0;
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const i = (y * image.width + x) * 4;
      sum += 0.2126 * image.data[i] + 0.7152 * image.data[i + 1] + 0.0722 * image.data[i + 2];
    }
  }
  return Number((sum / ((x1 - x0) * (y1 - y0) * 255)).toFixed(3));
}

/**
 * The row where the sea starts: the biggest jump of the row-average brightness in the middle band of the picture (hills
 * and shore above, water below). The CSS water shimmer starts here (--hz).
 */
function horizonRow(image) {
  const luminance = (y) => {
    let sum = 0;
    for (let x = 0; x < image.width; x++) {
      const i = (y * image.width + x) * 4;
      sum += 0.2126 * image.data[i] + 0.7152 * image.data[i + 1] + 0.0722 * image.data[i + 2];
    }
    return sum / image.width;
  };
  let best = 0;
  let row = 0;
  for (let y = Math.round(image.height * 0.5); y < Math.round(image.height * 0.8); y++) {
    const jump = Math.abs(luminance(y + 1) - luminance(y - 1));
    if (jump > best) {
      best = jump;
      row = y;
    }
  }
  return row;
}

/** Placeholder data URL of every phase, from its smallest written background (`files`: HERO_FILES). */
async function placeholders(outDir, files) {
  const urls = {};
  for (const phase of PHASES) {
    const file = path.join(outDir, files[phase][Math.min(...WIDTHS)]);
    const tiny = await sharp(file).resize(PLACEHOLDER.width).webp({ quality: PLACEHOLDER.quality, effort: 6 }).toBuffer();
    urls[phase] = `data:image/webp;base64,${tiny.toString('base64')}`;
  }
  return urls;
}

async function writeManifest(manifestFile, manifest, files, placeholderUrls) {
  const source =
    `// Generated by scripts/hero-assets.mjs (npm run hero:assets). Do not edit by hand.\nimport type { HeroAssets, HeroPhase } from '@/types/hero';\n\n` +
    `export const HERO_ASSETS = ${JSON.stringify(manifest, null, 2)} as const satisfies HeroAssets;\n\n` +
    `/** File of each background per width under /hero/marea/, named by its content (<phase>-<width>.<hash>.webp): served immutable (next.config.ts). */\n` +
    `export const HERO_FILES = ${JSON.stringify(files, null, 2)} as const satisfies Readonly<Record<HeroPhase, Readonly<Record<number, string>>>>;\n\n` +
    `/** Tiny WebP of each background as a data URL (${PLACEHOLDER.width} px wide): the blurred first paint under the sharp picture (D22). */\n` +
    `export const HERO_PLACEHOLDERS = ${JSON.stringify(placeholderUrls, null, 2)} as const satisfies Readonly<Record<HeroPhase, string>>;\n`;
  await writeFile(manifestFile, source);
}

/** Rewrites only the placeholders of the manifest, from the backgrounds already in `outDir`: no bake, no file in public/ is touched. */
export async function buildPlaceholders({ outDir = OUT_DIR, manifestFile = MANIFEST } = {}) {
  const text = await readFile(manifestFile, 'utf8');
  const current = /export const HERO_ASSETS = (\{[\s\S]*?\n\}) as const/.exec(text);
  const files = /export const HERO_FILES = (\{[\s\S]*?\n\}) as const/.exec(text);
  if (!current?.[1] || !files?.[1]) throw new Error(`${manifestFile}: HERO_ASSETS or HERO_FILES not found (run the full npm run hero:assets)`);
  const urls = await placeholders(outDir, JSON.parse(files[1]));
  await writeManifest(manifestFile, JSON.parse(current[1]), JSON.parse(files[1]), urls);
  return urls;
}

export async function buildHeroAssets({ outDir = OUT_DIR, manifestFile = MANIFEST, cleanDirs = [outDir, path.dirname(outDir)] } = {}) {
  await mkdir(outDir, { recursive: true });
  for (const dir of cleanDirs) for (const entry of await readdir(dir, { withFileTypes: true })) if (entry.isFile() && /\.(avif|webp)$/.test(entry.name)) await rm(path.join(dir, entry.name));

  const day = await readDay();
  if (day.width * FRAME.height !== day.height * FRAME.width) throw new Error(`day.webp is ${day.width}x${day.height}: not the ${FRAME.width}x${FRAME.height} picture's frame`);
  const baked = await bakePhases();
  const images = { day, ...baked };
  const bytes = {};
  const files = {};
  const skyTop = {};
  const seaBottom = {};
  const copy = {};
  const horizons = [];
  for (const phase of PHASES) {
    const image = images[phase];
    if (image.width !== day.width || image.height !== day.height) throw new Error(`${phase}: size differs from day.webp`);
    // Measured in the picture's own space, like the house boxes.
    const framed = await toFrame(image);
    horizons.push(horizonRow(framed));
    skyTop[phase] = edgeColor(framed, true);
    seaBottom[phase] = edgeColor(framed, false);
    copy[phase] = copyLuma(framed);
    const written = await writeBackground(phase, image, outDir);
    Object.assign(bytes, written.sizes);
    files[phase] = written.files;
  }
  Object.assign(bytes, await writeSprites(outDir));
  for (const [file, size] of Object.entries(await writeHudSprites())) bytes[`hud/${file}`] = size;

  const manifest = {
    width: FRAME.width,
    height: FRAME.height,
    widths: WIDTHS,
    formats: ['webp'],
    houses: houseBoxes(),
    // Lowest of the three phases: the sea has started at or above this row in all of them.
    horizon: Math.max(...horizons),
    skyTop,
    seaBottom,
    copyLuma: copy,
  };
  await writeManifest(manifestFile, manifest, files, await placeholders(outDir, files));
  return { manifest, bytes };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain && process.argv.includes('--placeholders')) {
  for (const [phase, url] of Object.entries(await buildPlaceholders())) console.log(`placeholder ${phase.padEnd(6)} ${url.length} B data URL`);
} else if (isMain) {
  const { manifest, bytes } = await buildHeroAssets();
  const kb = (n) => `${(n / 1024).toFixed(1)} KB`;
  console.log(`source: ${SOURCE_DIR}, picture ${manifest.width}x${manifest.height}, horizon ${manifest.horizon}`);
  for (const [file, size] of Object.entries(bytes)) console.log(`${file.padEnd(30)} ${String(size).padStart(8)} B  ${kb(size)}`);
  console.log(`houses: ${JSON.stringify(manifest.houses)}`);
}
