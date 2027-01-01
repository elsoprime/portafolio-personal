import { describe, expect, it } from 'vitest';
import { HERO_V2_ASSETS, HERO_V2_SCENES, HERO_V2_SCENE_ASSETS } from './hero-v2-assets';
import { PILE_SPAN, pileWaterline, reflectionZones } from './hero-v2-relief';
import {
  FRESNEL,
  RIPPLE,
  RIPPLE_OFF,
  V2_WATER_FRAGMENT,
  V2_WATER_VERTEX,
  V2_BAND_MAX_WIDTH,
  WATERLINE_GRID,
  WAVES,
  fadeWeight,
  fresnel,
  minifyLod,
  sceneNight,
  v2CanvasSize,
  v2TextureCrop,
  v2TextureSource,
  v2TextureWidth,
  waterGeometry,
  waterUniforms,
  waterlineUniform,
  waveParams,
  zoneUniform,
} from './hero-v2-water';

const { width, height } = HERO_V2_ASSETS;
const BAND = { top: 1685, height: 923 };

describe('hero v2 water: the band of each scene (S3, C3)', () => {
  for (const scene of HERO_V2_SCENES) {
    it(`${scene}: from the horizon 1685 to the bottom of the 4637 x 2608 master`, () => {
      const g = waterGeometry(scene);
      expect(g.top).toBe(BAND.top);
      expect(g.height).toBe(BAND.height);
      expect(g.topShare).toBeCloseTo(BAND.top / height, 12);
      expect(g.heightShare).toBeCloseTo(BAND.height / height, 12);
      expect(g.topShare + g.heightShare).toBeCloseTo(1, 12);
      expect(g.aspect).toBeCloseTo(width / BAND.height, 12);
    });
  }
});

describe('hero v2 water: canvas size (device resolution, no wider than the texture it samples; L3 (a))', () => {
  it('is the box at DPR 1, in the band proportion', () => {
    expect(v2CanvasSize({ boxWidth: 1920, dpr: 1, textureWidth: 1920, scene: 'dia-parcial' })).toEqual({ width: 1920, height: 382 });
  });
  it('is the device resolution at DPR 2, as production on wide screens: 1 canvas pixel per device pixel up to the widest file', () => {
    expect(v2CanvasSize({ boxWidth: 1920, dpr: 2, textureWidth: 3840, scene: 'dia-parcial' })).toEqual({ width: 3840, height: 764 });
    expect(v2CanvasSize({ boxWidth: 1920, dpr: 1.4, textureWidth: 2560, scene: 'dia-parcial' }).width).toBe(2560);
  });
  it('never exceeds the widest file nor the texture it samples', () => {
    expect(V2_BAND_MAX_WIDTH).toBe(3840);
    expect(v2CanvasSize({ boxWidth: 2560, dpr: 2, textureWidth: v2TextureWidth(3840), scene: 'noche-parcial' }).width).toBe(3840);
    expect(v2CanvasSize({ boxWidth: 5000, dpr: 2, textureWidth: 9999, scene: 'noche-parcial' }).width).toBe(3840);
    expect(v2CanvasSize({ boxWidth: 1920, dpr: 2, textureWidth: 1920, scene: 'noche-parcial' }).width).toBe(1920);
  });
  it('survives a broken pixel ratio and a tiny box', () => {
    expect(v2CanvasSize({ boxWidth: 1000, dpr: Number.NaN, textureWidth: 1920, scene: 'dia-parcial' }).width).toBe(1000);
    expect(v2CanvasSize({ boxWidth: 0, dpr: 1, textureWidth: 1920, scene: 'dia-parcial' })).toEqual({ width: 2, height: 2 });
  });
});

describe('hero v2 water: the texture crop in the srcset file pixels (C4: the file the hero already shows)', () => {
  it.each([
    [1920, { x: 0, y: 698, width: 1920, height: 382 }],
    [2560, { x: 0, y: 930, width: 2560, height: 510 }],
    [3840, { x: 0, y: 1395, width: 3840, height: 765 }],
  ])('%i px wide', (fileWidth, crop) => {
    expect(v2TextureCrop(fileWidth, 'dia-parcial')).toEqual(crop);
  });
  it('starts within a pixel of the horizon whatever the width, and ends at the file bottom', () => {
    for (const w of HERO_V2_ASSETS.widths) {
      const crop = v2TextureCrop(w, 'atardecer-cubierto');
      expect(Math.abs(crop.y - (BAND.top * w) / width)).toBeLessThanOrEqual(0.5);
      expect(crop.y + crop.height).toBe(Math.round((w * height) / width));
    }
  });
  it('is the file own width as a texture (never resampled), up to the widest file', () => {
    for (const w of HERO_V2_ASSETS.widths) expect(v2TextureWidth(w)).toBe(w);
    expect(v2TextureWidth(5000)).toBe(3840);
  });
});

