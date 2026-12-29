import { describe, expect, it } from 'vitest';
import {
  anchoBase,
  avanzarMovimiento,
  bancosBruma,
  BOSQUE_H,
  BOSQUE_W,
  capaDePlano,
  CORTES,
  elipsesNiebla,
  escalaBosque,
  fuentesBosque,
  generadorSemilla,
  inclinacionHojas,
  NIEBLA,
  olaBahia,
  posicionPlano,
  punteroNormalizado,
  transformPlano,
  type Movimiento,
} from './bosque-escena';
import { RECORRIDO_CHILOE } from './recorrido-chiloe';

const reposo = (): Movimiento => ({ time: 0, x: 0, y: 0 });

describe('woodland masks (referencia.html L1096–1102, L1302–1306)', () => {
  it('cuts the five planes back to front with the lab blurs', () => {
    expect(CORTES.map((c) => [c.plano, c.desenfoque])).toEqual([
      [5, 14],
      [4, 12],
      [3, 8],
      [2, 9],
      [1, 21],
    ]);
    expect(CORTES[0]?.ruta).toBe('M870 38H1530V517H870Z');
  });

  it('works in the 1914 × 822 space of the lab', () => {
    expect([BOSQUE_W, BOSQUE_H]).toEqual([1914, 822]);
  });
});

describe('position (L1177–1189)', () => {
  it('covers the box: base = max(1, W/H/aspect) × 1.046', () => {
    expect(anchoBase(2.33)).toBeCloseTo(1.046, 2); // desktop: the lab aspect is the painting's
    expect(anchoBase(1.38)).toBeCloseTo((1914 / 822 / 1.38) * 1.046, 5); // phone: wider than the box
    expect(anchoBase(4)).toBeCloseTo(1.046, 5); // never narrower than the box
  });

  it('moves every plane by a different amount, front to back (100 % is not equal motion)', () => {
    const m: Movimiento = { time: 0, x: 1, y: 1 };
    const dx = ([1, 2, 3, 4, 5] as const).map((n) => Math.abs(posicionPlano(n, 2.33, m, 100, 0).dx));
    expect(dx).toEqual([...dx].sort((a, b) => b - a));
    expect(new Set(dx).size).toBe(5);
    expect(dx[0]).toBeCloseTo(3.35, 5); // glass: z 1, no phone share on desktop
    expect(dx[4]).toBeCloseTo(0.025 * 3.35, 5);
    expect(posicionPlano(1, 2.33, m, 100, 0).dy).toBeCloseTo(-3.3, 5);
  });

  it('scales with the plane depth percent of the profile', () => {
    const m: Movimiento = { time: 0, x: 1, y: 0 };
    const cien = posicionPlano(3, 2.33, m, 100, 0).dx;
    expect(posicionPlano(3, 2.33, m, 50, 0).dx).toBeCloseTo(cien / 2, 8);
    expect(posicionPlano(3, 2.33, m, 0, 0).dx).toBeCloseTo(0, 8);
  });

  it('narrow aspect (< 1.7): drift .65 plus a fixed 5.8 share', () => {
    const m: Movimiento = { time: 0, x: 1, y: 0 };
    expect(posicionPlano(1, 1.38, m, 100, 0).dx).toBeCloseTo(-(1 * 3.35 * 0.65 + 5.8), 5);
    expect(posicionPlano(5, 1.38, m, 100, 0).dx).toBeCloseTo(-(0.025 * 3.35 * 0.65 + 5.8), 5);
  });

  it('sways only the foliage plane', () => {
    const t = Math.PI / 2 / 0.87;
    expect(posicionPlano(2, 2.33, reposo(), 100, t).giro).toBeCloseTo(0.24, 5);
    for (const n of [1, 3, 4, 5] as const) expect(posicionPlano(n, 2.33, reposo(), 100, t).giro).toBe(0);
  });

  it('writes the lab transform', () => {
    expect(transformPlano({ ancho: 104.6, dx: 1.5, dy: -2, giro: 0.1 })).toBe('translate3d(-48.5%,-52%,0) rotate(0.1deg)');
  });
});

describe('motion (L1202–1209)', () => {
  const base = { paso: 0.1, sobre: false, inactivo: true, px: 0, py: 0, profundidad: 100, angulo: 0 };

  it('sways on its own when idle and follows the pointer when over', () => {
    const m = reposo();
    avanzarMovimiento(m, base);
    expect(m.time).toBeCloseTo(0.1, 8);
    const k = 1 - Math.exp(-0.5);
    expect(m.x).toBeCloseTo(0.63 * Math.sin(0.1 * 0.41) * k, 8);
    const q = reposo();
    avanzarMovimiento(q, { ...base, sobre: true, px: 1, py: -1 });
    expect(q.x).toBeCloseTo(k, 8);
    expect(q.y).toBeCloseTo(-k, 8);
  });

  it('scales the target by the global depth and holds the fixed angle without auto', () => {
    const m = reposo();
    avanzarMovimiento(m, { ...base, inactivo: false, angulo: 30, profundidad: 50, paso: 1 });
    expect(m.x).toBeCloseTo(0.5 * (1 - Math.exp(-5)), 8);
    expect(m.y).toBe(0);
  });

  it('a zero step changes nothing (a resumed frame never jumps) and the lerp is continuous on reversal', () => {
    const m: Movimiento = { time: 3, x: 0.4, y: -0.2 };
    avanzarMovimiento(m, { ...base, paso: 0 });
    expect(m).toEqual({ time: 3, x: 0.4, y: -0.2 });
    avanzarMovimiento(m, { ...base, paso: 0.016, sobre: true, px: -1, py: 0.5 });
    expect(Math.abs(m.x - 0.4)).toBeLessThan(0.2);
  });
});

