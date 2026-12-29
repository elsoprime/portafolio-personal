import { LIENZO, type Perfil } from './recorrido-chiloe';

/**
 * Chiloé adentro, the pure part (bandas-secciones T4c, S16 §8): the constants and formulas of the approved woodland-in-a-bottle
 * (design/bandas-secciones/entrega-chiloe-v2/referencia.html L1054–1309) moved out of the canvas code so they are testable and the
 * motor (`components/secciones/bosque/bosque-motor.ts`) carries no magic numbers. Everything is in the lab's 1914 × 822 space.
 * The five planes are numbered as the lab numbers them: 1 glass (front) … 5 bay (back).
 */

export const BOSQUE_W = LIENZO.lienzo.bosque.w;
export const BOSQUE_H = LIENZO.lienzo.bosque.h;

export type Plano = 1 | 2 | 3 | 4 | 5;
/** Back to front, the order of the canvases in the DOM. */
export const PLANOS_ATRAS_ADELANTE: readonly Plano[] = [5, 4, 3, 2, 1];

/** Layer ids of the JSON profile, indexed by plane − 1 (the lab's `names`). */
export const NOMBRES_CAPA = ['glass', 'vegetation', 'pudu', 'forest', 'bay'] as const;

const FUERA = 'M-50 -50H1964V880H-50Z ';
const PORTAL =
  'M177 433C161 225 242 80 333 -58H1518C1640 13 1760 165 1740 414Q1736 659 1580 880H306Q187 705 177 433Z';
const APERTURA =
  'M975 239L1019 158 1113 127 1220 135 1311 155 1386 188 1415 270 1390 380 1324 475 1236 471 1130 424 1044 407 1006 358Z';
const BOSQUE = 'M85 -30H1810V860H85Z ';
const SUELO =
  'M125 364L362 395 450 420Q434 314 567 325L617 312 742 329 720 406 671 449 626 512 759 525 816 513 899 543 925 571 1068 565 1139 592 1244 571 1320 594 1477 529 1777 488V880H100Z';
const FOLLAJE =
  'M0 0H1914V860H1063L1224 724 1301 690 1364 607 1460 549 1636 528 1704 414 1671 321 1618 222 1554 162 1422 109 1347 138 1213 77 1077 101 1010 79 865 96 810 147 763 166 750 254 716 213 691 156 651 186 590 135 542 256 500 347 438 411 323 371 413 488 456 602 484 686 697 748 755 860H0Z';

/** The mask path (even-odd) and edge blur of each plane (`cut` calls, L1302–1306), in the order the lab cuts them. */
export const CORTES: readonly { plano: Plano; ruta: string; desenfoque: number }[] = [
  { plano: 5, ruta: 'M870 38H1530V517H870Z', desenfoque: 14 },
  { plano: 4, ruta: BOSQUE + APERTURA, desenfoque: 12 },
  { plano: 3, ruta: SUELO, desenfoque: 8 },
  { plano: 2, ruta: FOLLAJE, desenfoque: 9 },
  { plano: 1, ruta: FUERA + PORTAL, desenfoque: 21 },
];

/** Depth factor of each plane (`z` in `position`, indexed by plane: glass 1, foliage .64, pudú .31, forest .14, bay .025). */
const Z: Record<Plano, number> = { 1: 1, 2: 0.64, 3: 0.31, 4: 0.14, 5: 0.025 };

/** The 14 drops of the glass: [x, y, radius]. */
export const GOTAS: readonly (readonly [number, number, number])[] = [
  [145, 328, 19],
  [188, 557, 14],
  [232, 162, 9],
  [274, 91, 16],
  [99, 434, 12],
  [1627, 49, 15],
  [1719, 231, 21],
  [1767, 356, 12],
  [1657, 621, 20],
  [1798, 491, 10],
  [1450, 59, 8],
  [533, 256, 6],
  [438, 357, 6],
  [738, 235, 6],
];

/** Regions the per-frame paint restores from the clean buffer before redrawing (l, t, w, h). */
export const REGION = {
  pudu: [580, 244, 202, 197],
  bruma: [402, 255, 1180, 376],
  mar: [998, 230, 480, 282],
} as const;

/** The interior mist: a 480 × 160 fog texture of 160 seeded ellipses (`vapor`). */
export const NIEBLA = { w: 480, h: 160, elipses: 160, semilla: 97 } as const;

