import { describe, expect, it } from 'vitest';
import {
  ARRECIFES,
  anguloHaz,
  apuntarHaz,
  cuentaGotas,
  esNoche,
  faseArrecife,
  filaOleaje,
  fuerzaEspuma,
  nivelHaz,
  particulaMarina,
  sombraFaro,
} from './faro-escena';

// The formulas of the approved lab (referencia.html `water`, `breaker`, `paintSettings`, `animate`, `aim`), pinned with literals
// computed by hand from the lab's source, so a drift of the scene unit from the canvas shows here.

describe('nivelHaz (paintSettings: min(1, beam) × the level of the hour)', () => {
  it('is the level of the hour with the profile multiplier of 1', () => {
    expect(nivelHaz(0, 1)).toBe(0);
    expect(nivelHaz(0.4, 1)).toBeCloseTo(0.4, 9);
    expect(nivelHaz(1, 1)).toBe(1);
  });
  it('a multiplier below 1 dims the beam, above 1 never exceeds 1 (the brightness filter takes it)', () => {
    expect(nivelHaz(1, 0.5)).toBe(0.5);
    expect(nivelHaz(1, 3)).toBe(1);
  });
});

describe('esNoche (state.night = h ≥ 20 || h < 7)', () => {
  it.each([
    [6.99, true],
    [7, false],
    [12, false],
    [19.99, false],
    [20, true],
    [23.5, true],
    [24, true],
    [0, true],
  ])('hour %s → %s', (hora, esperado) => {
    expect(esNoche(hora)).toBe(esperado);
  });
});

describe('filaOleaje (water(): z ramp, swell, shift, source row)', () => {
  it('the first row of the sea does not move (z = 0)', () => {
    const fila = filaOleaje(155, 3, 1);
    expect(fila.desplazamiento).toBeCloseTo(0, 12);
    expect(fila.origenY).toBeCloseTo(155, 12);
  });
  it('matches the lab formula at a row of the ramp', () => {
    const y = 200;
    const t = 4.2;
    const z = Math.min(1, (y - 155) / 105);
    const swell = Math.sin(y * 0.17 - t * 2.1) + 0.43 * Math.sin(y * 0.37 - t * 3.2);
    const fila = filaOleaje(y, t, 1);
    expect(fila.desplazamiento).toBeCloseTo(z * (2.6 * Math.cos(y * 0.085 - t * 1.8) + swell), 12);
    expect(fila.origenY).toBeCloseTo(y + z * 1.5 * swell, 12);
  });
  it('the ramp saturates at row 260 and the intensity scales the whole movement', () => {
    expect(filaOleaje(300, 1, 1).desplazamiento).toBeCloseTo(filaOleaje(300, 1, 2).desplazamiento / 2, 12);
    expect(filaOleaje(300, 1, 0).desplazamiento).toBeCloseTo(0, 12);
    expect(filaOleaje(300, 1, 0).origenY).toBe(300);
  });
});

describe('particulaMarina (the 156 marine particles)', () => {
  const semilla = [0.25, 0.5, 0.75, 0.125] as const;
  it('follows the lab formulas for p, x, y, line width and the curve end', () => {
    const t = 2;
    const [a, b, c, d] = semilla;
    const p = (b + t * (0.035 + 0.026 * c)) % 1;
    const particula = particulaMarina(semilla, t, 1, true);
    expect(particula.y).toBeCloseTo(158 + 134 * p * p, 12);
    expect(particula.x).toBeCloseTo(32 + a * 309 + Math.sin(t * 1.3 + d * 28) * 5, 12);
    expect(particula.ancho).toBeCloseTo(0.38 + p * 0.76, 12);
    expect(particula.finX).toBeCloseTo(particula.x + 2 + c * 15, 12);
  });
  it('shines in warm colour by day near the sun column (x ≈ 189), in blue at night', () => {
    // Pick t so that x lands on the column: x = 32 + a·309 + sin(..)·5 with the sine at 0.
    const brillante = particulaMarina([(189 - 32) / 309, 0.5, 0.5, 0], 0, 1, false);
    expect(brillante.brillo).toBeGreaterThan(0.4);
    expect(brillante.color).toBe('#fff1c6');
    expect(particulaMarina([(189 - 32) / 309, 0.5, 0.5, 0], 0, 1, true).color).toBe('#daefff');
    expect(particulaMarina([0, 0.5, 0.5, 0], 0, 1, false).color).toBe('#daefff');
  });
  it('the alpha follows the intensity and never exceeds 1', () => {
    expect(particulaMarina(semilla, 2, 0, true).alfa).toBe(0);
    expect(particulaMarina(semilla, 2, 2, true).alfa).toBeLessThanOrEqual(1);
  });
});

