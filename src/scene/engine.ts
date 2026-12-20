import {
  Material,
  NeutralToneMapping,
  PCFShadowMap,
  PerspectiveCamera,
  PMREMGenerator,
  Raycaster,
  SRGBColorSpace,
  Vector2,
  Vector3,
  WebGLRenderer,
  type WebGLRenderTarget,
} from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { moonPhase, type SceneTime } from '@/lib/ancud-time';
import type { WeatherState } from '@/lib/weather';
import { cameraEye, clampNudge, nudgedOverview, overviewCamera, type CameraRig, type Nudge } from './camera';
import type { SceneController } from './controller';
import { FOV_DEG } from './constants';
import { collectDisposables } from './dispose';
import { labelAnchor } from './labels';
import { computeLook, WEATHER } from './look';
import { hitSection } from './palafitos';
import type { SceneQuality } from './quality';
import { clampFrame, createSceneState, settle, stepState } from './state';
import { makeTextures } from './textures';
import { skyTimeStep } from './weather-fx';
import { buildWorld } from './world';

/**
 * Browser engine of the hero scene: WebGL renderer with bloom, the render loop, resize, quality,
 * pause and dispose. It is the only module that touches the renderer and the DOM; the scene itself
 * (`world.ts`) builds in Node. Ported from the artboard's `createWorld` and `frame`.
 */

export type EngineOptions = {
  quality: SceneQuality;
  /** Render one still frame and never run the loop. */
  reducedMotion: boolean;
  time: Pick<SceneTime, 't' | 'morning'>;
  weather: WeatherState;
  /** The GPU context was lost: the caller should show the fallback. */
  onContextLost?: () => void;
};

type MutableRig = { target: [number, number, number]; radius: number; theta: number; phi: number };
const copyRig = (r: CameraRig): MutableRig => ({ target: [r.target[0], r.target[1], r.target[2]], radius: r.radius, theta: r.theta, phi: r.phi });

