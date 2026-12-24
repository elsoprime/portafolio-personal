'use client';

import { useEffect, useRef } from 'react';
import { WEATHER_FX } from '@/lib/hero-fx';
import { phaseWeights } from '@/lib/hero-phase';
import { getHeroMoon, getHeroScene, sceneInteracted, subscribeHeroMoon, subscribeHeroScene, type HeroSceneState } from '@/lib/hero-scene-store';
import type { HeroPhase } from '@/types/hero';
import { WATER_FRAGMENT, WATER_LIMITS, WATER_PHASES, WATER_VERTEX, guardDecision, heroSrcParts, pointerUv, waterBand, waterCanvasSize, waterTextureCrop, waterTextureUrl, waterTextureWidth, waterMist, waveEnergy, type GuardDecision } from '@/lib/hero-water';

/** What the host reports in `data-state` (the stylesheet shows the canvas only while it is `on`). */
type WaterState = 'loading' | 'measuring' | 'on' | 'fallback' | 'unsupported' | 'lost';

const NARROW = '(max-width: 900px)';

type Pipeline = {
  gl: WebGL2RenderingContext;
  program: WebGLProgram;
  textures: WebGLTexture[];
  weights: WebGLUniformLocation | null;
  solar: WebGLUniformLocation | null;
  time: WebGLUniformLocation | null;
  mist: WebGLUniformLocation | null;
  energy: WebGLUniformLocation | null;
  age: WebGLUniformLocation | null;
  hit: WebGLUniformLocation | null;
  cursor: WebGLUniformLocation | null;
  moon: WebGLUniformLocation | null;
};

function compile(gl: WebGL2RenderingContext, type: number, source: string): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (gl.getShaderParameter(shader, gl.COMPILE_STATUS)) return shader;
  gl.deleteShader(shader);
  return null;
}

function releasePipeline(pipeline: Pipeline): void {
  for (const texture of pipeline.textures) pipeline.gl.deleteTexture(texture);
  pipeline.gl.deleteProgram(pipeline.program);
}

const PLACEHOLDER = new Uint8Array([0, 0, 0, 255]);

function uploadTexture(gl: WebGL2RenderingContext, texture: WebGLTexture, index: number, image: WaterImage | null): void {
  gl.activeTexture(gl.TEXTURE0 + index);
  gl.bindTexture(gl.TEXTURE_2D, texture);
  if (image) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
  // A background not downloaded yet (nothing weighs on it, so the shader never samples it) is one black pixel.
  else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, PLACEHOLDER);
}

/** One program and one texture per background (a 1 px placeholder for the ones not downloaded); null (and nothing left allocated) if any step fails. */
function createPipeline(gl: WebGL2RenderingContext, images: readonly (WaterImage | null)[], band: number): Pipeline | null {
  const program = gl.createProgram();
  if (!program) return null;
  const vertex = compile(gl, gl.VERTEX_SHADER, WATER_VERTEX);
  const fragment = compile(gl, gl.FRAGMENT_SHADER, WATER_FRAGMENT);
  if (vertex && fragment) {
    gl.attachShader(program, vertex);
    gl.attachShader(program, fragment);
    gl.linkProgram(program);
  }
  if (vertex) gl.deleteShader(vertex);
  if (fragment) gl.deleteShader(fragment);
  if (!vertex || !fragment || !gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    return null;
  }
  gl.useProgram(program);
  gl.uniform1f(gl.getUniformLocation(program, 'band'), band);
  const textures: WebGLTexture[] = [];
  for (const [index, image] of images.entries()) {
    const texture = gl.createTexture();
    if (!texture) {
      for (const made of textures) gl.deleteTexture(made);
      gl.deleteProgram(program);
      return null;
    }
    textures.push(texture);
    gl.activeTexture(gl.TEXTURE0 + index);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    uploadTexture(gl, texture, index, image);
    gl.uniform1i(gl.getUniformLocation(program, `tex${index}`), index);
  }
  const at = (name: string): WebGLUniformLocation | null => gl.getUniformLocation(program, name);
  return { gl, program, textures, weights: at('weights'), solar: at('solar'), time: at('time'), mist: at('mist'), energy: at('energy'), age: at('age'), hit: at('hit'), cursor: at('cursor'), moon: at('moon') };
}

/** The lab's pointer state (hero-lab/engine.ts `prepare`): the press position, the age of the press in shader time, and the wake cursor. `hit` and `cursor` start off-picture, like the lab's `pointerleave` value. */
type Ripple = { pressed: number; hit: { x: number; y: number }; cursor: { x: number; y: number } };

const RIPPLE_OFF: Ripple = { pressed: -5, hit: { x: -1, y: -1 }, cursor: { x: -1, y: -1 } };

