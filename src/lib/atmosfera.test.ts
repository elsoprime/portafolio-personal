import { describe, expect, it } from 'vitest';
import { sombraFaro } from './faro-escena';
import { astros, bordesBanda, duracionRecorrido, E, escena, type ColoresSeccion } from './atmosfera';

/**
 * The atmosphere of the approved Chiloé v2 canvas (design/bandas-secciones/entrega-chiloe-v2/referencia.html: phase, atmosphere,
 * travel, the band sky and paintSettings), ported pure into src/lib/atmosfera.ts. Every breakpoint of the owner's visual matrix
 * (encargo §15) is asserted with literals measured on the lab's own formulas, plus the continuity and reversal checks of §9.
 */

const HORAS = ['06:30', '07:00', '12:00', '16:00', '18:00', '19:00', '20:00', '20:30', '21:30', '22:00'] as const;

const hora = (clock: string): number => {
  const [h = 0, m = 0] = clock.split(':').map(Number);
  return h + m / 60;
};

const faseMatrix: Record<string, number> = {
  '06:30': 1.5,
  '07:00': 1,
  '12:00': 0,
  '16:00': 0,
  '18:00': 0.7407407,
  '19:00': 1,
  '20:00': 1.352,
  '20:30': 1.648,
  '21:30': 2,
  '22:00': 2,
};

describe('fase: the two ramps of the canvas (day 0 → atardecer 1 → noche 2, dawn reuses the dusk ramp inverted)', () => {
  for (const [clock, expected] of Object.entries(faseMatrix)) {
    it(`at ${clock} the level is ${expected}`, () => {
      expect(escena(hora(clock)).fase).toBeCloseTo(expected, 5);
    });
  }

  it('is continuous at every quarter of the day (no jumps when the clock reverses or crosses midnight)', () => {
    for (let m = 6 * 60; m <= 22 * 60; m += 15) {
      const h = m / 60;
      // The lab's steepest ramp is 1.5 per hour (the night→atardecer slope at 06:30), so ±0.001 h stays far under the step bound.
      const around = [h - 0.001, h + 0.001].map((x) => escena(((x % 24) + 24) % 24).fase);
      expect(Math.abs((around[1] ?? 0) - (around[0] ?? 0)), `${h} h`).toBeLessThan(0.01);
    }
  });

  it('wraps over midnight: 23:59 and 00:01 are both deep night', () => {
    expect(escena(23.983).fase).toBeCloseTo(2, 5);
    expect(escena(0.016).fase).toBeCloseTo(2, 5);
  });
});

describe('mezclaTrio: which two paintings the scenes draw and at what weight (landscapeMix)', () => {
  it.each([
    ['12:00', 0, 0], // day alone
    ['18:00', 0, 0.7407407], // day under, atardecer over
    ['19:00', 1, 0], // atardecer alone (the canvas draws trio[i] opaque at level 1)
    ['20:00', 1, 0.352],
    ['20:30', 1, 0.648],
    ['21:30', 1, 1], // night over atardecer, full
    ['07:00', 1, 0], // dawn: the atardecer painting alone, reversed ramp
    ['06:30', 1, 0.5],
  ])('at %s the mix is base %i, alpha %.4f', (clock, base, alpha) => {
    const mix = escena(hora(clock)).mezcla;
    expect(mix.base).toBe(base);
    expect(mix.alpha).toBeCloseTo(alpha, 5);
  });
});

