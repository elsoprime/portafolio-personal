/**
 * The surfaces of the first-person kitchen, synthesised in the browser from ONE plate (M7, port of the owner-approved
 * prototype `cocina-pala.html`): the walls, floor, ceiling, door, the corner returns and the small objects (utensils,
 * hinges, basket) are drawn with canvas from regions of `interior-lab/propuestas/cocina-sin-tallas.webp` (1672 × 941).
 * The coordinates below are pixels of that plate. Nothing here is a separate asset: change the plate and the room
 * follows. Browser-only (canvas). The canvases are encoded off the main thread (`toBlob`) into object URLs the CSS planes
 * use as backgrounds, and the work yields to the browser between surfaces, so drawing the room never blocks input.
 */
import { DECORATIVE_PRINTS, type DecorativePrint } from '@/lib/carving-illustrations';

/** Width and height of the plate every region below is measured on. */
export const PLATE_WIDTH = 1672;
export const PLATE_HEIGHT = 941;
/** Size of a wall in the room, px (the plate plus the returns of the corners). */
export const WALL_WIDTH = 1892;
export const WALL_HEIGHT = 943;

type Canvas2D = { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D };

/** Encodes canvases into object URLs; `release` frees them all. */
type Encoder = { encode: (canvas: HTMLCanvasElement, type?: 'image/webp' | 'image/png', quality?: number) => Promise<string>; release: () => void };

function createEncoder(): Encoder {
  const urls: string[] = [];
  return {
    encode: (canvas, type = 'image/png', quality) =>
      new Promise<string>((resolve, reject) => {
        canvas.toBlob(
          (blob) => {
            if (!blob) {
              reject(new Error('The canvas could not be encoded'));
              return;
            }
            const url = URL.createObjectURL(blob);
            urls.push(url);
            resolve(url);
          },
          type,
          quality,
        );
      }),
    release: () => urls.forEach((url) => URL.revokeObjectURL(url)),
  };
}

/** Lets the browser handle input and paint between two pieces of drawing. */
const rest = (): Promise<void> => new Promise((resolve) => window.setTimeout(resolve, 0));

/** `readback` marks a canvas whose pixels are read with `getImageData`: the browser keeps it in memory instead of on the GPU. */
function makeCanvas(width: number, height: number, readback = false): Canvas2D {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: readback });
  if (!ctx) throw new Error('Canvas 2D is not available');
  return { canvas, ctx };
}

/** Linear congruential generator seeded as the prototype: the same plate always yields the same boards. */
function createRandom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

const smooth = (low: number, high: number, value: number): number => {
  const k = Math.max(0, Math.min(1, (value - low) / (high - low)));
  return k * k * (3 - 2 * k);
};

/** A rectangular region of the plate as a data URL. */
function crop(plate: HTMLImageElement, enc: Encoder, sx: number, sy: number, sw: number, sh: number): Promise<string> {
  const { canvas, ctx } = makeCanvas(sw, sh);
  ctx.drawImage(plate, sx, sy, sw, sh, 0, 0, sw, sh);
  return enc.encode(canvas, 'image/webp', 0.94);
}

/** The cut-out of an object of the plate: only the pixels inside `path`, on a transparent box. */
function cutout(plate: HTMLImageElement, enc: Encoder, path: string, box: readonly [number, number, number, number]): Promise<string> {
  const [x, y, w, h] = box;
  const { canvas, ctx } = makeCanvas(w, h);
  ctx.translate(-x, -y);
  ctx.clip(new Path2D(path), 'evenodd');
  ctx.drawImage(plate, 0, 0);
  return enc.encode(canvas, 'image/png');
}

/** The illustrations of the framed prints are small (216 × 240); an image that does not load only leaves its frame off the wall. */
function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = src;
  });
}

/**
 * A framed print for the lower shelf (the prototype's `enmarcar`): a wooden frame cut from the plate's own timber, a dark
 * inner edge, a paper mat and the illustration centred on it. Drawn once into a static texture, like the rest of the room.
 */