function draw(pipeline: Pipeline, size: { width: number; height: number }, scene: HeroSceneState, elapsed: number, ripple: Ripple): void {
  const { gl } = pipeline;
  const weights = phaseWeights(scene.t);
  const fx = WEATHER_FX[scene.weather];
  gl.viewport(0, 0, size.width, size.height);
  gl.uniform3f(pipeline.weights, weights.day, weights.tarde, weights.night);
  gl.uniform1f(pipeline.solar, scene.t);
  gl.uniform1f(pipeline.time, elapsed);
  gl.uniform1f(pipeline.mist, waterMist(fx.mist));
  gl.uniform1f(pipeline.energy, waveEnergy(fx.wind));
  gl.uniform1f(pipeline.age, elapsed - ripple.pressed);
  gl.uniform2f(pipeline.hit, ripple.hit.x, ripple.hit.y);
  gl.uniform2f(pipeline.cursor, ripple.cursor.x, ripple.cursor.y);
  const moon = getHeroMoon();
  gl.uniform3f(pipeline.moon, moon?.x ?? 0, moon?.lit ?? 0, moon?.width ?? 0);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
}

/** What a texture is made from: a bitmap decoded off the main thread, or (only if that fails) the decoded image as before. */
type WaterImage = ImageBitmap | HTMLImageElement;

function decodeImage(url: string): Promise<HTMLImageElement> {
  const image = new Image();
  image.decoding = 'async';
  image.src = url;
  return image.decode().then(() => image);
}

type Crop = ReturnType<typeof waterTextureCrop>;

/**
 * The rows `crop` of the background at `url` (the file the `<img>` picked: the sea band off phones, the whole file on them) as a texture source
 * `width` px wide. Uploading a decoded 2560 or 3840 `<img>` with texImage2D, or making a bitmap from it, blocks the main thread 50-250 ms
 * (M6.3 T3, measured), so the file is read again from the HTTP cache (`force-cache`: no network, 0 bytes, as the `<img>` already has it; the
 * backgrounds are cached immutable) and decoded, cropped and resized off the main thread by createImageBitmap. A disabled or evicted HTTP cache
 * would download it a second time. If that path fails, the decoded image as before (cropped to the band off phones), so the water never breaks.
 */
function loadImage(url: string, crop: Crop, width: number): Promise<WaterImage> {
  return fetch(url, { cache: 'force-cache' })
    .then((response) => (response.ok ? response.blob() : Promise.reject(new Error(`${response.status} ${url}`))))
    .then((blob): Promise<WaterImage> => createImageBitmap(blob, crop.x, crop.y, crop.width, crop.height, { resizeWidth: width, resizeQuality: 'high' }))
    .catch(() => decodeImage(url).then((image): WaterImage | Promise<WaterImage> => (crop.y > 0 ? createImageBitmap(image, crop.x, crop.y, crop.width, crop.height) : image)));
}

/**
 * Resolves once the hero's `<img>` of `phase` is done with its file (loaded or broken), waiting for it to mount if it is a deferred phase. The water
 * reads a file only then, so the `<img>` always starts the download: a water fetch sent first (the deferred `<img>` mounts and requests ~45 ms
 * after the slider's first touch) made the water the downloader, and the `<img>` could download the same file again (M6.3 T3).
 */
function pictureDone(hero: HTMLElement | null, phase: HeroPhase, signal: AbortSignal): Promise<void> {
  if (!hero) return Promise.resolve();
  const done = (): boolean => Boolean(hero.querySelector<HTMLImageElement>(`.phase[data-phase="${phase}"] img`)?.complete);
  if (done()) return Promise.resolve();
  return new Promise((resolve) => {
    const check = (): void => {
      if (done()) resolve();
    };
    // `load` and `error` do not bubble: listened in the capture phase they reach the hero from any of its images.
    hero.addEventListener('load', check, { capture: true, signal });
    hero.addEventListener('error', check, { capture: true, signal });
  });
}

const release = (image: WaterImage | null): void => {
  if (image instanceof ImageBitmap) image.close();
};

/**
 * The WebGL2 water (D9): a canvas over the backgrounds that draws the same picture (the three backgrounds blended by the HUD's
 * scene time) with the sea shimmering, a mist drifting, and the pointer leaving a wake and a ripple where it presses (the
 * lab's ripples, read from the `.hero`'s pointer events: the listeners only read, so taps, links and controls go through).
 * It is optional polish and guarded: with no WebGL2, a failed shader or
 * texture, a lost context it cannot restore, or a device that cannot hold ~30 fps (`guardDecision` on the first frames) the canvas
 * goes away and the static pictures and the light CSS shimmer stay. It runs only while the hero is on screen, the tab is visible
 * and the HUD is not paused; with reduced motion the loader never mounts it.
 *
 * Everything is local: the canvas is made here and removed on unmount, the observers and listeners are cancelled, the program and
 * the textures are deleted and the context is released (so a double mount in development starts clean). It writes only its own
 * host's `data-state`, never the theme, the links or anything outside itself.
 */