describe('hero v2 water: which file a picture is (the texture is the hero image from cache)', () => {
  const file = HERO_V2_SCENE_ASSETS['dia-parcial'].files[2560];
  it('reads scene and width of a master URL', () => {
    expect(v2TextureSource(`http://localhost:3000/hero/v2/${file}`)).toEqual({ scene: 'dia-parcial', width: 2560 });
  });
  it('rejects the sky extension, other widths and anything else', () => {
    expect(v2TextureSource(`http://x/hero/v2/${HERO_V2_SCENE_ASSETS['dia-parcial'].skyFiles[2560]}`)).toBeNull();
    expect(v2TextureSource('http://x/hero/v2/dia-parcial-1000.b8ea4e2f.webp')).toBeNull();
    expect(v2TextureSource('http://x/hero/marea/day-1921.abcdef12.webp')).toBeNull();
    expect(v2TextureSource(undefined)).toBeNull();
  });
});

describe('hero v2 water: the weight of the two textures follows the 1 s CSS fade (S4, C4)', () => {
  it('goes from the outgoing scene (0) to the incoming one (1)', () => {
    expect(fadeWeight(0)).toBeCloseTo(0, 6);
    expect(fadeWeight(1)).toBeCloseTo(1, 6);
    expect(fadeWeight(-3)).toBeCloseTo(0, 6);
    expect(fadeWeight(7)).toBeCloseTo(1, 6);
  });
  it('is the CSS ease: .8024 at the half', () => {
    expect(fadeWeight(0.5)).toBeCloseTo(0.8024, 3);
  });
  it('never goes back', () => {
    let previous = 0;
    for (let i = 0; i <= 100; i++) {
      const w = fadeWeight(i / 100);
      expect(w).toBeGreaterThanOrEqual(previous - 1e-9);
      previous = w;
    }
  });
});

describe('hero v2 water: realism terms (S4)', () => {
  it('Fresnel: the far water reflects more sky than the near one, between 0 and 1', () => {
    expect(fresnel(0)).toBeGreaterThan(fresnel(0.2));
    expect(fresnel(0.2)).toBeGreaterThan(fresnel(1));
    expect(fresnel(0)).toBeLessThan(1);
    expect(fresnel(1)).toBeCloseTo(FRESNEL.f0, 6);
  });
  it('the waves grow with the wind energy and are nil at energy 0 (frozen)', () => {
    expect(waveParams(0).ampPx).toEqual([0, 0]);
    expect(waveParams(1.4).ampPx[0]).toBeGreaterThan(waveParams(1).ampPx[0]);
    expect(waveParams(1.4).lengthScale).toBeGreaterThan(waveParams(0.9).lengthScale);
    expect(waveParams(1.4).drift).toBeGreaterThan(waveParams(0.9).drift);
    expect(waveParams(1).ampPx).toEqual([WAVES.ampX, WAVES.ampY]);
  });
  it('the waves are production\'s scaled by 2.5: .006 of 1921 px and .003 of 819 px (L3 (b))', () => {
    expect(WAVES.ampX).toBeCloseTo(0.006 * 1921 * 2.5, 0);
    expect(WAVES.ampY).toBeCloseTo(0.003 * 819 * 2.5, 0);
    expect(WAVES.crest).toBe(0.5);
  });
  it('the night level of each scene', () => {
    expect(sceneNight('dia-cubierto')).toBe(0);
    expect(sceneNight('atardecer-parcial')).toBe(0.5);
    expect(sceneNight('noche-parcial')).toBe(1);
  });
});

describe('hero v2 water: the reflection zones in band uv', () => {
  const zones = zoneUniform('dia-parcial');
  it('has the three boats, x0 y0 x1 y1, all inside the band', () => {
    expect(zones).toHaveLength(reflectionZones().length * 4);
    expect(zones).toHaveLength(12);
    for (const value of zones) {
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThanOrEqual(1);
    }
  });
  it('starts each zone at its anchor waterline, measured from the horizon', () => {
    reflectionZones().forEach((z, i) => {
      expect(zones[i * 4 + 1]).toBeCloseTo(Math.max(0, (z.y0 - BAND.top) / BAND.height), 12);
      expect(zones[i * 4]).toBeCloseTo(z.x0 / width, 12);
      expect(zones[i * 4 + 3]).toBeCloseTo(Math.min(1, (z.y1 - BAND.top) / BAND.height), 12);
    });
  });
});

