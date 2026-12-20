'use client';

import { useEffect, useRef } from 'react';
import { WEATHER_FX } from '@/lib/hero-fx';
import { phaseWeights } from '@/lib/hero-phase';
import { getHeroScene, subscribeHeroScene, type HeroSceneState } from '@/lib/hero-scene-store';
import { WATER_FRAGMENT, WATER_LIMITS, WATER_PHASES, WATER_VERTEX, guardDecision, waterCanvasSize, waterTextureUrl, waterTextureWidth, waveEnergy, type GuardDecision } from '@/lib/hero-water';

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

/** One program and one texture per background; null (and nothing left allocated) if any step fails. */
function createPipeline(gl: WebGL2RenderingContext, images: readonly HTMLImageElement[]): Pipeline | null {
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
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
    gl.uniform1i(gl.getUniformLocation(program, `tex${index}`), index);
  }
  const at = (name: string): WebGLUniformLocation | null => gl.getUniformLocation(program, name);
  return { gl, program, textures, weights: at('weights'), solar: at('solar'), time: at('time'), mist: at('mist'), energy: at('energy') };
}

function draw(pipeline: Pipeline, size: { width: number; height: number }, scene: HeroSceneState, elapsed: number): void {
  const { gl } = pipeline;
  const weights = phaseWeights(scene.t);
  const fx = WEATHER_FX[scene.weather];
  gl.viewport(0, 0, size.width, size.height);
  gl.uniform3f(pipeline.weights, weights.day, weights.tarde, weights.night);
  gl.uniform1f(pipeline.solar, scene.t);
  gl.uniform1f(pipeline.time, elapsed);
  gl.uniform1f(pipeline.mist, fx.mist);
  gl.uniform1f(pipeline.energy, waveEnergy(fx.wind));
  gl.drawArrays(gl.TRIANGLES, 0, 3);
}

function loadImage(url: string): Promise<HTMLImageElement> {
  const image = new Image();
  image.decoding = 'async';
  image.src = url;
  return image.decode().then(() => image);
}

/**
 * The WebGL2 water (D9): a canvas over the backgrounds that draws the same picture (the three backgrounds blended by the HUD's
 * scene time) with the sea shimmering and a mist drifting. It is optional polish and guarded: with no WebGL2, a failed shader or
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
    let disposed = false;
    let finished = false;
    let lost = false;
    let visible = true;
    let raf = 0;
    let last = 0;
    let elapsed = 0;
    let decision: GuardDecision = 'measuring';
    let pipeline: Pipeline | null = null;
    let images: HTMLImageElement[] = [];
    let size = { width: 0, height: 0 };
    const samples: number[] = [];

    const drawNow = (): void => {
      const scene = getHeroScene();
      if (pipeline && scene) draw(pipeline, size, scene, elapsed);
    };

    const resize = (): void => {
      const next = waterCanvasSize({ boxWidth: host.clientWidth, dpr: window.devicePixelRatio, narrow });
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
      // Paused (or off screen) the loop is stopped, but a new time of day or weather still repaints the still water once.
      if (raf === 0 && !disposed && !finished && !lost && decision === 'run') drawNow();
      sync();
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
      pipeline = createPipeline(gl, images);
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

    const width = waterTextureWidth(narrow);
    void Promise.all(WATER_PHASES.map((phase) => loadImage(waterTextureUrl(phase, width))))
      .then((loaded) => {
        if (disposed) return;
        images = loaded;
        pipeline = createPipeline(gl, loaded);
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
      stopLoop();
      intersection.disconnect();
      resizing.disconnect();
      unsubscribe();
      document.removeEventListener('visibilitychange', sync);
      canvas.removeEventListener('webglcontextlost', onLost);
      canvas.removeEventListener('webglcontextrestored', onRestored);
      if (pipeline) releasePipeline(pipeline);
      pipeline = null;
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      canvas.remove();
      delete host.dataset.state;
    };
  }, []);

  return <div className='water-host' ref={hostRef} aria-hidden='true' />;
}