describe('fuerzaEspuma / cuentaGotas (breaker)', () => {
  it('the five reefs are the owner’s, in the lab order', () => {
    expect(ARRECIFES).toEqual([
      [287, 230, 33, 5.4, 0.18],
      [261, 258, 26, 4.6, 0.7],
      [224, 285, 18, 4.2, 0.08],
      [312, 198, 14, 5.8, 0.6],
      [110, 265, 19, 5, 0.48],
    ]);
  });
  it('the strength is sin(π·min(1, phase·1.45)): zero at the start, full at 1/2.9, zero again after the surge', () => {
    expect(fuerzaEspuma(0)).toBeCloseTo(0, 12);
    expect(fuerzaEspuma(0.2)).toBeCloseTo(Math.sin(Math.PI * 0.29), 12);
    expect(fuerzaEspuma(1 / 2.9)).toBeCloseTo(1, 9);
    expect(fuerzaEspuma(0.8)).toBeCloseTo(0, 9);
  });
  it('the phase of a reef is (t / period + offset) mod 1', () => {
    expect(faseArrecife(10, 5.4, 0.18)).toBeCloseTo((10 / 5.4 + 0.18) % 1, 12);
  });
  it('the number of droplets is round(156 × foam / 100), up to the 312 seeds', () => {
    expect(cuentaGotas(100)).toBe(156);
    expect(cuentaGotas(0)).toBe(0);
    expect(cuentaGotas(200)).toBe(312);
    expect(cuentaGotas(50)).toBe(78);
  });
});

describe('anguloHaz (animate(): auto sweep, atan2 shortest way, 1 − exp(−dt·10))', () => {
  it('without a target it chases the idle sweep sin(sweep·.54)·.16', () => {
    const dt = 0.016;
    const sweep = 3;
    const objetivo = Math.sin(sweep * 0.54) * 0.16;
    const siguiente = anguloHaz(0, null, sweep, dt);
    expect(siguiente).toBeCloseTo(objetivo * (1 - Math.exp(-dt * 10)), 12);
  });
  it('with a target it chases the target by the shortest way round (across ±π)', () => {
    const dt = 0.05;
    const siguiente = anguloHaz(3.0, -3.0, 0, dt);
    // The short way from 3.0 to −3.0 goes up through π (a +0.283 rad turn), not down through 0.
    expect(siguiente).toBeGreaterThan(3.0);
  });
  it('does not move when no time passed (dt = 0, the first frame after a pause)', () => {
    expect(anguloHaz(0.3, 1.2, 5, 0)).toBe(0.3);
  });
});

describe('apuntarHaz (aim(): atan2 relative to the lantern anchor 1032/1440, 198/810)', () => {
  const caja = { left: 100, top: 50, width: 1440, height: 810 } as const;
  it('a pointer left of the lantern aims the beam left: atan2(−y, −x)', () => {
    const angulo = apuntarHaz(100 + 1032 - 200, 50 + 198, caja);
    expect(angulo).toBeCloseTo(Math.atan2(-0, 200), 12);
  });
  it('a pointer under the lantern aims at atan2(−y, −x)', () => {
    const angulo = apuntarHaz(100 + 1032 - 50, 50 + 198 + 300, caja);
    expect(angulo).toBeCloseTo(Math.atan2(-300, 50), 12);
  });
  it('a pointer within 5 px of the lantern does not retarget', () => {
    expect(apuntarHaz(100 + 1032 + 3, 50 + 198 + 3, caja)).toBeNull();
  });
  it('scales the anchor with the box (a 640 × 360 phone box)', () => {
    const pequena = { left: 0, top: 0, width: 640, height: 360 } as const;
    const x = (640 * 1032) / 1440;
    const y = (360 * 198) / 810;
    expect(apuntarHaz(x - 100, y, pequena)).toBeCloseTo(Math.atan2(-0, 100), 12);
  });
});

describe('sombraFaro (--shade of the island: day, dusk, night mixed through the level)', () => {
  it('is the day, dusk and night triples at levels 0, 1 and 2', () => {
    expect(sombraFaro(0)).toBe('rgb(255, 244, 229)');
    expect(sombraFaro(1)).toBe('rgb(255, 231, 209)');
    expect(sombraFaro(2)).toBe('rgb(7, 21, 35)');
  });
  it('mixes channels with the lab rounding between them', () => {
    expect(sombraFaro(0.5)).toBe('rgb(255, 238, 219)');
    expect(sombraFaro(1.5)).toBe('rgb(131, 126, 122)');
  });
});