function framedPrint(plate: HTMLImageElement, art: HTMLImageElement, enc: Encoder): Promise<string> {
  const w = 260;
  const h = 300;
  const { canvas, ctx } = makeCanvas(w, h);
  const frame = ctx.createLinearGradient(0, 0, w, h);
  frame.addColorStop(0, '#8a5a32');
  frame.addColorStop(0.5, '#5b361d');
  frame.addColorStop(1, '#3a2213');
  ctx.fillStyle = frame;
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(plate, 560, 550, 40, 110, 0, 0, w, 22);
  ctx.drawImage(plate, 560, 550, 40, 110, 0, h - 22, w, 22);
  ctx.drawImage(plate, 560, 550, 40, 110, 0, 0, 22, h);
  ctx.drawImage(plate, 560, 550, 40, 110, w - 22, 0, 22, h);
  ctx.fillStyle = '#00000045';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#2a1a12';
  ctx.fillRect(22, 22, w - 44, h - 44);
  const paper = ctx.createRadialGradient(w / 2, h / 2, 20, w / 2, h / 2, 170);
  paper.addColorStop(0, '#e9d6b0');
  paper.addColorStop(1, '#a88a62');
  ctx.fillStyle = paper;
  ctx.fillRect(30, 30, w - 60, h - 60);
  const fit = Math.min((w - 72) / art.naturalWidth, (h - 72) / art.naturalHeight);
  ctx.drawImage(art, w / 2 - (art.naturalWidth * fit) / 2, h / 2 - (art.naturalHeight * fit) / 2, art.naturalWidth * fit, art.naturalHeight * fit);
  ctx.strokeStyle = '#ffe2a640';
  ctx.lineWidth = 2;
  ctx.strokeRect(23, 23, w - 46, h - 46);
  return enc.encode(canvas, 'image/webp', 0.92);
}

/** Wall of vertical boards: strips of the plate's own wood, darkened and separated by seams, lit by the lamp side. */
function wood(plate: HTMLImageElement, enc: Encoder, random: () => number): Promise<string> {
  const { canvas, ctx } = makeCanvas(1890, 950);
  let x = 0;
  while (x < canvas.width) {
    const w = 28 + Math.floor(random() * 44);
    const sx = 595 + Math.floor(random() * 375);
    let dy = -random() * 130;
    for (let j = 0; dy < 950; j++, dy += 131) {
      ctx.save();
      ctx.translate(x, dy + (j % 2 ? 132 : 0));
      if (j % 2) ctx.scale(1, -1);
      ctx.drawImage(plate, sx, 548, w, 127, 0, 0, w, 132);
      ctx.restore();
    }
    ctx.fillStyle = `rgba(55,26,11,${0.12 + random() * 0.25})`;
    ctx.fillRect(x, 0, w, 950);
    ctx.fillStyle = '#2f180fd9';
    ctx.fillRect(x, 0, 2, 950);
    ctx.fillStyle = '#b476545e';
    ctx.fillRect(x + 2, 0, 1.5, 950);
    x += w;
  }
  const glow = ctx.createRadialGradient(1580, 677, 40, 1410, 650, 1550);
  glow.addColorStop(0, '#de974e19');
  glow.addColorStop(0.65, '#24141242');
  glow.addColorStop(1, '#130d0b9c');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const shade = ctx.createLinearGradient(0, 0, 0, 950);
  shade.addColorStop(0, '#1a100cd9');
  shade.addColorStop(0.23, '#170f0900');
  shade.addColorStop(0.74, '#22100900');
  shade.addColorStop(1, '#21100ca1');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, 1890, 950);
  return enc.encode(canvas, 'image/webp', 0.92);
}

/** Door of the right wall: grey-green boards made from the plate's wood. */
function door(plate: HTMLImageElement, enc: Encoder, random: () => number): Promise<string> {
  const { canvas, ctx } = makeCanvas(405, 780, true);
  ctx.fillStyle = '#2f3028';
  ctx.fillRect(0, 0, 405, 780);
  for (let x = 0; x < 405; x += 51) {
    const u = 626 + Math.floor(random() * 270);
    for (let j = 0; j < 5; j++) {
      ctx.save();
      ctx.translate(x, (j + (j % 2)) * 156);
      if (j % 2) ctx.scale(1, -1);
      ctx.drawImage(plate, u, 550, 51, 121, 0, 0, 51, 157);
      ctx.restore();
    }
  }
  const image = ctx.getImageData(0, 0, 405, 780);
  const px = image.data;
  for (let j = 0; j < px.length; j += 4) {
    const r = px[j] ?? 0;
    const g = px[j + 1] ?? 0;
    const b = px[j + 2] ?? 0;
    const light = 0.56 * r + 0.32 * g + 0.12 * b;
    px[j] = light * 0.54 + 8;
    px[j + 1] = light * 0.74 + 16;
    px[j + 2] = light * 0.68 + 13;
  }
  ctx.putImageData(image, 0, 0);
  for (let x = 1; x < 405; x += 51) {
    ctx.fillStyle = '#181f1cd6';
    ctx.fillRect(x, 0, 2, 780);
    ctx.fillStyle = '#91a68d65';
    ctx.fillRect(x + 2, 0, 2, 780);
  }
  const lit = ctx.createLinearGradient(0, 0, 405, 780);
  lit.addColorStop(0, '#bea46424');
  lit.addColorStop(0.55, '#56321a10');
  lit.addColorStop(1, '#0c080980');
  ctx.fillStyle = lit;
  ctx.fillRect(0, 0, 405, 780);
  return enc.encode(canvas, 'image/webp', 0.92);
}

