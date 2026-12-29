#!/usr/bin/env node
/**
 * The scene stills of the home sections (bandas-secciones T2/T4a/T2c, entrega Chiloé v2 + HD masters): three landscapes — bosque (banda1,
 * Chiloé adentro), iglesia (banda2, Iglesia y bahía) and faro (contacto y pie) — each in the owner's day, sunset and night versions,
 * without sun or moon painted (the live sky of each scene unit goes over them) -> AVIF + WebP in public/secciones/.
 *
 *   node scripts/secciones-assets.mjs [<design dir> [<out dir>]]
 *
 * `<design dir>` defaults to design/bandas-secciones/entrega-chiloe-v2/ of the workspace (the folder above this repository); read only.
 * `<out dir>` defaults to public/secciones/.
 *
 * Sources: the nine HD masters of `<design dir>/originales-hd/<scene>-<state>.png` (Upscayl 4× of the v2 paintings, approved by the owner,
 * 2026-12-29), never served and never edited: their SHA-256 is checked against `<design dir>/SHA256-HD.txt` before anything is read.
 *   - bosque 7656×3288 ×3 · iglesia 5972×2560 (day, night), 7660×3284 (sunset) · faro 5376×3024 (day, night), 6688×3764 (sunset).
 *
 * One frame per trio (the day master's): every state is mapped onto it with a uniform scale (validacion.md, .atl/bandas-secciones/t2c/),
 * so the three paintings of a trio come out with identical dimensions at each width and the scene units mix them pixel for pixel.
 * Day and night are exactly ×4 of their v2 frame and register with each other (≤ 0.2 px of the v2 frame); the SUNSET was already
 * misaligned with them in v2 (iglesia up to 2.9 px of the frame, bosque 1.7, faro 0.75: S16 §9 «evitar doble exposición perceptible»),
 * so only the sunset is resampled with the measured affine correction `A(x + dx, y + dy)`, `dx = a0 + a1·u + a2·v`,
 * `dy = b0 + b1·u + b2·v`, `u = x − W/2`, `v = y − H/2`, in px of the v2 frame (the model of verif-<scene>.json, scaled to each width).
 * Widths: 780, 1200, 1440, 1920, 2560, 2880 and 3840, never enlarged (the narrowest master of a trio is 5376 wide, so all seven apply).
 * Quality settings are those of v2 (AVIF q55 effort 6, WebP q78). Outputs of a previous run that nothing produces anymore are removed.
 */
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { mkdir, readdir, readFile, unlink } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import sharp from 'sharp';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// The workspace root holds design/ (the repo lives either in portafolio-personal/ or in .worktrees/<branch>/, one level below it).
const WORKSPACE = path.resolve(ROOT, '..', '..');
export const ESTADOS = ['dia', 'atardecer', 'noche'];
export const ANCHOS = [780, 1200, 1440, 1920, 2560, 2880, 3840];
export const CALIDAD = [
  ['avif', { quality: 55, effort: 6 }],
  ['webp', { quality: 78 }],
];

/**
 * The trios. `marco` is the v2 frame of the day painting (the coordinate space of the measurements); `correccion` the affine model of
 * the sunset against it (validacion.md §4 «Corrección propuesta», verif-<scene>.json `modelo`: ax = [a0, a1, a2], ay = [b0, b1, b2]).
 */
export const TRIOS = [
  {
    id: 'bosque',
    marco: { w: 1914, h: 822 },
    correccion: { ax: [-0.5628, 0.001098, -0.0005008], ay: [-0.01676, 0.0007295, 0.001504] },
  },
  {
    id: 'iglesia',
    marco: { w: 1493, h: 640 },
    correccion: { ax: [-0.5357, 0.0004798, 0.001116], ay: [1.236, 0.000881, 0.003022] },
  },
  {
    id: 'faro',
    marco: { w: 1344, h: 756 },
    correccion: { ax: [-0.3393, 0.0006575, -0.0002605], ay: [-0.08934, 0.00007693, -0.000118] },
    // The sunset's sea horizon sits 1.3–1.8 px of the frame ABOVE the day's and the night's (level at row 329.9; theirs 331.2–331.7, a
    // hair tilted), a line the affine model cannot see (validacion.md §5.3): a local vertical shift of only that band, feathered.
    horizonte: {
      fila: 330,
      plano: 2, // rows around the horizon that move by the full amount
      rampa: 12, // rows over which the shift fades out above and below
      // columns of the straight horizon (x of the frame → rows to move down), measured on the clean columns: day − sunset
      desplazamiento: [[0, 1.8], [300, 1.65], [650, 1.32], [800, 1.35]],
      xFin: 860, // the shift is gone by here (the cliffs begin)
    },
  },
];