describe('hero v2 water: where the water starts, per column (L3 (c))', () => {
  for (const scene of HERO_V2_SCENES) {
    const line = waterlineUniform(scene);
    const at = (x: number): number => line[Math.round((x - WATERLINE_GRID.x0) / WATERLINE_GRID.step)] ?? Number.NaN;
    it(`${scene}: 0 (the horizon) outside the deck, the piles' waterline under the houses, in band uv`, () => {
      expect(line).toHaveLength(WATERLINE_GRID.count);
      expect(WATERLINE_GRID.count % 4).toBe(0);
      for (let x = WATERLINE_GRID.x0; x < PILE_SPAN.x0 - 10; x += 10) expect(at(x)).toBe(0);
      for (let x = PILE_SPAN.x1 + 10; x < WATERLINE_GRID.x0 + WATERLINE_GRID.count * WATERLINE_GRID.step; x += 10) expect(at(x)).toBe(0);
      for (let x = PILE_SPAN.x0; x <= PILE_SPAN.x1; x += 10) {
        expect(at(x)).toBeCloseTo((pileWaterline(scene, x) - BAND.top) / BAND.height, 12);
        expect(at(x)).toBeGreaterThan((1760 - BAND.top) / BAND.height);
        expect(at(x)).toBeLessThan(1);
      }
    });
  }
  it('grid ends beyond the deck, so the clamped columns outside it are 0', () => {
    expect(WATERLINE_GRID.x0).toBeLessThan(PILE_SPAN.x0);
    expect(WATERLINE_GRID.x0 + (WATERLINE_GRID.count - 1) * WATERLINE_GRID.step).toBeGreaterThan(PILE_SPAN.x1 + 10);
  });
});

describe('hero v2 water: the mip level of the master samples (L3 (a))', () => {
  it('is 0 when the canvas is at least as wide as the texture (no blur at 1:1, nor when magnified)', () => {
    expect(minifyLod(1920, 1920)).toBe(0);
    expect(minifyLod(1920, 3840)).toBe(0);
    expect(minifyLod(3840, 3840)).toBe(0);
  });
  it('is the plain minification when the canvas is narrower, and survives a broken canvas width', () => {
    expect(minifyLod(2560, 1280)).toBeCloseTo(1, 12);
    expect(minifyLod(3840, 1920)).toBeCloseTo(1, 12);
    expect(minifyLod(1920, 0)).toBeCloseTo(Math.log2(1920), 12);
  });
});

describe('hero v2 water: the uniforms of a frame', () => {
  const base = { scene: 'dia-parcial', textureWidth: 2560, canvasWidth: 1920, energy: 1, mist: 0.48, time: 3, mix: 0.25, age: 2, hit: { x: 0.3, y: 0.4 }, cursor: { x: 0.5, y: 0.6 } } as const;
  it('live: displacement in uv from master pixels, reserved lights at 0', () => {
    const u = waterUniforms(base);
    expect(u.amp[0]).toBeCloseTo(WAVES.ampX / width, 12);
    expect(u.amp[1]).toBeCloseTo(WAVES.ampY / BAND.height, 12);
    expect(u.rippleAmp[0]).toBeCloseTo(RIPPLE.ampX / width, 12);
    expect(u.rippleAmp[1]).toBeCloseTo(RIPPLE.ampY / BAND.height, 12);
    expect(u.aspect).toBeCloseTo(width / BAND.height, 12);
    expect([...u.sunGlint, ...u.moonPath]).toEqual([0, 0, 0, 0, 0, 0]);
    expect(u.mixw).toBe(0.25);
    expect(u.night).toBe(0);
    expect([...u.hit]).toEqual([0.3, 0.4]);
    expect(u.zones).toHaveLength(12);
    expect(u.waterline).toHaveLength(WATERLINE_GRID.count);
    expect(u.texLod).toBeCloseTo(Math.log2(2560 / 1920), 12);
    expect(u.rampUv).toBeCloseTo(WAVES.rampPx / BAND.height, 12);
  });
  it('clamps the mix weight', () => {
    expect(waterUniforms({ ...base, mix: 3 }).mixw).toBe(1);
    expect(waterUniforms({ ...base, mix: -1 }).mixw).toBe(0);
  });
  it('frozen (energy 0, mist 0, no pointer): nothing moves, so the band is the master (C3, C8)', () => {
    const u = waterUniforms({ ...base, energy: 0, mist: 0, time: 0, mix: 1, ...RIPPLE_OFF });
    expect(u.amp).toEqual([0, 0]);
    expect(u.energy).toBe(0);
    expect(u.mist).toBe(0);
    expect(u.time).toBe(0);
    expect(u.age).toBeGreaterThan(1000);
    expect(Math.exp(-1.3 * u.age)).toBe(0);
    expect(u.hit[0]).toBeLessThan(-1);
    expect(u.cursor[1]).toBeLessThan(-1);
  });
});

