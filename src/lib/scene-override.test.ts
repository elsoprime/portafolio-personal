import { describe, expect, it } from 'vitest';
import { parseSceneOverride } from './scene-override';

describe('?hud (development only)', () => {
  it('starts the clock open or folded', () => {
    expect(parseSceneOverride('?hud=abierto', true).hud).toBe('abierto');
    expect(parseSceneOverride('?hud=Plegado', true).hud).toBe('plegado');
  });

  it('ignores an unknown value without dropping the rest of the override', () => {
    const override = parseSceneOverride('?hud=raro&hora=noche', true);
    expect(override.hud).toBeUndefined();
    expect(override.time?.phase).toBe('noche');
  });

  it('reads the forced moon phase, as the moon layer does', () => {
    expect(parseSceneOverride('?luna=llena', true).moon).toBe(0.5);
    expect(parseSceneOverride('?luna=0.25', true).moon).toBe(0.25);
    expect(parseSceneOverride('?luna=x', true).moon).toBeUndefined();
  });

  it('is empty outside development', () => {
    expect(parseSceneOverride('?hud=abierto&luna=llena', false)).toEqual({});
  });
});

describe('?hero=v2 (development only)', () => {
  it('selects the new desktop hero', () => {
    expect(parseSceneOverride('?hero=v2', true).hero).toBe('v2');
    expect(parseSceneOverride('?hero=V2&hora=noche', true)).toMatchObject({ hero: 'v2', time: { phase: 'noche' } });
  });

  it('ignores any other value, and leaves the rest of the override alone', () => {
    expect(parseSceneOverride('?hero=v3', true).hero).toBeUndefined();
    expect(parseSceneOverride('?hero=', true).hero).toBeUndefined();
    expect(parseSceneOverride('?hero=v3&hud=abierto', true).hud).toBe('abierto');
    expect(parseSceneOverride('?hora=noche', true).hero).toBeUndefined();
  });

  it('is ignored in production', () => {
    expect(parseSceneOverride('?hero=v2', false)).toEqual({});
  });
});

describe('?minuto (development only)', () => {
  it('reads a signed whole number of minutes, next to ?hora', () => {
    expect(parseSceneOverride('?hora=amanecer&minuto=30', true)).toMatchObject({ time: { phase: 'amanecer' }, minute: 30 });
    expect(parseSceneOverride('?hora=atardecer&minuto=-45', true).minute).toBe(-45);
    expect(parseSceneOverride('?minuto=+30', true).minute).toBe(30);
    expect(parseSceneOverride('?minuto=0', true).minute).toBe(0);
  });

  it('accepts -720 and 720 and ignores anything outside, fractions and garbage, leaving the rest alone', () => {
    expect(parseSceneOverride('?minuto=720', true).minute).toBe(720);
    expect(parseSceneOverride('?minuto=-720', true).minute).toBe(-720);
    for (const bad of ['721', '-721', '1.5', 'x', '', 'NaN']) expect(parseSceneOverride(`?minuto=${bad}&hora=noche`, true)).toEqual({ time: { t: 1, morning: false, phase: 'noche' } });
    expect(parseSceneOverride('?hora=noche', true).minute).toBeUndefined();
  });

  it('is ignored in production', () => {
    expect(parseSceneOverride('?hora=amanecer&minuto=30', false)).toEqual({});
  });
});

// PR 04 D3: development-only atmosphere parameters; production returns {} as before.
describe('?viento ?racha ?direccion ?nubes ?electrica (development only)', () => {
  it('reads each parameter into the atmosphere', () => {
    expect(parseSceneOverride('?viento=55&racha=80&direccion=270&nubes=90&electrica=1', true).atmosphere).toEqual({ windSpeed: 55, windGust: 80, windDirection: 270, cloudCover: 90, electrical: true });
    expect(parseSceneOverride('?viento=25.5', true).atmosphere).toEqual({ windSpeed: 25.5 });
    expect(parseSceneOverride('?electrica=si', true).atmosphere).toEqual({ electrical: true });
  });

  it('is absent without any parameter and does not disturb the other parameters', () => {
    expect(parseSceneOverride('?hora=noche', true).atmosphere).toBeUndefined();
    expect(parseSceneOverride('?viento=20&hora=noche&clima=lluvia', true)).toMatchObject({ weather: 'lluvia', time: { phase: 'noche' }, atmosphere: { windSpeed: 20 } });
  });

  it('drops only the invalid one: negative, out of range, not numeric, unknown electrica', () => {
    expect(parseSceneOverride('?viento=-3&racha=40&direccion=400&nubes=101&electrica=quizas', true).atmosphere).toEqual({ windGust: 40 });
    expect(parseSceneOverride('?viento=abc&nubes=', true).atmosphere).toBeUndefined();
    expect(parseSceneOverride('?direccion=360&nubes=0&viento=0', true).atmosphere).toEqual({ windDirection: 360, cloudCover: 0, windSpeed: 0 });
  });

  it('is ignored outside development', () => {
    expect(parseSceneOverride('?viento=55&racha=80&electrica=1', false)).toEqual({});
  });
});

describe('?alturaluna (development only, PR 05)', () => {
  it('sets the moon altitude for the night layer, in degrees, below the horizon too', () => {
    expect(parseSceneOverride('?luna=0.18&alturaluna=32', true).moonAltitude).toBe(32);
    expect(parseSceneOverride('?alturaluna=-12', true).moonAltitude).toBe(-12);
    expect(parseSceneOverride('?alturaluna=68.5', true).moonAltitude).toBe(68.5);
    expect(parseSceneOverride('?alturaluna=0', true).moonAltitude).toBe(0);
  });

  it('drops a value out of -90..90 or not a number, and keeps the rest of the override', () => {
    for (const bad of ['91', '-91', 'alta', '', '1e2']) expect(parseSceneOverride(`?alturaluna=${bad}&hora=noche`, true)).toMatchObject({ time: { phase: 'noche' } });
    for (const bad of ['91', '-91', 'alta', '', '1e2']) expect(parseSceneOverride(`?alturaluna=${bad}`, true).moonAltitude).toBeUndefined();
  });

  it('is ignored outside development', () => {
    expect(parseSceneOverride('?alturaluna=32', false)).toEqual({});
  });
});