describe('coloresSeccion: the section backgrounds of the canvas (--base/--end/--tint over the three states)', () => {
  const esperados: Record<string, ColoresSeccion> = {
    '06:30': { base: 'rgb(131, 124, 121)', fin: 'rgb(123, 115, 120)', tinte: 'rgb(131, 119, 106)' },
    '07:00': { base: 'rgb(255, 236, 218)', fin: 'rgb(240, 216, 208)', tinte: 'rgb(246, 192, 151)' },
    '12:00': { base: 'rgb(243, 246, 251)', fin: 'rgb(237, 244, 244)', tinte: 'rgb(207, 235, 230)' },
    '16:00': { base: 'rgb(243, 246, 251)', fin: 'rgb(237, 244, 244)', tinte: 'rgb(207, 235, 230)' },
    '18:00': { base: 'rgb(252, 239, 227)', fin: 'rgb(239, 223, 217)', tinte: 'rgb(236, 203, 171)' },
    '19:00': { base: 'rgb(255, 236, 218)', fin: 'rgb(240, 216, 208)', tinte: 'rgb(246, 192, 151)' },
    '20:00': { base: 'rgb(168, 157, 150)', fin: 'rgb(158, 145, 146)', tinte: 'rgb(165, 140, 119)' },
    '20:30': { base: 'rgb(94, 90, 92)', fin: 'rgb(88, 84, 93)', tinte: 'rgb(97, 97, 93)' },
    '21:30': { base: 'rgb(7, 11, 24)', fin: 'rgb(6, 13, 31)', tinte: 'rgb(16, 45, 61)' },
    '22:00': { base: 'rgb(7, 11, 24)', fin: 'rgb(6, 13, 31)', tinte: 'rgb(16, 45, 61)' },
  };
  for (const [clock, colores] of Object.entries(esperados)) {
    it(`at ${clock} the gradients are the canvas ones`, () => {
      expect(escena(hora(clock)).colores).toEqual(colores);
    });
  }
});

describe('bordesBanda: the colours a band fades into at its two edges (no seam with what lies beside it, at any hour)', () => {
  const colores = escena(6.5).colores;
  it('a band between two sections starts on the end colour of the section above and ends on the base colour of the one below', () => {
    expect(bordesBanda('banda1', colores)).toEqual({ encima: colores.fin, debajo: colores.base });
    expect(bordesBanda('banda2', colores)).toEqual({ encima: colores.fin, debajo: colores.base });
  });
  it('the faro after banda2, which ends on the base colour (the Contacto section between them has no background): starts on it too', () => {
    expect(bordesBanda('faro', colores, 'banda')).toEqual({ encima: colores.base, debajo: colores.base });
  });
  it('the faro after Trayectoria, a section that ends on the end colour (Contacto between them has no background): starts on it', () => {
    expect(bordesBanda('faro', colores, 'seccion')).toEqual({ encima: colores.fin, debajo: colores.base });
  });
});

describe('estadoDominante: the still each band shows (data-estado)', () => {
  it.each([
    ['06:30', 'noche'],
    ['07:00', 'atardecer'],
    ['12:00', 'dia'],
    ['16:00', 'dia'],
    ['18:00', 'atardecer'],
    ['19:00', 'atardecer'],
    ['20:00', 'atardecer'],
    ['20:30', 'noche'],
    ['21:30', 'noche'],
    ['22:00', 'noche'],
  ])('at %s the dominant state is %s', (clock, estado) => {
    expect(escena(hora(clock)).estado).toBe(estado);
  });
});

describe('tono: light or dark section palette, from the luminance of the painted gradient', () => {
  it.each([
    ['06:30', 'light'],
    ['07:00', 'light'],
    ['12:00', 'light'],
    ['16:00', 'light'],
    ['18:00', 'light'],
    ['19:00', 'light'],
    ['20:00', 'light'],
    ['20:30', 'dark'],
    ['21:30', 'dark'],
    ['22:00', 'dark'],
  ])('at %s the tone is %s', (clock, tono) => {
    expect(escena(hora(clock)).tono).toBe(tono);
  });
});

