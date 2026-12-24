import { describe, expect, it } from 'vitest';
import { HERO_ASSETS, HERO_FILES } from '@/lib/hero-assets';
import { WEATHER_FX } from '@/lib/hero-fx';
import { getHeroMoon, getHeroScene, publishHeroMoon, publishHeroScene, subscribeHeroMoon, subscribeHeroScene } from '@/lib/hero-scene-store';
import {
  WATER_FRAGMENT,
  WATER_GUARD,
  WATER_LIMITS,
  WATER_PHASES,
  WATER_VERTEX,
  guardDecision,
  waterBand,
  waterTextureCrop,
  heroSrcParts,
  pointerUv,
  waterCanvasSize,
  waterTextureUrl,
  waterTextureWidth,
  waterMist,
  waveEnergy,
} from '@/lib/hero-water';
import { HERO_PHASES } from '@/types/hero';

const frames = (ms: number, count: number): number[] => Array.from({ length: count }, () => ms);

describe('guardDecision (the low-GPU guard)', () => {
  const needed = WATER_GUARD.warmup + WATER_GUARD.frames;

  it('keeps measuring until it has the warm-up plus the counted frames', () => {
    expect(guardDecision([])).toBe('measuring');
    expect(guardDecision(frames(16.7, needed - 1))).toBe('measuring');
  });

  it('runs the water when the median frame time is at 30 fps or better', () => {
    expect(guardDecision(frames(16.7, needed))).toBe('run');
    expect(guardDecision(frames(WATER_GUARD.medianLimitMs, needed))).toBe('run');
  });

  it('falls back to the static picture when the median is slower than the limit', () => {
    expect(guardDecision(frames(WATER_GUARD.medianLimitMs + 1, needed))).toBe('fallback');
    expect(guardDecision(frames(100, needed))).toBe('fallback');
  });

  it('does not count the warm-up frames (shader compile and texture upload)', () => {
    const warmup = frames(400, WATER_GUARD.warmup);
    expect(guardDecision([...warmup, ...frames(16.7, WATER_GUARD.frames)])).toBe('run');
  });

  it('judges by the median, so a few hitches do not cancel the water but a slow device does', () => {
    const hitches = [...frames(16.7, WATER_GUARD.warmup), ...frames(16.7, WATER_GUARD.frames - 4), 120, 120, 120, 120];
    expect(guardDecision(hitches)).toBe('run');
    const slow = [...frames(16.7, WATER_GUARD.warmup), ...frames(90, WATER_GUARD.frames - 4), 16, 16, 16, 16];
    expect(guardDecision(slow)).toBe('fallback');
  });
});

