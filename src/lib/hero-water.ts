import { HERO_ASSETS } from '@/lib/hero-assets';
import { heroFile } from '@/lib/hero-image';
import type { HeroPhase } from '@/types/hero';

/**
 * Pure parts of the WebGL2 water of the hero (D9): the shaders, the low-GPU guard, the sizes. The component that owns the
 * GL context and its cleanup is `hero-water.tsx`; this module has no DOM so it can be tested in Node.
 *
 * The shader is the useful part of the owner's lab (hero-lab/engine.ts): the sea shimmers (the picture below the waterline
 * is displaced by two slow noises and catches a soft gloss), a mist drifts over the bay, and the pointer leaves a wake and
 * drops a ripple where it presses (the lab's `hit`, `cursor` and `age` uniforms). Only the lab's navigation hooks are not
 * ported. It draws the three backgrounds blended by the same weights as the CSS crossfade
 * (`phaseWeights`), so the picture is the same with or without it.
 */

export const WATER_VERTEX = `#version 300 es
// The canvas covers the picture from uv.y \`band\` down (0 on phones: the whole picture), so uv stays in picture space.
uniform float band;
out vec2 uv;
void main(){
 vec2 p=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));
 uv=vec2(p.x,band+(1.-band)*(1.-p.y));
 gl_Position=vec4(p*2.-1.,0.,1.);
}`;

export const WATER_FRAGMENT = `#version 300 es
precision highp float;
uniform sampler2D tex0, tex1, tex2;
uniform vec3 weights;
uniform float solar, time, mist, energy, age;
uniform vec2 hit, cursor;
uniform vec3 moon;
// The textures hold only the rows from \`band\` down (waterTextureCrop).
uniform float band;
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
void main(){
 vec2 p=uv;
 // The pier and its stilts (x .415-.80) do not move: the sea starts under them. The ramps are wide and fall on plain water.
 float houses=smoothstep(.385,.405,p.x)*(1.-smoothstep(.81,.83,p.x));
 float shore=mix(.664,.742,smoothstep(.29,.5,abs(p.x-.5)));
 float depth=max(0.,p.y-mix(shore,.757,houses));
 float gloss=0., moonlight=0.;
 if(depth>0.){
  float d=smoothstep(0.,.05,depth);
  float t=time*.68;
  vec2 q=vec2(p.x*27.,log(1.+(p.y-.64)*5.)*78.);
  float wave=noise(q+vec2(t,-t*2.))-.5;
  float crest=noise(q*vec2(2.3,1.7)-vec2(t,t*2.6))-.5;
  // The lab's ripples (hero-lab/engine.ts): a ring expands from the press ('hit', aged by 'age') and a wake follows
  // the pointer ('cursor'). The x is squeezed by the picture aspect (2.345 = 1921/819) so the rings stay round.
  vec2 r=(p-hit)*vec2(2.345,1.);
  float rad=length(r);
  float ring=sin(152.*rad-27.*age)*exp(-23.*abs(rad-.18*age)-1.3*age);
  float mouse=length((p-cursor)*vec2(2.345,1.));
  float wake=sin(mouse*125.-time*5.)*exp(-mouse*17.);
  p+=d*(energy*vec2(.006*wave+.003*crest,.003*wave+.0015*crest)
      +vec2(.004,.009)*(ring+wake*.4));
  gloss=d*(energy*.16*smoothstep(.47,.75,wave+crest)+.15*ring+.035*wake);
  // The moon's path (stage B3): a column under the moon (the uniform: x, brightness, width) on the open water only, its edges shaken and
  // its streaks cut by the same waves and wake, faded toward the horizon. Brightness 0 never enters, so the water stays as it was.
  if(moon.y>0.){
   float off=(p.x-moon.x+moon.z*(.3*energy*(wave+crest)+.25*(ring+wake)))/moon.z;
   moonlight=moon.y*smoothstep(0.,.06,depth)*exp(-off*off*14.)*(.25+.75*smoothstep(-.2,.3,wave-crest));
  }
 }
 vec3 col=vec3(0.);
 vec2 t=vec2(p.x,(p.y-band)/(1.-band));
 if(weights.x>0.)col+=weights.x*texture(tex0,t).rgb;
 if(weights.y>0.)col+=weights.y*texture(tex1,t).rgb;
 if(weights.z>0.)col+=weights.z*texture(tex2,t).rgb;
 col+=gloss*(1.-.64*solar);
 col+=moonlight*vec3(.8,.9,1.05);
 if(uv.y>.38 && uv.y<.74 && mist>0.){
  vec2 b=uv*vec2(6.,21.)-vec2(time*.037,0.);
  float f=cloud(b+noise(b*.7+time*.03));
  float g=cloud(b*vec2(.7,1.8)+vec2(time*.071,2.));
  float veil=exp(-pow(abs(uv.y-.56)*14.,2.))*smoothstep(.24,.73,f)*(1.-houses);
  veil+=.47*exp(-pow(abs(uv.y-.65)*30.,2.))*smoothstep(.34,.79,g)*(1.-.75*houses);
  // On the sea band the veil fades in over the top rows, so the canvas meets the picture above without a seam (0 on phones: no change).
  veil*=smoothstep(band,band+.02,uv.y);
  col=mix(col,mix(vec3(.90,.957,.98),vec3(.23,.35,.48),solar*solar),min(.86,veil*mist));
 }
 pixel=vec4(col,1.);
}`;

