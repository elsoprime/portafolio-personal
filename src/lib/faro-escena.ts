import { LIENZO } from './recorrido-chiloe';

/**
 * The pure rules of the Faro de Ancud scene (bandas-secciones T4d, S16 §11): the water, the foam, the beam and the island shade of
 * the approved canvas (referencia.html: `water`, `breaker`, `paintSettings`, `animate`, `aim`, the `atmosphere` colours), with their
 * exact constants. The scene unit (src/components/secciones/faro/) only paints with them; the hour comes from the single atmosphere
 * (atmosfera-store.ts) and the ocean and beam strengths from the profiles of recorrido-chiloe.ts. Unit tests pin every formula.
 */

/** The logical space of the water canvas (the lab clears 620 × 349 under `setTransform(2, …)` on a 1240 × 698 canvas; the site draws the
 *  same space through `escalaDeFuente('faro', …)` pixels per unit, secciones-recursos.ts). */
export const AGUA = { ancho: 620, alto: 349, filaInicial: 155, filaFinal: 330, rampa: 105, particulas: 156, semillas: 312 } as const;

/** The sea of the coast, a Path2D string in the logical space (referencia.html L454): the water never leaves it. */
export const MAR = 'M0 155H349L327 171 314 188 302 212 291 223 278 234 275 252 261 260 245 279 229 301 190 310 151 328 124 306 108 273 98 243 78 218 43 208 0 194Z';

/** The five reefs where the sea breaks: x, y, height of the burst, period in seconds, phase offset (referencia.html L470). */
export const ARRECIFES = [
  [287, 230, 33, 5.4, 0.18],
  [261, 258, 26, 4.6, 0.7],
  [224, 285, 18, 4.2, 0.08],
  [312, 198, 14, 5.8, 0.6],
  [110, 265, 19, 5, 0.48],
] as const satisfies ReadonlyArray<readonly [number, number, number, number, number]>;

/** The lantern of the beam in the 1440 × 810 composition of the section (referencia.html: `.ray`'s origin 1032 px / 198 px). */
export const FARO = { origenX: 1032, origenY: 198 } as const;

/** The hours of the night flag of the lab (`state.night`): the lamp and the night foam colours switch at 20:00 and 07:00. */
export function esNoche(hora: number): boolean {
  const m = ((hora % 24) + 24) % 24;
  return m >= LIENZO.haz.enciende || m < LIENZO.haz.amanece;
}

/** The beam's opacity (`paintSettings`): the level of the hour through the profile's multiplier, never above 1 (above 1 the
 *  brightness filter takes it, as the lab does). */
export function nivelHaz(nivel: number, multiplicador: number): number {
  return Math.min(1, multiplicador) * nivel;
}

/** One row of the sea (`water()`): the sideways shift and the source row of the coast frame, in the logical space. `intensidad` is
 *  the profile's percentage as a fraction (1 = 100 %). */
export function filaOleaje(y: number, t: number, intensidad: number): { desplazamiento: number; origenY: number } {
  const z = Math.min(1, (y - AGUA.filaInicial) / AGUA.rampa) * intensidad;
  const oleaje = Math.sin(y * 0.17 - t * 2.1) + 0.43 * Math.sin(y * 0.37 - t * 3.2);
  return { desplazamiento: z * (2.6 * Math.cos(y * 0.085 - t * 1.8) + oleaje), origenY: y + z * 1.5 * oleaje };
}

/** The random seed of a droplet or particle: four numbers in [0, 1). */
export type Semilla = readonly [number, number, number, number];

export type Particula = { x: number; y: number; ctrlX: number; ctrlY: number; finX: number; finY: number; ancho: number; alfa: number; brillo: number; color: string };

