import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { RECORRIDO_CHILOE } from './recorrido-chiloe';
import { escena, tono } from './atmosfera';
import { AURA_ALTERNA, auraDesplazada, FONDO_ALTERNO, LAB, easeMarea, perfilUmbral, poseRetrato, radioMarea } from './retrato-umbral';

describe('Umbral de marea · the approved numbers', () => {
  it('takes the tilt and the duration from the lab profile (10°, 1430 ms), on desktop and phone', () => {
    expect(perfilUmbral(1440)).toEqual({ tilt: 10, duracion: 1430 });
    expect(perfilUmbral(390)).toEqual({ tilt: 10, duracion: 1430 });
    expect(RECORRIDO_CHILOE.profiles.desktop.portrait.transitionMs).toBe(1430);
  });

  it('eases like the lab: 0, .5 and 1 at the ends and the middle, clamped outside', () => {
    expect(easeMarea(0)).toBe(0);
    expect(easeMarea(1)).toBeCloseTo(1, 12);
    expect(easeMarea(0.5)).toBeCloseTo(0.5, 12);
    expect(easeMarea(-3)).toBe(0);
    expect(easeMarea(7)).toBeCloseTo(1, 12);
  });
});

describe('poseRetrato (referencia.html L883-887)', () => {
  it('is flat at the centre and tilts up to the profile degrees at the edges, with translateZ(20px)', () => {
    expect(poseRetrato(0.5, 0.5, 10)).toBe('rotateX(0deg) rotateY(0deg) translateZ(20px)');
    expect(poseRetrato(1, 0.5, 10)).toBe('rotateX(0deg) rotateY(10deg) translateZ(20px)');
    expect(poseRetrato(0, 0.5, 10)).toBe('rotateX(0deg) rotateY(-10deg) translateZ(20px)');
    expect(poseRetrato(0.5, 0, 10)).toBe('rotateX(10deg) rotateY(0deg) translateZ(20px)');
    expect(poseRetrato(0.5, 1, 10)).toBe('rotateX(-10deg) rotateY(0deg) translateZ(20px)');
  });

  it('clamps a pointer outside the box', () => {
    expect(poseRetrato(9, -9, 10)).toBe('rotateX(10deg) rotateY(10deg) translateZ(20px)');
  });
});

describe('auraDesplazada', () => {
  it('moves the halo against the pointer, up to 40 px', () => {
    expect(auraDesplazada(0.5, 0.5)).toEqual({ x: 0, y: 0 });
    expect(auraDesplazada(1, 0)).toEqual({ x: -20, y: 20 });
    expect(auraDesplazada(0, 1)).toEqual({ x: 20, y: -20 });
  });
});

describe('radioMarea', () => {
  it('starts at nothing and grows past the farthest corner so the new photo is fully revealed', () => {
    const { ancho, alto } = LAB;
    expect(radioMarea(0, 100, 100, ancho, alto)).toBe(0);
    const lejano = Math.hypot(ancho - 100, (alto - 100) / 0.76);
    expect(radioMarea(1, 100, 100, ancho, alto)).toBeGreaterThan(lejano);
  });
});

describe('FONDO_ALTERNO (the section background of the alternate photo)', () => {
  it('uses the lab colours: peach by day, plum by night', () => {
    expect(FONDO_ALTERNO.light.base).toBe('#f5d7ba');
    expect(FONDO_ALTERNO.dark.base).toBe('#452238');
  });

  // The inks of the section are AA on the painted gradient of the hour (atmosfera.ts); the alternate overlay repaints it, so its
  // inks (with the two AA overrides of the stylesheet) must hold too, at every hour of the 15-minute grid.
  const canal = (v: number): number => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  const luz = (hex: string): number => {
    const [r = 0, g = 0, b = 0] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
    return 0.2126 * canal(r) + 0.7152 * canal(g) + 0.0722 * canal(b);
  };
  const contraste = (a: string, b: string): number => (Math.max(luz(a), luz(b)) + 0.05) / (Math.min(luz(a), luz(b)) + 0.05);

  it('keeps every ink of the section at WCAG AA over the overlay at every hour', () => {
    for (let h = 0; h < 24; h += 0.25) {
      const tonoHora = tono(h);
      const tintas = escena(h).tinta;
      const fondo = FONDO_ALTERNO[tonoHora];
      const tintasAlternas = { ...tintas, ...fondo.tintas };
      for (const [nombre, tinta] of Object.entries(tintasAlternas)) {
        expect(contraste(tinta, fondo.base), `${h}h ${tonoHora} ${nombre} ${tinta} on ${fondo.base}`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it('is what the stylesheet paints (same literals, same two repainted inks)', () => {
    const css = readFileSync(new URL('../components/retrato/retrato-umbral.css', import.meta.url), 'utf8');
    for (const tono of ['light', 'dark'] as const) {
      expect(css).toContain(FONDO_ALTERNO[tono].base);
      expect(css).toContain(FONDO_ALTERNO[tono].centro);
    }
    expect(css).toContain(`--accent-text: ${FONDO_ALTERNO.light.tintas.acento}`);
    expect(css).toContain(`--muted: ${FONDO_ALTERNO.dark.tintas.suave}`);
    expect(css).toContain(AURA_ALTERNA);
  });
});
