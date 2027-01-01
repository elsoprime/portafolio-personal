'use client';

import { useEffect, useRef } from 'react';
import { useReducedMotion } from '@/components/use-reduced-motion';
import { WEATHER_FX } from '@/lib/hero-fx';
import { getHeroScene, subscribeHeroScene, type HeroSceneState } from '@/lib/hero-scene-store';
import type { HeroV2Scene } from '@/lib/hero-v2-assets';
import { fxWindOf, waveWind } from '@/lib/hero-v2-weather';
import { RIPPLE_OFF, V2_WATER_FRAGMENT, V2_WATER_VERTEX, fadeWeight, sceneNight, v2CanvasSize, v2TextureCrop, v2TextureSource, v2TextureWidth, waterGeometry, waterUniforms, type WaterInput } from '@/lib/hero-v2-water';
import { WATER_LIMITS, guardDecision, pointerUv, waterMist, waveEnergy, type GuardDecision } from '@/lib/hero-water';

/** The crossfade of hero-v2.tsx (the stylesheet runs the same second). */
const FADE_MS = 1000;
const UNIFORMS = ['tex0', 'tex1', 'mixw', 'time', 'energy', 'night', 'mist', 'age', 'lengthScale', 'drift', 'aspect', 'texLod', 'rampUv', 'waterline', 'hit', 'cursor', 'amp', 'rippleAmp', 'zones', 'sunGlint', 'moonPath', 'sunWarm'] as const;
type Uniform = (typeof UNIFORMS)[number];

type Slot = { scene: HeroV2Scene | null; texture: WebGLTexture; image: ImageBitmap | null; width: number };
type Pipeline = { program: WebGLProgram; slots: [Slot, Slot]; at: Record<Uniform, WebGLUniformLocation | null> };
type Inputs = { outgoing: HeroV2Scene | null; incoming: HeroV2Scene; fadeStart: number | null };
type Ripple = { pressed: number; hit: { x: number; y: number }; cursor: { x: number; y: number } };
type Light = NonNullable<WaterInput['light']>;
/** How long the sun's and the moon's light is reused: they move a few pixels a minute (the sun and moon layers refresh once a minute too). */
const LIGHT_MS = 5000;

function compile(gl: WebGL2RenderingContext, type: number, source: string): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (gl.getShaderParameter(shader, gl.COMPILE_STATUS)) return shader;
  gl.deleteShader(shader);
  return null;
}

/** One program and two textures (the outgoing and the incoming scene: never more); null, with nothing left allocated, if any step fails. */
function createPipeline(gl: WebGL2RenderingContext, previous?: Pipeline): Pipeline | null {
  const program = gl.createProgram();
  const vertex = compile(gl, gl.VERTEX_SHADER, V2_WATER_VERTEX);
  const fragment = compile(gl, gl.FRAGMENT_SHADER, V2_WATER_FRAGMENT);
  if (vertex && fragment) {
    gl.attachShader(program, vertex);
    gl.attachShader(program, fragment);
    gl.linkProgram(program);
  }
  if (vertex) gl.deleteShader(vertex);
  if (fragment) gl.deleteShader(fragment);
  const textures = [gl.createTexture(), gl.createTexture()];
  const [first, second] = textures;
  if (!vertex || !fragment || !first || !second || !gl.getProgramParameter(program, gl.LINK_STATUS)) {
    for (const texture of textures) if (texture) gl.deleteTexture(texture);
    gl.deleteProgram(program);
    return null;
  }
  gl.useProgram(program);
  for (const [unit, texture] of textures.entries()) {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 255]));
  }
  const at = Object.fromEntries(UNIFORMS.map((name) => [name, gl.getUniformLocation(program, name)])) as Record<Uniform, WebGLUniformLocation | null>;
  const slot = (texture: WebGLTexture, old: Slot | undefined): Slot => ({ scene: old?.scene ?? null, texture, image: old?.image ?? null, width: old?.width ?? 0 });
  const slots: [Slot, Slot] = [slot(first, previous?.slots[0]), slot(second, previous?.slots[1])];
  for (const [unit, s] of slots.entries()) if (s.image) upload(gl, s, unit);
  return { program, slots, at };
}