describe('waterCanvasSize', () => {
  it('caps the pixel ratio and the width (the asset width, whatever the box: the water draws the picture, so it never renders below the box), keeps the background aspect', () => {
    expect(waterCanvasSize({ boxWidth: 2111, dpr: 2, narrow: true, imageWidth: 1921 })).toEqual({ width: WATER_LIMITS.maxWidth, height: HERO_ASSETS.height });
    expect(waterCanvasSize({ boxWidth: 700, dpr: 3, narrow: true, imageWidth: 1921 }).width).toBe(980);
    expect(waterCanvasSize({ boxWidth: 1600, dpr: 3, narrow: true, imageWidth: 1921 }).width).toBe(WATER_LIMITS.maxWidth);
    const { width, height } = waterCanvasSize({ boxWidth: 700, dpr: 1, narrow: true, imageWidth: 1921 });
    expect(height).toBe(Math.round((width * HERO_ASSETS.height) / HERO_ASSETS.width));
  });

  it('off phones covers only the sea band (M6.3 T3, owner: «Agua solo en el mar»): the box at the full pixel ratio up to the picked image width and the measured band cap, as tall as the band', () => {
    const band = 1 - HERO_ASSETS.horizon / HERO_ASSETS.height;
    const bandHeight = (w: number): number => Math.round(((w * HERO_ASSETS.height) / HERO_ASSETS.width) * band);
    // 1440 x 900 at 2x (4222 device px) and 2560 x 1440 at 1x (3378): the 3072 band cap binds (3390 went over 8 ms a frame at 2560 x 1440).
    expect(WATER_LIMITS.bandMaxWidth).toBe(3072);
    expect(waterCanvasSize({ boxWidth: 2111, dpr: 2, narrow: false, imageWidth: 3840 })).toEqual({ width: 3072, height: bandHeight(3072) });
    expect(waterCanvasSize({ boxWidth: 3378, dpr: 1, narrow: false, imageWidth: 3840 })).toEqual({ width: 3072, height: bandHeight(3072) });
    // 1920 x 1080 at 1x: the 2533 px box binds, under the picked 2560 file.
    expect(waterCanvasSize({ boxWidth: 2533, dpr: 1, narrow: false, imageWidth: 2560 }).width).toBe(2533);
    // No 1921 width cap and no 1.4 ratio cap off phones (it was 1400 here), only the image width.
    expect(waterCanvasSize({ boxWidth: 1000, dpr: 3, narrow: false, imageWidth: 1921 }).width).toBe(1921);
  });

  it('never renders below the picture box at ratio 1: a 1127px box gets a 1127px canvas, not the old 1080 phone cap, and a ratio-2 phone gets the ratio cap, not the width cap', () => {
    expect(waterCanvasSize({ boxWidth: 1127, dpr: 1, narrow: true, imageWidth: 1921 }).width).toBeGreaterThanOrEqual(1127);
    expect(waterCanvasSize({ boxWidth: 821, dpr: 2, narrow: true, imageWidth: 1921 }).width).toBe(Math.round(821 * WATER_LIMITS.dprCap));
  });

  it('survives a zero box or an invalid pixel ratio', () => {
    expect(waterCanvasSize({ boxWidth: 0, dpr: Number.NaN, narrow: false, imageWidth: 1921 }).width).toBeGreaterThanOrEqual(2);
    expect(waterCanvasSize({ boxWidth: 500, dpr: 0, narrow: false, imageWidth: 1921 }).width).toBe(500);
  });
});

describe('the sea band (M6.3 T3)', () => {
  it('starts at the horizon of the manifest off phones and is the whole picture on phones (today\'s water there)', () => {
    expect(waterBand(false)).toBe(HERO_ASSETS.horizon / HERO_ASSETS.height);
    expect(waterBand(false)).toBeCloseTo(536 / 819, 6);
    expect(waterBand(true)).toBe(0);
  });

  it('crops each texture to the band rows of the picked file (less to decode and upload), the whole file on phones', () => {
    // 3840 x 1637: the band starts at row 1071 (536 / 819 of the height).
    expect(waterTextureCrop(3840, waterBand(false))).toEqual({ x: 0, y: 1071, width: 3840, height: 1637 - 1071 });
    expect(waterTextureCrop(1921, waterBand(true))).toEqual({ x: 0, y: 0, width: 1921, height: 819 });
  });

  it('draws only the band: the vertex maps the canvas to uv.y band..1 and the textures are sampled inside the cropped rows', () => {
    expect(WATER_VERTEX).toContain('uniform float band;');
    expect(WATER_VERTEX).toMatch(/uv=vec2\(p\.x,band\+\(1\.-band\)\*\(1\.-p\.y\)\)/);
    expect(WATER_FRAGMENT).toContain('uniform float band;');
    for (const tex of ['tex0', 'tex1', 'tex2']) expect(WATER_FRAGMENT).toContain(`texture(${tex},t)`);
    expect(WATER_FRAGMENT).toMatch(/vec2 t=vec2\(p\.x,\(p\.y-band\)\/\(1\.-band\)\)/);
  });
});

