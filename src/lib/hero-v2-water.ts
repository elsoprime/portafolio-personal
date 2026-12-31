import { HERO_V2_ASSETS, HERO_V2_SCENES, type HeroV2Scene } from '@/lib/hero-v2-assets';
import { reflectionZones, waterBand } from '@/lib/hero-v2-relief';
import { WATER_LIMITS } from '@/lib/hero-water';

/**
 * Pure parts of the V2 water (Cielo Vivo V2, PR 02c): the WebGL2 shaders, the canvas and texture geometry and the uniform values. The component that owns
 * the GL context is `hero-v2-water.tsx`; this module has no DOM so it can be tested in Node.
 *
 * It is the shader of production (`hero-water.ts`: waves, wake, pointer ripple, gloss, mist) with every number of the old 1921 x 819 picture replaced by
 * the PR 02b registration: the band is `waterBand(scene)` (horizon 1685 down to 2608, master pixels), the reflection zones are `reflectionZones()`, and
 * lengths are master pixels (4637 wide). The old numbers were scaled by 2.5 = the V2 houses' width (1700-3870 = 2170 px) over production's (.385-.83 of 1921 = 855 px).
 * Values marked PROVISIONAL are tuned by eye in the preview (C9), not measured.
 *
 * Frozen state (time 0, energy 0, mist 0, ripples aged out): every term that moves or tints is multiplied by the displacement or by `energy`, and the
 * sample is the raw texture, so the band is the master (C3, C8).
 */

const { width: MASTER_W, height: MASTER_H } = HERO_V2_ASSETS;

/** The band of a scene in master pixels and as shares of the master (the canvas box is a percentage of the PR 01 frame, so it is placed by the same transform as the master). */
export function waterGeometry(scene: HeroV2Scene): { top: number; height: number; topShare: number; heightShare: number; aspect: number } {
  const { top, bottom } = waterBand(scene);
  const height = bottom - top;
  return { top, height, topShare: top / MASTER_H, heightShare: height / MASTER_H, aspect: MASTER_W / height };
}

/** Canvas size (device pixels) for a band box `boxWidth` CSS px wide: DPR capped at 1.4, no wider than the texture it samples nor than 3072 (WATER_LIMITS). */
export function v2CanvasSize({ boxWidth, dpr, textureWidth, scene }: { boxWidth: number; dpr: number; textureWidth: number; scene: HeroV2Scene }): { width: number; height: number } {
  const ratio = Math.min(Number.isFinite(dpr) && dpr > 0 ? dpr : 1, WATER_LIMITS.dprCap);
  const width = Math.max(2, Math.min(textureWidth, WATER_LIMITS.bandMaxWidth, Math.round(boxWidth * ratio)));
  return { width, height: Math.max(2, Math.round((width * waterGeometry(scene).height) / MASTER_W)) };
}

/** The rows of a file `fileWidth` px wide (a srcset width of the scene's WebP) that the water samples: from the horizon down. Height rounds like scripts/hero-v2-assets.mjs. */
export function v2TextureCrop(fileWidth: number, scene: HeroV2Scene): { x: number; y: number; width: number; height: number } {
  const height = Math.round((fileWidth * MASTER_H) / MASTER_W);
  const y = Math.round((fileWidth * waterGeometry(scene).top) / MASTER_W);
  return { x: 0, y, width: fileWidth, height: height - y };
}

/** Width the texture is resized to: the file's own, up to the band cap. */
export const v2TextureWidth = (fileWidth: number): number => Math.min(fileWidth, WATER_LIMITS.bandMaxWidth);

