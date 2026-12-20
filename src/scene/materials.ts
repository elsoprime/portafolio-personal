import { AdditiveBlending, MeshStandardMaterial, SpriteMaterial, type MeshStandardMaterialParameters, type Texture } from 'three';
import { srgb } from './colors';
import type { Rgb } from './math';

/** Flat-shaded standard material, as used by every solid in the scene. */
export const flat = (rgb: Rgb, extra: MeshStandardMaterialParameters = {}): MeshStandardMaterial =>
  new MeshStandardMaterial({ color: srgb(rgb), roughness: 0.9, metalness: 0, flatShading: true, envMapIntensity: 0.35, ...extra });

export const named = <T extends { name: string }>(material: T, name: string): T => {
  material.name = name;
  return material;
};

// Weathered vertical boards and corrugated zinc, computed in world space (no textures, no moiré).
const PATTERN = {
  planks: `float sAx = abs(vWN.z) > 0.5 ? vWP.x : vWP.z;
      float board = floor(sAx / 0.11);
      float seam = smoothstep(0.0, 0.08, fract(sAx / 0.11)) * smoothstep(1.0, 0.92, fract(sAx / 0.11));
      float tone = 0.86 + 0.16 * fract(sin(board * 91.7) * 4375.5);
      float grain = 0.95 + 0.05 * sin(vWP.y * 38.0 + board * 3.1);
      diffuseColor.rgb *= mix(1.0, tone * grain * (0.72 + 0.28 * seam), detail);`,
  zinc: `float rib = 0.82 + 0.18 * (0.5 + 0.5 * sin(vWP.z / 0.045 * 3.14159));
      float rust = smoothstep(0.55, 0.9, fract(sin(floor(vWP.z / 0.3) * 13.7 + floor(vWP.x / 0.4) * 7.1) * 43758.5));
      diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.15, 0.8, 0.6), rust * 0.5 * detail);
      diffuseColor.rgb *= mix(1.0, rib, detail);`,
} as const;

export type PatternKind = keyof typeof PATTERN;

/** Adds the procedural board or zinc pattern to a standard material (fades out with distance). */
export function patterned(material: MeshStandardMaterial, kind: PatternKind): MeshStandardMaterial {
  material.customProgramCacheKey = () => `palafito-${kind}`;
  material.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWP;\nvarying vec3 vWN;')
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvWP = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvWN = normalize(mat3(modelMatrix) * normal);',
      );
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWP;\nvarying vec3 vWN;')
      .replace('#include <color_fragment>', `#include <color_fragment>\nfloat detail = 1.0 - smoothstep(16.0, 40.0, length(vViewPosition));\n${PATTERN[kind]}`);
  };
  return material;
}

/** Additive glow sprite material (window halos, lamps, wisps, ghost lights). Starts invisible. */
export const glowSprite = (map: Texture, rgb: Rgb = [1, 0.78, 0.45]): SpriteMaterial =>
  new SpriteMaterial({ map, color: srgb(rgb), blending: AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 });