describe('textures', () => {
  const files: Readonly<Record<string, Readonly<Record<number, string>>>> = HERO_FILES;
  const at = (phase: string, width: number): string => `http://x/hero/marea/${files[phase]?.[width] ?? 'missing'}`;

  it('reuses the width the <img> picked and only otherwise falls back to small on phones, the 1921 picture elsewhere', () => {
    expect(waterTextureWidth(at('day', 1921), true)).toBe(1921);
    expect(waterTextureWidth(at('night', 960), false)).toBe(960);
    expect(waterTextureWidth(at('day', 2560), false)).toBe(2560);
    expect(waterTextureWidth(at('tarde', 3840), false)).toBe(3840);
    expect(waterTextureWidth('', true)).toBe(960);
    expect(waterTextureWidth(undefined, false)).toBe(1921);
    expect(waterTextureWidth('http://x/hero/marea/day-5000.webp', false)).toBe(1921);
    expect(heroSrcParts(`${at('tarde', 960)}?v=1`)).toEqual({ phase: 'tarde', width: 960 });
    expect(heroSrcParts(at('night', 3840))).toEqual({ phase: 'night', width: 3840 });
    expect(heroSrcParts('http://x/other.png')).toBeNull();
    expect([...WATER_PHASES]).toEqual([...HERO_PHASES]);
    expect(waterTextureUrl('tarde', 960)).toBe(`/hero/marea/${HERO_FILES.tarde[960]}`);
    expect(waterTextureUrl('day', 3840)).toBe(`/hero/marea/${HERO_FILES.day[3840]}`);
  });

  it('accepts a background URL only with the content hash of the manifest (M6.3 T3): no unhashed name, no stale hash, no width it does not publish', () => {
    expect(heroSrcParts('http://x/hero/marea/day-1921.webp')).toBeNull();
    expect(heroSrcParts('http://x/hero/marea/day-1921.00000000.webp')).toBeNull();
    expect(heroSrcParts(at('day', 2560).replace('-2560.', '-2561.'))).toBeNull();
    expect(heroSrcParts(at('day', 1921).replace('day-', 'night-'))).toBeNull();
  });
});

describe('shaders', () => {
  it('are GLSL ES 3.00, take the three textures, the scene uniforms, the lab pointer uniforms and the moon', () => {
    for (const source of [WATER_VERTEX, WATER_FRAGMENT]) expect(source.startsWith('#version 300 es')).toBe(true);
    for (const name of ['tex0', 'tex1', 'tex2', 'weights', 'solar', 'time', 'mist', 'energy', 'age', 'hit', 'cursor', 'moon'])
      expect(WATER_FRAGMENT).toContain(name);
    expect(WATER_FRAGMENT).toContain('uniform vec3 moon;');
  });

  it('reflects the moon (B3) only in the visible water, gated by its brightness, broken by the waves and the wake and faded toward the horizon', () => {
    const main = WATER_FRAGMENT.slice(WATER_FRAGMENT.indexOf('void main()'));
    const water = main.indexOf('if(depth>0.){');
    const gate = main.indexOf('if(moon.y>0.){');
    expect(gate).toBeGreaterThan(water);
    let open = 0;
    for (const character of main.slice(water, gate)) open += character === '{' ? 1 : character === '}' ? -1 : 0;
    expect(open, 'the moon gate sits inside the depth>0 block').toBeGreaterThan(0);
    const end = main.indexOf('}', gate);
    const block = main.slice(gate, end);
    for (const term of ['wave', 'crest', 'ring', 'wake', 'smoothstep(0.,.06,depth)', 'moon.x', 'moon.z']) expect(block, term).toContain(term);
    // Outside its gate the moon is never read, so brightness 0 leaves the water as it was.
    expect(main.slice(0, gate) + main.slice(end)).not.toMatch(/moon\./);
    expect(main).toContain('col+=moonlight*');
  });

  it('carries the lab ripples (hero-lab/engine.ts): a ring expands from the press and a wake follows the cursor', () => {
    const terms = [
      '(p-hit)*vec2(2.345,1.)',
      'sin(152.*rad-27.*age)*exp(-23.*abs(rad-.18*age)-1.3*age)',
      '(p-cursor)*vec2(2.345,1.)',
      'sin(mouse*125.-time*5.)*exp(-mouse*17.)',
      'vec2(.004,.009)*(ring+wake*.4)',
      '.15*ring+.035*wake',
    ];
    for (const term of terms) expect(WATER_FRAGMENT).toContain(term);
  });

  it('the ripples live only in the water: the displacement sits inside the depth>0 block, so the houses, the text and the controls never move', () => {
    const main = WATER_FRAGMENT.slice(WATER_FRAGMENT.indexOf('void main()'));
    const water = main.indexOf('if(depth>0.){');
    const ripple = main.indexOf('vec2(.004,.009)*(ring+wake*.4)');
    expect(water).toBeGreaterThan(-1);
    expect(ripple).toBeGreaterThan(water);
    // Still inside the `if(depth>0.)` block: between it and the ripple the braces never balance back to 0.
    let depth = 0;
    for (const character of main.slice(water, ripple)) {
      if (character === '{') depth += 1;
      if (character === '}') depth -= 1;
    }
    expect(depth).toBeGreaterThan(0);
  });

  it('keeps the pier still: the waterline under the houses is below the stilts and the ramps fall outside the pier', () => {
    const [first, , , last] = HERO_ASSETS.houses;
    const left = first.x / HERO_ASSETS.width;
    const right = (last.x + last.width) / HERO_ASSETS.width;
    const ramp = /smoothstep\(([\d.]+),([\d.]+),p\.x\)\*\(1\.-smoothstep\(([\d.]+),([\d.]+),p\.x\)\)/.exec(WATER_FRAGMENT);
    expect(ramp).not.toBeNull();
    const [, inStart, inEnd, outStart, outEnd] = (ramp ?? []).map(Number);
    expect(inEnd).toBeLessThanOrEqual(left);
    expect(outStart).toBeGreaterThanOrEqual(right);
    expect(inStart).toBeLessThan(inEnd ?? 0);
    expect(outEnd).toBeGreaterThan(outStart ?? 1);
    const stiltsBottom = Math.max(...HERO_ASSETS.houses.map((house) => house.y + house.height)) / HERO_ASSETS.height;
    expect(Number(/mix\(shore,([\d.]+),houses\)/.exec(WATER_FRAGMENT)?.[1])).toBeGreaterThanOrEqual(stiltsBottom);
  });

  it('mist only gates the drifting veil over the bay: it never reaches the wave displacement or the phase blend', () => {
    const main = WATER_FRAGMENT.slice(WATER_FRAGMENT.indexOf('void main()'));
    const veil = main.indexOf('uv.y>.38');
    expect(veil).toBeGreaterThan(-1);
    expect(main.slice(0, veil)).not.toContain('mist');
  });
});