function upload(gl: WebGL2RenderingContext, slot: Slot, unit: number): void {
  if (!slot.image) return;
  gl.activeTexture(gl.TEXTURE0 + unit);
  gl.bindTexture(gl.TEXTURE_2D, slot.texture);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, slot.image);
  gl.generateMipmap(gl.TEXTURE_2D);
}

function releasePipeline(gl: WebGL2RenderingContext, pipeline: Pipeline): void {
  for (const slot of pipeline.slots) {
    gl.deleteTexture(slot.texture);
    slot.image?.close();
  }
  gl.deleteProgram(pipeline.program);
}

/**
 * The band rows of the picture the hero's own `<img>` already shows (its `currentSrc`, so the same srcset width), cropped and resized off the main thread from the
 * decoded `<img>` itself: no request at all (a `fetch` of its URL is a second request in the log even when the cache answers it).
 */
const loadBand = (img: HTMLImageElement, scene: HeroV2Scene, fileWidth: number): Promise<ImageBitmap> => {
  const crop = v2TextureCrop(fileWidth, scene);
  return createImageBitmap(img, crop.x, crop.y, crop.width, crop.height, { resizeWidth: v2TextureWidth(fileWidth), resizeQuality: 'high' });
};

/** Resolves once the hero's `<img>` of `scene` is done with its file; the water reads a file only then, so the `<img>` is always the one that downloads it. */
function pictureDone(root: HTMLElement | null, img: () => HTMLImageElement | null, signal: AbortSignal): Promise<void> {
  const done = (): boolean => Boolean(img()?.complete && img()?.naturalWidth);
  if (!root || done()) return Promise.resolve();
  return new Promise((resolve) => {
    const check = (): void => {
      if (done()) resolve();
    };
    root.addEventListener('load', check, { capture: true, signal });
    root.addEventListener('error', check, { capture: true, signal });
  });
}

/**
 * The V2 water (Cielo Vivo V2, PR 02c): a WebGL2 canvas over the water band of the active scene only, inside the PR 01 frame (a percentage box, so it is placed by the
 * same transform as the master). It samples the band of the picture the hero already shows (zero extra bytes) and, while a scene replaces another, mixes the outgoing
 * and the incoming one (two textures, never more) with the weight of the CSS fade. Optional polish and guarded like production's: no WebGL2, a failed shader or
 * texture, or a device that cannot hold ~30 fps (`WATER_GUARD`) leave the master as it is. It runs only on screen, with the tab visible and the HUD not paused, and
 * is not mounted with reduced motion. `?agua=quieta` (development, with `?hero=v2`) draws once with time 0 and energy 0, which must be the master (C3, C8).
 *
 * PR 02d: while it runs, the sun's glint and the moon's path (`v2WaterLight`, from the same `v2SkyState` the sun and moon layers read) are added in the shader under their body, through the piles' waterline and
 * softened over the boats' reflections; frozen, no light is passed, so the band stays the master. The sky module is loaded on demand, only when the water is live.
 */
export function HeroV2Water(inputs: Inputs) {
  const reduced = useReducedMotion();
  return reduced ? null : <Water {...inputs} />;
}

