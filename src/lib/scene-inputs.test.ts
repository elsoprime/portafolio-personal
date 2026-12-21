import { describe, expect, it } from 'vitest';
import { approximateSunHours, getAncudClock } from '@/lib/ancud-time';
import { parseSceneOverride } from '@/lib/scene-override';
import { computeSceneInputs } from '@/lib/scene-inputs';

// 2024-01-15 is UTC-3 in Ancud: 15:00 UTC = 12:00 local.
const at = (hourLocal: number): Date => new Date(Date.UTC(2024, 0, 15, 3, 0) + hourLocal * 3_600_000);
const sun = { sunrise: 6.5, sunset: 21.5 };

describe('computeSceneInputs', () => {
  it('maps the real Ancud time to the scene time with the server sunrise and sunset', () => {
    expect(computeSceneInputs({ now: at(13), weather: { state: 'despejado', ...sun } }).time).toMatchObject({ t: 0, phase: 'dia', morning: false });
    expect(computeSceneInputs({ now: at(21.5), weather: { state: 'despejado', ...sun } }).time).toMatchObject({ t: 0.5, phase: 'atardecer', morning: false });
    expect(computeSceneInputs({ now: at(6.5), weather: { state: 'despejado', ...sun } }).time).toMatchObject({ t: 0.5, phase: 'amanecer', morning: true });
    expect(computeSceneInputs({ now: at(23.9), weather: { state: 'despejado', ...sun } }).time.phase).toBe('noche');
  });

  it('falls back to the seasonal sunrise and sunset when there is no weather', () => {
    const now = at(21.5);
    const { sunset } = approximateSunHours(getAncudClock(now));
    expect(sunset).toBeGreaterThan(20);
    const inputs = computeSceneInputs({ now, weather: null });
    expect(inputs.time.morning).toBe(false);
    expect(inputs.time.t).toBeGreaterThan(0);
  });

  it('uses the weather state of the server, and a clear sky without it (an unknown weather must not grey the picture)', () => {
    expect(computeSceneInputs({ now: at(12), weather: { state: 'lluvia', ...sun } }).weather).toBe('lluvia');
    expect(computeSceneInputs({ now: at(12), weather: null }).weather).toBe('despejado');
  });

  it('lets the development override force the time and the weather; production builds never parse it', () => {
    const forced = computeSceneInputs({ now: at(12), weather: null, override: parseSceneOverride('?hora=noche&clima=niebla', true) });
    expect(forced.time).toEqual({ t: 1, morning: false, phase: 'noche' });
    expect(forced.weather).toBe('niebla');
    const prod = computeSceneInputs({ now: at(12), weather: null, override: parseSceneOverride('?hora=noche&clima=niebla', false) });
    expect(prod.time.phase).toBe('dia');
    expect(prod.weather).toBe('despejado');
  });
});