describe('pointerUv (a pointer event as the shader uv on the transformed canvas)', () => {
  it('maps the client coordinates through the canvas rect, like the lab pointer() does (hero-lab/engine.ts)', () => {
    expect(pointerUv(30, 10, { left: 10, top: 10, width: 100, height: 50 })).toEqual({ x: 0.2, y: 0 });
    expect(pointerUv(110, 60, { left: 10, top: 10, width: 100, height: 50 })).toEqual({ x: 1, y: 1 });
  });

  it('uses the canvas own rect, so a parallax-translated, inset layer (the -6px inset of .layer) shifts the uv with it', () => {
    expect(pointerUv(0, 0, { left: -6, top: -6, width: 1400, height: 596 })).toEqual({ x: 6 / 1400, y: 6 / 596 });
    expect(pointerUv(694, 292, { left: -6, top: -6, width: 1400, height: 596 })).toEqual({ x: 0.5, y: 0.5 });
  });

  it('keeps the lab convention: y grows towards the bottom of the picture (the shader uv.y is 1 at the waterline)', () => {
    const rect = { left: 0, top: 0, width: 100, height: 100 };
    expect(pointerUv(50, 0, rect).y).toBe(0);
    expect(pointerUv(50, 100, rect).y).toBe(1);
  });

  it('on the sea band the canvas is the lower part of the picture: its top is uv.y = band, its bottom 1', () => {
    const rect = { left: 0, top: 0, width: 100, height: 100 };
    expect(pointerUv(50, 0, rect, 0.6).y).toBeCloseTo(0.6, 10);
    expect(pointerUv(50, 50, rect, 0.6)).toEqual({ x: 0.5, y: 0.8 });
    expect(pointerUv(50, 100, rect, 0.6).y).toBe(1);
  });
});