describe('pointer (L1214–1219)', () => {
  const caja = { left: 100, top: 50, width: 400, height: 200 };
  it('normalizes to −1…1 and clamps outside', () => {
    expect(punteroNormalizado(300, 150, caja)).toEqual({ x: 0, y: 0 });
    expect(punteroNormalizado(500, 250, caja)).toEqual({ x: 1, y: 1 });
    expect(punteroNormalizado(-900, 9999, caja)).toEqual({ x: -1, y: 1 });
  });
});

describe('details of the paint', () => {
  it('the fog is the lab one: 160 ellipses from seed 97, the same every time', () => {
    const a = elipsesNiebla();
    expect(a).toHaveLength(NIEBLA.elipses);
    expect(elipsesNiebla()).toEqual(a);
    const rand = generadorSemilla(97);
    expect(rand()).toBeCloseTo((97 * 16807) / 2147483647, 12);
    for (const e of a) {
      expect(e.u).toBeGreaterThan(240 - 166);
      expect(e.u).toBeLessThan(240 + 166);
      expect(e.alfa).toBeGreaterThanOrEqual(0.14 * 0.4 - 1e-9);
      expect(e.alfa).toBeLessThanOrEqual(0.14);
    }
  });

  it('five fog banks with the lab formulas, scaled by the mist strength', () => {
    const b = bancosBruma(0, 1);
    expect(b).toHaveLength(5);
    expect(b[0]).toEqual({ u: 830, v: 450, alfa: 0.28 + 0.1 });
    expect(b[3]?.u).toBeCloseTo(830 + 3 * 118 + 92 * Math.sin(6), 8);
    expect(bancosBruma(0, 0).every((x) => x.alfa === 0)).toBe(true);
    expect(bancosBruma(0, 9).every((x) => x.alfa === 1)).toBe(true);
  });

  it('the bay wave and the leaves tilt follow the lab', () => {
    expect(olaBahia(0).ola).toBeCloseTo(0.5 + 0.5 * Math.sin(-1.7), 8);
    expect(olaBahia(0).deriva).toBe(1);
    expect(inclinacionHojas(0, 0, 0, 1)).toBe(0);
    expect(inclinacionHojas(0, 3, 4, 1)).toBeCloseTo((1.3 * Math.PI) / 180, 8); // separation capped at 1
    expect(inclinacionHojas(0, 1, 0, -1)).toBeCloseTo((-1.3 * Math.PI) / 180, 8);
  });
});

describe('profile and sources', () => {
  it('reads the depth and speed of each plane from the JSON layers (glass is layer 0)', () => {
    const perfil = RECORRIDO_CHILOE.profiles.desktop;
    expect(capaDePlano(perfil, 1)).toEqual({ depthPercent: 100, speedMultiplier: 1 });
    expect(RECORRIDO_CHILOE.profiles.desktop.woodland.layers.map((l) => l.id)).toEqual(['glass', 'vegetation', 'pudu', 'forest', 'bay']);
  });

  it('names the trio files of public/secciones in the order of the mix', () => {
    expect(fuentesBosque(1440)).toEqual([
      ['/secciones/bosque-dia-1440.avif', '/secciones/bosque-dia-1440.webp'],
      ['/secciones/bosque-atardecer-1440.avif', '/secciones/bosque-atardecer-1440.webp'],
      ['/secciones/bosque-noche-1440.avif', '/secciones/bosque-noche-1440.webp'],
    ]);
  });
});

describe('buffer resolution', () => {
  it('matches what the painting and the screen can show, never more than the lab space', () => {
    // 1440 desktop at DPR 1: the plane is ~1506 css px wide (0.787 of 1914), the 1440 file 0.752 → both round up to 0.8
    expect(escalaBosque({ anchoFuente: 1440, anchoCss: 1440, dpr: 1, aspecto: 2.33 })).toBe(0.8);
    // retina desktop: the 1440 file limits it (0.752 → 0.8)
    expect(escalaBosque({ anchoFuente: 1440, anchoCss: 1440, dpr: 2, aspecto: 2.33 })).toBe(0.8);
    // 390 phone at DPR 2 loads the 1200 file → 0.627 → 0.65
    expect(escalaBosque({ anchoFuente: 1200, anchoCss: 390, dpr: 2, aspecto: 1.38 })).toBe(0.65);
  });

  it('is clamped to [.5, 1] and caps the pixel ratio at 2', () => {
    expect(escalaBosque({ anchoFuente: 4000, anchoCss: 4000, dpr: 3, aspecto: 2.33 })).toBe(1);
    expect(escalaBosque({ anchoFuente: 1440, anchoCss: 200, dpr: 1, aspecto: 2.33 })).toBe(0.5);
    expect(escalaBosque({ anchoFuente: 4000, anchoCss: 1000, dpr: 5, aspecto: 2.33 })).toBe(escalaBosque({ anchoFuente: 4000, anchoCss: 1000, dpr: 2, aspecto: 2.33 }));
  });
});