/** One of the 156 marine particles (`water()`): a short stroke that drifts down the sea, bright where the sun's column crosses it. */
export function particulaMarina(semilla: Semilla, t: number, intensidad: number, noche: boolean): Particula {
  const [a, b, c, d] = semilla;
  const p = (b + t * (0.035 + 0.026 * c)) % 1;
  const y = 158 + 134 * p * p;
  const x = 32 + a * 309 + Math.sin(t * 1.3 + d * 28) * 5;
  const brillo = Math.max(0, 1 - Math.abs(x - 189) / (13 + 49 * p));
  return {
    x,
    y,
    ctrlX: x + 4,
    ctrlY: y - 1.4 * p,
    finX: x + 2 + c * 15,
    finY: y + 0.55,
    ancho: 0.38 + p * 0.76,
    alfa: Math.min(1, intensidad * (0.14 + 0.55 * brillo) * Math.sin(p * Math.PI) * (0.5 + 0.5 * Math.sin(t * 3 + d * 44))),
    brillo,
    color: brillo > 0.4 && !noche ? '#fff1c6' : '#daefff',
  };
}

/** The phase of a reef's burst in [0, 1) (`breaker()`). */
export const faseArrecife = (t: number, periodo: number, desfase: number): number => (t / periodo + desfase) % 1;

/** The strength of a burst: a sine over the first 1/1.45 of the phase, then calm. */
export const fuerzaEspuma = (fase: number): number => Math.sin(Math.PI * Math.min(1, fase * 1.45));

/** Droplets of a burst for the profile's foam percentage (156 at 100 %, up to the 312 seeds at 200 %). */
export const cuentaGotas = (espumaPorcentaje: number): number => Math.round((AGUA.particulas * espumaPorcentaje) / 100);

export type Gota = { x: number; y: number; rx: number; ry: number; giro: number; alfa: number };

/** A droplet of a burst of height `h` (`breaker()`), or null while it is not in flight. */
export function gotaEspuma(semilla: Semilla, fase: number, h: number): Gota | null {
  const [a, b, c, d] = semilla;
  const p = (fase - a * 0.12) * 1.95;
  if (p < 0 || p > 1) return null;
  return {
    x: (b - 0.5) * h * 0.43 + p * (c - 0.25) * h * 0.96,
    y: -4 * p * (1 - p) * h * (0.16 + d * 0.86) + p * 3,
    rx: 0.23 + b * 0.62,
    ry: 0.4 + b * 0.95,
    giro: b - 0.5,
    alfa: Math.sin(p * Math.PI) * (0.38 + 0.56 * c),
  };
}

/** The beam's angle after `dt` seconds (`animate()`): it chases the pointer's target, or the idle sweep sin(sweep·.54)·.16, along
 *  the shortest way round, with the easing 1 − exp(−dt·10). */
export function anguloHaz(angulo: number, objetivo: number | null, barrido: number, dt: number): number {
  const diferencia = (objetivo ?? Math.sin(barrido * 0.54) * 0.16) - angulo;
  return angulo + Math.atan2(Math.sin(diferencia), Math.cos(diferencia)) * (1 - Math.exp(-dt * 10));
}

/** The beam target of a pointer over the scene (`aim()`): the angle opposite to the lantern, or null within 5 px of it. The box is
 *  the water canvas's rectangle, which holds the 1440 × 810 composition (the lantern at 1032/1440, 198/810 of it). */
export function apuntarHaz(clientX: number, clientY: number, caja: { left: number; top: number; width: number; height: number }): number | null {
  const x = clientX - caja.left - (caja.width * FARO.origenX) / LIENZO.lienzo.faro.seccion.w;
  const y = clientY - caja.top - (caja.height * FARO.origenY) / LIENZO.lienzo.faro.seccion.h;
  return Math.hypot(x, y) > 5 ? Math.atan2(-y, -x) : null;
}

/** The `--shade` of the island at a level of the atmosphere (`atmosphere()`): the day, dusk and night triples of the lab mixed the way
 *  its `color()` does — the same rule as the section colours of atmosfera.ts, whose helper is private. */
export function sombraFaro(nivel: number): string {
  const { dia, atardecer, noche } = LIENZO.colores.faro.sombra;
  const a = nivel < 1 ? dia : atardecer;
  const b = nivel < 1 ? atardecer : noche;
  const u = nivel < 1 ? nivel : nivel - 1;
  return `rgb(${a.map((v, i) => Math.round(v + ((b[i] ?? v) - v) * u)).join(', ')})`;
}
