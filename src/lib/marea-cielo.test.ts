import { describe, expect, it } from 'vitest';
import {
  ASTRO,
  DESBEZADO,
  LIENZO_BAHO,
  PARCHES,
  PLUMA,
  RECORTES,
  TITULO_COSTA,
  bancosDeBruma,
  crearAzar,
  crearRuido,
  esNoche,
  posicionBanco,
  recorte,
  tinteCielo,
  type BancoBruma,
  type PosicionBanco,
} from './marea-cielo';

/**
 * The pure sky of Marea de luz (banda2 — odd/tasks/bandas-secciones.md T4b): every literal here is transcribed from the
 * approved canvas (design/bandas-secciones/entrega-chiloe-v2/referencia.html, `sea` with i = 1) or measured on the
 * shipped stills (the printed-disk patches), computed from the lab's own seeded formulas (LCG seed 155 + 1, noise grid
 * seed 531). The scene unit paints from these; nothing else may carry the numbers.
 */

/** Floats rounded to the decimals the literal was computed at (the formulas run at full precision). */
const redondeo = (valor: unknown, decimales = 5): unknown =>
  typeof valor === 'number' ? +valor.toFixed(decimales) : valor;
const redondear = (objeto: Record<string, unknown>, decimales = 5): Record<string, unknown> =>
  Object.fromEntries(Object.entries(objeto).map(([clave, valor]) => [clave, redondeo(valor, decimales)]));
const bancoRedondo = (banco: BancoBruma): Record<string, unknown> => redondear(banco as unknown as Record<string, unknown>, 6);
const posicionRedonda = (pos: PosicionBanco): Record<string, unknown> => redondear(pos as unknown as Record<string, unknown>, 6);

describe('the printed-disk patches, re-measured on the shipped stills', () => {
  it('the day layer (n = 0) is patched at [491, 79] r 52, cloud taken 102 px to the right — the lab coordinates', () => {
    expect(PARCHES.dia).toEqual({ x: 491, y: 79, r: 52, dx: 102 });
  });
  it('the night layer (n = 1) is patched at [529, 89] r 48, cloud 104 px right — that spot covers the printed moon (measured disc centre (533, 90) at 1440 × 618)', () => {
    expect(PARCHES.noche).toEqual({ x: 529, y: 89, r: 48, dx: 104 });
  });
  it('the sunset painting carries no printed disk, so no patch', () => {
    expect(PARCHES.atardecer).toBeNull();
  });
});

describe('the edge feathers (desbezado) and the shore mask', () => {
  it('the vertical stops of the lab: the top fades in by 16 %, holds to 77 % and fades out', () => {
    expect(DESBEZADO(false)).toEqual([
      [0, 0],
      [0.045, 0.24],
      [0.16, 1],
      [0.77, 1],
      [0.91, 0.08],
      [0.985, 0],
      [1, 0],
    ]);
  });
  it('the front (costa) keeps more weight at its bottom stop (.35)', () => {
    expect(DESBEZADO(true).find(([pos]) => pos === 0.91)?.[1]).toBe(0.35);
  });
  it('the shore of the iglesia band rises between 47 % and 59 % of the canvas height', () => {
    expect(TITULO_COSTA).toEqual({ desde: 0.47, hasta: 0.59 });
  });
});

describe("tinteCielo: the wash the sky paints over the trio (the lab's day, warm and night triples)", () => {
  it.each([
    [0, [115, 156, 203], 0.4], // day
    [0.5, [122, 104, 141], 0.26],
    [1, [129, 52, 78], 0.12], // full atardecer (the wash almost leaves)
    [1.5, [68, 36, 65], 0.26],
    [2, [6, 19, 51], 0.4], // night
  ])('at fase %s the wash is rgb(%s) at alpha %s', (fase, rgb, alfa) => {
    expect(tinteCielo(fase)).toEqual({ rgb, alfa });
  });
});

describe("esNoche: the lab's binary night flag (bruma at ×0.72, the leaf inks), not the tone of the sections", () => {
  it.each([
    [6.99, true],
    [7, false],
    [12, false],
    [19.99, false],
    [20, true],
    [22, true],
    [2, true],
  ])('at %s h it is %s', (hora, esperado) => {
    expect(esNoche(hora)).toBe(esperado);
  });
});