describe('hero v2 water: the shaders (S3: no number of the old 1921 x 819 picture)', () => {
  it('are WebGL2 GLSL 3.00 with the textures, the zones and the reserved lights', () => {
    expect(V2_WATER_VERTEX.startsWith('#version 300 es')).toBe(true);
    expect(V2_WATER_FRAGMENT.startsWith('#version 300 es')).toBe(true);
    for (const name of ['tex0', 'tex1', 'mixw', 'zones[3]', 'sunGlint', 'moonPath', 'waterline[56]', 'texLod', 'rampUv', 'aspect']) expect(V2_WATER_FRAGMENT).toContain(name);
  });
  it('lost the old constants: aspect 2.345, houses .385-.83, shore .664-.757, mist rows .56 / .65', () => {
    for (const old of ['2.345', '.385', '.405', '.81', '.83', '.664', '.742', '.757', '.56', '.65', '.38']) expect(V2_WATER_FRAGMENT).not.toMatch(new RegExp(`(?<![\\d.])${old.replace(/\./g, '\\.')}(?!\\d)`));
    expect(V2_WATER_VERTEX).not.toContain('uniform');
  });
  it('samples the master at level 0, bilinear, with no low-pass and no blur of the water (L3 (a))', () => {
    expect(V2_WATER_FRAGMENT).not.toContain('lowLod');
    expect(V2_WATER_FRAGMENT).not.toContain('moving');
    expect(V2_WATER_FRAGMENT).not.toMatch(/texture\(tex/);
    expect(V2_WATER_FRAGMENT.match(/textureLod\(tex[01],p,texLod\)/g)).toHaveLength(4);
    // the only blurred sample is the horizon's colour (mip 5), which tints the mist and the far water only
    expect(V2_WATER_FRAGMENT.match(/textureLod\(tex[01],hp,5\.\)/g)).toHaveLength(2);
  });
  it('gates every term of the water by where it starts: displacement, gloss, sky mix and mist are 0 above the piles\' waterline (L3 (c))', () => {
    expect(V2_WATER_FRAGMENT).toContain('float top=startAt(uv.x);');
    expect(V2_WATER_FRAGMENT).toContain('float d=smoothstep(top,top+(top>0.?rampUv:');
    expect(V2_WATER_FRAGMENT).toContain('veil*=smoothstep(top,top+(top>0.?rampUv:');
    expect(V2_WATER_FRAGMENT).toContain('d*calm*(energy');
    expect(V2_WATER_FRAGMENT).toContain('*min(1.,energy)*d)');
  });
  it('multiplies every moving term by the displacement or by the energy, and samples the raw texture otherwise', () => {
    expect(V2_WATER_FRAGMENT).toContain('min(1.,energy)');
    expect(V2_WATER_FRAGMENT).toContain('if(mist>0.)');
  });
});

describe('hero v2 water: the sun glint and the moon path (PR 02d, C5)', () => {
  const base = { scene: 'noche-parcial', textureWidth: 2560, canvasWidth: 1920, energy: 1, mist: 0, time: 3, mix: 1, age: 2, hit: { x: 0.3, y: 0.4 }, cursor: { x: 0.5, y: 0.6 } } as const;
  const light = { sunGlint: [0.7, 0.4, 0.05], moonPath: [0.6, 0.3, 0.04], sunWarm: 0.8 } as const;

  it('takes the values of the sky for the glint, its warmth and the path, and passes them through unchanged', () => {
    const u = waterUniforms({ ...base, light });
    expect([...u.sunGlint]).toEqual([0.7, 0.4, 0.05]);
    expect([...u.moonPath]).toEqual([0.6, 0.3, 0.04]);
    expect(u.sunWarm).toBe(0.8);
  });

  it('without a light (the default, and the frozen `?agua=quieta` state) every light is 0, so the band stays the master (02c C8)', () => {
    const u = waterUniforms({ ...base, energy: 0, mist: 0, time: 0, ...RIPPLE_OFF });
    expect([...u.sunGlint, ...u.moonPath, u.sunWarm]).toEqual([0, 0, 0, 0, 0, 0, 0]);
  });

  it('the shader adds both only through `d` (0 above the piles` waterline and above the horizon), tints the glint by its warmth and softens it over the boats` reflections', () => {
    expect(V2_WATER_FRAGMENT).toContain('uniform float sunWarm');
    expect(V2_WATER_FRAGMENT).toMatch(/col\+=sunGlint\.y\*d\*/);
    expect(V2_WATER_FRAGMENT).toMatch(/col\+=moonPath\.y\*d\*/);
    expect(V2_WATER_FRAGMENT).toContain('sunWarm');
    expect(V2_WATER_FRAGMENT).toContain('boat');
  });
});
