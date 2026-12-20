import { describe, expect, it } from 'vitest';
import { WEATHER_STATES } from '@/lib/weather';
import { overviewCamera, cameraEye } from './camera';
import { WEATHER, computeLook, computePosterVars } from './look';

const day = { t: 0, morning: false, weather: 'despejado', rainMix: 0 } as const;
const dusk = { t: 0.5, morning: false, weather: 'despejado', rainMix: 0 } as const;
const night = { t: 1, morning: false, weather: 'despejado', rainMix: 0 } as const;

describe('WEATHER table', () => {
  it('describes the six states of the artboard', () => {
    expect(Object.keys(WEATHER).sort()).toEqual([...WEATHER_STATES].sort());
    expect(WEATHER.lluvia.rain).toBe(1);
    expect(WEATHER.niebla.mist).toBe(1);
    expect(WEATHER.viento.wind).toBe(1);
    expect(WEATHER.despejado.rain).toBe(0);
  });
});

describe('computeLook', () => {
  it('shows the sun and no stars by day, the moon and stars at night', () => {
    const d = computeLook(day);
    const n = computeLook(night);
    expect(d.sunAmt).toBe(1);
    expect(d.moonAmt).toBe(0);
    expect(d.stars).toBe(0);
    expect(d.moonLight).toBe(false);
    expect(n.sunAmt).toBe(0);
    expect(n.moonAmt).toBe(1);
    expect(n.stars).toBe(1);
    expect(n.moonLight).toBe(true);
    expect(n.glow).toBe(1);
    expect(d.glow).toBe(0);
  });

  it('puts the sun low and warm at dusk and below the horizon at night', () => {
    expect(computeLook(day).sunElev).toBeCloseTo(0.3, 10);
    expect(computeLook(dusk).sunElev).toBeCloseTo(0.12, 10);
    expect(computeLook(night).sunElev).toBeCloseTo(-0.25, 10);
    expect(computeLook(dusk).sunColor[2]).toBeLessThan(computeLook(day).sunColor[2]);
  });

  it('uses the dawn palette before noon and the dusk palette after', () => {
    const am = computeLook({ ...dusk, morning: true });
    const pm = computeLook(dusk);
    expect(am.sky[2]).not.toEqual(pm.sky[2]);
  });

  it('weather states change fog, wind, cloud cover and mist', () => {
    const clear = computeLook(day);
    const fog = computeLook({ ...day, weather: 'niebla' });
    const windy = computeLook({ ...day, weather: 'viento' });
    const cloudy = computeLook({ ...day, weather: 'nublado' });
    expect(fog.fogFar).toBeLessThan(clear.fogFar);
    expect(fog.fogNear).toBeLessThan(clear.fogNear);
    expect(fog.mist).toBeGreaterThan(clear.mist + 1);
    expect(windy.wind).toBe(1);
    expect(clear.wind).toBe(0.15);
    expect(cloudy.cloudAmt).toBeGreaterThan(clear.cloudAmt);
  });

  it('rain dims the sun and the light and turns the sky grey', () => {
    const dry = computeLook(day);
    const wet = computeLook({ ...day, weather: 'lluvia', rainMix: 1 });
    expect(wet.sunAmt).toBeCloseTo(0.2, 10);
    expect(wet.lightInt).toBeLessThan(dry.lightInt);
    expect(wet.stars).toBe(0);
    expect(wet.glow).toBeCloseTo(0.35, 10);
    expect(wet.sky[0]).not.toEqual(dry.sky[0]);
  });

  it('never produces NaN or out of range channels for any state and time', () => {
    for (const weather of WEATHER_STATES) {
      for (const rainMix of [0, 0.5, 1]) {
        for (let k = 0; k <= 10; k++) {
          const look = computeLook({ t: k / 10, morning: k % 2 === 0, weather, rainMix });
          for (const value of Object.values(look).flat(2)) {
            if (typeof value === 'number') expect(Number.isFinite(value)).toBe(true);
          }
          for (const c of [...look.sky, look.fog, look.cloud, look.sunColor, look.lightColor, look.sea]) {
            for (const v of c) expect(v).toBeGreaterThanOrEqual(-1e-9);
          }
        }
      }
    }
  });
});

describe('computePosterVars', () => {
  it('gives the CSS sky the same four stops as the scene look', () => {
    const vars = computePosterVars(night);
    expect(Object.keys(vars)).toEqual(
      expect.arrayContaining(['--sky1', '--sky2', '--sky3', '--sky4', '--night', '--sun-y', '--sun-o', '--moon-o', '--cloud', '--cloud-o']),
    );
    expect(vars['--night']).toBe('1.000');
    expect(vars['--moon-o']).toBe('1.000');
    expect(vars['--sun-o']).toBe('0.000');
    expect(computePosterVars(day)['--night']).toBe('0.000');
  });
});

describe('camera framing', () => {
  it('looks along -z at the houses; wide screens sit left of centre, narrow ones centred and farther', () => {
    const wide = overviewCamera(1.6);
    const narrow = overviewCamera(390 / 844);
    expect(wide.radius).toBe(22);
    expect(wide.target[0]).toBe(-1.15);
    expect(narrow.target[0]).toBe(0);
    expect(narrow.radius).toBeGreaterThan(wide.radius);
    const eye = cameraEye(wide);
    expect(eye[2]).toBeGreaterThan(0);
    expect(eye[1]).toBeLessThan(wide.target[1]);
  });
});