/** Iron hinge strap (`knob` false) or the door handle plate with its brass knob (`knob` true). */
function iron(enc: Encoder, width: number, height: number, knob: boolean): Promise<string> {
  const { canvas, ctx } = makeCanvas(width, height);
  const metal = ctx.createLinearGradient(0, 0, 0, height);
  metal.addColorStop(0, '#9b8770');
  metal.addColorStop(0.18, '#55483a');
  metal.addColorStop(0.6, '#28241e');
  metal.addColorStop(1, '#554639');
  ctx.fillStyle = metal;
  ctx.beginPath();
  if (knob) {
    ctx.roundRect(1, 1, width - 2, height - 2, 8);
  } else {
    ctx.moveTo(1, 2);
    ctx.lineTo(width * 0.8, 5);
    ctx.lineTo(width - 2, height / 2);
    ctx.lineTo(width * 0.8, height - 5);
    ctx.lineTo(1, height - 2);
    ctx.closePath();
  }
  ctx.fill();
  const xs = knob ? [width / 2] : [width * 0.1, width * 0.36, width * 0.7];
  const ys = knob ? [7, height - 8] : [height * 0.5];
  for (const x of xs) {
    for (const y of ys) {
      ctx.fillStyle = '#211c17';
      ctx.beginPath();
      ctx.arc(x, y, 2.3, 0, 7);
      ctx.fill();
      ctx.fillStyle = '#b3a183';
      ctx.fillRect(x - 1, y - 1, 1.5, 1);
    }
  }
  if (knob) {
    const brass = ctx.createRadialGradient(width * 0.43, height * 0.42, 1, width * 0.53, height * 0.46, 12);
    brass.addColorStop(0, '#ead6a2');
    brass.addColorStop(0.35, '#ad8856');
    brass.addColorStop(0.74, '#765431');
    brass.addColorStop(1, '#3c3022');
    ctx.fillStyle = brass;
    ctx.beginPath();
    ctx.ellipse(width / 2, height * 0.47, 12, 13, 0, 0, 7);
    ctx.fill();
    ctx.fillStyle = '#211b15';
    ctx.fillRect(width / 2 - 1, height * 0.75, 2, 4);
  }
  return enc.encode(canvas);
}

/** Floor (`floor` true) or ceiling boards, made from the plate's own planks and rafters. */
function boards(plate: HTMLImageElement, enc: Encoder, random: () => number, floor: boolean): Promise<string> {
  const { canvas, ctx } = makeCanvas(1480, 1140);
  ctx.fillStyle = floor ? '#6c3928' : '#3c251c';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  let x = 0;
  while (x < 1480) {
    const w = floor ? 72 + random() * 32 : 85 + random() * 63;
    let y = -130 * random();
    while (y < 1140) {
      const h = 210 + random() * 160;
      const sx = floor ? 240 + random() * 75 : 590 + random() * 280;
      const sy = floor ? 875 : 548;
      ctx.drawImage(plate, sx, sy, floor ? 67 : 50, floor ? 48 : 119, x, y, w + 0.5, h + 0.5);
      ctx.fillStyle = floor ? '#4d231d36' : '#2519108c';
      ctx.fillRect(x, y, w, h);
      ctx.fillStyle = '#170e0e66';
      ctx.fillRect(x, y, w, 2.5);
      y += h;
    }
    ctx.fillStyle = '#180f0ccc';
    ctx.fillRect(x, 0, 2.5, 1140);
    ctx.fillStyle = '#bba2874d';
    ctx.fillRect(x + 3, 0, 1.5, 1140);
    x += w;
  }
  return enc.encode(canvas, 'image/webp', 0.9);
}

