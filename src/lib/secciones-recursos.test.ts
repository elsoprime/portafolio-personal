import { describe, expect, it } from 'vitest';
import {
  ANCHOS_DE_FUENTE,
  anchosDelStill,
  bytesDeBuferes,
  elegirAncho,
  escalaDeFuente,
  ESPACIO,
  PRESUPUESTO_BYTES,
  rutaDeFuente,
  topeDeAncho,
} from './secciones-recursos';

const MiB = 1024 * 1024;

describe('ANCHOS_DE_FUENTE: the widths the generator writes (scripts/secciones-assets.mjs)', () => {
  it('are the seven of T2c, ascending', () => {
    expect(ANCHOS_DE_FUENTE).toEqual([780, 1200, 1440, 1920, 2560, 2880, 3840]);
  });
});

describe('elegirAncho: the file by css width × density', () => {
  it('desktop 1440 at density 1 reads the 1440, at density 2 the 2880, a 2560 screen the 2560', () => {
    expect(elegirAncho({ escena: 'iglesia', perfil: 'desktop', anchoNecesario: 1440 })).toBe(1440);
    expect(elegirAncho({ escena: 'iglesia', perfil: 'desktop', anchoNecesario: 1440 * 2 })).toBe(2880);
    expect(elegirAncho({ escena: 'iglesia', perfil: 'desktop', anchoNecesario: 2560 })).toBe(2560);
  });

  it('takes the smallest width that covers the need, allowing 5 % short (a stretch nobody sees), never more', () => {
    expect(elegirAncho({ escena: 'faro', perfil: 'desktop', anchoNecesario: 1200 })).toBe(1200);
    expect(elegirAncho({ escena: 'faro', perfil: 'desktop', anchoNecesario: 1201 })).toBe(1200); // within 5 %
    expect(elegirAncho({ escena: 'faro', perfil: 'desktop', anchoNecesario: 1300 })).toBe(1440); // 8 % short: the next one
    expect(elegirAncho({ escena: 'faro', perfil: 'desktop', anchoNecesario: 100 })).toBe(780); // the narrowest file
  });

  it('a 390 px phone at density 2 reads the 1440 for the woodland (1379 physical px of plane)', () => {
    expect(elegirAncho({ escena: 'bosque', perfil: 'mobile', anchoNecesario: 1379 })).toBe(1440);
  });

  it('never exceeds the memory cap of the scene on that profile', () => {
    expect(elegirAncho({ escena: 'bosque', perfil: 'mobile', anchoNecesario: 9999 })).toBe(1920);
    expect(elegirAncho({ escena: 'bosque', perfil: 'desktop', anchoNecesario: 9999 })).toBe(2880);
    expect(elegirAncho({ escena: 'iglesia', perfil: 'desktop', anchoNecesario: 9999 })).toBe(3840);
    expect(elegirAncho({ escena: 'faro', perfil: 'mobile', anchoNecesario: 9999 })).toBe(2880);
  });
});

describe('the mobile memory cap: width × height × 4 bytes per buffer × buffers per scene', () => {
  it('counts the buffers the scene holds at once (the woodland: sky, 5 cuts, 5 planes, 3 decoded paintings, the mask in flight)', () => {
    expect(bytesDeBuferes('bosque', 1920)).toBe(15 * 1920 * Math.round(1920 / (ESPACIO.bosque.w / ESPACIO.bosque.h)) * 4);
  });

  it('the cap is the widest width whose buffers fit the budget, and the next one would not', () => {
    for (const escena of ['bosque', 'iglesia', 'faro'] as const) {
      for (const perfil of ['desktop', 'mobile'] as const) {
        const tope = topeDeAncho(escena, perfil);
        expect(bytesDeBuferes(escena, tope)).toBeLessThanOrEqual(PRESUPUESTO_BYTES[perfil]);
        const siguiente = ANCHOS_DE_FUENTE[ANCHOS_DE_FUENTE.findIndex((a) => a === tope) + 1];
        if (siguiente) expect(bytesDeBuferes(escena, siguiente)).toBeGreaterThan(PRESUPUESTO_BYTES[perfil]);
      }
    }
  });

  it('keeps the phone woodland under 96 MiB', () => {
    expect(PRESUPUESTO_BYTES.mobile).toBe(96 * MiB);
    expect(bytesDeBuferes('bosque', topeDeAncho('bosque', 'mobile'))).toBeLessThan(96 * MiB);
  });
});

describe('escalaDeFuente: the one factor from the lab space to the chosen source', () => {
  it('is the source width over the width of the scene space', () => {
    expect(escalaDeFuente('bosque', 1914)).toBe(1);
    expect(escalaDeFuente('bosque', 3828)).toBe(2);
    expect(escalaDeFuente('iglesia', 2880)).toBe(2);
    expect(escalaDeFuente('faro', 1240)).toBe(2);
  });
});

describe('rutaDeFuente and anchosDelStill', () => {
  it('names the files the generator writes', () => {
    expect(rutaDeFuente('faro', 'noche', 2560, 'avif')).toBe('/secciones/faro-noche-2560.avif');
  });

  it('the server stills list the widths up to the cap of their profile', () => {
    expect(anchosDelStill('bosque', 'desktop')).toEqual([780, 1200, 1440, 1920, 2560, 2880]);
    expect(anchosDelStill('bosque', 'mobile')).toEqual([780, 1200, 1440, 1920]);
    expect(anchosDelStill('iglesia', 'desktop')).toEqual([...ANCHOS_DE_FUENTE]);
  });
});