export function HeroWater() {
  const hostRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const setState = (state: WaterState): void => {
      host.dataset.state = state;
    };
    const canvas = document.createElement('canvas');
    canvas.className = 'water-canvas';
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false });
    if (!gl) {
      setState('unsupported');
      return;
    }
    host.appendChild(canvas);
    setState('loading');

    const narrow = window.matchMedia(NARROW).matches;
    const hero = host.closest<HTMLElement>('.hero');
    // Ends the waits for the pictures (`pictureDone`) on unmount.
    const waits = new AbortController();
    // Off phones the canvas covers only the sea band (the stylesheet places the host from the horizon down when it has `data-band`).
    const band = waterBand(narrow);
    if (band > 0) host.dataset.band = band.toFixed(4);
    // The background the `<img>` of the hero picked: its width is the one the textures use (no second width on phones).
    const heroImg = hero?.querySelector<HTMLImageElement>('.phase img[fetchpriority="high"]');
    const shown = heroSrcParts(heroImg?.currentSrc)?.phase;
    let disposed = false;
    let finished = false;
    let lost = false;
    let visible = true;
    let raf = 0;
    let last = 0;
    let elapsed = 0;
    let decision: GuardDecision = 'measuring';
    let pipeline: Pipeline | null = null;
    // Kept until unmount (not closed after the upload): a restored context uploads them again.
    const images: (WaterImage | null)[] = WATER_PHASES.map(() => null);
    const pending = new Set<number>();
    const width = waterTextureWidth(heroImg?.currentSrc, narrow);
    // The texture: the band rows of the picked file, no wider than the canvas can get (1921 on phones, the band cap elsewhere).
    const crop = waterTextureCrop(width, band);
    const textureWidth = Math.min(width, narrow ? WATER_LIMITS.maxWidth : WATER_LIMITS.bandMaxWidth);
    let size = { width: 0, height: 0 };
    const samples: number[] = [];
    // The lab's pointer state: where the water was pressed (`hit`, aged by `pressed`) and where the wake follows the pointer.
    let ripple: Ripple = RIPPLE_OFF;

    /** The backgrounds that count now: those with weight in the blend, all of them after the first touch of the slider, the `<img>`'s own before the HUD reports. */
    const wanted = (): number[] => {
      const scene = getHeroScene();
      const weights = scene ? phaseWeights(scene.t) : null;
      return WATER_PHASES.flatMap((phase, index) => (sceneInteracted() || (weights ? weights[phase] > 0 : phase === shown) ? [index] : []));
    };

    /** Downloads one background (once) and, if the program already exists, uploads it. */
    const fetchPhase = (index: number): Promise<void> => {
      const phase = WATER_PHASES[index];
      if (!phase || images[index] || pending.has(index)) return Promise.resolve();
      pending.add(index);
      return pictureDone(hero, phase, waits.signal)
        .then(() => loadImage(waterTextureUrl(phase, width), crop, textureWidth))
        .then((image) => {
          pending.delete(index);
          if (disposed) {
            release(image);
            return;
          }
          images[index] = image;
          const texture = pipeline?.textures[index];
          if (pipeline && texture) uploadTexture(pipeline.gl, texture, index, image);
          // Paused or off screen nothing repaints on its own: the picture that was waiting for this background is drawn now.
          if (raf === 0 && !finished && !lost && decision === 'run') drawNow();
        });
    };

    const fetchWanted = (): void => {
      if (!pipeline) return;
      for (const index of wanted()) {
        void fetchPhase(index).catch(() => {
          if (!disposed && !finished) fallback();
        });
      }
    };

    const drawNow = (): void => {
      const scene = getHeroScene();
      // A background that weighs in the blend but is still downloading: keep the last frame (the CSS layers below carry the blend).
      if (pipeline && scene && wanted().every((index) => images[index])) draw(pipeline, size, scene, elapsed, ripple);
    };

    const resize = (): void => {
      const next = waterCanvasSize({ boxWidth: host.clientWidth, dpr: window.devicePixelRatio, narrow, imageWidth: width });
      if (next.width === size.width && next.height === size.height) return;
      size = next;
      canvas.width = next.width;
      canvas.height = next.height;
    };

    const stopLoop = (): void => {
      cancelAnimationFrame(raf);
      raf = 0;
    };

    const fallback = (): void => {
      finished = true;
      stopLoop();
      offPointer();
      if (pipeline) releasePipeline(pipeline);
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

    /** Runs the loop only while there is something to show: ready, on screen, tab visible, not lost and (once measured) not paused. */
    const sync = (): void => {
      const scene = getHeroScene();
      const shouldRun = !disposed && !finished && !lost && pipeline !== null && scene !== null && visible && !document.hidden && !(scene.paused && decision === 'run');
      stopLoop();
      if (!shouldRun) return;
      // A fresh measurement after any interruption: the pause would otherwise count as one very slow frame.
      samples.length = 0;
      if (decision !== 'run') decision = 'measuring';
      last = 0;
      raf = requestAnimationFrame(frame);
    };

    const onScene = (): void => {
      fetchWanted();
      // Paused (or off screen) the loop is stopped, but a new time of day or weather still repaints the still water once.
      if (raf === 0 && !disposed && !finished && !lost && decision === 'run') drawNow();
      sync();
    };

    // The moon layer moved or changed its light (stage B3): paused, the still water repaints its reflection once, like a new scene.
    const onMoon = (): void => {
      if (raf === 0 && !disposed && !finished && !lost && decision === 'run') drawNow();
    };

    const onLost = (event: Event): void => {
      event.preventDefault();
      lost = true;
      stopLoop();
      if (!finished) setState('lost');
    };

    const onRestored = (): void => {
      lost = false;
      if (disposed || finished) return;
      // The old program and textures died with the context: build them again from the images already decoded.
      pipeline = createPipeline(gl, images, band);
      if (!pipeline) {
        fallback();
        return;
      }
      resize();
      drawNow();
      setState(decision === 'run' ? 'on' : 'measuring');
      sync();
    };

    canvas.addEventListener('webglcontextlost', onLost);
    canvas.addEventListener('webglcontextrestored', onRestored);
    document.addEventListener('visibilitychange', sync);

    // The lab's pointer() (hero-lab/engine.ts), on the scene element: `.hero` is this page's `art` — the lab hangs its
    // handlers there and everything (the copy, the houses, the controls) lives inside it. The coordinates map through the
    // canvas's own rect, so the parallax layer (inset -6px, translated) and the phone framing are already accounted for.
    // The listeners only read the events: no preventDefault, no stopPropagation, no touch-action — taps, the links, the
    // hotspots and the HUD go through untouched.
    const onPointer = (event: PointerEvent): void => {
      const uv = pointerUv(event.clientX, event.clientY, canvas.getBoundingClientRect(), band);
      if (event.type === 'pointerdown') ripple = { ...ripple, pressed: elapsed, hit: uv };
      ripple = { ...ripple, cursor: uv };
    };
    const onPointerLeave = (): void => {
      ripple = { ...ripple, cursor: { x: -1, y: -1 } };
    };
    const offPointer = (): void => {
      hero?.removeEventListener('pointerdown', onPointer);
      hero?.removeEventListener('pointermove', onPointer);
      hero?.removeEventListener('pointerleave', onPointerLeave);
    };
    hero?.addEventListener('pointerdown', onPointer);
    hero?.addEventListener('pointermove', onPointer);
    hero?.addEventListener('pointerleave', onPointerLeave);
    const intersection = new IntersectionObserver(([entry]) => {
      visible = entry ? entry.isIntersecting : true;
      sync();
    });
    intersection.observe(host);
    const resizing = new ResizeObserver(() => {
      resize();
      if (raf === 0 && decision === 'run') drawNow();
    });
    resizing.observe(host);
    const unsubscribe = subscribeHeroScene(onScene);
    const unsubscribeMoon = subscribeHeroMoon(onMoon);

    void Promise.all(wanted().map(fetchPhase))
      .then(() => {
        if (disposed) return;
        pipeline = createPipeline(gl, images, band);
        if (!pipeline) {
          fallback();
          return;
        }
        setState('measuring');
        resize();
        drawNow();
        sync();
      })
      .catch(() => {
        if (!disposed) fallback();
      });

    return () => {
      disposed = true;
      waits.abort();
      stopLoop();
      offPointer();
      intersection.disconnect();
      resizing.disconnect();
      unsubscribe();
      unsubscribeMoon();
      document.removeEventListener('visibilitychange', sync);
      canvas.removeEventListener('webglcontextlost', onLost);
      canvas.removeEventListener('webglcontextrestored', onRestored);
      if (pipeline) releasePipeline(pipeline);
      pipeline = null;
      for (const image of images) release(image);
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      canvas.remove();
      delete host.dataset.state;
      delete host.dataset.band;
    };
  }, []);

  return <div className='water-host' ref={hostRef} aria-hidden='true' />;
}
