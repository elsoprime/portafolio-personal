import { describe, expect, it } from 'vitest';
import { LIENZO, perfilPorAncho, RECORRIDO_CHILOE, RecorridoChiloeSchema } from './recorrido-chiloe';

/**
 * The design configuration of Chiloé v2 (bandas-secciones T4a): both profiles of recorrido-chiloe.json copied verbatim and
 * validated by schema, and the base constants of the canvas (design/bandas-secciones/entrega-chiloe-v2) the scene units share.
 */

describe('RECORRIDO_CHILOE: the exported profiles of the lab, verbatim', () => {
  it('passes its own schema', () => {
    expect(() => RecorridoChiloeSchema.parse(RECORRIDO_CHILOE)).not.toThrow();
  });

  it('desktop: 36 leaves per band, the Umbral de marea portrait, full ocean and night-only beam', () => {
    const { desktop } = RECORRIDO_CHILOE.profiles;
    expect(desktop.leaves.countPerBand).toBe(36);
    expect(desktop.leaves.pointerForceMultiplier).toBe(1);
    expect(desktop.portrait).toEqual({ effect: 'Umbral de marea', tiltDegrees: 10, transitionMs: 1430, changeHalo: true, changeSectionBackground: true });
    expect(desktop.ocean).toEqual({ intensityPercent: 100, speedMultiplier: 1, foamPercent: 100 });
    expect(desktop.lighthouse).toEqual({ nightOnly: true, beamMultiplier: 1 });
    expect(desktop.mist).toEqual({ densityPercent: 100, fallSpeedMultiplier: 1 });
    expect(desktop.previewWidthPx).toBe(1440);
  });

  it('mobile: 16 leaves per band, the same portrait and ocean, 390 px preview', () => {
    const { mobile } = RECORRIDO_CHILOE.profiles;
    expect(mobile.leaves.countPerBand).toBe(16);
    expect(mobile.portrait.transitionMs).toBe(1430);
    expect(mobile.previewWidthPx).toBe(390);
  });

  // The lab's preview hour (19) is a design view, not a site hour (LEEME v2): it stays in the export only.
  it('the preview settings carry the lab view (hour 19), which nothing on the site reads for its clock', () => {
    expect(RECORRIDO_CHILOE.profiles.desktop.preview.hour).toBe(19);
    expect(RECORRIDO_CHILOE.profiles.mobile.preview.hour).toBe(19);
  });

  it('the woodland profile lists the five layers back to front, glass last', () => {
    expect(RECORRIDO_CHILOE.profiles.desktop.woodland.layers.map((layer) => layer.id)).toEqual(['glass', 'vegetation', 'pudu', 'forest', 'bay']);
  });
});

describe('perfilPorAncho: the profile of the viewport', () => {
  it.each([
    [390, 'mobile'],
    [900, 'mobile'],
    [901, 'desktop'],
    [1440, 'desktop'],
  ])('%i px takes %s', (px, perfil) => {
    expect(perfilPorAncho(px)).toBe(perfil);
  });
});

describe('LIENZO: the base constants of the canvas the scene units share', () => {
  it('the canvas spaces of the three scenes', () => {
    expect(LIENZO.lienzo.bosque).toEqual({ w: 1914, h: 822 });
    expect(LIENZO.lienzo.iglesia).toEqual({ w: 1440, h: 618 });
    expect(LIENZO.lienzo.faro.costa).toEqual({ w: 1050, h: 591 });
    expect(LIENZO.lienzo.faro.seccion).toEqual({ w: 1440, h: 810 });
  });

  it('the section colour triples of the canvas (day, atardecer, night)', () => {
    expect(LIENZO.colores.seccion.base).toEqual({ dia: [243, 246, 251], atardecer: [255, 236, 218], noche: [7, 11, 24] });
    expect(LIENZO.colores.faro.mar).toEqual({ dia: [241, 245, 242], atardecer: [250, 227, 211], noche: [7, 21, 35] });
  });

  it('the beam windows: off 07–20, full ramp 20:00→21:15, morning factor 1.5', () => {
    expect(LIENZO.haz).toEqual({ enciende: 20, plena: 21.25, amanece: 7, factorManana: 1.5 });
  });

  it('the travel tuning of the canvas: 400 ms base, 325 ms per hour, 3100 ms cap', () => {
    expect(LIENZO.viaje).toEqual({ baseMs: 400, porHoraMs: 325, topeMs: 3100 });
  });
});