/**
 * The inside return of a corner (`right` false = the left one): the painted side profile of the front wall, carried
 * onto the side wall so the corner has no visible cut. Each column of the strip is a depth into the wall; it picks the
 * plate's own pixels (wall, floor or ceiling) and fades out. All distances are room units, not viewport coordinates.
 */
function corner(pixels: Uint8ClampedArray, enc: Encoder, right: boolean): Promise<string> {
  const w = WALL_WIDTH;
  const h = WALL_HEIGHT;
  const { canvas, ctx } = makeCanvas(w, h);
  const small = makeCanvas(256, h, true);
  const image = small.ctx.createImageData(256, h);
  const out = image.data;
  for (let depth = 0; depth < 256; depth++) {
    for (let y = 0; y < h; y++) {
      const yy = Math.max(0, Math.min(PLATE_HEIGHT - 1, (y * 0.998 + 0.2) | 0));
      const floorEdge = right ? 724 : 899;
      const floorMix = smooth(floorEdge - 2, floorEdge + 4, yy - depth * (right ? 0.78 : 0.44));
      const cap = right ? 110 : 23;
      const ceilingMix = 1 - smooth(cap - 10, cap, yy + depth * 0.65);
      let width = right ? 42 : 35;
      if (right && yy > 135 && yy < 716) width = 29;
      if (!right && yy > 403 && yy < 906) width = yy > 680 ? 60 : 39;
      const k = 1 - smooth(0, width, depth);
      const alpha = Math.max(k, floorMix, ceilingMix) * (1 - smooth(191, 248, depth));
      if (!alpha) continue;
      let d = depth * (right ? 0.53 : 0.42);
      if (floorMix > 0.4) d = depth * 0.84;
      if (ceilingMix > 0.4) d = depth * 0.65;
      let sampleY = yy;
      if (floorMix > 0.1) sampleY = Math.min(PLATE_HEIGHT - 1, Math.max(floorEdge, yy - depth * (right ? 0.76 : 0.4)));
      if (ceilingMix > 0.1) sampleY = Math.max(0, yy + depth * 0.32);
      const x = right ? PLATE_WIDTH - 1 - Math.floor(d) : Math.floor(d);
      const source = (Math.min(PLATE_HEIGHT - 1, Math.floor(sampleY)) * PLATE_WIDTH + x) * 4;
      const target = (y * 256 + (right ? depth : 255 - depth)) * 4;
      const shade = 1 - 0.22 * smooth(0, 105, depth);
      for (let channel = 0; channel < 3; channel++) out[target + channel] = (pixels[source + channel] ?? 0) * shade;
      out[target + 3] = Math.round(alpha * 255);
    }
  }
  small.ctx.putImageData(image, 0, 0);
  ctx.drawImage(small.canvas, right ? 0 : w - 256, 0);
  return enc.encode(canvas, 'image/png');
}

/** Outlines (SVG path, bounding box) of the three utensils and the basket in the plate, cut out for the right wall. */
const SPOON = ['M282 130 Q288 126 293 133 L293 144 L291 230 Q311 234 317 255 Q321 280 302 293 Q286 304 271 292 Q253 281 261 257 Q265 239 281 233 L282 146 Z', [256, 127, 64, 175]] as const;
const LADLE = ['M332 130 Q339 125 343 134 L342 144 L340 282 Q342 303 351 305 Q369 310 367 325 Q361 343 337 342 Q314 338 312 322 Q311 310 330 302 Q336 298 334 284 Z', [311, 127, 59, 217]] as const;
const SKIMMER = ['M379 131 Q385 125 391 133 L390 142 L386 249 Q386 260 398 261 Q416 264 416 278 Q412 292 392 296 Q371 297 363 286 Q353 274 369 265 L380 260 Z', [355, 127, 63, 171]] as const;
const BASKET = [
  'M1244 574 Q1250 561 1275 559 Q1283 536 1305 530 Q1332 518 1350 530 Q1371 544 1374 556 Q1398 558 1405 571 L1394 655 Q1391 673 1381 676 L1268 677 Q1252 675 1252 664 Z M1292 558 Q1335 552 1359 556 Q1345 531 1323 536 Q1306 539 1292 558 Z',
  [1241, 523, 165, 156],
] as const;