/** The backgrounds in the order of the texture units `tex0..tex2`. */
export const WATER_PHASES = ['day', 'tarde', 'night'] as const satisfies readonly HeroPhase[];

/** Phones only (today's water there): longest side of the canvas and the pixel ratio cap. The canvas draws the same picture as the static
 * layers, so the cap is the asset width itself — a smaller cap (the old 1080 on phones) stretched the canvas over a wider box and blurred
 * the palafitos. Wider screens draw only the sea band, at the picture's width up to `bandMaxWidth` (`waterCanvasSize`): the widest band that
 * kept the frame within 8 ms at 2560 x 1440 (Iris Xe: 3072 px 5.9-6.5 ms, the full 3390 px 7.8-12 ms; .atl/m6-3/t3/frame-cost-mar.json). */
export const WATER_LIMITS = { dprCap: 1.4, maxWidth: HERO_ASSETS.width, bandMaxWidth: 3072, targetFrameMs: 33 } as const;

/**
 * Where the canvas starts, as a share of the picture height (the shader's `band`). Off phones the water covers only the sea (M6.3 T3, owner:
 * «Agua solo en el mar»): from the horizon of the manifest down, so the sky, the volcano, the far village and the houses above the water are
 * the sharp `<picture>` itself. Phones keep today's water over the whole picture (0).
 */
export const waterBand = (narrow: boolean): number => (narrow ? 0 : HERO_ASSETS.horizon / HERO_ASSETS.height);

/**
 * Canvas size (device pixels) for a picture box `boxWidth` CSS px wide, never a fraction of a pixel. On phones (`narrow`) the caps above over the
 * whole picture, as before. Wider screens draw the sea band only (≈ 35 % of the picture), so it can take the box at the full pixel ratio, up
 * to the width of the background the `<img>` picked (`imageWidth`) and `WATER_LIMITS.bandMaxWidth`.
 */
export function waterCanvasSize({ boxWidth, dpr, narrow, imageWidth }: { boxWidth: number; dpr: number; narrow: boolean; imageWidth: number }): { width: number; height: number } {
  const valid = Number.isFinite(dpr) && dpr > 0 ? dpr : 1;
  const ratio = narrow ? Math.min(valid, WATER_LIMITS.dprCap) : valid;
  const width = Math.max(2, Math.min(narrow ? WATER_LIMITS.maxWidth : Math.min(imageWidth, WATER_LIMITS.bandMaxWidth), Math.round(boxWidth * ratio)));
  const share = 1 - waterBand(narrow);
  return { width, height: Math.max(2, Math.round(((width * HERO_ASSETS.height) / HERO_ASSETS.width) * share)) };
}

/** The rows of a background `width` px wide that the water samples: from the band down (the whole file on phones). */
export function waterTextureCrop(width: number, band: number): { x: number; y: number; width: number; height: number } {
  const height = Math.round((width * HERO_ASSETS.height) / HERO_ASSETS.width);
  const y = Math.round(height * band);
  return { x: 0, y, width, height: height - y };
}