/** Park–Miller generator of the lab (`rand` in `vapor`): same seed, same fog. */
export function generadorSemilla(semilla: number): () => number {
  let seed = semilla;
  return () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
}

/** One of the 160 fog ellipses, from the lab's draw order: centre, scale and the alpha of its radial gradient. */
export type ElipseNiebla = { u: number; v: number; sx: number; sy: number; alfa: number };

export function elipsesNiebla(): ElipseNiebla[] {
  const rand = generadorSemilla(NIEBLA.semilla);
  const out: ElipseNiebla[] = [];
  for (let i = 0; i < NIEBLA.elipses; i++) {
    const a = rand() * 2 * Math.PI;
    const r = Math.sqrt(rand());
    const u = 240 + Math.cos(a) * r * 166;
    const v = 80 + Math.sin(a) * r * 34;
    const sx = 25 + rand() * 62;
    const sy = 9 + rand() * 25;
    out.push({ u, v, sx, sy, alfa: 0.14 * (1 - r * 0.6) });
  }
  return out;
}

/** The five fog banks of the interior mist at time `t` (L1158–1176): where each is drawn (540 × 148) and its alpha. */
export function bancosBruma(t: number, fuerza: number): { u: number; v: number; alfa: number }[] {
  const out: { u: number; v: number; alfa: number }[] = [];
  for (let i = 0; i < 5; i++) {
    out.push({
      u: 830 + i * 118 + 92 * Math.sin(t * 0.22 + i * 2),
      v: 450 + i * 14 + 15 * Math.sin(t * 0.31 + i),
      alfa: Math.min(1, fuerza * (0.28 + 0.1 * Math.cos(t * 0.42 + i))),
    });
  }
  return out;
}

/** Sea sparkle and fog of the bay region (`mist`, second half): `ola` is the lab's wave of the bay clock. */
export function olaBahia(bayTime: number): { ola: number; deriva: number } {
  return { ola: 0.5 + 0.5 * Math.sin(bayTime * 0.57 - 1.7), deriva: Math.cos(bayTime * 0.57) };
}

/** Motion state of one plane: its own clock and its eased pointer position (−1…1). */
export type Movimiento = { time: number; x: number; y: number };

export type EntradaMovimiento = {
  /** Seconds of this frame (the loop caps it at 75 ms) times the plane's `speedMultiplier`. */
  paso: number;
  /** The pointer is over the scene: follow it; otherwise the automatic sway (`idle`) or the fixed `angle`. */
  sobre: boolean;
  inactivo: boolean;
  px: number;
  py: number;
  /** Global profile values: `depth` and `angle` as the lab's sliders (percent / degrees). */
  profundidad: number;
  angulo: number;
};

/** One step of a plane's motion (L1202–1209). Mutates `m`: the target eased with `1 − exp(−step·5)`, scaled by the global depth. */
export function avanzarMovimiento(m: Movimiento, e: EntradaMovimiento): void {
  m.time += e.paso;
  const tx = e.sobre ? e.px : e.inactivo ? 0.63 * Math.sin(m.time * 0.41) : e.angulo / 30;
  const ty = e.sobre ? e.py : e.inactivo ? 0.38 * Math.sin(m.time * 0.57) : 0;
  const k = 1 - Math.exp(-e.paso * 5);
  m.x += ((tx * e.profundidad) / 100 - m.x) * k;
  m.y += ((ty * e.profundidad) / 100 - m.y) * k;
}

/** Pointer position inside the scene as −1…1 per axis (L1214–1219). */
export function punteroNormalizado(clientX: number, clientY: number, caja: { left: number; top: number; width: number; height: number }): { x: number; y: number } {
  const limita = (v: number): number => Math.max(-1, Math.min(1, v));
  return {
    x: limita(((clientX - caja.left) / caja.width) * 2 - 1),
    y: limita(((clientY - caja.top) / caja.height) * 2 - 1),
  };
}

/** Width of every plane as a fraction of the scene (the scene is cover-fitted to the lab's 1914 × 822 plus 4.6 % of bleed). */
export function anchoBase(aspecto: number): number {
  return Math.max(1, BOSQUE_W / BOSQUE_H / aspecto) * 1.046;
}

/** Under this aspect the scene is «narrow» (a phone): less drift, and a fixed lateral share so the pudú stays in frame. */
export const ASPECTO_ESTRECHO = 1.7;