export type KitchenTextures = {
  /** The framed prints of the lower shelf, by id (a print whose illustration failed to load is missing). */
  prints: Partial<Record<DecorativePrint['id'], string>>;
  /** Wall boards of each side wall. */
  woodLeft: string;
  woodRight: string;
  ceiling: string;
  floor: string;
  door: string;
  /** Inside returns of the corners (the plate's side profile). */
  cornerLeft: string;
  cornerRight: string;
  /** Beams, shelf boards and dark wood cut from the plate. */
  beam: string;
  cornerBeam: string;
  board: string;
  shelfTop: string;
  shelfTopWide: string;
  darkwood: string;
  upright: string;
  doorPost: string;
  legFront: string;
  legSide: string;
  wallPost: string;
  hinge: string;
  knob: string;
  spoon: string;
  ladle: string;
  skimmer: string;
  basket: string;
};

/**
 * Every surface of the room, drawn once from the loaded plate (the 1672 × 941 version). Resolves to null if `cancelled()`
 * turns true meanwhile (the component went away); otherwise `release` frees the object URLs.
 */
export async function buildKitchenTextures(plate: HTMLImageElement, cancelled: () => boolean): Promise<{ textures: KitchenTextures; release: () => void } | null> {
  const enc = createEncoder();
  const random = createRandom(31);
  const { ctx } = makeCanvas(PLATE_WIDTH, PLATE_HEIGHT, true);
  ctx.drawImage(plate, 0, 0);
  const pixels = ctx.getImageData(0, 0, PLATE_WIDTH, PLATE_HEIGHT).data;
  // Each step is one surface; the browser gets the thread back between them.
  const step = async <T>(make: () => Promise<T>): Promise<T> => {
    await rest();
    if (cancelled()) throw new Error('cancelled');
    return make();
  };
  try {
    // The order of the random draws is part of the look: left wall, ceiling, floor, right wall, door.
    const woodLeft = await step(() => wood(plate, enc, random));
    const ceiling = await step(() => boards(plate, enc, random, false));
    const floor = await step(() => boards(plate, enc, random, true));
    const woodRight = await step(() => wood(plate, enc, random));
    const doorTexture = await step(() => door(plate, enc, random));
    const cornerLeft = await step(() => corner(pixels, enc, false));
    const cornerRight = await step(() => corner(pixels, enc, true));
    const prints: KitchenTextures['prints'] = {};
    for (const print of DECORATIVE_PRINTS) {
      const art = await loadImage(print.src);
      if (art) prints[print.id] = await step(() => framedPrint(plate, art, enc));
    }
    const region = (sx: number, sy: number, sw: number, sh: number) => step(() => crop(plate, enc, sx, sy, sw, sh));
    const textures: KitchenTextures = {
      prints,
      woodLeft,
      woodRight,
      ceiling,
      floor,
      door: doorTexture,
      cornerLeft,
      cornerRight,
      beam: await region(510, 515, 450, 14),
      cornerBeam: await region(510, 516, 320, 13),
      board: await region(1210, 356, 240, 14),
      shelfTop: await region(1210, 356, 320, 9),
      shelfTopWide: await region(1210, 356, 320, 11),
      darkwood: await region(520, 555, 60, 100),
      upright: await region(660, 552, 31, 119),
      doorPost: await region(661, 552, 30, 120),
      legFront: await region(659, 552, 29, 109),
      legSide: await region(702, 552, 22, 102),
      wallPost: await region(710, 550, 20, 121),
      hinge: await step(() => iron(enc, 119, 18, false)),
      knob: await step(() => iron(enc, 32, 76, true)),
      spoon: await step(() => cutout(plate, enc, SPOON[0], SPOON[1])),
      ladle: await step(() => cutout(plate, enc, LADLE[0], LADLE[1])),
      skimmer: await step(() => cutout(plate, enc, SKIMMER[0], SKIMMER[1])),
      basket: await step(() => cutout(plate, enc, BASKET[0], BASKET[1])),
    };
    return { textures, release: enc.release };
  } catch (error) {
    enc.release();
    if (cancelled()) return null;
    throw error;
  }
}
