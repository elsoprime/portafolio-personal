import { describe, expect, it } from 'vitest';
import { ANCHO_HOJA, CAJA_HOJAS, ENFRIAMIENTO, RADIO_RAFAGA, pasoHoja, rafaga, sembrarHojas, transformacionHoja } from './marea-hojas';
import { bancosDeBruma, crearAzar } from './marea-cielo';

/**
 * The leaves of Marea de luz and their physics (banda2 — T4b), transcribed from the approved canvas
 * (design/bandas-secciones/entrega-chiloe-v2/referencia.html: `seedLeaves`, `leaves`, `gust`) with the seeded stream
 * continued after the bruma banks (the lab's single `rand`, seed 155 + 1). The literals were computed from the lab's
 * own formulas.
 */

/** Floats rounded to the decimals the literal was computed at (the formulas run at full precision). */
const redondeo = (valor: unknown, decimales = 5): unknown =>
  typeof valor === 'number' ? +valor.toFixed(decimales) : valor;
const redondear = (objeto: Record<string, unknown>, decimales = 5): Record<string, unknown> =>
  Object.fromEntries(Object.entries(objeto).map(([clave, valor]) => [clave, redondeo(valor, decimales)]));

describe('sembrarHojas: the seeded positions of the leaves', () => {
  it('the first desktop leaf repeats the lab stream literally (after the 51 bruma banks: depth, x, y, angle, phase, rate)', () => {
    const azar = crearAzar(156);
    bancosDeBruma(azar); // the lab's one stream: the banks consume it first
    const [primera] = sembrarHojas(azar, 1, false);
    expect(redondear({ depth: primera!.depth, x: primera!.x, y: primera!.y, angle: primera!.angle, phase: primera!.phase, rate: primera!.rate }, 6)).toEqual({
      depth: 1.001156,
      x: 88.328342,
      y: 42.261857,
      angle: 5.006243,
      phase: 4.643431,
      rate: 1.313482,
    });
  });
  it('depth stays inside the lab range [0.52, 1.26)', () => {
    for (const hoja of sembrarHojas(crearAzar(156), 36, false)) {
      expect(hoja.depth).toBeGreaterThanOrEqual(0.52);
      expect(hoja.depth).toBeLessThan(1.26);
    }
  });
  it('side 0 falls along the top, side 1 along the bottom (the lab cycles the sides every 3 leaves)', () => {
    const hojas = sembrarHojas(crearAzar(156), 36, false);
    expect(hojas[0]!.y).toBeLessThan(0.19 * 618);
    expect(hojas[1]!.y).toBeGreaterThan(0.8 * 618);
  });
  it('the mobile box is 390 × 320 (the lab band on a phone), the desktop one 1440 × 618', () => {
    expect(CAJA_HOJAS).toEqual({ escritorio: { w: 1440, h: 618 }, movil: { w: 390, h: 320 } });
  });
});

describe('the size of each leaf (desktop from the width variable, mobile narrower)', () => {
  it.each([
    [0, 14],
    [1, 16],
    [5, 24],
    [6, 14],
    [11, 24],
  ])('leaf %i is %i px wide on desktop', (n, ancho) => {
    expect(ANCHO_HOJA.escritorio(n)).toBe(ancho);
  });
  it.each([
    [0, 11],
    [4, 15],
    [5, 11],
    [15, 11],
  ])('leaf %i is %i px wide on mobile', (n, ancho) => {
    expect(ANCHO_HOJA.movil(n)).toBe(ancho);
  });
});