describe('waveEnergy (the lab swell slider, driven by the real weather)', () => {
  const states = Object.entries(WEATHER_FX) as readonly [keyof typeof WEATHER_FX, (typeof WEATHER_FX)[keyof typeof WEATHER_FX]][];

  it('calibrates clear weather to the lab default: the swell slider at 65 → energy 65/65 = 1 (hero-lab/index.html)', () => {
    expect(waveEnergy(WEATHER_FX.despejado.wind)).toBe(1);
  });

  it('keeps the weathers in order: more wind lifts the swell, a gale hits harder than the calm baseline', () => {
    let previous = -Infinity;
    for (const [, fx] of [...states].sort((a, b) => a[1].wind - b[1].wind)) {
      const energy = waveEnergy(fx.wind);
      expect(energy).toBeGreaterThanOrEqual(previous);
      previous = energy;
    }
    expect(waveEnergy(WEATHER_FX.viento.wind)).toBeGreaterThan(1);
    expect(waveEnergy(WEATHER_FX.lluvia.wind)).toBeGreaterThan(1);
    expect(waveEnergy(WEATHER_FX.niebla.wind)).toBeLessThan(1);
  });

  it('stays inside the lab slider range (0..100 → energy 0..100/65) and clamps impossible winds', () => {
    expect(waveEnergy(-1)).toBe(waveEnergy(0));
    expect(waveEnergy(5)).toBe(waveEnergy(1));
    expect(waveEnergy(0)).toBeGreaterThanOrEqual(0);
    expect(waveEnergy(1)).toBeLessThanOrEqual(100 / 65);
  });
});

describe('waterMist (the lab fog slider, driven by the real weather)', () => {
  const states = Object.entries(WEATHER_FX) as readonly [keyof typeof WEATHER_FX, (typeof WEATHER_FX)[keyof typeof WEATHER_FX]][];

  it('calibrates clear weather to the lab default: the fog slider at 48 → mist 48/100 = 0.48 (hero-lab/index.html)', () => {
    expect(waterMist(WEATHER_FX.despejado.mist)).toBe(0.48);
  });

  it('keeps the weathers in order: fog and rain thicker than the clear baseline, niebla at the lab full fog', () => {
    let previous = -Infinity;
    for (const [, fx] of [...states].sort((a, b) => a[1].mist - b[1].mist)) {
      const veil = waterMist(fx.mist);
      expect(veil).toBeGreaterThanOrEqual(previous);
      previous = veil;
    }
    expect(waterMist(WEATHER_FX.niebla.mist)).toBe(1);
    expect(waterMist(WEATHER_FX.lluvia.mist)).toBeGreaterThan(0.48);
    expect(waterMist(WEATHER_FX.llovizna.mist)).toBeGreaterThan(0.48);
    // Wind has no mist in the weather contract, so it keeps the clear baseline veil.
    expect(waterMist(WEATHER_FX.viento.mist)).toBe(0.48);
  });
});

describe('hero scene store (how the HUD tells the water the time)', () => {
  it('starts empty, notifies subscribers on change only and stops after unsubscribe', () => {
    expect(getHeroScene()).toBeNull();
    let calls = 0;
    const stop = subscribeHeroScene(() => {
      calls += 1;
    });
    publishHeroScene({ t: 0.5, weather: 'despejado', paused: false });
    publishHeroScene({ t: 0.5, weather: 'despejado', paused: false });
    expect(calls).toBe(1);
    expect(getHeroScene()).toEqual({ t: 0.5, weather: 'despejado', paused: false });
    publishHeroScene({ t: 0.5, weather: 'despejado', paused: true });
    expect(calls).toBe(2);
    stop();
    publishHeroScene({ t: 1, weather: 'lluvia', paused: true });
    expect(calls).toBe(2);
    expect(getHeroScene()?.t).toBe(1);
  });
});

describe('hero moon store (how the moon layer tells the water where its reflection goes)', () => {
  it('starts empty, notifies on change only, clears with null and stops after unsubscribe', () => {
    expect(getHeroMoon()).toBeNull();
    let calls = 0;
    const stop = subscribeHeroMoon(() => {
      calls += 1;
    });
    publishHeroMoon({ x: 0.65, lit: 1, width: 0.0676 });
    publishHeroMoon({ x: 0.65, lit: 1, width: 0.0676 });
    expect(calls).toBe(1);
    expect(getHeroMoon()).toEqual({ x: 0.65, lit: 1, width: 0.0676 });
    publishHeroMoon(null);
    publishHeroMoon(null);
    expect(calls).toBe(2);
    expect(getHeroMoon()).toBeNull();
    stop();
    publishHeroMoon({ x: 0.7, lit: 0.4, width: 0.0676 });
    expect(calls).toBe(2);
  });
});