/** Dimensions of a trio's frame at a width: the day master's proportion, rounded like sharp does. */
export const dimensionesDelMarco = (maestro, ancho) => ({ w: ancho, h: Math.round((ancho * maestro.h) / maestro.w) });

/** Catmull-Rom weights of the four taps around a fractional position. */
function pesosCubicos(t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [(-t3 + 2 * t2 - t) / 2, (3 * t3 - 5 * t2 + 2) / 2, (-3 * t3 + 4 * t2 + t) / 2, (t3 - t2) / 2];
}

/**
 * Resamples an RGB buffer (3 channels, 8 bits, `ancho`×`alto`) at `(x + dx, y + dy)` with the bicubic Catmull-Rom kernel, the edges
 * replicated: `dx`/`dy` are functions of the OUTPUT pixel (px of this buffer). Pure: same input, same output.
 */
export function muestrearConDesplazamiento(rgb, ancho, alto, desplazamiento) {
  const salida = Buffer.allocUnsafe(rgb.length);
  const wx = new Float64Array(4);
  const wy = new Float64Array(4);
  for (let y = 0; y < alto; y++) {
    for (let x = 0; x < ancho; x++) {
      const [dx, dy] = desplazamiento(x, y);
      const sx = x + dx;
      const sy = y + dy;
      const x0 = Math.floor(sx);
      const y0 = Math.floor(sy);
      wx.set(pesosCubicos(sx - x0));
      wy.set(pesosCubicos(sy - y0));
      for (let c = 0; c < 3; c++) {
        let acumulado = 0;
        for (let j = 0; j < 4; j++) {
          const yy = Math.min(alto - 1, Math.max(0, y0 - 1 + j));
          let fila = 0;
          for (let i = 0; i < 4; i++) {
            const xx = Math.min(ancho - 1, Math.max(0, x0 - 1 + i));
            fila += wx[i] * rgb[(yy * ancho + xx) * 3 + c];
          }
          acumulado += wy[j] * fila;
        }
        salida[(y * ancho + x) * 3 + c] = acumulado < 0 ? 0 : acumulado > 255 ? 255 : Math.round(acumulado);
      }
    }
  }
  return salida;
}

/** Rows (px of the frame) the horizon band moves down at column `x` of the frame: the measured table, interpolated, fading to 0 at `xFin`. */
function bajadaDelHorizonte({ desplazamiento, xFin }, x) {
  const ultimo = desplazamiento[desplazamiento.length - 1];
  if (!ultimo || x >= xFin) return 0;
  let valor = ultimo[1];
  if (x <= (desplazamiento[0]?.[0] ?? 0)) valor = desplazamiento[0]?.[1] ?? 0;
  else
    for (let i = 1; i < desplazamiento.length; i++) {
      const a = desplazamiento[i - 1];
      const b = desplazamiento[i];
      if (a && b && x <= b[0]) {
        valor = a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0]);
        break;
      }
    }
  const aparte = x - ultimo[0];
  return aparte <= 0 ? valor : valor * 0.5 * (1 + Math.cos((Math.PI * aparte) / (xFin - ultimo[0])));
}

/** 1 within `plano` rows of the horizon, a cosine fade to 0 over `rampa` rows beyond. */
function pesoDelHorizonte({ fila, plano, rampa }, y) {
  const lejos = Math.abs(y - fila) - plano;
  return lejos <= 0 ? 1 : lejos >= rampa ? 0 : 0.5 * (1 + Math.cos((Math.PI * lejos) / rampa));
}

/**
 * The displacement of the sunset's correction at output pixel `(x, y)` of a frame `ancho` wide, in px of that output: the affine model
 * plus, where the trio has one, the local shift of the horizon band (the content goes DOWN, so the sample is taken higher).
 */
export function desplazamientoAfin(trio, ancho, alto) {
  const { ax, ay } = trio.correccion;
  const k = ancho / trio.marco.w;
  const ky = alto / trio.marco.h;
  return (x, y) => {
    const u = x / k - trio.marco.w / 2;
    const v = y / ky - trio.marco.h / 2;
    const horizonte = trio.horizonte ? bajadaDelHorizonte(trio.horizonte, x / k) * pesoDelHorizonte(trio.horizonte, y / ky) : 0;
    return [k * (ax[0] + ax[1] * u + ax[2] * v), ky * (ay[0] + ay[1] * u + ay[2] * v - horizonte)];
  };
}