describe("bancosDeBruma: 51 independent banks from the lab's seed (155 + 1)", () => {
  const bancos = bancosDeBruma(crearAzar(156));

  it('makes 51 banks whose depth cycles 0, 1, 2', () => {
    expect(bancos).toHaveLength(51);
    expect(bancos.map((banco) => banco.z).slice(0, 6)).toEqual([0, 1, 2, 0, 1, 2]);
  });
  it('the first bank repeats the lab stream literally', () => {
    expect(bancoRedondo(bancos[0]!)).toEqual({ z: 0, x: 0.296526, offset: 0.428354, wave: 3.981672, scale: 0.967755, speed: 0.958766, shape: 0 });
  });
  it('the second and third banks too (the stream is deterministic)', () => {
    expect(bancoRedondo(bancos[1]!)).toMatchObject({ z: 1, x: 0.585503, offset: 0.559898 });
    expect(bancoRedondo(bancos[2]!)).toMatchObject({ z: 2, x: 0.004182, offset: 0.368665 });
  });
  it('every bank keeps its shape inside the three plume tiles and its scale inside [0.72, 1.28)', () => {
    for (const banco of bancos) {
      expect(banco.shape).toBeGreaterThanOrEqual(0);
      expect(banco.shape).toBeLessThan(3);
      expect(banco.scale).toBeGreaterThanOrEqual(0.72);
      expect(banco.scale).toBeLessThan(1.28);
    }
  });
});

describe("posicionBanco: age, drift, fall and density of one bank (the lab's formulas)", () => {
  const bancos = bancosDeBruma(crearAzar(156));

  it('a far bank (z = 0) at 3.7 s and 2.1 drop, day, full density', () => {
    expect(posicionRedonda(posicionBanco(bancos[0]!, 3.7, 2.1, false, 100))).toEqual({
      age: 0.48473,
      x: 120.643105,
      y: 119.955821,
      w: 329.097758,
      h: 52.25878,
      rotacion: -0.04288,
      alfa: 0.839034,
    });
  });
  it('the same bank at night fades to ×0.72', () => {
    expect(posicionBanco(bancos[0]!, 3.7, 2.1, true, 100).alfa).toBeCloseTo(0.604104, 5);
  });
  it('a deep bank (z = 2) falls from above the band (bottom −48) and reaches lower', () => {
    expect(posicionRedonda(posicionBanco(bancos[2]!, 3.7, 2.1, false, 100))).toMatchObject({ age: 0.507967, x: -145.183608, y: 25.773555, w: 359.150812, h: 82.941242 });
  });
  it('zero density silences every bank', () => {
    expect(posicionBanco(bancos[0]!, 3.7, 2.1, false, 0).alfa).toBe(0);
  });
  it("the bruma planes are the lab's low-res 700 × 216 tiles", () => {
    expect(LIENZO_BAHO).toEqual({ w: 700, h: 216 });
  });
});

describe('recorte: the mobile crop that keeps the church in view (the lab paints a 753-wide slice at 37 %)', () => {
  it('desktop paints the whole 1440-wide canvas', () => {
    expect(recorte(false)).toEqual({ ancho: 1440, desplazamiento: 0 });
  });
  it('mobile samples the 753-wide slice centred on 37 % of the painting', () => {
    expect(recorte(true).ancho).toBe(753);
    expect(recorte(true).desplazamiento).toBeCloseTo(254.19, 2);
  });
});

describe('the inks of the live sun and moon (the lab\'s glow gradients and radii)', () => {
  it('the sun: disc radius 30, glow 190, warm inks', () => {
    expect(ASTRO.sol).toEqual({ radio: 30, glow: 190, nucleo: '#fff8bbff', medio: '#ffcc728c', disco: '#fff8cee0' });
  });
  it('the moon: disc radius 23, glow 107, cold inks', () => {
    expect(ASTRO.luna).toEqual({ radio: 23, glow: 107, nucleo: '#dcf5ffff', medio: '#a8e0ff64', disco: '#eef9ffed' });
  });
});

describe('the plume tiles of the bruma', () => {
  it('three 224 × 104 tiles from the lab seeds', () => {
    expect(PLUMA).toEqual({ w: 224, h: 104, semillas: [3, 18, 47] });
  });
});

describe('crearRuido: the value noise of the plumes (128² grid, seed 531)', () => {
  const ruido = crearRuido();
  it('repeats the lab grid literally', () => {
    expect(ruido(3.2, 1.7)).toBeCloseTo(0.123352, 5);
    expect(ruido(10.5, 20.25)).toBeCloseTo(0.440776, 5);
    expect(ruido(0, 0)).toBeCloseTo(0.441858, 5);
  });
  it('is smooth: a tiny step never jumps', () => {
    for (const [x, y] of [[5.5, 5.5], [30, 40], [100, 7]] as const) {
      expect(Math.abs(ruido(x + 0.001, y) - ruido(x, y))).toBeLessThan(0.01);
    }
  });
  it('stays inside [0, 1) everywhere', () => {
    for (let i = 0; i < 200; i += 1) {
      const v = ruido(i * 1.37, i * 0.79);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });
});
