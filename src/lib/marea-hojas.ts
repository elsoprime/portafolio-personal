/**
 * The leaves of Marea de luz and their physics (banda2 — odd/tasks/bandas-secciones.md T4b), transcribed from the
 * approved canvas (design/bandas-secciones/entrega-chiloe-v2/referencia.html: `seedLeaves`, `leaves`, `gust`).
 * The positions come from the lab's seeded stream continued after the 51 bruma banks (seed 155 + 1, the caller passes
 * one `crearAzar` generator to both). Pure: the unit tests pin every formula; `iglesia/marea-de-luz.tsx` moves the
 * leaves with it, never React. The interaction never blocks clicks, vertical scroll or touch navigation — that is the
 * listener contract of the scene unit (`touch-action: pan-y`, passive listeners, no preventDefault).
 */

/** The box the leaves live in: the lab band on a phone is 390 × 320, the desktop painting 1440 × 618. */
export const CAJA_HOJAS = { escritorio: { w: 1440, h: 618 }, movil: { w: 390, h: 320 } } as const;

/** The width of each leaf (the lab's markup `--w` and its phone override): six sizes on a desk, five on a phone. */
export const ANCHO_HOJA = { escritorio: (n: number): number => 14 + (n % 6) * 2, movil: (n: number): number => 11 + (n % 5) } as const;

export type Hoja = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  spin: number;
  depth: number;
  phase: number;
  rate: number;
  /** Scene-seconds until which the leaf ignores new gusts (the lab's cooldown). */
  cool: number;
};

/** The seeded leaves, in DOM order: depth 0.52–1.26, side 0 along the top, 1 along the bottom, 2 anywhere. Consumes
 *  the same generator the banks did (the lab's single `rand`), so a reseed always lands somewhere new, as in the lab. */
export function sembrarHojas(azar: () => number, total: number, movil: boolean): Hoja[] {
  const { w, h } = movil ? CAJA_HOJAS.movil : CAJA_HOJAS.escritorio;
  return Array.from({ length: total }, (_, n) => {
    const depth = 0.52 + azar() * 0.74;
    const side = n % 3;
    const x = (0.04 + n * 0.618034 + azar() * 0.035) % 1;
    const y = side === 0 ? azar() * 0.19 : side === 1 ? 0.8 + azar() * 0.2 : azar();
    return { x: x * w, y: y * h, vx: 0, vy: 0, angle: azar() * 6.28, spin: 0, depth, phase: azar() * 6.28, rate: 0.6 + azar(), cool: 0 };
  });
}

export type PasoHoja = { x: number; y: number; vx: number; vy: number; angle: number; spin: number; opacidad: number; escalaY: number };

const limitar = (x: number): number => Math.min(1, Math.max(0, x));

/** One step of one leaf (the lab's `leaves(dt)`): drift toward the depth's natural wind and fall, the drag
 *  `1 − e^(−dt·1.45)`, spin decay `e^(−dt·1.85)`, the wrap at the edges and the opacity window of 32 px. Mutates the
 *  leaf and returns what the DOM writer needs — no React, no reflow beyond the two style writes. */
export function pasoHoja(hoja: Hoja, dt: number, seconds: number, w: number, h: number): PasoHoja {
  const s = seconds * hoja.rate + hoja.phase;
  const z = hoja.depth;
  const drag = 1 - Math.exp(-dt * 1.45);
  hoja.vx += ((9 + Math.sin(s) * 22) * z - hoja.vx) * drag;
  hoja.vy += (25 * z + 10 * Math.sin(s * 1.65) - hoja.vy) * drag;
  hoja.spin *= Math.exp(-dt * 1.85);
  hoja.angle += (hoja.spin + 0.54 * Math.cos(s) + 0.42) * dt;
  hoja.x += hoja.vx * dt;
  hoja.y += hoja.vy * dt;
  if (hoja.x > w + 22) hoja.x = -21;
  if (hoja.x < -22) hoja.x = w + 21;
  if (hoja.y > h + 22) {
    hoja.y = -20;
    hoja.x = w * Math.random();
  }
  if (hoja.y < -24) {
    hoja.y = -23;
    hoja.vy = Math.abs(hoja.vy) * 0.22;
  }
  const edge = limitar(Math.min(hoja.y, h - hoja.y) / 32);
  const opacidad = edge * (0.49 + 0.39 * Math.abs((hoja.y / h) * 2 - 1));
  return {
    x: hoja.x,
    y: hoja.y,
    vx: hoja.vx,
    vy: hoja.vy,
    angle: hoja.angle,
    spin: hoja.spin,
    opacidad,
    escalaY: z * (0.4 + 0.6 * Math.abs(Math.cos(s + hoja.angle))),
  };
}

/** The transform string of a leaf (the lab's translate3d · centre · rotate · squash). */
export function transformacionHoja(paso: PasoHoja, depth: number): string {
  return `translate3d(${paso.x}px, ${paso.y}px, 0) translate(-50%, -50%) rotate(${paso.angle}rad) scale(${depth}, ${paso.escalaY})`;
}

export type PuntoRafaga = { x: number; y: number; t: number };

/** The pointer radius and force base of the lab: a wider, stronger sweep on a desk, a tighter one on a phone. */
export const RADIO_RAFAGA = { escritorio: 135, movil: 69 } as const;
export const BASE_FUERZA = { escritorio: 560, movil: 330 } as const;
/** A gust may re-take the same leaf after 0.18 s (the lab's cooldown, in scene seconds). */
export const ENFRIAMIENTO = 0.18;

export type ObjetivoRafaga = Pick<Hoja, 'x' | 'y' | 'depth' | 'cool'>;

export type FuerzaRafaga = { dvx: number; dvy: number; dspin: number } | null;

/** One gust step on one leaf (the lab's `gust`): project the leaf on the pointer's displacement, measure its distance
 *  to the swept path, and push it away with `power = (1 − d/radius)^1.45 · base · (0.75 + velocity) · depth · force`,
 *  upward and along. `null` when the leaf is outside the radius or still cooling; `force` 0 (the profile switch)
 *  leaves the deltas at zero. */
export function rafaga(hoja: ObjetivoRafaga, a: PuntoRafaga, e: PuntoRafaga, radius: number, force: number, seconds: number, base: number): FuerzaRafaga {
  const dx = e.x - a.x;
  const dy = e.y - a.y;
  const d2 = dx * dx + dy * dy;
  const velocity = Math.min(1, (Math.sqrt(d2) / Math.max(1, e.t - a.t)) * 0.55);
  const f = limitar(((hoja.x - a.x) * dx + (hoja.y - a.y) * dy) / (d2 || 1));
  const rx = hoja.x - a.x - dx * f;
  const ry = hoja.y - a.y - dy * f;
  const d = Math.hypot(rx, ry);
  if (d >= radius || seconds < hoja.cool) {
    return null;
  }
  const power = (1 - d / radius) ** 1.45 * base * (0.75 + velocity) * hoja.depth * force;
  return {
    dvx: power * (rx / (d || 1) + (dx / (Math.sqrt(d2) || 1)) * 0.53),
    dvy: power * ((ry / (d || 1)) * 0.74 - 0.91),
    dspin: (rx < 0 ? -1 : 1) * power * 0.032,
  };
}