async function sha256(archivo) {
  const hash = createHash('sha256');
  for await (const trozo of createReadStream(archivo)) hash.update(trozo);
  return hash.digest('hex');
}

/** Checks the nine masters against SHA256-HD.txt (`<hex>  originales-hd/<name>.png` per line); throws on any mismatch or absence. */
export async function verificarMaestros(design) {
  const lineas = (await readFile(path.join(design, 'SHA256-HD.txt'), 'utf8')).split(/\r?\n/).filter(Boolean);
  const esperado = new Map(lineas.map((l) => [l.slice(66).trim(), l.slice(0, 64).toLowerCase()]));
  for (const trio of TRIOS) {
    for (const estado of ESTADOS) {
      const nombre = `originales-hd/${trio.id}-${estado}.png`;
      const hex = esperado.get(nombre);
      if (!hex) throw new Error(`SHA256-HD.txt no lista ${nombre}`);
      const real = await sha256(path.join(design, nombre));
      if (real !== hex) throw new Error(`SHA-256 distinto en ${nombre}: ${real} (esperado ${hex})`);
    }
  }
}

/** One width of a state: the RGB buffer at the trio's frame (the sunset resampled with the affine correction). */
export async function derivar(trio, estado, fuente, ancho, maestroDia) {
  const { w, h } = dimensionesDelMarco(maestroDia, ancho);
  const base = sharp(fuente, { limitInputPixels: false }).removeAlpha().resize({ width: w, height: h, fit: 'fill', kernel: 'lanczos3' });
  if (estado !== 'atardecer') return { w, h, rgb: null, imagen: base };
  const { data } = await base.toColourspace('srgb').raw().toBuffer({ resolveWithObject: true });
  const rgb = muestrearConDesplazamiento(data, w, h, desplazamientoAfin(trio, w, h));
  return { w, h, rgb, imagen: sharp(rgb, { raw: { width: w, height: h, channels: 3 } }) };
}

async function main() {
  const design = path.resolve(process.argv[2] ?? path.join(WORKSPACE, 'design', 'bandas-secciones', 'entrega-chiloe-v2'));
  const outDir = path.resolve(process.argv[3] ?? path.join(ROOT, 'public', 'secciones'));
  await verificarMaestros(design);
  console.log('SHA-256 de los nueve másteres: OK');
  await mkdir(outDir, { recursive: true });
  const producidos = new Set();
  const bytes = { porAncho: {}, porEscena: {} };
  for (const trio of TRIOS) {
    const fuente = (estado) => path.join(design, 'originales-hd', `${trio.id}-${estado}.png`);
    const maestroDia = await sharp(fuente('dia'), { limitInputPixels: false }).metadata();
    for (const estado of ESTADOS) {
      const meta = await sharp(fuente(estado), { limitInputPixels: false }).metadata();
      console.log(`${trio.id}-${estado}: ${path.relative(ROOT, fuente(estado))} (${meta.width}x${meta.height})`);
      for (const ancho of ANCHOS.filter((a) => a <= (maestroDia.width ?? 0))) {
        const { imagen } = await derivar(trio, estado, fuente(estado), ancho, { w: maestroDia.width, h: maestroDia.height });
        for (const [formato, opciones] of CALIDAD) {
          const archivo = path.join(outDir, `${trio.id}-${estado}-${ancho}.${formato}`);
          const info = await imagen.clone().toFormat(formato, opciones).toFile(archivo);
          producidos.add(path.basename(archivo));
          bytes.porAncho[`${formato}-${ancho}`] = (bytes.porAncho[`${formato}-${ancho}`] ?? 0) + info.size;
          bytes.porEscena[`${trio.id}-${formato}`] = (bytes.porEscena[`${trio.id}-${formato}`] ?? 0) + info.size;
          console.log(`  ${path.relative(ROOT, archivo)}  ${info.width}x${info.height}  ${(info.size / 1024).toFixed(1)} KB`);
        }
      }
    }
  }
  // Outputs of earlier runs that nothing produces anymore (e.g. the v2 faro day/night at their native 1344).
  for (const nombre of await readdir(outDir)) {
    if (/^(bosque|iglesia|faro)-(dia|atardecer|noche)-\d+\.(avif|webp)$/.test(nombre) && !producidos.has(nombre)) {
      await unlink(path.join(outDir, nombre));
      console.log(`retirado: ${nombre}`);
    }
  }
  console.log('bytes por ancho y formato:', JSON.stringify(bytes.porAncho));
  console.log('bytes por escena y formato:', JSON.stringify(bytes.porEscena));
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) await main();