const HERO_SRC = /\/hero\/marea\/((day|tarde|night)-(\d+)\.[0-9a-f]{8}\.webp)(?:[?#]|$)/;

/** Phase and width of a hero background URL (the `currentSrc` of the `<img>`), or null for anything else: the name must be the manifest's, hash included. */
export function heroSrcParts(src: string | undefined): { phase: HeroPhase; width: number } | null {
  const match = HERO_SRC.exec(src ?? '');
  const phase = WATER_PHASES.find((p) => p === match?.[2]);
  const width = Number(match?.[3]);
  if (!phase || !HERO_ASSETS.widths.some((w) => w === width)) return null;
  return heroFile(phase, width) === `/hero/marea/${match?.[1] ?? ''}` ? { phase, width } : null;
}

/**
 * Which width of the backgrounds to upload as textures: the one the `<img>` already picked (`currentSrc`), so no second width is
 * downloaded. Only without it (not parseable) the small one on phones and the 1921 picture (the `<img>`'s `src`) elsewhere.
 */
export function waterTextureWidth(currentSrc: string | undefined, narrow: boolean): number {
  return heroSrcParts(currentSrc)?.width ?? (narrow ? Math.min(...HERO_ASSETS.widths) : HERO_ASSETS.width);
}

export const waterTextureUrl = (phase: HeroPhase, width: number): string => heroFile(phase, width);

/**
 * The low-GPU guard. The first frames after the water starts are drawn at full speed and the time between them is measured
 * (the `requestAnimationFrame` timestamps): if the median is slower than `medianLimitMs` the device cannot do the water
 * smoothly, and the hero keeps the static pictures and the light CSS shimmer instead. The first `warmup` frames pay for the
 * shader compile and the texture upload, so they do not count.
 */
export const WATER_GUARD = { warmup: 3, frames: 24, medianLimitMs: 34 } as const;

export type GuardDecision = 'measuring' | 'run' | 'fallback';

const median = (values: readonly number[]): number => {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? (sorted[middle] ?? 0) : ((sorted[middle - 1] ?? 0) + (sorted[middle] ?? 0)) / 2;
};

/** `frameTimes` are the milliseconds between consecutive frames since the water started (or since it was last interrupted). */
export function guardDecision(frameTimes: readonly number[], guard: { warmup: number; frames: number; medianLimitMs: number } = WATER_GUARD): GuardDecision {
  const counted = frameTimes.slice(guard.warmup, guard.warmup + guard.frames);
  if (counted.length < guard.frames) return 'measuring';
  return median(counted) <= guard.medianLimitMs ? 'run' : 'fallback';
}

/**
 * Wave energy (the lab's swell slider, driven by the real weather). Clear weather is the lab's default controls
 * (hero-lab/index.html: swell 65 → energy 65/65 = 1); more wind lifts the slider (a gale, wind 1, is 1.425 — inside the
 * lab's 0..100 slider range), dead calm eases it a little below (0.925). Monotonic in the wind, so the weathers keep their order.
 * `0.15` is the clear weather's wind (`WEATHER_FX.despejado.wind`); the tests pin the pairing.
 */
export const waveEnergy = (wind: number): number => {
  const w = Math.min(1, Math.max(0, wind));
  return 1 + 0.5 * (w - 0.15);
};

/**
 * Mist uniform for the shader's drifting veil (the lab's fog slider, driven by the real weather). Clear weather is the lab's
 * default controls (hero-lab/index.html: fog 48 → mist 48/100 = 0.48); wetter or foggier weathers lift it up to the lab's full
 * fog (niebla, mist 1 → 1). Monotonic in the weather's mist, so the shader keeps the same order as the CSS mist layer of the
 * fallback; wind keeps the clear baseline, like the CSS contract (no mist layer for `viento` either).
 */
export const waterMist = (mist: number): number => 0.48 + 0.52 * Math.min(1, Math.max(0, mist));

/**
 * A pointer event's client coordinates as the shader's `uv`, through the rect of the canvas itself (hero-lab/engine.ts
 * `pointer()`). The canvas lives in the parallax layer (inset -6px, translated by the scroll parallax), so its own
 * `getBoundingClientRect()` is the actual transformed rect the raster is stretched over: mapping through it puts the
 * ripple where the pointer is, whatever the layout does around it. No clamping, like the lab: outside the water the
 * `exp` falloff of the ring and the wake makes the coordinates harmless.
 */
export function pointerUv(clientX: number, clientY: number, rect: { left: number; top: number; width: number; height: number }, band = 0): { x: number; y: number } {
  return { x: (clientX - rect.left) / rect.width, y: band + (1 - band) * ((clientY - rect.top) / rect.height) };
}