function Water({ outgoing, incoming, fadeStart }: Inputs) {
  const hostRef = useRef<HTMLDivElement>(null);
  const inputsRef = useRef<Inputs>({ outgoing, incoming, fadeStart });
  const changed = useRef<() => void>(() => {});
  useEffect(() => {
    inputsRef.current = { outgoing, incoming, fadeStart };
    changed.current();
  }, [outgoing, incoming, fadeStart]);

  useEffect(() => {
    /** Creates the canvas and its loop; returns what undoes it. */
    const run = (): (() => void) | undefined => {
      const host = hostRef.current;
      if (!host) return;
      const setState = (state: string): void => {
        host.dataset.state = state;
      };
      const frozen = process.env.NODE_ENV === 'development' && new URLSearchParams(window.location.search).get('agua') === 'quieta';
      const canvas = document.createElement('canvas');
      const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false });
      if (!gl) {
        setState('unsupported');
        return;
      }
      host.appendChild(canvas);
      setState('loading');
      const root = host.closest<HTMLElement>('.hero-v2');
      const hero = host.closest<HTMLElement>('.hero');
      const waits = new AbortController();
      let disposed = false;
      let finished = false;
      let lost = false;
      let begun = false;
      let visible = true;
      let raf = 0;
      let last = 0;
      let elapsed = 0;
      let decision: GuardDecision = frozen ? 'run' : 'measuring';
      let pipeline = createPipeline(gl);
      let skyLight: ((hero: HeroSceneState, scene: HeroV2Scene, energy: number) => Light) | null = null;
      let lightCache: { at: number; key: string; value: Light } | null = null;
      let size = { width: 0, height: 0 };
      let ripple: Ripple = { pressed: -RIPPLE_OFF.age, hit: RIPPLE_OFF.hit, cursor: RIPPLE_OFF.cursor };
      const samples: number[] = [];
      const loading = new Set<HeroV2Scene>();
      const imgOf = (scene: HeroV2Scene): HTMLImageElement | null => root?.querySelector<HTMLImageElement>(`.hero-v2-scene[data-scene="${scene}"] .hero-v2-master`) ?? null;

      /** The scenes whose texture is needed now: one, or the outgoing and the incoming while they mix. */
      const wanted = (): HeroV2Scene[] => {
        const { outgoing: out, incoming: inc, fadeStart: start } = inputsRef.current;
        return out ? (start === null ? [out] : [out, inc]) : [inc];
      };
      const slotOf = (scene: HeroV2Scene | null): number => pipeline?.slots.findIndex((slot) => slot.scene === scene && slot.image !== null) ?? -1;

      /** The light of the sky for this frame, recomputed at most every LIGHT_MS or when the scene, the time or the weather change; undefined until the sky module has loaded, and when frozen. */
      const lightFor = (hero: HeroSceneState | null, scene: HeroV2Scene, energy: number): Light | undefined => {
        if (frozen || !skyLight || !hero) return undefined;
        const key = `${scene}|${hero.t}|${hero.weather}|${hero.minutes ?? ''}`;
        const at = performance.now();
        if (!lightCache || lightCache.key !== key || at - lightCache.at > LIGHT_MS) lightCache = { at, key, value: skyLight(hero, scene, energy) };
        return lightCache.value;
      };

      /** Gives every wanted scene a slot (freeing the one no longer wanted) and loads its band. */
      const fetchWanted = (): void => {
        if (!pipeline || finished) return;
        const scenes = wanted();
        for (const scene of scenes) {
          if (slotOf(scene) >= 0 || loading.has(scene)) continue;
          const slot = pipeline.slots.find((s) => !s.scene || !scenes.includes(s.scene));
          if (!slot) continue;
          slot.image?.close();
          Object.assign(slot, { scene, image: null, width: 0 });
          loading.add(scene);
          void pictureDone(root, () => imgOf(scene), waits.signal)
            .then(() => {
              const img = imgOf(scene);
              const source = v2TextureSource(img?.currentSrc);
              if (!img || !source) throw new Error('not a master picture');
              return loadBand(img, scene, source.width).then((image) => ({ image, width: source.width }));
            })
            .then(({ image, width }) => {
              loading.delete(scene);
              if (disposed || slot.scene !== scene) {
                image.close();
                return;
              }
              Object.assign(slot, { image, width });
              if (pipeline) upload(gl, slot, pipeline.slots.indexOf(slot));
              if (!begun) {
                begun = true;
                start();
              } else if (raf === 0) drawNow();
            })
            .catch(() => {
              loading.delete(scene);
              if (!disposed && !finished) fallback();
            });
        }
      };

      const drawNow = (): void => {
        if (!pipeline || lost || finished) return;
        const { outgoing: out, incoming: inc, fadeStart: started } = inputsRef.current;
        const scenes = wanted();
        const slots = scenes.map(slotOf);
        const scene = getHeroScene();
        // A picture still downloading: keep the last frame (the master is under the canvas).
        if (slots.some((index) => index < 0) || (!frozen && !scene)) return;
        const a = slots[0] ?? 0;
        const b = slots[slots.length - 1] ?? 0;
        const textureWidth = v2TextureWidth(pipeline.slots[b]?.width || 1920);
        const next = v2CanvasSize({ boxWidth: host.clientWidth, dpr: window.devicePixelRatio, textureWidth, scene: inc });
        if (next.width !== size.width || next.height !== size.height) {
          size = next;
          canvas.width = next.width;
          canvas.height = next.height;
        }
        const mix = out && started !== null ? fadeWeight((performance.now() - started) / FADE_MS) : 1;
        const fx = WEATHER_FX[scene?.weather ?? 'despejado'];
        // PR 04: with the real atmosphere the wind (and the gust's excess, a slow wave) sets the energy; without it, the per-state value as before.
        const energy = waveEnergy(scene?.atmosphere ? fxWindOf(waveWind(scene.atmosphere, elapsed)) : fx.wind);
        const u = waterUniforms({
          scene: inc,
          textureWidth,
          canvasWidth: next.width,
          energy: frozen ? 0 : energy,
          mist: frozen ? 0 : waterMist(fx.mist),
          time: frozen ? 0 : elapsed,
          mix,
          age: frozen ? RIPPLE_OFF.age : elapsed - ripple.pressed,
          hit: frozen ? RIPPLE_OFF.hit : ripple.hit,
          cursor: frozen ? RIPPLE_OFF.cursor : ripple.cursor,
          light: lightFor(scene, inc, energy),
        });
        const { at } = pipeline;
        gl.viewport(0, 0, size.width, size.height);
        gl.uniform1i(at.tex0, a);
        gl.uniform1i(at.tex1, b);
        gl.uniform1f(at.mixw, u.mixw);
        gl.uniform1f(at.time, u.time);
        gl.uniform1f(at.energy, u.energy);
        gl.uniform1f(at.night, out ? sceneNight(out) + (sceneNight(inc) - sceneNight(out)) * mix : u.night);
        gl.uniform1f(at.mist, u.mist);
        gl.uniform1f(at.age, u.age);
        gl.uniform1f(at.lengthScale, u.lengthScale);
        gl.uniform1f(at.drift, u.drift);
        gl.uniform1f(at.aspect, u.aspect);
        gl.uniform1f(at.texLod, u.texLod);
        gl.uniform1f(at.rampUv, u.rampUv);
        gl.uniform4fv(at.waterline, u.waterline);
        gl.uniform2f(at.hit, ...u.hit);
        gl.uniform2f(at.cursor, ...u.cursor);
        gl.uniform2f(at.amp, ...u.amp);
        gl.uniform2f(at.rippleAmp, ...u.rippleAmp);
        gl.uniform4fv(at.zones, u.zones);
        gl.uniform3f(at.sunGlint, ...u.sunGlint);
        gl.uniform3f(at.moonPath, ...u.moonPath);
        gl.uniform1f(at.sunWarm, u.sunWarm);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      };

      const stopLoop = (): void => {
        cancelAnimationFrame(raf);
        raf = 0;
      };

      const fallback = (): void => {
        finished = true;
        stopLoop();
        offPointer();
        if (pipeline) releasePipeline(gl, pipeline);
        pipeline = null;
        canvas.remove();
        setState('fallback');
      };

      const frame = (now: number): void => {
        raf = requestAnimationFrame(frame);
        if (last === 0) {
          last = now;
          return;
        }
        const delta = now - last;
        if (decision === 'measuring') {
          // Full speed while measuring: the time between frames is what the guard looks at.
          samples.push(delta);
          last = now;
          elapsed += Math.min(delta, 80) / 1000;
          drawNow();
          decision = guardDecision(samples);
          if (decision === 'run') setState('on');
          if (decision === 'fallback') fallback();
          return;
        }
        if (delta < WATER_LIMITS.targetFrameMs - 3) return;
        last = now;
        elapsed += Math.min(delta, 80) / 1000;
        drawNow();
      };

      /** Runs the loop only while there is something to show: a texture ready, on screen, tab visible, not lost and (once measured) not paused. Frozen never loops. */
      const sync = (): void => {
        const scene = getHeroScene();
        const ready = pipeline !== null && wanted().every((s) => slotOf(s) >= 0);
        const shouldRun = !frozen && !disposed && !finished && !lost && ready && scene !== null && visible && !document.hidden && !(scene.paused && decision === 'run');
        stopLoop();
        if (!shouldRun) return;
        // A fresh measurement after any interruption: the pause would otherwise count as one very slow frame. No frame behind is caught up: the time restarts here.
        samples.length = 0;
        if (decision !== 'run') decision = 'measuring';
        last = 0;
        raf = requestAnimationFrame(frame);
      };
      const start = (): void => {
        if (frozen) {
          setState('on');
          drawNow();
        } else {
          setState(decision === 'run' ? 'on' : 'measuring');
          drawNow();
          sync();
        }
      };

      const onChange = (): void => {
        fetchWanted();
        if (raf === 0 && decision === 'run') drawNow();
        sync();
      };
      changed.current = onChange;
      const onLost = (event: Event): void => {
        event.preventDefault();
        lost = true;
        stopLoop();
        if (!finished) setState('lost');
      };
      const onRestored = (): void => {
        lost = false;
        if (disposed || finished) return;
        pipeline = createPipeline(gl, pipeline ?? undefined);
        if (!pipeline) {
          fallback();
          return;
        }
        start();
      };
      canvas.addEventListener('webglcontextlost', onLost);
      canvas.addEventListener('webglcontextrestored', onRestored);
      document.addEventListener('visibilitychange', sync);

      // The pointer, read from the `.hero` like production (the listeners only read: taps, links and controls go through). The canvas rect is already the band.
      const onPointer = (event: PointerEvent): void => {
        const uv = pointerUv(event.clientX, event.clientY, canvas.getBoundingClientRect());
        ripple = { ...ripple, cursor: uv, ...(event.type === 'pointerdown' ? { pressed: elapsed, hit: uv } : {}) };
      };
      const onPointerLeave = (): void => {
        ripple = { ...ripple, cursor: RIPPLE_OFF.cursor };
      };
      const offPointer = (): void => {
        hero?.removeEventListener('pointerdown', onPointer);
        hero?.removeEventListener('pointermove', onPointer);
        hero?.removeEventListener('pointerleave', onPointerLeave);
      };
      if (!frozen) {
        hero?.addEventListener('pointerdown', onPointer);
        hero?.addEventListener('pointermove', onPointer);
        hero?.addEventListener('pointerleave', onPointerLeave);
      }
      const intersection = new IntersectionObserver(([entry]) => {
        visible = entry ? entry.isIntersecting : true;
        sync();
      });
      intersection.observe(host);
      const resizing = new ResizeObserver(() => {
        if (raf === 0 && decision === 'run') drawNow();
      });
      resizing.observe(host);
      const unsubscribe = subscribeHeroScene(onChange);

      if (!pipeline) fallback();
      else fetchWanted();
      if (!frozen) {
        void import('@/lib/hero-v2-sky').then(({ v2SkyState, v2WaterLight, parseMoonPhase }) => {
          if (disposed) return;
          const phase = parseMoonPhase(window.location.search, process.env.NODE_ENV === 'development');
          skyLight = (hero, scene, energy) => {
            const { sun, moon } = v2SkyState(new Date(), { scene, weather: hero.weather, t: hero.t, minutes: hero.minutes, phase });
            return v2WaterLight({ sun, moon, energy });
          };
          if (raf === 0 && decision === 'run') drawNow();
        });
      }

      return () => {
        disposed = true;
        changed.current = () => {};
        waits.abort();
        stopLoop();
        offPointer();
        intersection.disconnect();
        resizing.disconnect();
        unsubscribe();
        document.removeEventListener('visibilitychange', sync);
        canvas.removeEventListener('webglcontextlost', onLost);
        canvas.removeEventListener('webglcontextrestored', onRestored);
        if (pipeline) releasePipeline(gl, pipeline);
        pipeline = null;
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        canvas.remove();
        delete host.dataset.state;
      };
    };
    // The context is made one task after the mount, so the mount-unmount-mount of React's development Strict Mode never makes (and loses) a first one: one WebGL context per page (C2).
    let teardown: (() => void) | undefined;
    const timer = window.setTimeout(() => {
      teardown = run();
    }, 0);
    return () => {
      window.clearTimeout(timer);
      teardown?.();
    };
  }, []);

  const { topShare, heightShare } = waterGeometry(incoming);
  return <div className='hero-v2-water' ref={hostRef} aria-hidden='true' style={{ top: `${topShare * 100}%`, height: `${heightShare * 100}%` }} />;
}
