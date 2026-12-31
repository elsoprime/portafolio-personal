import { describe, expect, it } from 'vitest';
import { HERO_V2_ASSETS, HERO_V2_SCENES, HERO_V2_SCENE_ASSETS } from './hero-v2-assets';
import { reflectionZones } from './hero-v2-relief';
import {
  FRESNEL,
  RIPPLE,
  RIPPLE_OFF,
  V2_WATER_FRAGMENT,
  V2_WATER_VERTEX,
  WAVES,
  fadeWeight,
  fresnel,
  lowpassLod,
  sceneNight,
  v2CanvasSize,
  v2TextureCrop,
  v2TextureSource,
  v2TextureWidth,
  waterGeometry,
  waterUniforms,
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

describe('hero v2 water: canvas size (DPR cap 1.4, band <= 3072 like WATER_LIMITS)', () => {
  it('is the box at DPR 1, in the band proportion', () => {
    expect(v2CanvasSize({ boxWidth: 1920, dpr: 1, textureWidth: 1920, scene: 'dia-parcial' })).toEqual({ width: 1920, height: 382 });
  });
  it('caps the pixel ratio at 1.4', () => {
    expect(v2CanvasSize({ boxWidth: 1920, dpr: 2, textureWidth: 3840, scene: 'dia-parcial' }).width).toBe(2688);
  });
  it('never exceeds the 3072 band cap nor the texture it samples', () => {
    expect(v2CanvasSize({ boxWidth: 2560, dpr: 2, textureWidth: v2TextureWidth(3840), scene: 'noche-parcial' }).width).toBe(3072);
    expect(v2CanvasSize({ boxWidth: 1920, dpr: 1.4, textureWidth: 1920, scene: 'noche-parcial' }).width).toBe(1920);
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
  it('is capped to 3072 wide as a texture', () => {
    expect(v2TextureWidth(3840)).toBe(3072);
    expect(v2TextureWidth(2560)).toBe(2560);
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
  it('the low-pass scale follows the wavelength and the texture width', () => {
    expect(lowpassLod(2560, 1.2)).toBeGreaterThan(lowpassLod(2560, 0.8));
    expect(lowpassLod(3072, 1)).toBeGreaterThan(lowpassLod(1920, 1));
    expect(lowpassLod(8, 1)).toBe(0);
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

describe('hero v2 water: the uniforms of a frame', () => {
  const base = { scene: 'dia-parcial', textureWidth: 2560, energy: 1, mist: 0.48, time: 3, mix: 0.25, age: 2, hit: { x: 0.3, y: 0.4 }, cursor: { x: 0.5, y: 0.6 } } as const;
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
    for (const name of ['tex0', 'tex1', 'mixw', 'zones[3]', 'sunGlint', 'moonPath', 'lowLod', 'aspect']) expect(V2_WATER_FRAGMENT).toContain(name);
  });
  it('lost the old constants: aspect 2.345, houses .385-.83, shore .664-.757, mist rows .56 / .65', () => {
    for (const old of ['2.345', '.385', '.405', '.81', '.83', '.664', '.742', '.757', '.56', '.65', '.38']) expect(V2_WATER_FRAGMENT).not.toMatch(new RegExp(`(?<![\\d.])${old.replace(/\./g, '\\.')}(?!\\d)`));
    expect(V2_WATER_VERTEX).not.toContain('uniform');
  });
  it('multiplies every moving term by the displacement or by the energy, and samples the raw texture otherwise', () => {
    expect(V2_WATER_FRAGMENT).toContain('smoothstep(0.,2.,moving)');
    expect(V2_WATER_FRAGMENT).toContain('min(1.,energy)');
    expect(V2_WATER_FRAGMENT).toContain('if(mist>0.)');
  });
});
