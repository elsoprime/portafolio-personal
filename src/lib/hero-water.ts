import { HERO_ASSETS } from '@/lib/hero-assets';
import type { HeroPhase } from '@/types/hero';

/**
 * Pure parts of the WebGL2 water of the hero (D9): the shaders, the low-GPU guard, the sizes. The component that owns the
 * GL context and its cleanup is `hero-water.tsx`; this module has no DOM so it can be tested in Node.
 *
 * The shader is the useful part of the owner's lab (hero-lab/engine.ts): the sea shimmers (the picture below the waterline
 * is displaced by two slow noises and catches a soft gloss) and a mist drifts over the bay. The pointer ripples and the
 * lab's navigation hooks are not ported. It draws the three backgrounds blended by the same weights as the CSS crossfade
 * (`phaseWeights`), so the picture is the same with or without it.
 */

export const WATER_VERTEX = `#version 300 es
out vec2 uv;
void main(){
 vec2 p=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));
 uv=vec2(p.x,1.-p.y);
 gl_Position=vec4(p*2.-1.,0.,1.);
}`;

export const WATER_FRAGMENT = `#version 300 es
precision highp float;
uniform sampler2D tex0, tex1, tex2;
uniform vec3 weights;
uniform float solar, time, mist, energy;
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
 float gloss=0.;
 if(depth>0.){
  float d=smoothstep(0.,.05,depth);
  float t=time*.68;
  vec2 q=vec2(p.x*27.,log(1.+(p.y-.64)*5.)*78.);
  float wave=noise(q+vec2(t,-t*2.))-.5;
  float crest=noise(q*vec2(2.3,1.7)-vec2(t,t*2.6))-.5;
  p+=d*energy*vec2(.006*wave+.003*crest,.003*wave+.0015*crest);
  gloss=d*energy*.16*smoothstep(.47,.75,wave+crest);
 }
 vec3 col=vec3(0.);
 if(weights.x>0.)col+=weights.x*texture(tex0,p).rgb;
 if(weights.y>0.)col+=weights.y*texture(tex1,p).rgb;
 if(weights.z>0.)col+=weights.z*texture(tex2,p).rgb;
 col+=gloss*(1.-.64*solar);
 if(uv.y>.38 && uv.y<.74 && mist>0.){
  vec2 b=uv*vec2(6.,21.)-vec2(time*.037,0.);
  float f=cloud(b+noise(b*.7+time*.03));
  float g=cloud(b*vec2(.7,1.8)+vec2(time*.071,2.));
  float veil=exp(-pow(abs(uv.y-.56)*14.,2.))*smoothstep(.24,.73,f)*(1.-houses);
  veil+=.47*exp(-pow(abs(uv.y-.65)*30.,2.))*smoothstep(.34,.79,g)*(1.-.75*houses);
  col=mix(col,mix(vec3(.90,.957,.98),vec3(.23,.35,.48),solar*solar),min(.86,veil*mist));
 }
 pixel=vec4(col,1.);
}`;

/** The backgrounds in the order of the texture units `tex0..tex2`. */
export const WATER_PHASES = ['day', 'tarde', 'night'] as const satisfies readonly HeroPhase[];

/** Longest side of the canvas and the pixel ratio cap: the shimmer needs no more, and the cost follows the pixels. */
export const WATER_LIMITS = { dprCap: 1.25, maxWidth: HERO_ASSETS.width, maxWidthNarrow: 1080, targetFrameMs: 33 } as const;

/** Canvas size (device pixels) for a picture box `boxWidth` CSS px wide: never more than the cap and never a fraction of a pixel. */
export function waterCanvasSize({ boxWidth, dpr, narrow }: { boxWidth: number; dpr: number; narrow: boolean }): { width: number; height: number } {
  const ratio = Math.min(Number.isFinite(dpr) && dpr > 0 ? dpr : 1, WATER_LIMITS.dprCap);
  const width = Math.max(2, Math.min(narrow ? WATER_LIMITS.maxWidthNarrow : WATER_LIMITS.maxWidth, Math.round(boxWidth * ratio)));
  return { width, height: Math.max(2, Math.round((width * HERO_ASSETS.height) / HERO_ASSETS.width)) };
}

const HERO_SRC = /\/hero\/marea\/(day|tarde|night)-(\d+)\.(?:avif|webp)(?:[?#]|$)/;

/** Phase and width of a hero background URL (the `currentSrc` of the `<img>`), or null for anything else. */
export function heroSrcParts(src: string | undefined): { phase: HeroPhase; width: number } | null {
  const match = HERO_SRC.exec(src ?? '');
  const phase = WATER_PHASES.find((p) => p === match?.[1]);
  const width = Number(match?.[2]);
  return phase && HERO_ASSETS.widths.some((w) => w === width) ? { phase, width } : null;
}

/**
 * Which width of the backgrounds to upload as textures: the one the `<img>` already picked (`currentSrc`), so a phone does not
 * download a second width. Only without it (not parseable) the small one on phones and the full one elsewhere.
 */
export function waterTextureWidth(currentSrc: string | undefined, narrow: boolean): number {
  return heroSrcParts(currentSrc)?.width ?? (narrow ? Math.min(...HERO_ASSETS.widths) : Math.max(...HERO_ASSETS.widths));
}

export const waterTextureUrl = (phase: HeroPhase, width: number): string => `/hero/marea/${phase}-${width}.avif`;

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

/** Wave energy (calm 0.7 .. gale 1.2) from the weather's wind: the lab's swell slider, driven by the real weather. */
export const waveEnergy = (wind: number): number => 0.7 + 0.5 * Math.min(1, Math.max(0, wind));