export type PosicionPlano = { ancho: number; dx: number; dy: number; giro: number };

/** Where a plane sits (`position`, L1177–1189): width in percent, translation in percent of its own size, and the foliage's sway. */
export function posicionPlano(plano: Plano, aspecto: number, m: Movimiento, profundidadPorCiento: number, swayTiempo: number): PosicionPlano {
  const estrecho = aspecto < ASPECTO_ESTRECHO;
  const z = Z[plano];
  const deriva = estrecho ? 0.65 : 1;
  const profundidad = profundidadPorCiento / 100;
  return {
    ancho: anchoBase(aspecto) * 100,
    dx: -m.x * (z * 3.35 * deriva + (estrecho ? 5.8 : 0)) * profundidad,
    dy: -m.y * z * 3.3 * profundidad,
    giro: plano === 2 ? Math.sin(swayTiempo * 0.87) * 0.24 : 0,
  };
}

/** Box of a plane inside the scene in css px, every value a whole number of physical pixels; `x`, `y` are its top-left corner. */
export type CajaPlano = { ancho: number; alto: number; x: number; y: number };

/**
 * Where a plane is drawn, rounded to physical pixels (the lab's parallax correction: «coordenadas y dimensiones redondeadas a píxeles
 * físicos»). The plane is `p.ancho` percent of the scene wide, its height follows the buffer's aspect, it is centred on the scene and moved
 * by `dx`/`dy` percent of its own size; each of size and corner is rounded once, in device pixels, so no plane lands on a fraction of a pixel
 * (which would resample its edge and open a seam against the fixed base under it). The base is the same box with the plane at rest.
 */
export function cajaFisica(escena: { ancho: number; alto: number }, dpr: number, aspectoLienzo: number, p: PosicionPlano): CajaPlano {
  const ancho = Math.round(((escena.ancho * p.ancho) / 100) * dpr);
  const alto = Math.round(ancho / aspectoLienzo);
  const x = Math.round((Math.round(escena.ancho * dpr) - ancho) / 2 + (p.dx / 100) * ancho);
  const y = Math.round((Math.round(escena.alto * dpr) - alto) / 2 + (p.dy / 100) * alto);
  return { ancho: ancho / dpr, alto: alto / dpr, x: x / dpr, y: y / dpr };
}

/** The CSS transform of a box (the plane is positioned from the scene's top-left corner) and the foliage's sway in degrees. */
export function transformCaja(c: CajaPlano, giro: number): string {
  return `translate3d(${c.x}px,${c.y}px,0) rotate(${giro}deg)`;
}

/** Tilt (degrees) of the two halves of the foliage and the pudú's breathing, from the lab's `leaves`/`fauna`/`insect`. */
export function inclinacionHojas(t: number, x: number, y: number, lado: -1 | 1): number {
  const separacion = Math.min(1, Math.hypot(x, y));
  return ((separacion * 1.3 + Math.sin(t * 1.1) * 0.22) * lado * Math.PI) / 180;
}

/** Perfil de bosque a aplicar (the JSON `woodland` block) → the plane's depth percent and speed by plane number. */
export function capaDePlano(perfil: Perfil, plano: Plano): { depthPercent: number; speedMultiplier: number } {
  const entrada = perfil.woodland.layers[plano - 1];
  return { depthPercent: entrada?.depthPercent ?? 100, speedMultiplier: entrada?.speedMultiplier ?? 1 };
}

/** The throttle of the full paint: the lab repaints every plane at most every 40 ms and only repositions in between. */
export const INTERVALO_PINTADO = 0.04;
/** The largest dt of a frame (a resumed tab never jumps). */
export const DT_MAXIMO = 0.075;

/** Time budget of the relight per frame (ms): the five planes are re-tinted in slices of at most this, see `avanzarLuz`. */
export const PRESUPUESTO_LUZ_MS = 8;

/** The three paintings of the trio in the order the mix reads them: [avif, webp] of day, atardecer, night. */
export function fuentesBosque(ancho: number): [string, string][] {
  return (['dia', 'atardecer', 'noche'] as const).map((estado): [string, string] => [
    `/secciones/bosque-${estado}-${ancho}.avif`,
    `/secciones/bosque-${estado}-${ancho}.webp`,
  ]);
}