describe('tinta: the inks of the sections, AA against the painted gradient at every matrix hour', () => {
  // sRGB luminance and contrast, exactly as the AA sweep of the e2e measures them.
  const parse = (value: string): [number, number, number] => {
    const match = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(value);
    if (!match) throw new Error(`unparsed ink ${value}`);
    return [parseInt(match[1] ?? '0', 16), parseInt(match[2] ?? '0', 16), parseInt(match[3] ?? '0', 16)];
  };
  const rgb = (value: string): [number, number, number] => {
    const match = /rgba?\((\d+), (\d+), (\d+)\)/.exec(value);
    if (!match) throw new Error(`unparsed colour ${value}`);
    return [Number(match[1]), Number(match[2]), Number(match[3])];
  };
  const luminance = (channels: [number, number, number]): number => {
    const f = (v: number): number => {
      const c = v / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    };
    return 0.2126 * f(channels[0]) + 0.7152 * f(channels[1]) + 0.0722 * f(channels[2]);
  };
  const contrast = (ink: string, background: string): number => {
    const [hi, lo] = [luminance(parse(ink)), luminance(rgb(background))].sort((a, b) => b - a);
    return ((hi ?? 0) + 0.05) / ((lo ?? 0) + 0.05);
  };

  it('at 12:00 the inks are the design tokens of the light palette, untouched', () => {
    expect(escena(12).tinta).toEqual({ texto: '#0f172a', fuerte: '#020617', suave: '#475569', acento: '#0a7a61', primario: '#5b44d9' });
  });

  it('at 21:30 the inks are the design tokens of the dark palette, untouched', () => {
    expect(escena(21.5).tinta).toEqual({ texto: '#e2e8f0', fuerte: '#f8fafc', suave: '#7f8da0', acento: '#06d6a0', primario: '#a78bfa' });
  });

  it('an ink that needs adjusting keeps its hue: blended toward black (or white) just until it clears AA, never flattened to pure black or white', () => {
    // 18:00 and 19:00 (warm dusk): the accent teal darkens to a deeper teal; the other tokens are already dark enough and stay as they are.
    for (const clock of ['07:00', '18:00', '19:00']) {
      const { acento } = escena(hora(clock)).tinta;
      expect(acento, `${clock} accent`).not.toBe('#000000');
      expect(parse(acento)[1], `${clock} accent keeps its green`).toBeGreaterThan(parse(acento)[0]);
    }
    // 20:00 and 20:30 (the grey dusk): the muted, accent and primary inks were all flattened to black (light tone) or white (dark tone).
    const crepusculo = escena(20).tinta;
    for (const ink of [crepusculo.suave, crepusculo.acento, crepusculo.primario]) expect(ink).not.toBe('#000000');
    const noche = escena(20.5).tinta;
    for (const ink of [noche.suave, noche.acento, noche.primario]) expect(ink).not.toBe('#ffffff');
    expect(new Set([crepusculo.suave, crepusculo.acento, crepusculo.primario]).size, 'three different inks at 20:00').toBe(3);
  });

  for (const clock of HORAS) {
    it(`at ${clock} every ink keeps AA (≥ 4.5) on both stops of the gradient, its middle and the faro's veil (what the contact copy lies on)`, () => {
      const { tinta, colores, fase } = escena(hora(clock));
      const middle = (() => {
        const a = rgb(colores.base);
        const b = rgb(colores.fin);
        return `rgb(${a.map((v, i) => Math.round((v + (b[i] ?? 0)) / 2)).join(', ')})`;
      })();
      for (const ink of Object.values(tinta)) {
        for (const background of [colores.base, colores.fin, middle, sombraFaro(fase)]) {
          expect(contrast(ink, background), `${ink} on ${background}`).toBeGreaterThanOrEqual(4.5);
        }
      }
    });
  }
});