describe('pasoHoja: the fall, drag, spin and wrap of one leaf (the lab\'s `leaves`)', () => {
  it('a first step of 16 ms from rest: the drag pulls it toward its depth\'s natural drift', () => {
    const hoja = { x: 700, y: 300, vx: 0, vy: 0, angle: 1.1, spin: 0, depth: 0.9, phase: 0.5, rate: 1.1, cool: 0 };
    expect(redondear(pasoHoja(hoja, 0.016, 10, 1440, 618) as unknown as Record<string, unknown>)).toEqual({
      x: 699.99661,
      y: 300.00871,
      vx: -0.21176,
      vy: 0.54468,
      angle: 1.1109,
      spin: 0,
      opacidad: 0.50135,
      escalaY: redondeo(0.9 * (0.4 + 0.6 * Math.abs(Math.cos(10 * 1.1 + 0.5 + 1.1109))), 5),
    });
  });
  it('a second step keeps accelerating smoothly (no jumps)', () => {
    const hoja = { x: 700, y: 300, vx: 0, vy: 0, angle: 1.1, spin: 0, depth: 0.9, phase: 0.5, rate: 1.1, cool: 0 };
    pasoHoja(hoja, 0.016, 10, 1440, 618);
    const segundo = redondear(pasoHoja(hoja, 0.016, 10.016, 1440, 618) as unknown as Record<string, unknown>);
    expect(segundo).toMatchObject({ vx: -0.41474, vy: 1.08347, angle: 1.12192 });
  });
  it('a leaf past the right edge wraps to −21', () => {
    const hoja = { x: 1465, y: 300, vx: 5, vy: 5, angle: 0, spin: 0, depth: 0.6, phase: 0, rate: 1, cool: 0 };
    expect(pasoHoja(hoja, 0.016, 0, 1440, 618).x).toBe(-21);
  });
  it('a leaf past the left edge wraps to width + 21', () => {
    const hoja = { x: -30, y: 300, vx: -5, vy: 5, angle: 0, spin: 0, depth: 0.6, phase: 0, rate: 1, cool: 0 };
    expect(pasoHoja(hoja, 0.016, 0, 1440, 618).x).toBe(1461);
  });
  it('a leaf that fell out at the bottom is reborn at the top with a fresh x', () => {
    const hoja = { x: 700, y: 645, vx: 0, vy: 5, angle: 0, spin: 0, depth: 0.6, phase: 0, rate: 1, cool: 0 };
    const paso = pasoHoja(hoja, 0.016, 0, 1440, 618);
    expect(paso.y).toBe(-20);
    expect(paso.x).toBeGreaterThanOrEqual(0);
    expect(paso.x).toBeLessThan(1440);
  });
  it('a leaf that drifted out at the top bounces back with a fifth of its (dragged) speed', () => {
    const hoja = { x: 700, y: -30, vx: 0, vy: -5, angle: 0, spin: 0, depth: 0.6, phase: 0, rate: 1, cool: 0 };
    const paso = pasoHoja(hoja, 0.016, 0, 1440, 618);
    expect(paso.y).toBe(-23);
    // −5 pulled toward the fall of depth 0.6 by the drag, then ×0.22 at the bounce.
    expect(paso.vy).toBeCloseTo(Math.abs(-5 + (25 * 0.6 - -5) * (1 - Math.exp(-0.016 * 1.45))) * 0.22, 3);
  });
  it('leaves fade near the vertical edges (the lab\'s edge window of 32 px)', () => {
    const borde = { x: 700, y: 2, vx: 0, vy: 0, angle: 0, spin: 0, depth: 0.6, phase: 0, rate: 1, cool: 0 };
    // y first drifts a drag step (vy 0 → 0.3468), so the edge window opens a hair: 0.054993 at 6 decimals.
    expect(pasoHoja(borde, 0.016, 0, 1440, 618).opacidad).toBeCloseTo(0.054993, 5);
    const centro = { x: 700, y: 309, vx: 0, vy: 0, angle: 0, spin: 0, depth: 0.6, phase: 0, rate: 1, cool: 0 };
    expect(pasoHoja(centro, 0.016, 0, 1440, 618).opacidad).toBeCloseTo(0.490007, 5);
  });
  it('the transform string carries position, centre, rotation and the depth squash', () => {
    const paso = { x: 100.5, y: 200.25, vx: 0, vy: 0, angle: 0.7, spin: 0, opacidad: 0.8, escalaY: 0.55 };
    expect(transformacionHoja(paso, 0.9)).toBe('translate3d(100.5px, 200.25px, 0) translate(-50%, -50%) rotate(0.7rad) scale(0.9, 0.55)');
  });
});

describe('rafaga: the pointer gust that parts the leaves (the lab\'s `gust`)', () => {
  it('a leaf under the pointer receives the full power (desktop base 560, radius 135)', () => {
    const hoja = { x: 100, y: 300, depth: 1, cool: 0 };
    expect(redondear(rafaga(hoja, { x: 100, y: 300, t: 0 }, { x: 130, y: 300, t: 16 }, RADIO_RAFAGA.escritorio, 1, 5, 560) as unknown as Record<string, unknown>, 3)).toEqual({
      dvx: 519.4,
      dvy: -891.8,
      dspin: 31.36,
    });
  });
  it('a leaf 100 px off the pointer path gets less, still pushed up and along', () => {
    const hoja = { x: 100, y: 300, depth: 0.8, cool: 0 };
    expect(redondear(rafaga(hoja, { x: 0, y: 300, t: 0 }, { x: 40, y: 300, t: 16 }, RADIO_RAFAGA.escritorio, 1, 5, 560) as unknown as Record<string, unknown>, 3)).toEqual({
      dvx: 511.52,
      dvy: -304.237,
      dspin: 10.698,
    });
  });
  it('on mobile the radius shrinks to 69 and the base to 330', () => {
    const hoja = { x: 100, y: 160, depth: 1, cool: 0 };
    expect(redondear(rafaga(hoja, { x: 100, y: 160, t: 0 }, { x: 130, y: 160, t: 16 }, RADIO_RAFAGA.movil, 1, 5, 330) as unknown as Record<string, unknown>, 3)).toEqual({
      dvx: 306.075,
      dvy: -525.525,
      dspin: 18.48,
    });
  });
  it('a leaf outside the radius is left alone', () => {
    const hoja = { x: 100, y: 300, depth: 1, cool: 0 };
    expect(rafaga(hoja, { x: 0, y: 300, t: 0 }, { x: 40, y: 300, t: 16 }, 50, 1, 5, 560)).toBeNull();
  });
  it('a leaf still cooling from a previous gust is left alone (0.18 s)', () => {
    expect(ENFRIAMIENTO).toBe(0.18);
    const hoja = { x: 100, y: 300, depth: 1, cool: 10 };
    expect(rafaga(hoja, { x: 100, y: 300, t: 0 }, { x: 130, y: 300, t: 16 }, RADIO_RAFAGA.escritorio, 1, 5, 560)).toBeNull();
    expect(rafaga(hoja, { x: 100, y: 300, t: 0 }, { x: 130, y: 300, t: 16 }, RADIO_RAFAGA.escritorio, 1, 10.18, 560)).not.toBeNull();
  });
  it('zero pointer force multiplies the gust to nothing (the profile switch)', () => {
    const hoja = { x: 100, y: 300, depth: 1, cool: 0 };
    const fuerza = rafaga(hoja, { x: 100, y: 300, t: 0 }, { x: 130, y: 300, t: 16 }, RADIO_RAFAGA.escritorio, 0, 5, 560);
    expect(fuerza).not.toBeNull();
    expect(Math.abs(fuerza!.dvx)).toBe(0);
    expect(Math.abs(fuerza!.dvy)).toBe(0);
    expect(Math.abs(fuerza!.dspin)).toBe(0);
  });
});