/** Throws when WebGL is unavailable or a shader fails to compile; the caller shows the fallback. */
export function createEngine(canvas: HTMLCanvasElement, opts: EngineOptions): SceneController {
  const renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  let shaderError: Error | null = null;
  renderer.debug.onShaderError = (gl, program) => {
    shaderError = new Error(`Shader error: ${gl.getProgramInfoLog(program) ?? 'unknown'}`);
  };
  renderer.toneMapping = NeutralToneMapping;
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.shadowMap.enabled = opts.quality === 'high';
  renderer.shadowMap.type = PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;

  const textures = makeTextures(renderer.capabilities.getMaxAnisotropy());
  const world = buildWorld({ high: opts.quality === 'high', textures, moonPhase: moonPhase(new Date()) });
  const camera = new PerspectiveCamera(FOV_DEG, 1, 0.1, 400);
  const state = createSceneState({ t: opts.time.t, morning: opts.time.morning, weather: opts.weather, high: opts.quality === 'high', reducedMotion: opts.reducedMotion });

  // Bloom makes the sun, the moon, lamps and lit windows glow.
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(world.scene, camera));
  const bloom = new UnrealBloomPass(new Vector2(1, 1), 0.32, 0.35, 1.05);
  bloom.enabled = state.high;
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  const pmrem = new PMREMGenerator(renderer);

  const lastLightDir = new Vector3();
  let envRT: WebGLRenderTarget | null = null;
  let envDirty = true;
  let lastEnv = -1e9;
  let width = 1;
  let height = 1;
  const raycaster = new Raycaster();
  const ndc = new Vector2();
  const anchor = new Vector3();
  const frameListeners = new Set<() => void>();
  let nudge: Nudge = { theta: 0, phi: 0 };
  let cam: MutableRig = copyRig(overviewCamera(1.6));
  let goal: MutableRig = copyRig(cam);
  let time = 0;
  let skyTime = 0;
  let rainTime = 0;
  let wind: number = WEATHER[opts.weather].wind;
  let running = false;
  let visible = true;
  let last = 0;
  let frameId = 0;
  let disposed = false;

  const setGoal = (snap: boolean): void => {
    goal = copyRig(nudgedOverview(width / height, nudge));
    if (snap) cam = copyRig(goal);
  };

  const applyState = (): void => {
    const look = computeLook({ t: state.t, morning: state.morning, weather: state.weather, rainMix: state.rainMix });
    wind = look.wind;
    const { lightDir } = world.applyLook(look);
    world.setRain(state.rainMix);
    renderer.toneMappingExposure = look.exposure;
    envDirty = true;
    if (lastLightDir.distanceTo(lightDir) > 0.005) {
      lastLightDir.copy(lightDir);
      renderer.shadowMap.needsUpdate = true;
    }
  };

  const regenEnv = (): void => {
    envRT?.dispose();
    envRT = pmrem.fromScene(world.sky.envScene, 0, 0.1, 500);
    world.scene.environment = envRT.texture;
    envDirty = false;
    lastEnv = performance.now();
  };

  const tickWorld = (dt: number, animate: boolean): void => {
    if (animate) {
      time += dt;
      skyTime += skyTimeStep(dt, wind);
      if (state.rainMix > 0.01) rainTime += dt;
    }
    world.update({ dt, time, skyTime, rainTime, animate });
  };

  const draw = (): void => {
    if (disposed || shaderError) return;
    const eye = cameraEye(cam);
    camera.position.set(eye[0], eye[1], eye[2]);
    camera.lookAt(cam.target[0], cam.target[1], cam.target[2]);
    camera.updateMatrixWorld();
    world.sky.mesh.position.copy(camera.position);
    world.setRain(state.rainMix);
    if (envDirty && performance.now() - lastEnv > 280) regenEnv();
    composer.render();
    for (const listener of frameListeners) listener();
  };

  const easeCamera = (k: number): boolean => {
    let moving = false;
    for (const key of ['radius', 'theta', 'phi'] as const) {
      const d = goal[key] - cam[key];
      if (Math.abs(d) > 1e-4) {
        cam[key] += d * k;
        moving = true;
      }
    }
    for (let i = 0; i < 3; i++) {
      const d = (goal.target[i] ?? 0) - (cam.target[i] ?? 0);
      if (Math.abs(d) > 1e-4) {
        cam.target[i] = (cam.target[i] ?? 0) + d * k;
        moving = true;
      }
    }
    return moving;
  };

  const shouldRun = (): boolean => !disposed && !opts.reducedMotion && visible && !document.hidden;

  const frame = (): void => {
    frameId = 0;
    if (disposed) return;
    // Measure with the same clock `kick` uses; rAF timestamps can lag it.
    const now = performance.now();
    const { elapsed, dt } = clampFrame(now, last);
    last = Math.max(last, now);
    let moving = easeCamera(1 - Math.exp(-elapsed * 3.2));
    const t0 = state.t;
    const r0 = state.rainMix;
    if (stepState(state, elapsed)) moving = true;
    if (state.t !== t0 || state.rainMix !== r0) applyState();
    tickWorld(dt, !state.paused);
    draw();
    if (shouldRun() && (moving || !state.paused)) frameId = requestAnimationFrame(frame);
    else running = false;
  };

  /** Starts the loop when something changes; with reduced motion it jumps to the end state and draws once. */
  const kick = (): void => {
    if (disposed) return;
    if (opts.reducedMotion) {
      cam = copyRig(goal);
      settle(state);
      applyState();
      tickWorld(0, false);
      draw();
      return;
    }
    if (!running && shouldRun()) {
      running = true;
      last = performance.now();
      frameId = requestAnimationFrame(frame);
    }
  };
  const redraw = (): void => {
    if (!running) draw();
  };

  const resize = (): void => {
    const host = canvas.parentElement ?? canvas;
    width = Math.max(host.clientWidth, 1);
    height = Math.max(host.clientHeight, 1);
    const dpr = Math.min(window.devicePixelRatio || 1, state.high ? 2 : 1);
    renderer.setPixelRatio(dpr);
    renderer.setSize(width, height, false);
    composer.setPixelRatio(dpr);
    composer.setSize(width, height);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    world.place(width / height);
    setGoal(false);
  };

  const observer = new ResizeObserver(() => {
    resize();
    redraw();
  });
  const onVisibility = (): void => {
    if (!document.hidden) kick();
  };
  const onContextLost = (event: Event): void => {
    event.preventDefault();
    opts.onContextLost?.();
  };

  const dispose = (): void => {
    if (disposed) return;
    disposed = true;
    running = false;
    frameListeners.clear();
    if (frameId) cancelAnimationFrame(frameId);
    observer.disconnect();
    document.removeEventListener('visibilitychange', onVisibility);
    canvas.removeEventListener('webglcontextlost', onContextLost);
    world.dispose();
    for (const t of Object.values(textures)) t.dispose();
    envRT?.dispose();
    pmrem.dispose();
    composer.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
  };

  try {
    resize();
    setGoal(true);
    applyState();
    renderer.compile(world.scene, camera);
    regenEnv();
    renderer.shadowMap.needsUpdate = true;
    if (shaderError) throw shaderError;
    canvas.addEventListener('webglcontextlost', onContextLost);
    document.addEventListener('visibilitychange', onVisibility);
    observer.observe(canvas.parentElement ?? canvas);
    // The camera swings in from the left at first (not with reduced motion).
    if (!opts.reducedMotion) {
      cam.theta = -0.45;
      cam.radius *= 1.25;
    }
    draw();
    kick();
  } catch (error) {
    dispose();
    throw error;
  }

  return {
    setTime(next, options) {
      state.morning = next.morning;
      state.tGoal = next.t;
      if (options?.immediate) state.t = next.t;
      applyState();
      kick();
      redraw();
    },
    setWeather(weather) {
      state.weather = weather;
      applyState();
      kick();
      redraw();
    },
    setQuality(quality) {
      state.high = quality === 'high';
      renderer.shadowMap.enabled = state.high;
      bloom.enabled = state.high;
      world.setQuality(state.high);
      for (const d of collectDisposables(world.scene)) if (d instanceof Material) d.needsUpdate = true;
      renderer.shadowMap.needsUpdate = true;
      resize();
      kick();
      redraw();
    },
    project(index) {
      const [x, y, z] = labelAnchor(index);
      anchor.set(x, y, z).project(camera);
      if (anchor.z > 1 || anchor.z < -1) return null;
      return { x: (anchor.x * 0.5 + 0.5) * width, y: (1 - (anchor.y * 0.5 + 0.5)) * height };
    },
    pick(x, y) {
      ndc.set((x / width) * 2 - 1, -(y / height) * 2 + 1);
      raycaster.setFromCamera(ndc, camera);
      const hit = raycaster.intersectObjects(
        world.palafitos.houses.map((house) => house.hit),
        false,
      )[0];
      return hit ? hitSection(hit.object) : null;
    },
    setHover(index) {
      world.setHighlight(-1, index ?? -10);
      redraw();
    },
    look(next) {
      if (opts.reducedMotion) return;
      nudge = clampNudge(next);
      setGoal(false);
      kick();
    },
    onFrame(listener) {
      frameListeners.add(listener);
      return () => {
        frameListeners.delete(listener);
      };
    },
    pause() {
      state.paused = true;
    },
    resume() {
      if (opts.reducedMotion) return;
      state.paused = false;
      kick();
    },
    setVisible(next) {
      visible = next;
      if (next) kick();
    },
    get paused() {
      return state.paused;
    },
    get quality() {
      return state.high ? 'high' : 'low';
    },
    dispose,
  };
}