describe('astros: the live sun and moon of the band sky (referencia.html, the band painter)', () => {
  it('at 10:00 the sun rides its arc, on the low arc of the iglesia band (banda 1) and the tall one of the other', () => {
    const iglesia = astros(10, 1);
    expect(iglesia.sol).not.toBeNull();
    expect(iglesia.luna).toBeNull();
    expect(iglesia.sol?.alfa).toBe(1);
    expect(iglesia.sol?.x).toBeCloseTo(468.46, 1); // 420 + 210 * (10-7)/13
    expect(iglesia.sol?.y).toBeCloseTo(118.55, 1); // 159 - 61 * sin(π * path)

    const bosque = astros(10, 0);
    expect(bosque.sol?.x).toBeCloseTo(787.69, 1); // 754 + 146 * path
    expect(bosque.sol?.y).toBeCloseTo(191.42, 1); // 340 - 224 * sin(π * path)
  });

  it('at 22:00 the moon follows its flat path and the sun is gone', () => {
    const { sol, luna } = astros(22, 0);
    expect(sol).toBeNull();
    expect(luna?.alfa).toBe(1);
    expect(luna?.x).toBeCloseTo(901, 1); // 856 + 90 * (22-20)/4
    expect(luna?.y).toBeCloseTo(103.27, 1); // 127 - 26 * sin(path * 2.3)
  });

  it('before dawn the moon is at the end of its path (path 0.9, still visible at 06:00)', () => {
    const { sol, luna } = astros(6, 0);
    expect(sol).toBeNull();
    expect(luna?.x).toBeCloseTo(937, 1);
    expect(luna?.alfa).toBe(1);
  });

  it('at 07:00 and 20:00 neither astro shows (the lab fades both to alpha 0 there)', () => {
    for (const h of [7, 20]) {
      const { sol, luna } = astros(h, 1);
      expect(sol).toBeNull();
      expect(luna).toBeNull();
    }
  });

  it('the alphas are continuous while they fade in and out (no flashes when the hour reverses)', () => {
    for (const borde of [7, 20]) {
      const alfas = [borde - 0.01, borde + 0.01].map((h) => {
        const { sol, luna } = astros(h, 1);
        return Math.max(sol?.alfa ?? 0, luna?.alfa ?? 0);
      });
      expect(Math.abs((alfas[1] ?? 0) - (alfas[0] ?? 0)), `${borde} h`).toBeLessThan(0.02);
    }
  });
});

describe('haz: the lighthouse beam (paintSettings)', () => {
  it.each([
    ['12:00', 0],
    ['19:00', 0],
    ['20:00', 0],
    ['20:30', 0.4], // the owner's checkpoint: ≈40 % at 20:30
    ['21:15', 1],
    ['22:00', 1],
    ['06:00', 1],
    ['06:40', 0.5],
    ['07:00', 0],
  ])('at %s the beam level is %s', (clock, nivel) => {
    expect(escena(hora(clock)).haz).toBeCloseTo(nivel, 5);
  });
});

describe('duracionRecorrido and the eased travel (travel of the canvas)', () => {
  it('400 ms plus 325 ms per hour of difference, capped at 3100 extra', () => {
    expect(duracionRecorrido(19, 20.5)).toBe(887.5);
    expect(duracionRecorrido(0, 0)).toBe(400);
    expect(duracionRecorrido(10, 22)).toBe(3500); // 12 h capped
  });

  it('is symmetric, so reversing the direction retraces the same continuity', () => {
    expect(duracionRecorrido(19, 20.5)).toBe(duracionRecorrido(20.5, 19));
  });

  it('wraps around midnight the short way (23 → 01 is 2 h, not 22)', () => {
    expect(duracionRecorrido(23, 1)).toBe(1050);
  });

  it('the ease is the canvas smoothstep E(u) = u²(3−2u), clamped to [0,1]', () => {
    expect(E(0)).toBe(0);
    expect(E(0.5)).toBeCloseTo(0.5, 12);
    expect(E(1)).toBe(1);
    expect(E(-0.5)).toBe(0);
    expect(E(1.5)).toBe(1);
  });
});

describe('escena: one bundle, one source of truth', () => {
  it('at 19:00 the bundle agrees with its parts', () => {
    const s = escena(19);
    expect(s.hora).toBe(19);
    expect(s.estado).toBe('atardecer');
    expect(s.tono).toBe('light');
    expect(s.colores.base).toBe('rgb(255, 236, 218)');
    expect(s.haz).toBe(0);
    expect(s.mezcla.base).toBe(1);
  });
});