const MASTER_FILE = /\/hero\/v2\/([a-z]+-[a-z]+)-(\d+)\.[0-9a-f]{8}\.webp(?:[?#]|$)/;

/** Scene and width of a master picture URL (the `currentSrc` of the hero's `<img>`); null for anything else, the sky extensions (`-cielo-`) included. */
export function v2TextureSource(src: string | undefined): { scene: HeroV2Scene; width: number } | null {
  const match = MASTER_FILE.exec(src ?? '');
  const scene = HERO_V2_SCENES.find((s) => s === match?.[1]);
  const width = Number(match?.[2]);
  return scene && HERO_V2_ASSETS.widths.some((w) => w === width) ? { scene, width } : null;
}

/** The weight of the incoming texture: the CSS `ease` (cubic-bezier .25 .1 .25 1) of the 1 s opacity fade of `.hero-v2-scene[data-fade='in']`, so the canvas follows the picture under it. */
export function fadeWeight(progress: number): number {
  const x = Math.min(1, Math.max(0, progress));
  const bezier = (t: number, a: number, b: number): number => 3 * (1 - t) * (1 - t) * t * a + 3 * (1 - t) * t * t * b + t * t * t;
  let low = 0;
  let high = 1;
  for (let i = 0; i < 32; i++) {
    const mid = (low + high) / 2;
    if (bezier(mid, 0.25, 0.25) < x) low = mid;
    else high = mid;
  }
  return bezier((low + high) / 2, 0.1, 1);
}

/** 0 by day, .5 at dusk, 1 at night: damps the gloss like production's `solar` (the HUD's `t`), from the scene instead of the clock. */
export const sceneNight = (scene: HeroV2Scene): number => (scene.startsWith('noche') ? 1 : scene.startsWith('atardecer') ? 0.5 : 0);

/** Fresnel: reflectance at depth `v` (0 at the horizon, 1 at the bottom of the band). The view is grazing at the horizon (cos .12) and steep below (cos 1): Schlick with F0 .02 (water). PROVISIONAL strengths. */
export const FRESNEL = { f0: 0.02, cosFar: 0.12, skyMix: 0.55, calm: 0.8 } as const;
export function fresnel(v: number): number {
  const cos = FRESNEL.cosFar + (1 - FRESNEL.cosFar) * Math.min(1, Math.max(0, v));
  return FRESNEL.f0 + (1 - FRESNEL.f0) * Math.pow(1 - cos, 5);
}

/**
 * The waves. Displacement in master px (production's .006 / .003 of a 1921 picture, x2.5), growing with the wind's energy; the wavelength (PROVISIONAL)
 * and the drift speed grow a little with it too. `cell` is the base wavelength across the band in master px. `reflectGain`: how much the vertical
 * displacement stretches inside a reflection zone from its waterline to its bottom edge. `lowpassDivisor`: the water is low-passed at wavelength / divisor
 * before it is displaced, so the displacement does not amplify the fine "cells" Upscayl left in the water.
 */
export const WAVES = { cell: 190, perspectiveK: 5, perspectiveG: 74, ampX: 9, ampY: 4.5, reflectGain: 1.6, lowpassDivisor: 16, topFade: 0.05 } as const;
export const RIPPLE = { ampX: 19, ampY: 18, ringK: 68, ringSpeed: 0.4, ringWidth: 10, wakeK: 56, wakeFalloff: 7.7 } as const;
export function waveParams(energy: number): { ampPx: [number, number]; lengthScale: number; drift: number } {
  const e = Math.max(0, energy);
  return { ampPx: [WAVES.ampX * e, WAVES.ampY * e], lengthScale: 0.8 + 0.2 * e, drift: 0.68 * (0.6 + 0.4 * e) };
}

/** Level of the mip chain used as the low-pass: a box of about wavelength / divisor texels. */
export function lowpassLod(textureWidth: number, lengthScale: number): number {
  return Math.max(0, Math.log2((WAVES.cell * lengthScale * textureWidth) / MASTER_W / WAVES.lowpassDivisor));
}

/** The reflection zones as the shader's `zones[]` (x0, y0, x1, y1 in band uv: x over the master width, y from the horizon over the band height), clipped to the band. */
export function zoneUniform(scene: HeroV2Scene): number[] {
  const { top, height } = waterGeometry(scene);
  return reflectionZones().flatMap((z) => {
    const y0 = Math.max(0, (z.y0 - top) / height);
    return [z.x0 / MASTER_W, y0, z.x1 / MASTER_W, Math.min(1, (z.y1 - top) / height)];
  });
}

export type WaterInput = {
  scene: HeroV2Scene;
  textureWidth: number;
  /** 0 frozen; `waveEnergy(wind)` live. */
  energy: number;
  /** `waterMist(...)` live, 0 frozen. */
  mist: number;
  /** Seconds of shader time. */
  time: number;
  /** Weight of the incoming texture, 0..1 (`fadeWeight`); 0 when only one texture shows. */
  mix: number;
  /** Seconds since the press (large when there is none). */
  age: number;
  hit: { x: number; y: number };
  cursor: { x: number; y: number };
};

/** The values of every uniform but the textures, for one frame. `sunGlint` and `moonPath` (x, brightness, width) are reserved for 02d and 0 here. */
export function waterUniforms(input: WaterInput) {
  const geometry = waterGeometry(input.scene);
  const waves = waveParams(input.energy);
  return {
    mixw: Math.min(1, Math.max(0, input.mix)),
    time: input.time,
    energy: input.energy,
    night: sceneNight(input.scene),
    mist: input.mist,
    age: input.age,
    hit: [input.hit.x, input.hit.y] as const,
    cursor: [input.cursor.x, input.cursor.y] as const,
    amp: [waves.ampPx[0] / MASTER_W, waves.ampPx[1] / geometry.height] as const,
    rippleAmp: [RIPPLE.ampX / MASTER_W, RIPPLE.ampY / geometry.height] as const,
    lengthScale: waves.lengthScale,
    drift: waves.drift,
    aspect: geometry.aspect,
    lowLod: lowpassLod(input.textureWidth, waves.lengthScale),
    zones: zoneUniform(input.scene),
    sunGlint: [0, 0, 0] as const,
    moonPath: [0, 0, 0] as const,
  };
}

/** Pointer position far off the band and a press so old its ring is gone: the state of the water with no pointer, and the frozen one. */
export const RIPPLE_OFF = { hit: { x: -9, y: -9 }, cursor: { x: -9, y: -9 }, age: 1e4 } as const;

/** A GLSL float literal. */
const glf = (n: number): string => (Number.isInteger(n) ? `${n}.` : String(n));
const ZONES = reflectionZones().length;

export const V2_WATER_VERTEX = `#version 300 es
// The canvas covers the band only: uv is (0, 0) at the top left of the band, which is the horizon row, and y is the depth.
out vec2 uv;
void main(){
 vec2 p=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));
 uv=vec2(p.x,1.-p.y);
 gl_Position=vec4(p*2.-1.,0.,1.);
}`;

export const V2_WATER_FRAGMENT = `#version 300 es
precision highp float;
// tex0 is the outgoing scene, tex1 the incoming one (the same one when there is no change); both hold only the band rows (v2TextureCrop).
uniform sampler2D tex0, tex1;
uniform float mixw, time, energy, night, mist, age, lengthScale, drift, aspect, lowLod;
uniform vec2 hit, cursor, amp, rippleAmp;
uniform vec4 zones[${ZONES}];
// Reserved for 02d (x, brightness, width in band uv): the sun's glint and the moon's path. 0 in this PR, so they never enter.
uniform vec3 sunGlint, moonPath;
in vec2 uv;
out vec4 pixel;
float hash(vec2 p){
 vec3 q=fract(p.xyx*.1031);
 q+=dot(q,q.yzx+33.33);
 return fract((q.x+q.y)*q.z);
}
float noise(vec2 p){
 vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
 return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
 mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}
float cloud(vec2 p){
 return .53*noise(p)+.27*noise(p*2.13)+.14*noise(p*4.27)+.06*noise(p*8.4);
}
// Schlick: grazing near the horizon (v 0), steep at the bottom (v 1). Same constants as fresnel() in hero-v2-water.ts.
float fresnel(float v){
 float c=mix(${glf(FRESNEL.cosFar)},1.,clamp(v,0.,1.));
 return ${glf(FRESNEL.f0)}+(1.-${glf(FRESNEL.f0)})*pow(1.-c,5.);
}
vec3 scene(vec2 p,float lod){
 vec3 a=lod>0.?textureLod(tex0,p,lod).rgb:texture(tex0,p).rgb;
 vec3 b=lod>0.?textureLod(tex1,p,lod).rgb:texture(tex1,p).rgb;
 return mix(a,b,mixw);
}
void main(){
 float v=uv.y;
 // 0 on the top row, so the canvas meets the master above it without a seam.
 float d=smoothstep(0.,${glf(WAVES.topFade)},v);
 float F=fresnel(v);
 float calm=1.-${glf(FRESNEL.calm)}*F;
 float t=time*drift;
 // Perspective: the same cells across the band, rows compressed toward the horizon (production's log(1+5y)).
 vec2 q=vec2(uv.x*${glf(MASTER_W / WAVES.cell)},log(1.+v*${glf(WAVES.perspectiveK)})*${glf(WAVES.perspectiveG)})/lengthScale;
 float wave=noise(q+vec2(t,-t*2.))-.5;
 float crest=noise(q*vec2(2.3,1.7)-vec2(t,t*2.6))-.5;
 float fine=noise(q*vec2(4.7,3.1)+vec2(-t*1.3,t*3.1))-.5;
 float w=wave+.55*crest+.3*fine;
 // Reflections move inside their zones: the vertical swing stretches with the distance to the zone's waterline.
 float stretch=1.;
 for(int i=0;i<${ZONES};i++){
  vec4 z=zones[i];
  float feather=.12*(z.z-z.x);
  float inside=smoothstep(z.x,z.x+feather,uv.x)*(1.-smoothstep(z.z-feather,z.z,uv.x));
  float down=(uv.y-z.y)/max(z.w-z.y,.001);
  inside*=smoothstep(0.,.04,down)*(1.-smoothstep(.85,1.,down));
  stretch=max(stretch,1.+${glf(WAVES.reflectGain)}*down*inside);
 }
 // The pointer: a ring expands from the press and a wake follows it (production's ripples). The x is squeezed by the band's aspect so the rings stay round.
 vec2 r=(uv-hit)*vec2(aspect,1.);
 float rad=length(r);
 float ring=sin(${glf(RIPPLE.ringK)}*rad-27.*age)*exp(-${glf(RIPPLE.ringWidth)}*abs(rad-${glf(RIPPLE.ringSpeed)}*age)-1.3*age);
 float mouse=length((uv-cursor)*vec2(aspect,1.));
 float wake=sin(mouse*${glf(RIPPLE.wakeK)}-time*5.)*exp(-mouse*${glf(RIPPLE.wakeFalloff)});
 vec2 disp=d*calm*amp*w*vec2(1.+.5*(stretch-1.),stretch)+d*rippleAmp*(ring+wake*.4);
 // Low-pass the water before it is displaced (scale tied to the wavelength, lowLod), blended in with the displacement so no displacement is the raw master.
 float moving=length(disp*vec2(${glf(MASTER_W)},${glf(waterGeometry('dia-parcial').height)}));
 vec2 s=uv+disp;
 vec3 col=mix(scene(s,0.),scene(s,lowLod),smoothstep(0.,2.,moving));
 // The horizon of each scene: its own top rows of the band, blurred along x (a high level of the mip chain), colour the mist and the sky in the far water.
 vec2 hp=vec2(uv.x,.004);
 vec3 horizon=mix(textureLod(tex0,hp,5.).rgb,textureLod(tex1,hp,5.).rgb,mixw);
 float gloss=d*calm*(energy*.16*smoothstep(.47,.75,w)+.15*ring+.035*wake);
 col+=gloss*(1.-.64*night);
 // Fresnel: the far water gives back more of the sky above it (only when it moves).
 col=mix(col,horizon,${glf(FRESNEL.skyMix)}*F*min(1.,energy)*d);
 if(sunGlint.y>0.){
  float off=(uv.x-sunGlint.x)/sunGlint.z;
  col+=sunGlint.y*d*vec3(1.,.82,.55)*exp(-off*off*14.)*(.25+.75*smoothstep(-.2,.3,w));
 }
 if(moonPath.y>0.){
  float off=(uv.x-moonPath.x)/moonPath.z;
  col+=moonPath.y*d*vec3(.8,.9,1.05)*exp(-off*off*14.)*(.25+.75*smoothstep(-.2,.3,w));
 }
 if(mist>0.){
  vec2 b=vec2(uv.x*6.,v*9.4)-vec2(time*.037,0.);
  float f=cloud(b+noise(b*.7+time*.03));
  float g=cloud(b*vec2(.7,1.8)+vec2(time*.071,2.));
  float veil=exp(-pow(abs(v-.05)*14.,2.))*smoothstep(.24,.73,f);
  veil+=.47*exp(-pow(abs(v-.17)*24.,2.))*smoothstep(.34,.79,g);
  veil*=smoothstep(0.,.02,v);
  col=mix(col,min(vec3(1.),horizon*1.08+.04),min(.86,veil*mist));
 }
 pixel=vec4(col,1.);
}`;
